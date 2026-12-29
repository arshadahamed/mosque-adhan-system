/** The courtyard's shapes, built from numbers when the page opens. One unit is about a metre. */
export const MATERIAL = {
  stone: 0,
  gold: 1,
  portal: 2,
  niche: 3,
  lamp: 4,
  arcade: 5,
  tile: 6,
  ground: 7,
  tree: 8,
} as const;

/** From the viewer to the front of the building. */
export const DISTANCE = 55;

type Point = [x: number, y: number, z: number];

/** Position, normal and material of every corner. */
export const FLOATS_PER_VERTEX = 7;

/** The portal's opening. The shader draws its gold frame from the same numbers. */
export const PORTAL = { half: 4, spring: 9.6, apex: 13.8, wall: 5.7, top: 16, front: 1.2, back: -1.4 };

/** Half a pointed arch: two circles that meet at the top. */
function pointedArch(half: number, height: number) {
  const radius = (height * height + half * half) / (2 * half);
  return { radius, centre: half - radius };
}

const archHeight = (x: number, half: number, spring: number, apex: number) => {
  const { radius, centre } = pointedArch(half, apex - spring);
  return spring + Math.sqrt(Math.max(0, radius * radius - (Math.abs(x) - centre) ** 2));
};

class Mesh {
  readonly data: number[] = [];

  quad(a: Point, b: Point, c: Point, d: Point, normals: Point | [Point, Point, Point, Point], material: number) {
    const n = (Array.isArray(normals[0]) ? normals : [normals, normals, normals, normals]) as Point[];
    const corners = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) this.data.push(...corners[i], ...n[i], material);
  }

  box([x0, x1]: number[], [y0, y1]: number[], [z0, z1]: number[], material: number) {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], material);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], material);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], material);
    this.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], material);
  }

  /** Turns a profile of [radius, height] points around an upright axis. */
  turned(x: number, z: number, profile: Array<[number, number]>, sides: number, material: number, flat = false) {
    for (let i = 0; i < profile.length - 1; i++) {
      const [r0, y0] = profile[i];
      const [r1, y1] = profile[i + 1];
      const length = Math.hypot(y1 - y0, r0 - r1) || 1;
      const out = (y1 - y0) / length;
      const up = (r0 - r1) / length;
      for (let s = 0; s < sides; s++) {
        const [a, b] = [s, s + 1].map((k) => ((k + 0.5) / sides) * Math.PI * 2);
        const middle = (a + b) / 2;
        const normal = (angle: number): Point => {
          const at = flat ? middle : angle;
          return [Math.sin(at) * out, up, Math.cos(at) * out];
        };
        const corner = (r: number, y: number, angle: number): Point => [x + Math.sin(angle) * r, y, z + Math.cos(angle) * r];
        this.quad(corner(r0, y0, a), corner(r0, y0, b), corner(r1, y1, b), corner(r1, y1, a), [normal(a), normal(b), normal(b), normal(a)], material);
      }
    }
  }

  dome(x: number, z: number, y: number, radius: number, height: number, sides: number, material: number) {
    const arch = pointedArch(radius, height);
    const last = Math.acos(-arch.centre / arch.radius);
    const steps = 14;
    this.turned(x, z, Array.from({ length: steps + 1 }, (_, i): [number, number] => {
      const angle = (i / steps) * last;
      return [Math.max(0, arch.centre + arch.radius * Math.cos(angle)), y + arch.radius * Math.sin(angle)];
    }), sides, material);
  }

  /** A rod with two balls and a crescent. */
  finial(x: number, z: number, y: number, size: number) {
    const ball = (r: number, h: number): Array<[number, number]> =>
      [-1, -0.6, 0, 0.6, 1].map((t) => [Math.sqrt(1 - t * t) * r, h + t * r]);
    this.turned(x, z, [[size * 0.07, y], [size * 0.05, y + size * 1.1]], 6, MATERIAL.gold);
    this.turned(x, z, ball(size * 0.2, y + size * 0.3), 10, MATERIAL.gold);
    this.turned(x, z, ball(size * 0.13, y + size * 0.72), 10, MATERIAL.gold);
    const centre = y + size * 1.45;
    for (let i = 0; i < 18; i++) {
      const at = (k: number): [Point, Point] => {
        const angle = -0.32 * Math.PI + (k / 18) * 1.64 * Math.PI + Math.PI;
        const width = Math.sin((k / 18) * Math.PI) * size * 0.17;
        const [sin, cos] = [Math.cos(angle), Math.sin(angle)];
        const r = size * 0.4;
        return [[x + cos * r, centre + sin * r, z], [x + cos * (r - width), centre + sin * (r - width), z]];
      };
      const [a, d] = at(i);
      const [b, c] = at(i + 1);
      this.quad(a, b, c, d, [0, 0.3, 0.95], MATERIAL.gold);
    }
  }

  /** A wall with a pointed opening that goes through it. */
  archWall(x: number, wall: number, half: number, spring: number, apex: number, top: number, front: number, back: number, material: number) {
    const steps = 24;
    const outline: Array<[number, number]> = [[-half, 0]];
    for (let i = 0; i <= steps; i++) {
      const dx = -half + (i / steps) * half * 2;
      outline.push([dx, archHeight(dx, half, spring, apex)]);
    }
    outline.push([half, 0]);
    for (const side of [-1, 1]) {
      this.quad([x + side * wall, 0, front], [x + side * half, 0, front], [x + side * half, top, front], [x + side * wall, top, front], [0, 0, 1], material);
    }
    outline.forEach(([dx, y], i) => {
      const following = outline[i + 1];
      if (!following) return;
      const [ex, ey] = following;
      const length = Math.hypot(ex - dx, ey - y) || 1;
      const inward: Point = [(ey - y) / length, -(ex - dx) / length, 0];
      this.quad([x + dx, y, front], [x + ex, ey, front], [x + ex, ey, back], [x + dx, y, back], inward, MATERIAL.stone);
      if (ex > dx) this.quad([x + dx, y, front], [x + ex, ey, front], [x + ex, top, front], [x + dx, top, front], [0, 0, 1], material);
    });
  }
}

