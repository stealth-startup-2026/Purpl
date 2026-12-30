/** One triangle that covers the picture. `at` runs from the top left corner to the bottom right. */
export const VERTEX = `#version 300 es
out vec2 at;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  at = vec2(p.x, 1. - p.y);
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;

/**
 * Each picture holds the light of some of the lamps alone, as (light / peak) ^ (1 / 2.6).
 * Light adds up, so the room is their sum, each at its own strength and colour. The
 * camera's look goes on once, at the end, as it did when the picture was rendered.
 */
export const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 at;
out vec4 colour;
uniform sampler2D sky, sun, track, shelf, look;
uniform vec3 gain[4];
/** The lamps under the shelves, on the whole wall of stock: see \`wall\` in LightRoom.tsx. */
uniform vec3 wall;
/** Steps a side in the look, and the two numbers of its log scale. */
uniform vec3 scale;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

/** \`grain\` is one step of noise in each colour, so the steps of an 8-bit picture never show as bands. */
vec3 light(sampler2D part, vec3 strength, vec3 grain) {
  return pow(max(texture(part, at, -.6).rgb + grain, 0.), vec3(2.6)) * strength;
}

/** 1 on the wall of shelves, soft at its edges. It is seen from one side, so its top and foot slope. */
float shelving() {
  float along = (at.x - .43) / .475;
  float top = mix(.2, .11, along), foot = mix(.73, .93, along);
  return smoothstep(-.03, .03, along) * smoothstep(1.03, .97, along) * smoothstep(top - .02, top + .05, at.y) * smoothstep(foot + .02, foot - .05, at.y);
}

vec3 looked(vec3 v) {
  float n = scale.x;
  vec3 c = clamp(log2(1. + v * scale.y) / scale.z, 0., 1.) * (n - 1.);
  float low = min(floor(c.b), n - 2.);
  vec2 spot = vec2((c.r + .5) / (n * n), (c.g + .5) / n);
  return mix(texture(look, spot + vec2(low / n, 0.)).rgb, texture(look, spot + vec2((low + 1.) / n, 0.)).rgb, c.b - low);
}

void main() {
  vec2 p = gl_FragCoord.xy;
  vec3 grain = (vec3(hash(p), hash(p + 131.), hash(p + 277.)) - .5) / 128.;
  vec3 room = light(sky, gain[0], grain) + light(sun, gain[1], grain) + light(track, gain[2] + wall * shelving(), grain) + light(shelf, gain[3], grain);
  vec3 c = looked(room);
  // The lens: corners a little darker, as in the published picture.
  vec2 from = at * 2. - 1.;
  c *= 1. - .2 * pow(dot(from * from, vec2(.62, .38)), 1.6);
  colour = vec4(c + (hash(p + 71.) - .5) / 255., 1.);
}`;
