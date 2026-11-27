import type { DirectorTypography, PoseOverride, StillMotionDirector, StillMotionRig } from './types'

const LAYER_VERT = `#version 300 es
precision highp float;

in vec2 aPos;
in vec2 aUv;

uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
uniform vec2 uLayerSize;
uniform float uBaseScale;
uniform float uCompScale;
uniform vec4 uSoftChain;
uniform float uSoftPhase;

out vec2 vUv;

void main() {
  vUv = aUv;

  vec2 localPx = (aPos - vec2(0.5)) * uLayerSize * uBaseScale;
  localPx.y = -localPx.y;

  if (abs(uSoftChain.z) > 0.0001 || abs(uSoftChain.w) > 0.0001) {
    float w = smoothstep(uSoftChain.x, uSoftChain.y, aUv.y);
    float bend = w * w;
    localPx.x += uSoftChain.z * bend + sin(aUv.y * 8.0 - uSoftPhase) * (abs(uSoftChain.z) * 0.14 + 2.4) * bend;
    localPx.y += cos(aUv.y * 6.0 - uSoftPhase * 0.8) * 1.5 * bend;
    float a = uSoftChain.w * bend;
    float c = cos(a);
    float s = sin(a);
    localPx = vec2(localPx.x * c - localPx.y * s, localPx.x * s + localPx.y * c);
  }

  vec4 worldPos = uModel * vec4(localPx * uCompScale, 0.0, 1.0);
  gl_Position = uProj * uView * worldPos;
}
`

const LAYER_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
uniform sampler2D uTex;
uniform sampler2D uClipTex;
uniform int uUseClip;
uniform vec2 uUvShift;
uniform float uOpacity;
uniform vec3 uTint;

out vec4 fragColor;

void main() {
  vec2 suv = vUv + uUvShift;
  if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) discard;
  vec4 c = texture(uTex, suv);
  if (uUseClip == 1) {
    float m = texture(uClipTex, vUv).a;
    c *= smoothstep(0.05, 0.35, m);
  }
  c.rgb *= uTint;
  c *= uOpacity;
  if (c.a < 0.002) discard;
  fragColor = c;
}
`

const RIM_VERT = `#version 300 es
precision highp float;
in vec2 aPos;
in vec2 aUv;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

const RIM_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform vec2 uLightDir1;
uniform vec3 uRimColor1;
uniform vec2 uLightDir2;
uniform vec3 uRimColor2;
uniform float uIntensity;
uniform float uSweepPos;
uniform float uSweepGain;
out vec4 fragColor;
void main() {
  vec4 c = texture(uTex, vUv);
  if (c.a < 0.005) {
    fragColor = c;
    return;
  }
  float a1 = texture(uTex, clamp(vUv - uLightDir1 * uTexel * 5.5, 0.0, 1.0)).a;
  float a2 = texture(uTex, clamp(vUv - uLightDir2 * uTexel * 5.5, 0.0, 1.0)).a;
  float rim1 = clamp((c.a - a1) * 1.45, 0.0, 1.0) * c.a;
  float rim2 = clamp((c.a - a2) * 1.45, 0.0, 1.0) * c.a;
  vec3 lit = c.rgb + (uRimColor1 * rim1 + uRimColor2 * rim2) * uIntensity * (1.0 - c.rgb * 0.42);

  if (uSweepGain > 0.001) {
    float diag = (vUv.x * 0.72 + vUv.y * 0.68) - uSweepPos;
    float beam = exp(-(diag * diag) * 135.0) * uSweepGain * c.a;
    lit += vec3(0.45, 0.94, 1.0) * beam * (1.0 - c.rgb * 0.55);
  }
  fragColor = vec4(lit, c.a);
}
`

const BLUR_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uStep;
out vec4 fragColor;
void main() {
  if (length(uStep) < 0.00001) {
    fragColor = texture(uTex, vUv);
    return;
  }
  vec4 sum = texture(uTex, vUv) * 0.227027;
  sum += texture(uTex, clamp(vUv + uStep * 1.3846, 0.001, 0.999)) * 0.316216;
  sum += texture(uTex, clamp(vUv - uStep * 1.3846, 0.001, 0.999)) * 0.316216;
  sum += texture(uTex, clamp(vUv + uStep * 3.2308, 0.001, 0.999)) * 0.070270;
  sum += texture(uTex, clamp(vUv - uStep * 3.2308, 0.001, 0.999)) * 0.070270;
  fragColor = sum;
}
`

const COMP_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex0;
uniform sampler2D uTex1;
uniform sampler2D uTex2;
uniform sampler2D uTex3;
out vec4 fragColor;
vec4 over(vec4 fg, vec4 bg) {
  return fg + bg * (1.0 - fg.a);
}
void main() {
  vec4 c = texture(uTex0, vUv);
  c = over(texture(uTex1, vUv), c);
  c = over(texture(uTex2, vUv), c);
  c = over(texture(uTex3, vUv), c);
  fragColor = vec4(c.rgb, 1.0);
}
`

const GLASS_VERT = `#version 300 es
precision highp float;
in vec2 aPos;
in vec2 aNormal;
uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
out vec2 vNormal;
out vec2 vEdge;
void main() {
  vNormal = aNormal;
  vEdge = aPos;
  vec4 wp = uModel * vec4(aPos, 0.0, 1.0);
  gl_Position = uProj * uView * wp;
}
`

const GLASS_FRAG = `#version 300 es
precision highp float;
in vec2 vNormal;
in vec2 vEdge;
uniform sampler2D uBgComp;
uniform vec2 uResolution;
uniform vec3 uGlassTint;
uniform float uAlpha;
out vec4 fragColor;
void main() {
  vec2 screenUv = gl_FragCoord.xy / uResolution;
  vec2 refractOff = vNormal * 0.056;
  vec2 disp = vNormal * 0.016;
  float r = texture(uBgComp, clamp(screenUv + refractOff + disp, 0.002, 0.998)).r;
  float g = texture(uBgComp, clamp(screenUv + refractOff, 0.002, 0.998)).g;
  float b = texture(uBgComp, clamp(screenUv + refractOff - disp, 0.002, 0.998)).b;
  vec3 refracted = vec3(r, g, b) * uGlassTint * 1.36;
  float rim = smoothstep(0.66, 1.0, length(vEdge));
  vec3 col = mix(refracted, vec3(0.82, 0.97, 1.0), rim * 0.76);
  float a = uAlpha * (0.38 + 0.58 * rim);
  fragColor = vec4(col * a, a);
}
`

const ACCUM_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSrc;
uniform float uWeight;
out vec4 fragColor;
void main() {
  fragColor = texture(uSrc, vUv) * uWeight;
}
`

const POST_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform vec2 uTexel;
uniform float uTime;
uniform float uChromatic;
uniform float uBloom;
uniform float uVignette;
uniform float uFlash;
uniform float uBarrel;
uniform float uRadialBlur;
uniform float uImpact;
uniform float uLightSweep;
uniform vec3 uGlowTint;
out vec4 fragColor;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 barrelUv(vec2 uv, float k) {
  vec2 c = uv - 0.5;
  float r2 = dot(c, c);
  float zoom = 1.0 / (1.0 + max(0.0, -k) * 0.38);
  return 0.5 + c * (1.0 + k * r2) * zoom;
}

vec3 sampleRadial(vec2 uv, float strength, float chro) {
  vec2 dir = uv - 0.5;
  float d = length(dir);
  vec2 ca = dir * chro * (0.45 + 1.5 * d);
  if (strength <= 0.0005) {
    return vec3(
      texture(uScene, clamp(uv + ca, 0.001, 0.999)).r,
      texture(uScene, clamp(uv, 0.001, 0.999)).g,
      texture(uScene, clamp(uv - ca, 0.001, 0.999)).b
    );
  }
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float fi = float(i) / 7.0;
    vec2 suv = clamp(uv - dir * (fi * strength * 0.13), 0.001, 0.999);
    float w = 1.0 - fi * 0.45;
    acc.r += texture(uScene, clamp(suv + ca, 0.001, 0.999)).r * w;
    acc.g += texture(uScene, suv).g * w;
    acc.b += texture(uScene, clamp(suv - ca, 0.001, 0.999)).b * w;
  }
  return acc / 6.2;
}

