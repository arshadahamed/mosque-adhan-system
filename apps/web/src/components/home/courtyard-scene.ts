import { sunAt } from "@/lib/sun-day";
import { buildCourtyard, DISTANCE, FLOATS_PER_VERTEX, PORTAL } from "./courtyard-mesh";
import { BUILDING_FRAGMENT, BUILDING_VERTEX, SHADOW_FRAGMENT, SHADOW_VERTEX, SKY_FRAGMENT, SKY_VERTEX } from "./courtyard-shaders";

type Rgb = [number, number, number];

/** Where the mosque stands on the canvas, in the page's pixels. */
export interface Placement {
  width: number;
  height: number;
  /** The middle of the portal, and the line where the building meets the ground. */
  centreX: number;
  groundY: number;
  /** Pixels per metre at the front of the building. */
  scale: number;
}

/** How far the viewer has moved to the side and up. */
export type Viewpoint = [x: number, y: number];

const SHADOW_SIZE = 2048;

const linear = (hex: string): Rgb =>
  [1, 3, 5].map((i) => Math.pow(parseInt(hex.slice(i, i + 2), 16) / 255, 2.2)) as Rgb;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixRgb = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => mix(v, b[i], t)) as Rgb;
const step = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

// The colours at the top of the sky, at the horizon and around the sun, by the sun's height
type Hour = [up: number, top: Rgb, low: Rgb, glow: Rgb];
const hour = (up: number, top: string, low: string, glow: string): Hour => [up, linear(top), linear(low), linear(glow)];
const NIGHT = hour(-0.34, "#04120f", "#0c2f29", "#0f3a33");
const NOON = hour(0.55, "#17605e", "#8cc0b0", "#fff0c9");
const MORNING = [NIGHT, hour(-0.15, "#0b2f36", "#4b7472", "#d99a72"), hour(0, "#1d5458", "#d3ab84", "#ffc27d"), hour(0.18, "#1b5f61", "#a9cdb9", "#ffdfa6"), NOON];
const EVENING = [NIGHT, hour(-0.15, "#13283a", "#84525a", "#ea7a42"), hour(0, "#2a4459", "#e0915a", "#ff9c4c"), hour(0.18, "#1f5b64", "#dcbd8f", "#ffc97e"), NOON];

function skyAt(up: number, morning: boolean) {
  const hours = morning ? MORNING : EVENING;
  const next = hours.findIndex((h) => h[0] >= up);
  if (next === 0) return { top: hours[0][1], low: hours[0][2], glow: hours[0][3] };
  const b = next < 0 ? hours[hours.length - 1] : hours[next];
  const a = next < 0 ? b : hours[next - 1];
  const t = a === b ? 0 : (up - a[0]) / (b[0] - a[0]);
  return { top: mixRgb(a[1], b[1], t), low: mixRgb(a[2], b[2], t), glow: mixRgb(a[3], b[3], t) };
}

