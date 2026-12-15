/* fx/studio/effects/liquid-transition/gl.js: one WebGL2 canvas that draws the whole stage behind the words.
 *
 * Main pass: the resting scene (tint, a pool of the product colour behind the object, the object from the atlas),
 * and up to three liquid fronts on top. Each front is a radial edge from its own origin, bent by aperiodic noise
 * sampled on a circle (no seam, no repeat), with a sharp lip, a band of the next colour, a second layer 0.07 behind
 * and a soft tail into the next scene. Pixels ahead of the lip are pushed outward (the bow wave); the next scene grows
 * out of the origin. A highlight sits on the lip, a shadow just ahead of it.
 *
 * Wake pass: a small velocity field at 10% of the stage (6% on phones), advected by itself, dissipating 0.96 a step,
 * with the pointer's movement splatted in (force = move per frame x 50, Lando's measured numbers). It ripples the
 * resting scene, so a flick churns and a crawl barely shows. */

export const MAX_FRONTS = 3;

const VERT = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash(i); float b = hash(i + vec2(1.0, 0.0)); float c = hash(i + vec2(0.0, 1.0)); float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 2.0 - 1.0;
}`;

const MAIN = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 outColor;
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uCol[3];
uniform vec3 uTint[3];
uniform int uBase;
uniform int uCount;
uniform vec4 uFront[3];      // origin x, origin y (uv, y up), progress, churn
uniform ivec2 uPair[3];      // from, to
uniform float uReach[3];
uniform vec4 uShape;         // band, tail, lip, bow
uniform vec4 uWave;          // wave amp, detail amp, push, suck
uniform vec4 uObj;           // object box: x, y (bottom left, uv), w, h
uniform vec4 uXf;            // tilt (rad), lift (share of box height), squash, slots
uniform sampler2D uAtlas;
uniform sampler2D uWake;
uniform float uFlat;
uniform float uWakeAmt;
uniform float uDark;
${NOISE}
float aspect;

vec2 wakeAt(vec2 uv) { vec2 w = texture(uWake, uv).xy * 255.0; return (w - 128.0) / 127.0; }

vec3 scene(int k, vec2 q) {
  vec3 tint = uTint[k]; vec3 col = uCol[k];
  vec3 c = tint;
  /* the pool behind the object: a soft disc of the product colour whose edge drifts */
  vec2 oc = vec2((uObj.x + uObj.z * 0.5) * aspect, uObj.y + uObj.w * 0.5);
  vec2 dq = q - oc;
  float r = length(dq * vec2(1.0, 0.94));
  vec2 dir = dq / max(r, 1e-4);
  float rr = uObj.w * 0.56 + 0.016 * vnoise(dir * 1.7 + vec2(uTime * 0.04, float(k) * 3.1)) + 0.008 * vnoise(dir * 4.0 - vec2(uTime * 0.05));
  float pool = 1.0 - smoothstep(rr - 0.003, rr + 0.003, r);
  c = mix(c, mix(tint, col, 0.62), pool);
  /* contact shadow, smaller and lighter as the object lifts */
  vec2 sp = q - vec2(oc.x, uObj.y);
  float lift = max(uXf.y, 0.0);
  float sh = exp(-pow(sp.x / (uObj.z * aspect * 0.42), 2.0) - pow((sp.y + 0.004) / (0.016 + lift * 0.3), 2.0));
  c *= 1.0 - 0.32 * sh * (1.0 - min(1.0, lift * 18.0));
  /* the object, tilted about its base, lifted and squashed */
  vec2 lp = q - vec2(oc.x, uObj.y + uXf.y * uObj.w);
  float s = sin(uXf.x); float cs = cos(uXf.x);
  lp = vec2(cs * lp.x + s * lp.y, -s * lp.x + cs * lp.y);
  lp.x /= 1.0 + uXf.z; lp.y *= 1.0 + uXf.z;
  vec2 ouv = vec2(lp.x / (uObj.z * aspect) + 0.5, lp.y / uObj.w);
  /* sample outside any branch, so the mip level is right at the box edge, then mask */
  vec2 cuv = clamp(ouv, vec2(0.002), vec2(0.998));
  vec4 t = texture(uAtlas, vec2((float(k) + cuv.x) / uXf.w, cuv.y));
  float inside = step(0.0, ouv.x) * step(ouv.x, 1.0) * step(0.0, ouv.y) * step(ouv.y, 1.0);
  c = mix(c, t.rgb, t.a * inside);
  return c;
}

float edgeOf(vec2 origin, float p, float churn, float reach, vec2 q, float seed, out vec2 dir) {
  vec2 o = vec2(origin.x * aspect, origin.y);
  vec2 dv = q - o; float d = length(dv); dir = dv / max(d, 1e-4);
  float on = smoothstep(0.0, 0.08, p) * (1.0 - smoothstep(0.55, 1.0, p));
  float wave = 0.72 * vnoise(dir * 1.6 + vec2(uTime * 0.04 + seed, seed)) + 0.28 * vnoise(dir * 3.3 + vec2(seed * 2.0, -uTime * 0.03));
  float detail = vnoise(q * 6.0 + vec2(seed * 5.0, uTime * 0.05));
  vec2 toCentre = normalize(vec2(0.5 * aspect, 0.5) - o + vec2(1e-4));
  float bow = uShape.w * sin(clamp(p, 0.0, 1.0) * 3.14159) * max(0.0, dot(dir, toCentre));
  /* a small front is a round drop: the wander grows with the radius, so it never splays into points */
  float grown = smoothstep(0.0, 0.3, max(p, 0.0) * reach);
  float edge = p * reach + (wave * uWave.x + detail * uWave.y) * churn * on * grown + bow;
  return edge - d;
}

void main() {
  aspect = uRes.x / uRes.y;
  vec2 uv = vUv;
  vec2 wk = wakeAt(uv);
  vec2 q = vec2(uv.x * aspect, uv.y) + wk * uWakeAmt;
  float tA[3]; float tB[3]; vec2 dirs[3];
  vec2 push = vec2(0.0);
  for (int i = 0; i < 3; i++) {
    if (i >= uCount) break;
    vec4 f = uFront[i];
    vec2 dir;
    float t = edgeOf(f.xy, f.z, f.w, uReach[i], q, float(i) * 7.31 + 1.0, dir);
    tA[i] = t; dirs[i] = dir;
    vec2 dir2;
    /* the second layer: 0.07 of progress behind, its own noise, and still done when the first is */
    tB[i] = edgeOf(f.xy, (f.z - 0.07) / 0.93, f.w, uReach[i], q, float(i) * 7.31 + 4.2, dir2);
    float bowWave = smoothstep(-0.09, 0.0, t) * (1.0 - smoothstep(0.0, uShape.x, t));
    push += dir * uWave.z * bowWave * (1.0 - uFlat);
  }
  vec3 c = scene(uBase, q - push);
  vec3 L = normalize(vec3(-0.45, 0.62, 0.64));
  for (int i = 0; i < 3; i++) {
    if (i >= uCount) break;
    vec4 f = uFront[i];
    int to = uPair[i].y;
    if (uFlat > 0.5) { c = mix(c, scene(to, q), clamp(f.z, 0.0, 1.0)); continue; }
    float t = tA[i]; float tb = tB[i];
    vec2 o = vec2(f.x * aspect, f.y);
    float tailMix = smoothstep(uShape.x, uShape.x + uShape.y, tb);
    vec2 qn = o + (q - o) * (1.0 + uWave.w * (1.0 - tailMix));
    vec3 nw = scene(to, qn);
    vec3 lead = mix(uCol[to], vec3(uDark > 0.5 ? 0.0 : 1.0), 0.1);
    vec3 liquid = mix(uCol[to], nw, tailMix);
    float lipB = smoothstep(0.0, uShape.z, tb);
    liquid = mix(lead, liquid, lipB);
    /* light: a normal from the rise of the surface across the lip */
    float h = smoothstep(0.0, uShape.x * 0.9, t) + 0.6 * smoothstep(0.0, uShape.x * 0.9, tb);
    vec2 g = vec2(dFdx(h), dFdy(h)) * uRes.y;
    vec3 n = normalize(vec3(-g * 0.03, 1.0));
    float far = smoothstep(0.06, 0.2, length(q - o));
    float spec = pow(max(dot(n, L), 0.0), 24.0) * 0.35 * (1.0 - tailMix) * far;
    liquid += spec;
    float lip = smoothstep(0.0, uShape.z, t);
    float shade = 0.1 * smoothstep(-0.05, 0.0, t) * (1.0 - lip);
    c = mix(c * (1.0 - shade), liquid, lip);
  }
  /* the wake lights the surface a little, and a fixed grain keeps flat colour from looking digital */
  c *= 1.0 + 0.05 * (wk.x * 0.6 - wk.y * 0.8);
  c += (hash(floor(gl_FragCoord.xy)) - 0.5) * 0.018;
  outColor = vec4(c, 1.0);
}`;

