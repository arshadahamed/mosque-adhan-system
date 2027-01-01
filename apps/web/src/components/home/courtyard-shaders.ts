export const SKY_VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

export const SKY_FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize, uSun, uMoon;
uniform vec3 uTop, uLow, uGlow;
uniform float uHorizon, uScale, uSunUp, uNight;
out vec4 colour;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float ridge(float x) {
  return sin(x * 0.11 + 1.0) * 0.9 + sin(x * 0.27) * 0.45 + sin(x * 0.63 + 2.0) * 0.18;
}

void main() {
  vec2 p = gl_FragCoord.xy;
  // Below the horizon the pool shows the sky upside down
  p.y = uHorizon + abs(p.y - uHorizon);
  float y = (p.y - uHorizon) / uScale;
  float x = (p.x - uSun.x) / uScale;
  float high = clamp((p.y - uHorizon) / (uSize.y - uHorizon), 0.0, 1.0);
  vec3 c = mix(uLow, uTop, pow(high, 0.62));

  float reach = 1.0 - smoothstep(0.12, 0.6, uSunUp);
  float lit = smoothstep(-0.36, -0.02, uSunUp);
  c += uGlow * lit * reach * 0.55 * exp(-y * 0.2) * exp(-x * x * 0.006);
  float d = length(p - uSun) / uScale;
  c += uGlow * lit * (0.34 * exp(-d * 0.3) + 0.5 * exp(-d * 1.1)) * smoothstep(-0.12, 0.04, uSunUp);
  c = mix(c, mix(uGlow, vec3(1.0), 0.45) * 1.25, smoothstep(1.12, 1.02, d));

  if (uNight > 0.0) {
    vec2 cell = floor(p / (uScale * 0.85));
    vec2 inCell = p / (uScale * 0.85) - cell - 0.5;
    float seed = hash(cell);
    vec2 place = (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.7;
    float size = mix(0.035, 0.09, fract(seed * 57.0));
    float star = smoothstep(size, size * 0.2, length(inCell - place)) * step(0.62, seed);
    c += vec3(0.85, 0.95, 0.88) * star * mix(0.25, 1.0, fract(seed * 91.0)) * uNight * uNight * smoothstep(0.1, 0.5, high);

    vec2 moon = (p - uMoon) / uScale;
    float disc = smoothstep(1.0, 0.94, length(moon)) * smoothstep(0.86, 0.92, length(moon - vec2(0.42, 0.2)));
    c += vec3(0.95, 0.8, 0.5) * uNight * uNight * (disc + 0.07 * exp(-length(moon) * 0.55));
  }

  float hills = 3.0 + ridge((p.x - uMoon.x) / uScale) * 1.15;
  c = mix(c, mix(uLow, uTop, 0.55) * 0.62, smoothstep(0.06, -0.06, y - hills));

  c = pow(c, vec3(1.0 / 2.2)) + (hash(gl_FragCoord.xy * 0.01) - 0.5) / 160.0;
  colour = vec4(c, 1.0);
}`;

export const SHADOW_VERTEX = `#version 300 es
layout(location = 0) in vec3 aPosition;
uniform mat4 uLight;
void main() { gl_Position = vec4((uLight * vec4(aPosition, 1.0)).xyz * 2.0 - 1.0, 1.0); }`;

export const SHADOW_FRAGMENT = `#version 300 es
precision lowp float;
void main() {}`;

/** The front of the building stays flat to the page whatever the viewpoint, so the page's own screen fits in it. */
export const BUILDING_VERTEX = `#version 300 es
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aMaterial;
uniform vec4 uView;
uniform vec2 uSize, uCamera;
uniform float uMirror;
uniform mat4 uLight;
out vec3 vPosition, vNormal, vInLight;
flat out int vMaterial;
void main() {
  vPosition = aPosition;
  vNormal = aNormal;
  vMaterial = int(aMaterial + 0.5);
  vInLight = (uLight * vec4(aPosition + aNormal * 0.07, 1.0)).xyz;
  vec3 p = vec3(aPosition.x, aPosition.y * uMirror, aPosition.z);
  float away = uView.w - p.z;
  vec2 shift = 2.0 * (uView.xy + uView.z * uCamera) / uSize - 1.0;
  vec2 place = shift * away + 2.0 / uSize * uView.z * uView.w * (p.xy - uCamera);
  const float NEAR = 4.0, FAR = 160.0;
  gl_Position = vec4(place, ((FAR + NEAR) * away - 2.0 * FAR * NEAR) / (FAR - NEAR), away);
}`;

export const BUILDING_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vPosition, vNormal, vInLight;
flat in int vMaterial;
uniform sampler2DShadow uShadow;
uniform vec3 uLightDirection, uLightColour, uSkyLight, uHaze;
uniform vec4 uPortal;
uniform float uNight;
out vec4 colour;

const vec3 LAMP = vec3(1.0, 0.56, 0.2);

float shadow() {
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i & 1, i >> 1) - 0.5;
    s += texture(uShadow, vec3(vInLight.xy + o * 1.4 / 2048.0, vInLight.z - 0.0012));
  }
  return s * 0.25;
}

// Outline of the eight-pointed star, repeated
float stars(vec2 p) {
  vec2 q = abs(fract(p) - 0.5);
  float d = abs(min(max(q.x, q.y), (q.x + q.y) * 0.7071) - 0.3);
  float w = fwidth(p.x) + fwidth(p.y);
  return (1.0 - smoothstep(0.018, 0.018 + w, d)) * (1.0 - smoothstep(0.12, 0.35, w));
}
float band(float d, float from, float to) {
  float w = fwidth(d) + 1e-4;
  return smoothstep(from - w, from, d) * (1.0 - smoothstep(to, to + w, d));
}

void main() {
  vec3 p = vPosition;
  vec3 n = normalize(vNormal);
  vec3 stone = vec3(0.74, 0.61, 0.41);
  vec3 gold = vec3(0.78, 0.45, 0.1);
  vec3 tile = vec3(0.014, 0.13, 0.085);
  vec3 base = stone;
  vec3 own = vec3(0.0);
  float shine = 0.0;
  float alpha = 1.0;

  if (vMaterial == 0) {
    float course = abs(fract(p.y / 0.8) - 0.5);
    base *= 1.0 - 0.1 * smoothstep(0.46, 0.5, course);
  } else if (vMaterial == 1) {
    base = gold;
    shine = 1.0;
    if (abs(p.x) < 6.0 && p.y > 18.1) {
      base *= 0.86 + 0.14 * cos(atan(n.x, n.z) * 28.0);
      own = base * LAMP * uNight * 1.5 * exp(-(p.y - 18.1) * 0.24);
    }
  } else if (vMaterial == 2) {
    float radius = (pow(uPortal.z - uPortal.y, 2.0) + uPortal.x * uPortal.x) / (2.0 * uPortal.x);
    vec2 q = vec2(abs(p.x), p.y);
    float d = q.y < uPortal.y ? q.x - uPortal.x : length(q - vec2(uPortal.x - radius, uPortal.y)) - radius;
    float edge = min(uPortal.w - q.x, 16.0 - p.y);
    float field = band(d, 0.5, 90.0) * band(edge, 0.55, 90.0);
    base = mix(base, tile, field);
    float line = max(max(band(d, 0.2, 0.36), band(edge, 0.34, 0.5)), stars(p.xy * 0.72) * field * 0.8);
    base = mix(base, gold, line);
    shine = max(line, field * 0.4);
    own = LAMP * uNight * 0.16 * exp(-max(d, 0.0) * 0.7);
  } else if (vMaterial == 3) {
    base = mix(tile * 1.3, gold * 0.75, stars(p.xy * 0.62) * 0.75);
    own = LAMP * (0.05 + 0.6 * uNight) * exp(-length((p.xy - vec2(0.0, 7.0)) * vec2(0.18, 0.1))) * (base * 5.0 + 0.12);
  } else if (vMaterial == 4) {
    base = gold;
    own = LAMP * uNight * 2.4;
  } else if (vMaterial == 5) {
    float bay = (abs(p.x) - 7.0) / 2.6;
    vec2 q = vec2((fract(bay + 0.5) - 0.5) * 2.6, p.y - 4.1);
    base = stone * 0.6;
    own = LAMP * uNight * 0.75 * exp(-length(q * vec2(0.75, 0.5)));
  } else if (vMaterial == 6) {
    base = tile * 2.4;
    shine = 0.7;
  } else if (vMaterial == 7) {
    base = stone * 0.72;
    vec2 q = abs(p.xz - vec2(0.0, 27.0));
    float rim = max(q.x - 3.4, q.y - 20.0);
    float line = stars(p.xz * 0.36);
    base = mix(base, tile * 2.0, line * 0.55 * step(0.6, rim));
    base = mix(base, stone * 1.05, band(rim, 0.0, 0.6));
    alpha = 1.0 - 0.72 * (1.0 - smoothstep(-0.02, 0.02, rim));
    if (alpha < 0.9) base = tile * 0.6;
    own = LAMP * uNight * 0.3 * base * 4.0 * exp(-length((p.xz - vec2(0.0, 1.5)) * vec2(0.16, 0.14)));
  } else {
    base = vec3(0.018, 0.06, 0.03);
  }

  float facing = max(dot(n, uLightDirection), 0.0);
  float lit = facing > 0.0 ? facing * shadow() : 0.0;
  float open = 0.62 + 0.38 * n.y;
  vec3 c = base * (uLightColour * lit + uSkyLight * open * 1.15 + uLightColour * 0.045);
  vec3 h = normalize(uLightDirection + vec3(0.0, 0.05, 1.0));
  c += base * uLightColour * lit * shine * 3.0 * pow(max(dot(n, h), 0.0), 26.0);
  c += shine * base * uHaze * 0.5 * pow(1.0 - max(n.z, 0.0), 2.0);
  c += own;
  c = mix(c, uHaze * 0.8, (vMaterial == 7 ? 0.9 : 0.55) * smoothstep(1.0, 60.0, max(-p.z, abs(p.x) - 13.0)));
  c = 1.0 - exp(-c * 1.2);
  colour = vec4(pow(c, vec3(1.0 / 2.2)), alpha);
}`;