function normalize([x, y, z]: number[]): Rgb {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Looks at the courtyard from the light, for the shadows. The result fills a cube from 0 to 1. */
function lightMatrix(direction: Rgb): Float32Array<ArrayBuffer> {
  const right = normalize(cross([0, 1, 0], direction));
  const up = cross(direction, right);
  const middle = [0, 9, 0];
  const half = [27, 24, 60];
  const rows = [right, up, direction.map((v) => -v)].map((axis, i) => ({
    axis: axis.map((v) => v / (2 * half[i])),
    move: 0.5 - dot(axis, middle) / (2 * half[i]),
  }));
  const m = new Float32Array(16);
  rows.forEach(({ axis, move }, row) => {
    for (let column = 0; column < 3; column++) m[column * 4 + row] = axis[column];
    m[12 + row] = move;
  });
  m[15] = 1;
  return m;
}

const MOONLIGHT = normalize([-0.45, 0.8, 0.55]);

/** Draws the courtyard only when asked, so a still page costs nothing. */
export class CourtyardScene {
  private readonly gl: WebGL2RenderingContext;
  private readonly sky: Program;
  private readonly shadow: Program;
  private readonly building: Program;
  private readonly shapes: Record<"ground" | "buildings", { vao: WebGLVertexArrayObject; count: number }>;
  private readonly shadowMap: WebGLTexture;
  private readonly shadowTarget: WebGLFramebuffer;
  private readonly empty: WebGLVertexArrayObject;
  private shadowsOf: number | null = null;

  /** Waits until the graphics card is ready, so that the page never stands still. */
  static async open(canvas: HTMLCanvasElement) {
    const scene = new CourtyardScene(canvas);
    const programs = [scene.sky, scene.shadow, scene.building];
    while (!programs.every((program) => program.ready())) await new Promise((next) => setTimeout(next, 30));
    programs.forEach((program) => program.check());
    return scene;
  }

  private constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "low-power" });
    if (!gl) throw new Error("This browser has no WebGL 2");
    this.gl = gl;
    this.sky = new Program(gl, SKY_VERTEX, SKY_FRAGMENT);
    this.shadow = new Program(gl, SHADOW_VERTEX, SHADOW_FRAGMENT);
    this.building = new Program(gl, BUILDING_VERTEX, BUILDING_FRAGMENT);
    this.empty = gl.createVertexArray();
    const { ground, buildings } = buildCourtyard();
    this.shapes = { ground: this.upload(ground), buildings: this.upload(buildings) };

    this.shadowMap = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowMap);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    this.shadowTarget = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowTarget);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowMap, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private upload(data: Float32Array<ArrayBuffer>) {
    const { gl } = this;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    [3, 3, 1].reduce((offset, size, index) => {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, size, gl.FLOAT, false, FLOATS_PER_VERTEX * 4, offset * 4);
      return offset + size;
    }, 0);
    return { vao, count: data.length / FLOATS_PER_VERTEX };
  }

  private draw(shape: "ground" | "buildings") {
    this.gl.bindVertexArray(this.shapes[shape].vao);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, this.shapes[shape].count);
  }

  render(minute: number, place: Placement, view: Viewpoint, sharpness: number) {
    const { gl, canvas } = this;
    const width = Math.round(place.width * sharpness);
    const height = Math.round(place.height * sharpness);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const sun = sunAt(minute);
    const { top, low, glow } = skyAt(sun.up, sun.across < 0);
    const night = 1 - step(-0.24, 0.02, sun.up);
    const daylight = step(-0.07, 0.15, sun.up);
    const byMoon = daylight === 0;
    const light = byMoon ? MOONLIGHT : normalize([sun.across, Math.max(0.05, sun.up), 0.62]);
    const lightColour: Rgb = byMoon
      ? (linear("#c3cbd2").map((v) => v * 0.3 * night) as Rgb)
      : (mixRgb(linear("#ff9a4d"), linear("#fff0d2"), step(0.05, 0.5, sun.up)).map((v) => v * 2.3 * daylight) as Rgb);
    const matrix = lightMatrix(light);

    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    if (this.shadowsOf !== minute) {
      this.shadowsOf = minute;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowTarget);
      gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.shadow.use().set("uLight", matrix);
      this.draw("buildings");
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const scale = place.scale * sharpness;
    const centre = place.centreX * sharpness;
    const ground = height - place.groundY * sharpness;
    const horizon = ground + view[1] * scale * 0.8;

    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.empty);
    this.sky
      .use()
      .set("uSize", [width, height])
      .set("uHorizon", horizon)
      .set("uScale", scale)
      .set("uTop", top)
      .set("uLow", low)
      .set("uGlow", glow)
      .set("uSun", [centre + (sun.across * 11.8 - view[0] * 0.5) * scale, horizon + sun.up * 17 * scale])
      .set("uSunUp", sun.up)
      .set("uMoon", [centre - (5.9 + view[0] * 0.5) * scale, ground + 20.6 * scale])
      .set("uNight", night);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowMap);
    this.building
      .use()
      .set("uSize", [width, height])
      .set("uView", [centre, ground, scale, DISTANCE])
      .set("uCamera", view)
      .set("uLight", matrix)
      .set("uLightDirection", light)
      .set("uLightColour", lightColour)
      .set("uSkyLight", mixRgb(top, low, 0.45).map((v) => v * mix(1, 1.25, daylight)) as Rgb)
      .set("uHaze", low)
      .set("uNight", night)
      .set("uPortal", [PORTAL.half, PORTAL.spring, PORTAL.apex, PORTAL.wall]);

    // The pool: first the building upside down, then the ground over it, which is clear at the pool
    this.building.set("uMirror", -1);
    this.draw("buildings");
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.building.set("uMirror", 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.draw("ground");
    gl.disable(gl.BLEND);
    this.draw("buildings");
  }
}

class Program {
  private readonly program: WebGLProgram;
  private readonly shaders: WebGLShader[] = [];
  private readonly parallel: { COMPLETION_STATUS_KHR: number } | null;
  private readonly places = new Map<string, WebGLUniformLocation | null>();

  constructor(private readonly gl: WebGL2RenderingContext, vertex: string, fragment: string) {
    this.parallel = gl.getExtension("KHR_parallel_shader_compile");
    this.program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error("The graphics context was lost");
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.program, shader);
      this.shaders.push(shader);
    }
    gl.linkProgram(this.program);
  }

  ready(): boolean {
    const { gl, parallel, program } = this;
    return !parallel || gl.isContextLost() || gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR);
  }

  check() {
    const { gl, program, shaders } = this;
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    throw new Error(shaders.map((shader) => gl.getShaderInfoLog(shader)).join("\n") || "The graphics context was lost");
  }

  use() {
    this.gl.useProgram(this.program);
    return this;
  }

  set(name: string, value: number | number[] | Float32Array<ArrayBuffer>) {
    const { gl, places } = this;
    if (!places.has(name)) places.set(name, gl.getUniformLocation(this.program, name));
    const place = places.get(name) ?? null;
    if (typeof value === "number") gl.uniform1f(place, value);
    else if (value.length === 2) gl.uniform2fv(place, value);
    else if (value.length === 3) gl.uniform3fv(place, value);
    else if (value.length === 4) gl.uniform4fv(place, value);
    else gl.uniformMatrix4fv(place, false, value);
    return this;
  }
}