export function buildCourtyard(): { ground: Float32Array<ArrayBuffer>; buildings: Float32Array<ArrayBuffer> } {
  const m = new Mesh();
  const { stone, gold, portal, niche, lamp, arcade, tile, tree } = MATERIAL;
  const P = PORTAL;

  // The great portal, where the prayer screen hangs
  m.archWall(0, P.wall, P.half, P.spring, P.apex, P.top, P.front, P.back, portal);
  m.quad([-P.wall, 0, P.back], [P.wall, 0, P.back], [P.wall, P.top, P.back], [-P.wall, P.top, P.back], [0, 0, 1], niche);
  m.box([-P.wall - 0.01, -P.wall], [0, P.top], [-8, P.front], stone);
  m.box([P.wall, P.wall + 0.01], [0, P.top], [-8, P.front], stone);
  m.box([-P.wall - 0.25, P.wall + 0.25], [P.top, P.top + 0.45], [-8, P.front + 0.25], stone);
  for (let x = -P.wall; x <= P.wall + 0.01; x += P.wall / 7) {
    m.box([x - 0.24, x + 0.24], [P.top + 0.45, P.top + 1.05], [P.front - 0.3, P.front + 0.05], stone);
  }

  // The golden dome behind it
  m.turned(0, -9, [[5.3, 13], [5.3, 17.4], [5.6, 17.6], [5.6, 18], [5.2, 18.1]], 40, stone);
  m.dome(0, -9, 18.1, 5.2, 6.7, 48, gold);
  m.finial(0, -9, 24.7, 1.4);

  for (const side of [-1, 1]) {
    // Arcades
    for (let bay = 0; bay < 3; bay++) {
      const x = side * (P.wall + 1.3 + bay * 2.6);
      m.archWall(x, 1.3, 0.98, 3.7, 5.3, 8, 0, -1.3, stone);
      m.turned(x, -0.7, [[0, 4.05], [0.2, 4.2], [0.24, 4.5], [0.1, 4.72], [0.02, 4.75], [0.02, 5.4]], 8, lamp);
    }
    const [inner, outer] = [side * P.wall, side * (P.wall + 7.8)].sort((a, b) => a - b);
    m.quad([inner, 0, -2.6], [outer, 0, -2.6], [outer, 8, -2.6], [inner, 8, -2.6], [0, 0, 1], arcade);
    m.box([inner, outer], [8, 8.35], [-8, 0.2], stone);
    m.box([outer - (side > 0 ? 0.01 : 7.81), side > 0 ? outer : inner + 0.01], [0, 8], [-8, 0], stone);
    for (let x = inner + 0.4; x < outer; x += 0.78) m.box([x - 0.18, x + 0.18], [8.35, 8.85], [-0.2, 0.1], stone);
    m.turned(side * 9.6, -4.5, [[1.75, 8.3], [1.75, 9.3], [1.9, 9.4], [1.7, 9.55]], 24, stone);
    m.dome(side * 9.6, -4.5, 9.55, 1.7, 2.3, 24, tile);
    m.finial(side * 9.6, -4.5, 11.8, 0.8);

    // Minarets, the courtyard's sundial
    const x = side * 9.8;
    const z = 3.2;
    m.box([x - 1.35, x + 1.35], [0, 6], [z - 1.35, z + 1.35], stone);
    m.box([x - 1.5, x + 1.5], [6, 6.35], [z - 1.5, z + 1.5], stone);
    m.turned(x, z, [[1.12, 6.35], [1.0, 14]], 8, stone, true);
    m.turned(x, z, [[1.0, 13.6], [1.7, 14.4], [1.7, 15.2], [1.55, 15.2], [1.55, 14.6], [0.8, 14.6]], 16, stone);
    m.turned(x, z, [[1.73, 15.1], [1.73, 15.25]], 16, gold);
    m.turned(x, z, [[0.8, 14.6], [0.74, 17.6], [0.98, 17.8], [0.98, 18]], 8, stone, true);
    m.turned(x, z, [[0.62, 18], [0.62, 18.9]], 8, lamp, true);
    m.turned(x, z, [[0.98, 18.9], [0.98, 19.1], [0.86, 19.1]], 16, stone);
    m.dome(x, z, 19.1, 0.86, 1.5, 20, gold);
    m.finial(x, z, 20.5, 0.8);
  }

  // Beyond the mosque
  m.box([-90, 90], [0, 2.6], [-14, -13], stone);
  for (const [x, z, height] of [[-15.6, -3, 7], [-18.2, -6, 8.4], [-21.5, -2, 6], [-25, -6, 8], [-29, -3, 6.6], [15.6, -3, 7.4], [18.4, -6, 8.6], [21.6, -2, 6.2], [25, -6, 8], [29, -3, 6.6]]) {
    m.turned(x, z, [[0.12, 0], [0.12, 0.8], [0.95, 1.3], [1.05, height * 0.35], [0.6, height * 0.75], [0, height]], 9, tree);
  }

  const g = new Mesh();
  g.quad([-90, 0, 47], [90, 0, 47], [90, 0, -13], [-90, 0, -13], [0, 1, 0], MATERIAL.ground);
  return { ground: new Float32Array(g.data), buildings: new Float32Array(m.data) };
}
