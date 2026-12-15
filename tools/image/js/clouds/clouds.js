// Procedural clouds: drifting fractal noise drawn by the GPU, read back as an image source
// that goes through the same layers as a photo.
//
// Perfect loop. Noise lives on a 3D lattice (x, y, time). After `evolution` time steps the
// lattice repeats, shifted by exactly the distance drifted during the loop. Last frame → first
// frame is therefore seamless, without cross-fading and without a pattern repeating on screen.
// This is why drift is a whole number of cloud sizes per loop.

const VERTEX = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform float px;        // working pixels per rendered pixel
uniform vec2 cloud;      // cloud size in working pixels, x / y
uniform float height;    // image height in working pixels
uniform float detail, threshold, sharpness, top;
uniform float time;      // 0..1 over the loop
uniform ivec2 drift;     // cloud sizes travelled per loop
uniform int steps;       // time steps per loop
uniform int seed;
out vec4 color;

// pcg3d integer hash: same result on every GPU
float hash(ivec3 c) {
  uvec3 v = uvec3(c) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z;
  return float(v.x >> 8u) / 16777215.0;
}

// Value of a lattice point. Equal-power blend between two time steps keeps the
// contrast constant, so the clouds don't pulse.
float point(ivec2 i, int k, float w, int octave) {
  ivec2 shift = drift * (1 << octave);
  int z = (seed * 8 + octave) * 64;
  float a = hash(ivec3(i, z + k)) - 0.5;
  int n = k + 1;
  float b = (n == steps ? hash(ivec3(i + shift, z)) : hash(ivec3(i, z + n))) - 0.5;
  return a * cos(w * 1.5707963) + b * sin(w * 1.5707963);
}

float noise(vec2 p, int octave) {
  float z = time * float(steps);
  int k = min(int(z), steps - 1);
  float w = z - float(k);
  vec2 c = floor(p), f = p - c;
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  ivec2 i = ivec2(c);
  return mix(
    mix(point(i, k, w, octave), point(i + ivec2(1, 0), k, w, octave), u.x),
    mix(point(i + ivec2(0, 1), k, w, octave), point(i + ivec2(1, 1), k, w, octave), u.x), u.y);
}

void main() {
  vec2 pos = gl_FragCoord.xy * px; // row 0 = top of the image (read back with readPixels)
  vec2 p = pos / cloud - vec2(drift) * time;
  float sum = 0.0, weight = 1.0, total = 0.0;
  for (int o = 0; o < 5; o++) {
    float s = float(1 << o);
    sum += weight * noise(p * s + float(o) * 17.37, o); // offset: octave grids don't line up
    total += weight;
    weight *= detail;
  }
  float f = 0.5 + sum / total + top * (0.5 - pos.y / height);
  float tone = clamp((f - threshold) * sharpness + 0.5, 0.0, 1.0);
  color = vec4(mix(vec3(0.0, 0.34, 1.0), vec3(1.0), tone), 1.0); // min(r,g,b) = tone
}`;

let gl = null;
let uniforms = null;

function init() {
  gl = document.createElement('canvas').getContext('webgl2', { alpha: false, antialias: false });
  if (!gl) throw new Error('WebGL2 indisponible');
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'Shader error');
    gl.attachShader(program, s);
  }
  gl.bindAttribLocation(program, 0, 'corner');
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  uniforms = new Proxy({}, { get: (c, name) => (c[name] ??= gl.getUniformLocation(program, name)) });
}

let nextId = 0;

/**
 * One frame as an image source for the layers.
 * @param {object} c normalized cloud params
 * @param {number} time 0..1 over the loop
 * @param {number} step working pixels per computed pixel (clouds are smooth: no need for more
 *   samples than the dither cells can show)
 */
export function renderClouds(c, W, H, time, step = 1) {
  if (!gl || gl.isContextLost()) init();
  const dw = Math.ceil(W / step), dh = Math.ceil(H / step);
  if (gl.canvas.width !== dw || gl.canvas.height !== dh) { gl.canvas.width = dw; gl.canvas.height = dh; }
  gl.viewport(0, 0, dw, dh);
  const size = (c.size / 100) * Math.max(W, H);
  gl.uniform1f(uniforms.px, step);
  gl.uniform2f(uniforms.cloud, size * c.stretch, size);
  gl.uniform1f(uniforms.height, H);
  gl.uniform1f(uniforms.detail, c.detail);
  gl.uniform1f(uniforms.threshold, 0.75 - c.cover * 0.5);
  gl.uniform1f(uniforms.sharpness, c.sharpness);
  gl.uniform1f(uniforms.top, c.top);
  gl.uniform1f(uniforms.time, time - Math.floor(time));
  gl.uniform2i(uniforms.drift, c.driftX, c.driftY);
  gl.uniform1i(uniforms.steps, c.evolution);
  gl.uniform1i(uniforms.seed, c.seed);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const data = new Uint8ClampedArray(dw * dh * 4);
  gl.readPixels(0, 0, dw, dh, gl.RGBA, gl.UNSIGNED_BYTE, data);
  return { id: `clouds-${nextId++}`, name: 'clouds', W, H, data, dw, dh, step };
}

/** Coarsest sampling that the visible layers can't tell from full resolution. */
export function samplingStep(layers) {
  const cells = layers.filter((l) => l.visible).map((l) => l.cell);
  return cells.length ? Math.max(1, Math.min(8, Math.floor(Math.min(...cells) / 3))) : 8;
}