const WAKE = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 outColor;
uniform sampler2D uPrev; uniform vec2 uTexel; uniform vec2 uPoint; uniform vec2 uForce; uniform float uRadius;
uniform float uAspect; uniform float uDiss;
vec2 dec(vec2 uv) { vec2 w = texture(uPrev, uv).xy * 255.0; return (w - 128.0) / 127.0; }
void main() {
  vec2 v = dec(vUv);
  vec2 back = vUv - v * uTexel * 2.5;
  vec2 va = dec(back);
  vec2 vb = (dec(back + vec2(uTexel.x, 0.0)) + dec(back - vec2(uTexel.x, 0.0)) + dec(back + vec2(0.0, uTexel.y)) + dec(back - vec2(0.0, uTexel.y))) * 0.25;
  vec2 nv = mix(va, vb, 0.25) * uDiss;
  vec2 dd = (vUv - uPoint) * vec2(uAspect, 1.0);
  nv += uForce * exp(-dot(dd, dd) / uRadius);
  nv = clamp(nv, -1.0, 1.0);
  outColor = vec4(floor(nv * 127.0 + 128.5) / 255.0, 0.0, 1.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Liquid shader: ${gl.getShaderInfoLog(s)}`);
  return s;
}
function program(gl, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.bindAttribLocation(p, 0, 'aPos');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Liquid program: ${gl.getProgramInfoLog(p)}`);
  const names = new Map();
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i += 1) {
    const info = gl.getActiveUniform(p, i);
    names.set(info.name.replace(/\[0\]$/, ''), gl.getUniformLocation(p, info.name));
  }
  return { p, u: (name) => names.get(name) };
}