void main() {
  vec2 buv = clamp(barrelUv(vUv, uBarrel), 0.001, 0.999);
  vec3 base = sampleRadial(buv, uRadialBlur, uChromatic);

  vec2 r1 = uTexel * 5.5;
  vec2 r2 = uTexel * 13.0;
  vec3 s = (
    texture(uScene, clamp(buv + vec2(r1.x, 0.0), 0.0, 1.0)).rgb +
    texture(uScene, clamp(buv - vec2(r1.x, 0.0), 0.0, 1.0)).rgb +
    texture(uScene, clamp(buv + vec2(0.0, r1.y), 0.0, 1.0)).rgb +
    texture(uScene, clamp(buv - vec2(0.0, r1.y), 0.0, 1.0)).rgb +
    texture(uScene, clamp(buv + vec2(r2.x, r2.y), 0.0, 1.0)).rgb +
    texture(uScene, clamp(buv + vec2(-r2.x, r2.y), 0.0, 1.0)).rgb +
    texture(uScene, clamp(buv + vec2(r2.x, -r2.y), 0.0, 1.0)).rgb +
    texture(uScene, clamp(buv + vec2(-r2.x, -r2.y), 0.0, 1.0)).rgb
  ) * 0.125;
  float luma = dot(s, vec3(0.299, 0.587, 0.114));
  float mask = smoothstep(0.72, 0.97, luma);
  vec3 col = base + s * mask * uBloom * uGlowTint * (1.0 - base * 0.82);

  if (uLightSweep > 0.001) {
    float dp = (buv.x * 0.72 + buv.y * 0.68) - fract(uTime * 0.85);
    float beam = exp(-(dp * dp) * 90.0) * uLightSweep;
    col += vec3(0.32, 0.88, 1.0) * beam * (1.0 - col * 0.6);
  }

  if (uImpact > 0.001) {
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    float hi = smoothstep(0.26, 0.62, lum);
    vec3 bw = mix(vec3(0.03, 0.04, 0.09), vec3(0.95, 0.98, 1.0), hi);
    float edgeAccent = clamp(abs(lum - 0.42) * 3.0, 0.0, 1.0);
    bw = mix(vec3(1.0, 0.14, 0.42), bw, edgeAccent);
    bw = mix(bw, 1.0 - bw * 0.88, 0.25);
    col = mix(col, bw, clamp(uImpact, 0.0, 0.82));
  }

  col = mix(col, vec3(0.90, 0.98, 1.0), clamp(uFlash, 0.0, 0.45));
  float dist = length(vUv - vec2(0.5));
  col *= 1.0 - smoothstep(0.36, 0.96, dist) * uVignette;
  float grain = (hash12(vUv * 1200.0 + fract(uTime * 17.3) * 97.0) - 0.5) * 0.014;
  fragColor = vec4(clamp(col + grain, 0.0, 1.0), 1.0);
}
`

interface TexObj {
  tex: WebGLTexture
  w: number
  h: number
}

interface RenderTarget {
  fbo: WebGLFramebuffer
  tex: WebGLTexture
  w: number
  h: number
}

interface RigParams {
  beat: number
  kick: number
  breathY: number
  bodyRot: number
  headRot: number
  headAngleX: number
  staffRot: number
  armSwing: number
  blink: number
  gazeX: number
  gazeY: number
  useOverdriveExpr: boolean
}

export interface StillMotionEngineHandle {
  renderAt: (t: number, poseOverride?: PoseOverride) => void
  updateDirector: (nextDirector: StillMotionDirector) => void
  destroy: () => void
}

function mat4Identity(): Float32Array {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
}

function mat4Mul(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16)
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r]
        = a[0 * 4 + r] * b[c * 4 + 0]
          + a[1 * 4 + r] * b[c * 4 + 1]
          + a[2 * 4 + r] * b[c * 4 + 2]
          + a[3 * 4 + r] * b[c * 4 + 3]
    }
  }
  return out
}

function mat4Perspective(fovRad: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1.0 / Math.tan(fovRad / 2)
  const nf = 1.0 / (near - far)
  return new Float32Array([
    f / aspect,
    0,
    0,
    0,
    0,
    f,
    0,
    0,
    0,
    0,
    (far + near) * nf,
    -1,
    0,
    0,
    2 * far * near * nf,
    0,
  ])
}

function mat4Translate(x: number, y: number, z: number): Float32Array {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1])
}

function mat4RotateX(rad: number): Float32Array {
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1])
}

function mat4RotateY(rad: number): Float32Array {
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1])
}

function mat4RotateZ(rad: number): Float32Array {
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
}

function mat4Scale(sx: number, sy: number, sz = 1): Float32Array {
  return new Float32Array([sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, 0, 0, 0, 1])
}

function mat4LookAt(eye: [number, number, number], target: [number, number, number], up: [number, number, number]): Float32Array {
  let zx = eye[0] - target[0]
  let zy = eye[1] - target[1]
  let zz = eye[2] - target[2]
  let len = Math.hypot(zx, zy, zz) || 1
  zx /= len
  zy /= len
  zz /= len

  let xx = up[1] * zz - up[2] * zy
  let xy = up[2] * zx - up[0] * zz
  let xz = up[0] * zy - up[1] * zx
  len = Math.hypot(xx, xy, xz) || 1
  xx /= len
  xy /= len
  xz /= len

  const yx = zy * xz - zz * xy
  const yy = zz * xx - zx * xz
  const yz = zx * xy - zy * xx

  return new Float32Array([
    xx,
    yx,
    zx,
    0,
    xy,
    yy,
    zy,
    0,
    xz,
    yz,
    zz,
    0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ])
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function easeInOutExpo(x: number): number {
  if (x <= 0)
    return 0
  if (x >= 1)
    return 1
  return x < 0.5 ? (2 ** (20 * x - 10)) / 2 : (2 - (2 ** (-20 * x + 10))) / 2
}

function easeInOutSine(x: number): number {
  return -(Math.cos(Math.PI * clamp01(x)) - 1) / 2
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

function snapOvershoot(p: number, over = 0.09): number {
  const x = clamp01(p)
  if (x >= 1)
    return 1
  const slam = 1.0 - ((1.0 - x) ** 4.2)
  const bump = Math.sin(x * Math.PI * 1.45) * Math.exp(-x * 4.0) * over
  return slam + bump
}

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader)
    throw new Error('Failed to create shader')
  gl.shaderSource(shader, src)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
    throw new Error(gl.getShaderInfoLog(shader) || 'Shader error')
  return shader
}

function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const prog = gl.createProgram()
  if (!prog)
    throw new Error('Failed to create program')
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc)
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(prog) || 'Link error')
  return prog
}

function buildGridMesh(gl: WebGL2RenderingContext, cols: number, rows: number) {
  const verts: number[] = []
  const indices: number[] = []
  for (let y = 0; y <= rows; y++) {
    const v = y / rows
    for (let x = 0; x <= cols; x++) {
      const u = x / cols
      verts.push(u, v, u, v)
    }
  }
  const stride = cols + 1
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i0 = y * stride + x
      const i1 = i0 + 1
      const i2 = i0 + stride
      const i3 = i2 + 1
      indices.push(i0, i2, i1, i1, i2, i3)
    }
  }
  const vao = gl.createVertexArray()
  const vbo = gl.createBuffer()
  const ebo = gl.createBuffer()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0)
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8)
  gl.bindVertexArray(null)
  return { vao, vbo, ebo, count: indices.length }
}

function createRT(gl: WebGL2RenderingContext, w: number, h: number): RenderTarget {
  const fbo = gl.createFramebuffer()
  const tex = gl.createTexture()
  if (!fbo || !tex)
    throw new Error('Failed to create framebuffer target')
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  return { fbo, tex, w, h }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`Failed to load ${url}`))
    img.src = url
  })
}

function uploadTex(gl: WebGL2RenderingContext, src: TexImageSource): WebGLTexture {
  const tex = gl.createTexture()
  if (!tex)
    throw new Error('Failed to create texture')
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.generateMipmap(gl.TEXTURE_2D)
  return tex
}

function makeTypoBackTexture(gl: WebGL2RenderingContext, typo: DirectorTypography, isDreamy: boolean): TexObj {
  const c = document.createElement('canvas')
  c.width = 1600
  c.height = 1600
  const ctx = c.getContext('2d')!
  ctx.save()
  ctx.translate(800, 650)
  ctx.rotate(-0.07)

  ctx.strokeStyle = isDreamy ? 'rgba(37, 120, 184, 0.34)' : 'rgba(72, 219, 251, 0.42)'
  ctx.lineWidth = 4
  ctx.strokeRect(-690, -210, 1380, 410)

  ctx.font = '800 42px "Helvetica Neue", Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = isDreamy ? 'rgba(23, 43, 67, 0.84)' : 'rgba(248, 250, 252, 0.94)'
  ctx.fillText('MOZUYA // DIRECTOR ENGINE', 0, -142)

  ctx.font = '900 205px "Helvetica Neue", Arial, sans-serif'
  ctx.textBaseline = 'middle'
  if (!isDreamy) {
    ctx.fillStyle = 'rgba(255, 42, 95, 0.88)'
    ctx.fillText(typo.backTitle || 'OVERDRIVE', 14, 12)
  }
  ctx.shadowColor = isDreamy ? 'rgba(37, 120, 184, 0.45)' : 'rgba(56, 224, 255, 0.95)'
  ctx.shadowBlur = 30
  ctx.fillStyle = isDreamy ? '#2578B8' : '#5EEBFF'
  ctx.fillText(typo.backTitle || 'OVERDRIVE', 0, 0)

  ctx.shadowBlur = 0
  ctx.fillStyle = isDreamy ? '#2578B8' : '#FF2A5F'
  ctx.fillRect(-390, 120, 780, 52)
  ctx.font = '900 28px "PingFang SC", "Helvetica Neue", Arial, sans-serif'
  ctx.fillStyle = '#FFFFFF'
  ctx.fillText(typo.backSubtitle || '', 0, 146)
  ctx.restore()
  return { tex: uploadTex(gl, c), w: 1600, h: 1600 }
}

function makeTypoFrontTexture(gl: WebGL2RenderingContext, typo: DirectorTypography, isDreamy: boolean): TexObj {
  const c = document.createElement('canvas')
  c.width = 1400
  c.height = 700
  const ctx = c.getContext('2d')!
  ctx.save()
  ctx.translate(700, 350)

  ctx.fillStyle = isDreamy ? 'rgba(241, 248, 255, 0.82)' : 'rgba(6, 15, 29, 0.72)'
  ctx.fillRect(-620, -56, 1240, 112)
  ctx.strokeStyle = isDreamy ? 'rgba(37, 120, 184, 0.72)' : 'rgba(94, 235, 255, 0.90)'
  ctx.lineWidth = 4
  ctx.strokeRect(-620, -56, 1240, 112)

  ctx.font = '900 44px "Helvetica Neue", Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = isDreamy ? '#1E4E79' : '#5EEBFF'
  ctx.fillText(typo.frontTitle || '', 0, 2)

  ctx.font = '800 104px "Helvetica Neue", Arial, sans-serif'
  ctx.strokeStyle = isDreamy ? 'rgba(37, 120, 184, 0.45)' : 'rgba(255, 255, 255, 0.58)'
  ctx.lineWidth = 3
  ctx.strokeText(typo.backTitle || 'XIAOYUN', 0, -148)

  ctx.fillStyle = isDreamy ? '#2578B8' : '#FF2A5F'
  ctx.fillRect(-260, 82, 520, 36)
  ctx.font = '900 22px "Helvetica Neue", Arial, sans-serif'
  ctx.fillStyle = '#FFFFFF'
  ctx.fillText(typo.frontBadge || '', 0, 100)
  ctx.restore()
  return { tex: uploadTex(gl, c), w: 1400, h: 700 }
}

function makeSparkTexture(gl: WebGL2RenderingContext): TexObj {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62)
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)')
  g.addColorStop(0.25, 'rgba(180, 245, 255, 0.90)')
  g.addColorStop(0.60, 'rgba(94, 235, 255, 0.30)')
  g.addColorStop(1.0, 'rgba(94, 235, 255, 0.0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return { tex: uploadTex(gl, c), w: 128, h: 128 }
}

function makeWipeBarTexture(gl: WebGL2RenderingContext): TexObj {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 1600
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 512, 0)
  g.addColorStop(0.0, 'rgba(4, 10, 24, 0.0)')
  g.addColorStop(0.18, 'rgba(6, 16, 36, 0.94)')
  g.addColorStop(0.5, 'rgba(9, 26, 52, 0.96)')
  g.addColorStop(0.82, 'rgba(6, 16, 36, 0.94)')
  g.addColorStop(1.0, 'rgba(4, 10, 24, 0.0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 1600)
  ctx.fillStyle = 'rgba(94, 235, 255, 0.92)'
  ctx.fillRect(242, 0, 28, 1600)
  return { tex: uploadTex(gl, c), w: 512, h: 1600 }
}

/** Build the WebGL2 true-3D still-motion renderer shared by workbench preview and HyperFrames export. */
export async function createStillMotionEngine(
  canvas: HTMLCanvasElement,
  rig: StillMotionRig,
  initialDirector: StillMotionDirector,
  assetBaseUrl = '',
): Promise<StillMotionEngineHandle> {
  const prefix = assetBaseUrl.endsWith('/') ? assetBaseUrl.slice(0, -1) : assetBaseUrl
  const joinUrl = (rel: string) => encodeURI(prefix ? `${prefix}/${rel}` : rel)

  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    preserveDrawingBuffer: true,
    premultipliedAlpha: true,
    powerPreference: 'high-performance',
  })
  if (!gl)
    throw new Error('当前环境不支持 WebGL2')

  let director: StillMotionDirector = structuredClone(initialDirector)
  const W = canvas.width
  const H = canvas.height
  const aspect = W / H
  const BASE_FOV = 36
  const D0 = (H / 2) / Math.tan((BASE_FOV * Math.PI) / 360)

  const layerProg = createProgram(gl, LAYER_VERT, LAYER_FRAG)
  const rimProg = createProgram(gl, RIM_VERT, RIM_FRAG)
  const blurProg = createProgram(gl, RIM_VERT, BLUR_FRAG)
  const compProg = createProgram(gl, RIM_VERT, COMP_FRAG)
  const glassProg = createProgram(gl, GLASS_VERT, GLASS_FRAG)
  const accumProg = createProgram(gl, RIM_VERT, ACCUM_FRAG)
  const postProg = createProgram(gl, RIM_VERT, POST_FRAG)

  const texMap: Record<string, TexObj> = {}
  const toLoad: Array<[string, string]> = [
    ['bg_far', rig.scene.bg_far],
    ...(rig.scene.bg_mid ? [['bg_mid', rig.scene.bg_mid] as [string, string]] : []),
    ...(rig.scene.fg_shards ? [['fg_shards', rig.scene.fg_shards] as [string, string]] : []),
    ...rig.layers.map(l => [l.id, l.file] as [string, string]),
  ]

  await Promise.all(toLoad.map(async ([k, rel]) => {
    const img = await loadImage(joinUrl(rel))
    texMap[k] = { tex: uploadTex(gl, img), w: img.naturalWidth, h: img.naturalHeight }
  }))

  let typoBackTex = makeTypoBackTexture(gl, director.typography, rig.theme === 'dreamy')
  let typoFrontTex = makeTypoFrontTexture(gl, director.typography, rig.theme === 'dreamy')
  const sparkTex = makeSparkTexture(gl)
  const wipeTex = makeWipeBarTexture(gl)

  const sparks = Array.from({ length: 60 }, (_, i) => {
    const seed = Math.sin(i * 91.37 + 1.7) * 43758.5453
    const f1 = seed - Math.floor(seed)
    const seed2 = Math.sin(i * 47.19 + 3.1) * 29183.1337
    const f2 = seed2 - Math.floor(seed2)
    const isCyan = i % 3 !== 0
    const isCrimson = i % 5 === 0
    return {
      x0: (f1 - 0.5) * 1450,
      y0: (f2 - 0.5) * 1950,
      z0: i < 26 ? mix(-1100, -450, i / 26) : mix(120, 460, (i - 26) / 34),
      size: i < 26 ? mix(26, 54, f1) : mix(44, 120, f2),
      vx: (f2 - 0.5) * 70,
      vy: mix(55, 165, f1),
      tint: (isCrimson ? [1.0, 0.25, 0.55] : isCyan ? [0.42, 0.94, 1.0] : [1.0, 0.98, 0.92]) as [number, number, number],
      phase: f1 * Math.PI * 2,
    }
  })

  const quadMesh = buildGridMesh(gl, 1, 1)
  const softMesh = buildGridMesh(gl, 24, 32)

  const fsVao = gl.createVertexArray()
  const fsBuf = gl.createBuffer()
  gl.bindVertexArray(fsVao)
  gl.bindBuffer(gl.ARRAY_BUFFER, fsBuf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 0, 1, -1, 1, 0, -1, 1, 0, 1, 1, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0)
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8)
  gl.bindVertexArray(null)

  const prismVao = gl.createVertexArray()
  const prismBuf = gl.createBuffer()
  gl.bindVertexArray(prismVao)
  gl.bindBuffer(gl.ARRAY_BUFFER, prismBuf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    0,
    0,
    0.1,
    0.1,
    -0.65,
    0,
    -0.8,
    0.1,
    0,
    1.0,
    0.0,
    0.85,
    0,
    0,
    0.1,
    0.1,
    0,
    1.0,
    0.0,
    0.85,
    0.65,
    0,
    0.8,
    0.1,
    0,
    0,
    0.1,
    -0.1,
    0.65,
    0,
    0.8,
    -0.1,
    0,
    -1.0,
    0.0,
    -0.85,
    0,
    0,
    0.1,
    -0.1,
    0,
    -1.0,
    0.0,
    -0.85,
    -0.65,
    0,
    -0.8,
    -0.1,
  ]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0)
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8)
  gl.bindVertexArray(null)

  const bands = [0, 1, 2, 3, 4].map(() => createRT(gl, W, H))
  const charRawRT = createRT(gl, W, H)
  const blurTmpRT = createRT(gl, W, H)
  const compRT = createRT(gl, W, H)
  const frameRT = createRT(gl, W, H)
  const accumRT = createRT(gl, W, H)

  const uL = (p: WebGLProgram, n: string) => gl.getUniformLocation(p, n)

  function evalRigParams(t: number, poseOverride?: PoseOverride): RigParams {
    const b = director.beats
    const beat = 60 / b.bpm
    const inQuiet = t < b.drop1
    const kick = inQuiet ? 0 : (Math.max(0, 1 - ((t % beat) / 0.15)) ** 2.3)
    const moveScale = t < b.shot1End ? 0.30 : inQuiet ? 0.65 : 1.0

    const breathY = 1.0 + Math.sin(t * 2.2) * 0.010
    const bodyRot = Math.sin(t * 1.65) * 0.018 * moveScale + kick * 0.006
    let headRot = Math.sin(t * 1.65 - 0.42) * 0.048 * moveScale + kick * 0.014

    let headAngleX = Math.sin(t * 0.95) * 0.20
    let staffRot = Math.sin(t * 1.65 - 0.30) * 0.036 * moveScale - kick * 0.020
    let armSwing = Math.sin(t * 1.65 - 0.25) * 0.038 * moveScale

    if (t >= b.shot1End && t < b.drop1) {
      const p = clamp01((t - b.shot1End) / (b.drop1 - b.shot1End))
      staffRot = mix(-0.085, 0.045, snapOvershoot(p, 0.10))
      headAngleX = mix(-0.35, 0.15, easeInOutSine(p))
    }
    else if (t >= b.orbitStart && t < b.drop2) {
      const p = (t - b.orbitStart) / (b.drop2 - b.orbitStart)
      headAngleX = Math.sin(p * Math.PI * 2) * 0.88
      staffRot = -Math.sin(p * Math.PI * 2) * 0.075
    }

    if (poseOverride?.enabled) {
      headRot += (poseOverride.headDeg * Math.PI) / 180
      const propRad = (poseOverride.propDeg * Math.PI) / 180
      staffRot += propRad
      armSwing += propRad
    }

    let blink = 0
    for (const bt of [1.15, 2.75, 5.15, 8.35]) {
      const dt = t - bt
      if (dt >= 0 && dt < 0.22)
        blink = Math.max(blink, dt < 0.07 ? dt / 0.07 : dt < 0.11 ? 1 : 1 - (dt - 0.11) / 0.11)
    }

    const useOverdriveExpr = poseOverride?.enabled && poseOverride.expression !== 'auto'
      ? poseOverride.expression === 'overdrive'
      : t >= b.drop1

    return {
      beat,
      kick,
      breathY,
      bodyRot,
      headRot,
      headAngleX,
      staffRot,
      armSwing,
      blink: clamp01(blink),
      gazeX: Math.sin(t * 1.1) * 0.0045,
      gazeY: Math.cos(t * 1.3) * 0.0022,
      useOverdriveExpr,
    }
  }

  function simulateSoftChains(targetT: number) {
    const dt = 1 / 60
    const steps = Math.max(0, Math.round(targetT / dt))
    const states: Record<string, { x: number, vx: number, rot: number, vrot: number }> = {}
    for (const l of rig.layers) {
      if (l.softChain)
        states[l.id] = { x: 0, vx: 0, rot: 0, vrot: 0 }
    }
    let prevHeadRot = 0
    let prevBodyRot = 0
    for (let s = 0; s <= steps; s++) {
      const ts = s * dt
      const rigs = evalRigParams(ts)
      const headVel = (rigs.headRot - prevHeadRot) / dt
      const bodyVel = (rigs.bodyRot - prevBodyRot) / dt
      prevHeadRot = rigs.headRot
      prevBodyRot = rigs.bodyRot

      for (const l of rig.layers) {
        if (!l.softChain)
          continue
        const st = states[l.id]
        const sc = l.softChain
        const drvVel = l.parent === 'head' || l.parent === 'ahoge' ? headVel : bodyVel
        const windForce = Math.sin(ts * sc.freq + sc.phase) * sc.windAmp + Math.cos(ts * sc.freq * 0.63 + sc.phase) * sc.windAmp * 0.45
        const targetX = -drvVel * sc.lagGain + windForce
        const targetRot = -drvVel * sc.rotGain + windForce * 0.0024
        const ax = (targetX - st.x) * sc.stiff - st.vx * sc.damp
        const arot = (targetRot - st.rot) * sc.stiff - st.vrot * sc.damp
        st.vx += ax * dt
        st.x += st.vx * dt
        st.vrot += arot * dt
        st.rot += st.vrot * dt
      }
    }
    return states
  }

  function evalDirector(t: number, params: RigParams) {
    const faceWorldY = (0.5 - rig.faceFocusY) * H
    const b = director.beats
    const opt = director.optics
    const { kick } = params
    const isDreamy = director.preset === 'dreamy-atelier'
    const isKinetic = director.preset === 'kinetic-cut'

    let camX = 0
    let camY = faceWorldY * 0.45
    let camZ = D0
    let fov = BASE_FOV
    let yaw = 0
    let roll = 0
    let focusZ = 0
    let aperture = opt.aperture

    let barrel = 0
    let radialBlur = 0
    let impact = 0
    let flash = 0
    let chromatic = opt.chromatic
    let lightSweep = 0

    let typoBackAlpha = director.typography.showBack ? 0.85 : 0
    let typoBackY = 55
    let typoBackScale = 0.78
    let typoFrontAlpha = 0
    let typoFrontX = 0
    let typoFrontY = -280
    let typoFrontScale = 0.66
    let wipeProgress = -1

    const handX = Math.sin(t * 1.45) * 6.0 + Math.sin(t * 5.2) * 1.6
    const handY = Math.cos(t * 1.15) * 5.0 + Math.cos(t * 4.5) * 1.4
    const handRoll = Math.sin(t * 0.95) * 0.006

    if (isDreamy) {
      // Gentle handheld breathing atelier choreography with shallow CoC rack focus
      const p = clamp01(t / b.duration)
      const pushP = clamp01((t - (b.drop1 - 0.9)) / 1.2)
      camX = mix(-45, 0, easeInOutSine(pushP)) + Math.sin(t * 0.75) * 38
      camY = faceWorldY * mix(0.32, 0.72, easeInOutSine(pushP))
      camZ = mix(D0 + 40, D0 - 260, easeInOutSine(pushP)) - Math.sin(t * 1.2) * 28
      fov = mix(BASE_FOV, 42, easeInOutSine(clamp01((t - b.drop2) / 1.4)))
      yaw = Math.sin(p * Math.PI * 2) * 0.055
      roll = Math.sin(t * 0.65) * 0.015
      focusZ = mix(-380, 0, smoothstep(b.shot1End * 0.7, b.drop1, t))
      typoBackAlpha = director.typography.showBack ? 0.76 : 0
      typoFrontAlpha = director.typography.showFront ? 0.55 * smoothstep(b.drop1, b.orbitStart, t) : 0
      lightSweep = opt.lightSweepGain * 0.5
    }
    else if (t < b.shot1End) {
      const p = clamp01(t / b.shot1End)
      const snap = snapOvershoot(p * 3.8, 0.05)
      camX = mix(-28, 12, p)
      camY = faceWorldY * mix(0.88, 0.96, snap)
      camZ = mix(D0 - 650, D0 - (isKinetic ? 580 : 820), easeInOutSine(p))
      fov = 34
      yaw = mix(-0.025, 0.015, p)
      roll = mix(-0.03, -0.01, p)
      focusZ = 0
      aperture = Math.min(20, opt.aperture * 1.18)
      typoBackAlpha = director.typography.showBack ? 0.35 : 0
      typoFrontAlpha = director.typography.showFront ? 0.78 : 0
      typoFrontX = mix(-240, 210, p)
      typoFrontY = faceWorldY - 120
      typoFrontScale = 0.58
      if (t > b.shot1End - 0.07) {
        const wp = (t - (b.shot1End - 0.07)) / 0.13
        wipeProgress = wp
        radialBlur = Math.sin(clamp01(wp) * Math.PI) * 0.48 * opt.radialBlurGain
      }
    }
    else if (t < b.shot2End) {
      const p = (t - b.shot1End) / (b.shot2End - b.shot1End)
      const sp = snapOvershoot(p * 3.2, 0.10)
      camX = mix(-210, -78, sp)
      camY = mix(-140, faceWorldY * 0.22, sp)
      camZ = mix(D0 - 260, D0 - 150, easeInOutSine(p))
      fov = 37
      yaw = mix(-0.05, 0.02, p)
      roll = mix(-0.22, -0.185, p)
      focusZ = mix(24, 0, smoothstep(0.05, 0.48, p))
      typoBackAlpha = director.typography.showBack ? 0.82 : 0
      typoBackY = -40
      typoFrontAlpha = director.typography.showFront ? smoothstep(0.15, 0.40, p) * 0.85 : 0
      typoFrontX = mix(180, -40, sp)
      typoFrontY = -420
      radialBlur = (p < 0.14 ? (1.0 - p / 0.14) * 0.55 : 0.0) * opt.radialBlurGain
      chromatic += radialBlur * 0.004
      if (t < b.shot1End + 0.06)
        wipeProgress = (t - (b.shot1End - 0.07)) / 0.13
    }
    else if (t < b.drop1) {
      const p = clamp01((t - b.shot2End) / (b.drop1 - b.shot2End))
      const ep = easeInOutExpo(p)
      camX = mix(-78, 0, ep)
      camY = mix(faceWorldY * 0.22, faceWorldY * 0.65, ep)
      camZ = mix(D0 - 150, D0 + 190, ep)
      fov = mix(37, 43, ep)
      roll = mix(-0.185, 0.045, ep)
      barrel = mix(0, -0.24, p ** 1.5) * opt.barrelGain
      radialBlur = mix(0.05, 0.68, p ** 2.0) * opt.radialBlurGain
      chromatic = mix(opt.chromatic, opt.chromatic * 4.5, p)
      typoBackAlpha = director.typography.showBack ? 0.90 : 0
      typoFrontAlpha = director.typography.showFront ? 0.45 * (1.0 - p) : 0
      if (opt.impactEnabled && t >= b.drop1 - 0.069)
        impact = Math.sin(clamp01((t - (b.drop1 - 0.069)) / 0.069) * Math.PI) * 0.92
    }
    else if (t < b.orbitStart) {
      const dt = t - b.drop1
      const p = dt / (b.orbitStart - b.drop1)
      const slam = snapOvershoot(dt / 0.22, 0.11)
      camX = mix(115, 0, slam) + Math.sin(p * Math.PI) * 32
      camY = faceWorldY * mix(0.92, 0.72, slam)
      camZ = mix(D0 - 520, D0 - 340, slam) - kick * 34
      fov = 38
      yaw = mix(0.065, -0.025, slam)
      roll = mix(0.055, -0.018, slam)
      aperture = Math.min(20, opt.aperture * 1.06)
      const decay = Math.exp(-dt * 7.2)
      flash = dt < 0.08 ? (1.0 - dt / 0.08) * 0.36 : 0
      radialBlur = (decay * 0.75 + kick * 0.24) * opt.radialBlurGain
      barrel = (-decay * 0.22 - kick * 0.09) * opt.barrelGain
      chromatic += decay * 0.0065 + kick * 0.0022
      lightSweep = (dt < 0.95 ? 1.0 : 0.38) * opt.lightSweepGain
      typoBackAlpha = director.typography.showBack ? 0.96 : 0
      typoBackScale = mix(0.94, 0.80, slam)
      typoFrontAlpha = director.typography.showFront ? 0.94 : 0
      typoFrontX = mix(-280, 0, snapOvershoot(dt / 0.32, 0.12))
      typoFrontY = -360
      if (t > b.orbitStart - 0.07) {
        const wp = (t - (b.orbitStart - 0.07)) / 0.14
        wipeProgress = wp
        radialBlur = Math.max(radialBlur, Math.sin(clamp01(wp) * Math.PI) * 0.50 * opt.radialBlurGain)
      }
    }
    else if (t < b.drop2) {
      const dt = t - b.orbitStart
      const p = dt / (b.drop2 - b.orbitStart)
      const sweep = Math.sin(p * Math.PI * 2)
      camX = sweep * 175
      camY = faceWorldY * mix(0.72, 0.52, easeInOutSine(p))
      camZ = mix(D0 - 330, D0 - 140, easeInOutSine(p)) - kick * 24
      fov = 37
      yaw = sweep * 0.119
      roll = sweep * 0.052
      chromatic += Math.abs(sweep) * 0.0025 + kick * 0.0015
      lightSweep = 0.44 * opt.lightSweepGain
      typoBackAlpha = director.typography.showBack ? 0.94 : 0
      typoBackY = 75
      typoFrontAlpha = director.typography.showFront ? 0.85 : 0
      typoFrontX = -sweep * 140
      typoFrontY = -430
      if (t < b.orbitStart + 0.07)
        wipeProgress = (t - (b.orbitStart - 0.07)) / 0.14
      if (opt.impactEnabled && t >= b.drop2 - 0.06) {
        impact = Math.sin(clamp01((t - (b.drop2 - 0.06)) / 0.06) * Math.PI) * 0.90
        radialBlur = 0.45 * opt.radialBlurGain
      }
    }
    else if (t < b.heroSettle) {
      const dt = t - b.drop2
      const p = clamp01(dt / Math.max(0.2, (b.heroSettle - b.drop2) * 0.65))
      const ep = easeInOutExpo(p)
      fov = mix(34, 56, ep) + kick * 1.8
      const D_new = (H / 2) / Math.tan((fov * Math.PI) / 360)
      camZ = D_new - 110 - kick * 32
      camX = mix(38, 0, ep)
      camY = faceWorldY * mix(0.62, 0.48, ep)
      yaw = mix(0.08, 0.0, ep)
      roll = mix(0.04, -0.012, ep) + Math.sin(t * 8.0) * kick * 0.015
      const decay = Math.exp(-dt * 6.5)
      flash = dt < 0.07 ? (1.0 - dt / 0.07) * 0.38 : 0
      radialBlur = (decay * 0.72 + kick * 0.28) * opt.radialBlurGain
      barrel = (-decay * 0.26 - kick * 0.11) * opt.barrelGain
      chromatic += decay * 0.006 + kick * 0.0022
      lightSweep = 0.62 * opt.lightSweepGain
      typoBackAlpha = director.typography.showBack ? 0.92 : 0
      typoBackScale = 0.84
      typoFrontAlpha = director.typography.showFront ? 0.90 : 0
      typoFrontX = mix(220, 0, snapOvershoot(dt / 0.28, 0.1))
      typoFrontY = -440
    }
    else {
      const dt = t - b.heroSettle
      const p = clamp01(dt / Math.max(0.2, b.duration - b.heroSettle))
      const sp = snapOvershoot(p * 1.4, 0.06)
      fov = mix(56, 40, sp)
      const D_new = (H / 2) / Math.tan((fov * Math.PI) / 360)
      camZ = D_new - 35
      camX = 0
      camY = faceWorldY * mix(0.48, 0.42, sp)
      roll = mix(-0.025, 0.0, sp)
      lightSweep = 0.26 * opt.lightSweepGain * (1.0 - p)
      typoBackAlpha = director.typography.showBack ? 0.90 : 0
      typoFrontAlpha = director.typography.showFront ? mix(0.88, 0.76, p) : 0
      typoFrontY = -450
    }

    return {
      eye: [camX + handX, camY + handY, camZ] as [number, number, number],
      target: [camX * 0.15 + Math.sin(yaw) * 420, camY * 0.85, 0] as [number, number, number],
      fov,
      roll: roll + handRoll,
      focusDist: Math.max(200, camZ - focusZ),
      aperture,
      barrel,
      radialBlur,
      impact,
      flash,
      chromatic,
      lightSweep,
      typoBackAlpha,
      typoBackY,
      typoBackScale,
      typoFrontAlpha,
      typoFrontX,
      typoFrontY,
      typoFrontScale,
      wipeProgress,
    }
  }

  function buildBoneMatrices(params: RigParams) {
    const mats: Record<string, Float32Array> = {}
    const charScale = rig.charFit === 'cover'
      ? Math.max(W / rig.charSize[0], H / rig.charSize[1])
      : Math.min(W / rig.charSize[0], H / rig.charSize[1]) * 1.03
    const toWorld = (uv: [number, number]): [number, number] => [
      (uv[0] - 0.5) * rig.charSize[0] * charScale,
      (0.5 - uv[1]) * rig.charSize[1] * charScale,
    ]

    const root = mat4Identity()
    mats.root = root

    const hipP = toWorld(rig.pivots.hips)
    const bodyM = mat4Mul(
      root,
      mat4Mul(mat4Translate(hipP[0], hipP[1], 0), mat4Mul(mat4RotateZ(params.bodyRot), mat4Mul(mat4Scale(1.0, params.breathY, 1), mat4Translate(-hipP[0], -hipP[1], 0)))),
    )
    mats.torso = bodyM

    if (rig.pivots.shoulderLeft) {
      const sl = toWorld(rig.pivots.shoulderLeft)
      mats.arm_left = mat4Mul(
        bodyM,
        mat4Mul(mat4Translate(sl[0], sl[1], 0), mat4Mul(mat4RotateZ(params.armSwing), mat4Translate(-sl[0], -sl[1], 0))),
      )
    }
    if (rig.pivots.shoulderRight) {
      const sr = toWorld(rig.pivots.shoulderRight)
      mats.arm_right = mat4Mul(
        bodyM,
        mat4Mul(mat4Translate(sr[0], sr[1], 0), mat4Mul(mat4RotateZ(-params.armSwing), mat4Translate(-sr[0], -sr[1], 0))),
      )
    }
    if (rig.pivots.staffPivot) {
      const sp = toWorld(rig.pivots.staffPivot)
      mats.staff = mat4Mul(
        bodyM,
        mat4Mul(mat4Translate(sp[0], sp[1], 0), mat4Mul(mat4RotateZ(params.staffRot), mat4Translate(-sp[0], -sp[1], 0))),
      )
    }

    const neckP = toWorld(rig.pivots.neck)
    const headM = mat4Mul(
      bodyM,
      mat4Mul(mat4Translate(neckP[0], neckP[1], 0), mat4Mul(mat4RotateZ(params.headRot), mat4Translate(-neckP[0], -neckP[1], 0))),
    )
    mats.head = headM
    mats.ahoge = headM
    return { mats, charScale }
  }

  function unbindTextureUnits() {
    for (let u = 0; u < 4; u++) {
      gl!.activeTexture(gl!.TEXTURE0 + u)
      gl!.bindTexture(gl!.TEXTURE_2D, null)
    }
  }

  function drawPlane(
    texObj: TexObj,
    opts: {
      proj: Float32Array
      view: Float32Array
      model: Float32Array
      baseScale: number
      z: number
      soft?: { pinStart: number, pinEnd: number, tipX: number, tipRot: number, phase: number } | null
      opacity?: number
      uvShift?: [number, number] | null
      clipTex?: TexObj | null
      tint?: [number, number, number]
    },
  ) {
    const mesh = opts.soft ? softMesh : quadMesh
    gl!.useProgram(layerProg)
    gl!.bindVertexArray(mesh.vao)

    gl!.uniformMatrix4fv(uL(layerProg, 'uProj'), false, opts.proj)
    gl!.uniformMatrix4fv(uL(layerProg, 'uView'), false, opts.view)
    gl!.uniformMatrix4fv(uL(layerProg, 'uModel'), false, opts.model)
    gl!.uniform2f(uL(layerProg, 'uLayerSize'), texObj.w, texObj.h)
    gl!.uniform1f(uL(layerProg, 'uBaseScale'), opts.baseScale)
    gl!.uniform1f(uL(layerProg, 'uCompScale'), (D0 - opts.z) / D0)

    if (opts.soft) {
      gl!.uniform4f(uL(layerProg, 'uSoftChain'), opts.soft.pinStart, opts.soft.pinEnd, opts.soft.tipX, opts.soft.tipRot)
      gl!.uniform1f(uL(layerProg, 'uSoftPhase'), opts.soft.phase)
    }
    else {
      gl!.uniform4f(uL(layerProg, 'uSoftChain'), 0, 1, 0, 0)
      gl!.uniform1f(uL(layerProg, 'uSoftPhase'), 0)
    }

    gl!.activeTexture(gl!.TEXTURE0)
    gl!.bindTexture(gl!.TEXTURE_2D, texObj.tex)
    gl!.uniform1i(uL(layerProg, 'uTex'), 0)

    if (opts.clipTex) {
      gl!.activeTexture(gl!.TEXTURE1)
      gl!.bindTexture(gl!.TEXTURE_2D, opts.clipTex.tex)
      gl!.uniform1i(uL(layerProg, 'uClipTex'), 1)
      gl!.uniform1i(uL(layerProg, 'uUseClip'), 1)
    }
    else {
      gl!.uniform1i(uL(layerProg, 'uUseClip'), 0)
    }

    gl!.uniform2f(uL(layerProg, 'uUvShift'), opts.uvShift ? opts.uvShift[0] : 0, opts.uvShift ? opts.uvShift[1] : 0)
    gl!.uniform1f(uL(layerProg, 'uOpacity'), opts.opacity ?? 1.0)
    const tint = opts.tint || [1, 1, 1]
    gl!.uniform3f(uL(layerProg, 'uTint'), tint[0], tint[1], tint[2])
    gl!.drawElements(gl!.TRIANGLES, mesh.count, gl!.UNSIGNED_SHORT, 0)
  }

  function drawParticlesInRange(t: number, proj: Float32Array, view: Float32Array, minZ: number, maxZ: number) {
    const activeCount = Math.max(0, Math.min(sparks.length, director.optics.sparkCount))
    for (let i = 0; i < activeCount; i++) {
      const p = sparks[i]
      if (p.z0 < minZ || p.z0 > maxZ)
        continue
      const zRange = maxZ - minZ
      const pz = minZ + ((((p.z0 - minZ + t * p.vy * 1.45) % zRange) + zRange) % zRange)
      const py = (((p.y0 + 1000 + t * p.vy * 0.55) % 2000) + 2000) % 2000 - 1000
      const px = p.x0 + Math.sin(t * 1.7 + p.phase) * 45 + p.vx * (t * 0.25)
      const pulse = 0.55 + 0.45 * Math.sin(t * 4.5 + p.phase)
      drawPlane(sparkTex, {
        proj,
        view,
        model: mat4Translate(px, py, pz),
        baseScale: p.size / sparkTex.w,
        z: pz,
        opacity: 0.72 * pulse,
        tint: p.tint,
      })
    }
  }

  function applySeparableBlur(srcRT: RenderTarget, dstRT: RenderTarget, cocPx: number) {
    gl!.disable(gl!.BLEND)
    gl!.useProgram(blurProg)
    gl!.bindVertexArray(fsVao)

    unbindTextureUnits()
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, blurTmpRT.fbo)
    gl!.viewport(0, 0, W, H)
    gl!.activeTexture(gl!.TEXTURE0)
    gl!.bindTexture(gl!.TEXTURE_2D, srcRT.tex)
    gl!.uniform1i(uL(blurProg, 'uTex'), 0)
    gl!.uniform2f(uL(blurProg, 'uStep'), cocPx / W, 0)
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4)

    unbindTextureUnits()
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, dstRT.fbo)
    gl!.viewport(0, 0, W, H)
    gl!.activeTexture(gl!.TEXTURE0)
    gl!.bindTexture(gl!.TEXTURE_2D, blurTmpRT.tex)
    gl!.uniform2f(uL(blurProg, 'uStep'), 0, cocPx / H)
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4)
    unbindTextureUnits()
  }

  function renderSubframe(t: number, outRT: RenderTarget, poseOverride?: PoseOverride) {
    unbindTextureUnits()
    const params = evalRigParams(t, poseOverride)
    const cam = evalDirector(t, params)
    const softStates = simulateSoftChains(t)
    const { mats, charScale } = buildBoneMatrices(params)
    const hiddenSet = new Set(poseOverride?.hiddenLayers ?? [])

    const proj = mat4Perspective((cam.fov * Math.PI) / 180, aspect, 80, 12000)
    const view = mat4Mul(mat4RotateZ(cam.roll), mat4LookAt(cam.eye, cam.target, [0, 1, 0]))

    const bgFarScale = Math.max(W / texMap.bg_far.w, H / texMap.bg_far.h) * 1.32
    const bgMidScale = texMap.bg_mid ? Math.max(W / texMap.bg_mid.w, H / texMap.bg_mid.h) * 1.15 : 1.15
    const fgScale = texMap.fg_shards ? Math.max(W / texMap.fg_shards.w, H / texMap.fg_shards.h) * 1.04 : 1.04

    gl!.bindFramebuffer(gl!.FRAMEBUFFER, bands[0].fbo)
    gl!.viewport(0, 0, W, H)
    gl!.enable(gl!.BLEND)
    gl!.blendFunc(gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA)
    gl!.clearColor(0.02, 0.03, 0.07, 1.0)
    gl!.clear(gl!.COLOR_BUFFER_BIT)
    drawPlane(texMap.bg_far, { proj, view, model: mat4Translate(0, 0, -2000), baseScale: bgFarScale, z: -2000 })

    gl!.bindFramebuffer(gl!.FRAMEBUFFER, bands[1].fbo)
    gl!.clearColor(0, 0, 0, 0)
    gl!.clear(gl!.COLOR_BUFFER_BIT)
    if (texMap.bg_mid)
      drawPlane(texMap.bg_mid, { proj, view, model: mat4Translate(0, 0, -900), baseScale: bgMidScale, z: -900 })
    drawParticlesInRange(t, proj, view, -1100, -450)

    gl!.bindFramebuffer(gl!.FRAMEBUFFER, bands[2].fbo)
    gl!.clearColor(0, 0, 0, 0)
    gl!.clear(gl!.COLOR_BUFFER_BIT)
    if (cam.typoBackAlpha > 0.01) {
      drawPlane(typoBackTex, {
        proj,
        view,
        model: mat4Mul(mat4Translate(0, cam.typoBackY, -380), mat4RotateY(-0.08)),
        baseScale: cam.typoBackScale,
        z: -380,
        opacity: cam.typoBackAlpha,
      })
    }

    gl!.bindFramebuffer(gl!.FRAMEBUFFER, charRawRT.fbo)
    gl!.clearColor(0, 0, 0, 0)
    gl!.clear(gl!.COLOR_BUFFER_BIT)

    const sortedLayers = [...rig.layers].sort((a, b) => a.renderOrder - b.renderOrder)
    for (const layer of sortedLayers) {
      if (hiddenSet.has(layer.id))
        continue
      if (layer.expr === 'cool' && params.useOverdriveExpr)
        continue
      if (layer.expr === 'overdrive' && !params.useOverdriveExpr)
        continue
      if (layer.expr === 'open_mouth' && !params.useOverdriveExpr)
        continue
      if (layer.expr === 'smile_mouth' && params.useOverdriveExpr)
        continue
      if (layer.expr === 'eyes_closed' && params.blink < 0.58)
        continue
      if (layer.expr === 'eyes_open' && params.blink >= 0.74)
        continue

      const texObj = texMap[layer.id]
      if (!texObj)
        continue

      const parentMat = mats[layer.parent] || mats.torso
      const kOffX = (layer.kParallax || 0) * params.headAngleX * 14.0
      const localM = mat4Translate(kOffX, 0, layer.zOffset || 0)
      let opacity = 1.0
      let uvShift: [number, number] | null = null
      let clipTex: TexObj | null = null

      if (layer.expr === 'eyes_open') {
        opacity = 1.0 - smoothstep(0.58, 0.74, params.blink)
        if (layer.id === 'eyes_pupils') {
          uvShift = [-params.gazeX, -params.gazeY]
          clipTex = texMap.eyes_sclera || null
        }
      }
      else if (layer.expr === 'eyes_closed') {
        opacity = smoothstep(0.54, 0.72, params.blink)
      }

      let soft: { pinStart: number, pinEnd: number, tipX: number, tipRot: number, phase: number } | null = null
      if (layer.softChain && softStates[layer.id]) {
        const ss = softStates[layer.id]
        soft = {
          pinStart: layer.softChain.pinStart,
          pinEnd: layer.softChain.pinEnd,
          tipX: ss.x,
          tipRot: ss.rot,
          phase: t * 4.8 + layer.softChain.phase,
        }
      }

      drawPlane(texObj, {
        proj,
        view,
        model: mat4Mul(parentMat, localM),
        baseScale: charScale,
        z: layer.zOffset || 0,
        soft,
        opacity,
        uvShift,
        clipTex,
      })
    }

    gl!.disable(gl!.BLEND)
    unbindTextureUnits()
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, bands[3].fbo)
    gl!.viewport(0, 0, W, H)
    gl!.useProgram(rimProg)
    gl!.bindVertexArray(fsVao)
    gl!.activeTexture(gl!.TEXTURE0)
    gl!.bindTexture(gl!.TEXTURE_2D, charRawRT.tex)
    gl!.uniform1i(uL(rimProg, 'uTex'), 0)
    gl!.uniform2f(uL(rimProg, 'uTexel'), 1 / W, 1 / H)
    gl!.uniform2f(uL(rimProg, 'uLightDir1'), -0.82, 0.48)
    gl!.uniform3f(uL(rimProg, 'uRimColor1'), 0.25, 0.94, 1.0)
    gl!.uniform2f(uL(rimProg, 'uLightDir2'), 0.85, -0.42)
    gl!.uniform3f(uL(rimProg, 'uRimColor2'), 1.0, 0.18, 0.46)
    gl!.uniform1f(uL(rimProg, 'uIntensity'), params.useOverdriveExpr ? 0.60 : 0.34)
    gl!.uniform1f(uL(rimProg, 'uSweepPos'), (t * 0.85) % 1.0)
    gl!.uniform1f(uL(rimProg, 'uSweepGain'), cam.lightSweep)
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4)

    gl!.bindFramebuffer(gl!.FRAMEBUFFER, bands[4].fbo)
    gl!.enable(gl!.BLEND)
    gl!.blendFunc(gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA)
    gl!.clearColor(0, 0, 0, 0)
    gl!.clear(gl!.COLOR_BUFFER_BIT)

    if (cam.typoFrontAlpha > 0.01) {
      drawPlane(typoFrontTex, {
        proj,
        view,
        model: mat4Mul(mat4Translate(cam.typoFrontX, cam.typoFrontY, 195), mat4RotateZ(-0.04)),
        baseScale: cam.typoFrontScale,
        z: 195,
        opacity: cam.typoFrontAlpha,
      })
    }
    drawParticlesInRange(t, proj, view, 120, 460)

    if (texMap.fg_shards) {
      drawPlane(texMap.fg_shards, {
        proj,
        view,
        model: mat4Translate(Math.sin(t * 1.25) * 20, Math.cos(t * 1.0) * 16, 360),
        baseScale: fgScale,
        z: 360,
        opacity: 0.92,
      })
    }

    if (cam.wipeProgress >= 0 && cam.wipeProgress <= 1.0) {
      const wx = mix(-780, 780, easeInOutExpo(clamp01(cam.wipeProgress)))
      drawPlane(wipeTex, {
        proj,
        view,
        model: mat4Mul(mat4Translate(wx, 0, 340), mat4RotateZ(-0.18)),
        baseScale: 1.25,
        z: 340,
        opacity: 0.96,
      })
    }

    const bandZ = [-2000, -900, -380, 0, 280]
    for (let i = 0; i < 5; i++) {
      const dist = Math.max(220, cam.eye[2] - bandZ[i])
      const coc = Math.min(13.5, cam.aperture * Math.abs(1.0 - cam.focusDist / dist))
      if (coc > 0.35) {
        applySeparableBlur(bands[i], bands[i], coc * 0.54)
        if (coc > 3.5)
          applySeparableBlur(bands[i], bands[i], coc * 0.80)
      }
    }

    gl!.disable(gl!.BLEND)
    unbindTextureUnits()
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, compRT.fbo)
    gl!.viewport(0, 0, W, H)
    gl!.useProgram(compProg)
    gl!.bindVertexArray(fsVao)
    for (let i = 0; i < 4; i++) {
      gl!.activeTexture(gl!.TEXTURE0 + i)
      gl!.bindTexture(gl!.TEXTURE_2D, bands[i].tex)
      gl!.uniform1i(uL(compProg, `uTex${i}`), i)
    }
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4)

    unbindTextureUnits()
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, outRT.fbo)
    gl!.viewport(0, 0, W, H)
    gl!.useProgram(accumProg)
    gl!.bindVertexArray(fsVao)
    gl!.activeTexture(gl!.TEXTURE0)
    gl!.bindTexture(gl!.TEXTURE_2D, compRT.tex)
    gl!.uniform1i(uL(accumProg, 'uSrc'), 0)
    gl!.uniform1f(uL(accumProg, 'uWeight'), 1.0)
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4)

    if (director.optics.prismsEnabled) {
      gl!.enable(gl!.BLEND)
      gl!.blendFunc(gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA)
      gl!.useProgram(glassProg)
      gl!.bindVertexArray(prismVao)
      gl!.activeTexture(gl!.TEXTURE0)
      gl!.bindTexture(gl!.TEXTURE_2D, compRT.tex)
      gl!.uniform1i(uL(glassProg, 'uBgComp'), 0)
      gl!.uniform2f(uL(glassProg, 'uResolution'), W, H)
      gl!.uniform3f(uL(glassProg, 'uGlassTint'), 0.86, 0.98, 1.08)
      gl!.uniformMatrix4fv(uL(glassProg, 'uProj'), false, proj)
      gl!.uniformMatrix4fv(uL(glassProg, 'uView'), false, view)

      const prisms = [
        { x: -370, y: 420 + Math.sin(t * 1.2) * 38, z: 340, s: 125, rx: 0.4 + t * 0.42, ry: 0.5 + t * 0.45, rz: 0.55 },
        { x: 385, y: -250 + Math.cos(t * 1.0) * 44, z: 400, s: 162, rx: -0.3 + t * 0.34, ry: -0.4 + t * 0.38, rz: -0.45 },
        { x: -330, y: -495 + Math.sin(t * 1.4 + 1.2) * 32, z: 380, s: 102, rx: 0.25 - t * 0.36, ry: 0.35 + t * 0.3, rz: 0.85 },
      ]
      for (const pr of prisms) {
        const m = mat4Mul(
          mat4Translate(pr.x, pr.y, pr.z),
          mat4Mul(mat4RotateY(pr.ry), mat4Mul(mat4RotateX(pr.rx), mat4Mul(mat4RotateZ(pr.rz), mat4Scale(pr.s, pr.s, 1)))),
        )
        gl!.uniformMatrix4fv(uL(glassProg, 'uModel'), false, m)
        gl!.uniform1f(uL(glassProg, 'uAlpha'), 0.82)
        gl!.drawArrays(gl!.TRIANGLES, 0, 12)
      }
    }

    gl!.enable(gl!.BLEND)
    gl!.blendFunc(gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA)
    unbindTextureUnits()
    gl!.useProgram(accumProg)
    gl!.bindVertexArray(fsVao)
    gl!.activeTexture(gl!.TEXTURE0)
    gl!.bindTexture(gl!.TEXTURE_2D, bands[4].tex)
    gl!.uniform1i(uL(accumProg, 'uSrc'), 0)
    gl!.uniform1f(uL(accumProg, 'uWeight'), 1.0)
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4)
    unbindTextureUnits()

    return { cam, params }
  }

  function renderAt(t: number, poseOverride?: PoseOverride) {
    const b = director.beats
    const isTransition
      = (t >= b.shot1End - 0.12 && t <= b.shot1End + 0.18)
        || (t >= b.shot2End - 0.05 && t <= b.drop1 + 0.32)
        || (t >= b.orbitStart - 0.10 && t <= b.orbitStart + 0.25)
        || (t >= b.drop2 - 0.10 && t <= b.heroSettle - 0.50)
    const subOffsets = isTransition ? [-0.011, -0.007, -0.003, 0.0] : [0.0]

    gl!.bindFramebuffer(gl!.FRAMEBUFFER, accumRT.fbo)
    gl!.viewport(0, 0, W, H)
    gl!.disable(gl!.BLEND)
    gl!.clearColor(0, 0, 0, 1)
    gl!.clear(gl!.COLOR_BUFFER_BIT)

    let lastMeta = renderSubframe(Math.max(0, t + subOffsets[0]), frameRT, poseOverride)
    for (let i = 0; i < subOffsets.length; i++) {
      if (i > 0)
        lastMeta = renderSubframe(Math.max(0, t + subOffsets[i]), frameRT, poseOverride)

      gl!.bindFramebuffer(gl!.FRAMEBUFFER, accumRT.fbo)
      gl!.viewport(0, 0, W, H)
      gl!.enable(gl!.BLEND)
      gl!.blendFunc(gl!.ONE, gl!.ONE)
      gl!.useProgram(accumProg)
      gl!.bindVertexArray(fsVao)
      gl!.activeTexture(gl!.TEXTURE0)
      gl!.bindTexture(gl!.TEXTURE_2D, frameRT.tex)
      gl!.uniform1i(uL(accumProg, 'uSrc'), 0)
      gl!.uniform1f(uL(accumProg, 'uWeight'), 1.0 / subOffsets.length)
      gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4)
    }

    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null)
    gl!.viewport(0, 0, W, H)
    gl!.disable(gl!.BLEND)
    unbindTextureUnits()
    gl!.useProgram(postProg)
    gl!.bindVertexArray(fsVao)
    gl!.activeTexture(gl!.TEXTURE0)
    gl!.bindTexture(gl!.TEXTURE_2D, accumRT.tex)
    gl!.uniform1i(uL(postProg, 'uScene'), 0)
    gl!.uniform2f(uL(postProg, 'uTexel'), 1 / W, 1 / H)
    gl!.uniform1f(uL(postProg, 'uTime'), t)
    gl!.uniform1f(uL(postProg, 'uChromatic'), lastMeta.cam.chromatic)
    gl!.uniform1f(uL(postProg, 'uBloom'), director.optics.bloom)
    gl!.uniform1f(uL(postProg, 'uVignette'), lastMeta.params.useOverdriveExpr ? 0.25 : 0.18)
    gl!.uniform1f(uL(postProg, 'uFlash'), lastMeta.cam.flash)
    gl!.uniform1f(uL(postProg, 'uBarrel'), lastMeta.cam.barrel)
    gl!.uniform1f(uL(postProg, 'uRadialBlur'), lastMeta.cam.radialBlur)
    gl!.uniform1f(uL(postProg, 'uImpact'), lastMeta.cam.impact)
    gl!.uniform1f(uL(postProg, 'uLightSweep'), lastMeta.cam.lightSweep)
    gl!.uniform3f(uL(postProg, 'uGlowTint'), 0.86, 1.04, 1.16)
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4)
  }

  function updateDirector(nextDirector: StillMotionDirector) {
    const prevTypo = JSON.stringify(director.typography)
    const nextTypo = JSON.stringify(nextDirector.typography)
    director = structuredClone(nextDirector)
    if (prevTypo !== nextTypo) {
      gl!.deleteTexture(typoBackTex.tex)
      gl!.deleteTexture(typoFrontTex.tex)
      typoBackTex = makeTypoBackTexture(gl!, director.typography, rig.theme === 'dreamy')
      typoFrontTex = makeTypoFrontTexture(gl!, director.typography, rig.theme === 'dreamy')
    }
  }

  function destroy() {
    for (const item of Object.values(texMap))
      gl!.deleteTexture(item.tex)
    gl!.deleteTexture(typoBackTex.tex)
    gl!.deleteTexture(typoFrontTex.tex)
    gl!.deleteTexture(sparkTex.tex)
    gl!.deleteTexture(wipeTex.tex)
    for (const rt of [...bands, charRawRT, blurTmpRT, compRT, frameRT, accumRT]) {
      gl!.deleteFramebuffer(rt.fbo)
      gl!.deleteTexture(rt.tex)
    }
    for (const mesh of [quadMesh, softMesh]) {
      gl!.deleteVertexArray(mesh.vao)
      gl!.deleteBuffer(mesh.vbo)
      gl!.deleteBuffer(mesh.ebo)
    }
    gl!.deleteVertexArray(fsVao)
    gl!.deleteBuffer(fsBuf)
    gl!.deleteVertexArray(prismVao)
    gl!.deleteBuffer(prismBuf)
    for (const p of [layerProg, rimProg, blurProg, compProg, glassProg, accumProg, postProg])
      gl!.deleteProgram(p)
  }

  return { renderAt, updateDirector, destroy }
}