function wakeTarget(gl, w, h) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  const zero = new Uint8Array(w * h * 4);
  for (let i = 0; i < zero.length; i += 4) { zero[i] = 128; zero[i + 1] = 128; zero[i + 3] = 255; }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, zero);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { tex, fb, w, h };
}

/* returns null when WebGL2 is not there; the caller then shows the still version */
export function createRenderer(canvas, { phone }) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const main = program(gl, MAIN);
  const wake = program(gl, WAKE);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const atlas = gl.createTexture();
  let slots = 3;
  let wakes = null;
  let energy = 0;
  let size = { w: 1, h: 1 };
  const wakeShare = phone ? 0.06 : 0.1;

  const draws = { count: 0 };
  const api = {
    draws,
    setAtlas(img, count) {
      slots = count;
      gl.bindTexture(gl.TEXTURE_2D, atlas);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    },
    resize(cssW, cssH) {
      const ratio = Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2);
      size = { w: Math.max(1, Math.round(cssW * ratio)), h: Math.max(1, Math.round(cssH * ratio)) };
      canvas.width = size.w; canvas.height = size.h;
      const ww = Math.max(8, Math.round(cssW * wakeShare)); const wh = Math.max(8, Math.round(cssH * wakeShare));
      if (wakes) wakes.forEach((t) => { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); });
      wakes = [wakeTarget(gl, ww, wh), wakeTarget(gl, ww, wh)];
      energy = 0;
    },
    /* point and force in uv (y up); force is the pointer move this frame in uv x 50 */
    stepWake(point, force, aspect) {
      const f = Math.hypot(force[0], force[1]);
      if (f > 0.001) energy = Math.max(energy, Math.min(1, f));
      if (energy < 0.004) return;
      energy *= 0.96;
      const [a, b] = wakes;
      gl.useProgram(wake.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb);
      gl.viewport(0, 0, b.w, b.h);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.tex);
      gl.uniform1i(wake.u('uPrev'), 0);
      gl.uniform2f(wake.u('uTexel'), 1 / a.w, 1 / a.h);
      gl.uniform2f(wake.u('uPoint'), point[0], point[1]);
      gl.uniform2f(wake.u('uForce'), force[0], force[1]);
      gl.uniform1f(wake.u('uRadius'), 0.045 * 0.045);
      gl.uniform1f(wake.u('uAspect'), aspect);
      gl.uniform1f(wake.u('uDiss'), 0.96);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      draws.count += 1;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      wakes = [b, a];
    },
    render(s) {
      gl.useProgram(main.p);
      gl.viewport(0, 0, size.w, size.h);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlas);
      gl.uniform1i(main.u('uAtlas'), 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, wakes[0].tex);
      gl.uniform1i(main.u('uWake'), 1);
      gl.uniform2f(main.u('uRes'), size.w, size.h);
      gl.uniform1f(main.u('uTime'), s.time);
      gl.uniform3fv(main.u('uCol'), s.cols);
      gl.uniform3fv(main.u('uTint'), s.tints);
      gl.uniform1i(main.u('uBase'), s.base);
      gl.uniform1i(main.u('uCount'), s.fronts.length);
      const fr = new Float32Array(12); const pr = new Int32Array(6); const re = new Float32Array(3);
      s.fronts.forEach((f, i) => { fr.set([f.ox, f.oy, f.p, f.churn], i * 4); pr.set([f.from, f.to], i * 2); re[i] = f.reach; });
      gl.uniform4fv(main.u('uFront'), fr);
      gl.uniform2iv(main.u('uPair'), pr);
      gl.uniform1fv(main.u('uReach'), re);
      gl.uniform4f(main.u('uShape'), s.band, s.tail, s.lip, s.bow);
      gl.uniform4f(main.u('uWave'), s.wave, s.detail, s.push, s.suck);
      gl.uniform4f(main.u('uObj'), ...s.obj);
      gl.uniform4f(main.u('uXf'), s.tilt, s.lift, s.squash, slots);
      gl.uniform1f(main.u('uFlat'), s.flat ? 1 : 0);
      gl.uniform1f(main.u('uWakeAmt'), s.wakeAmt);
      gl.uniform1f(main.u('uDark'), s.dark ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      draws.count += 1;
    },
    destroy() {
      if (wakes) wakes.forEach((t) => { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); });
      gl.deleteTexture(atlas); gl.deleteBuffer(buf); gl.deleteVertexArray(vao);
      gl.deleteProgram(main.p); gl.deleteProgram(wake.p);
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    },
  };
  return api;
}
