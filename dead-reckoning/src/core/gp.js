// Minimal raw WebGL2 "GPGPU" helper used for every simulation pass (FFT, foam, sky, wakes).
// Runs beside three.js on the same context; call renderer.resetState() after a batch.
const VERT = `#version 300 es
precision highp float; out vec2 vUv;
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p; gl_Position = vec4(p*2.0-1.0,0.0,1.0); }`;

export class GP {
  constructor(gl) {
    this.gl = gl;
    this.vao = gl.createVertexArray();
    this.programs = new Map();
    this.fb = new Map();
    this.fbId = 0;
    const v = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(v, VERT); gl.compileShader(v);
    this.vs = v;
  }
  program(name, frag) {
    const gl = this.gl;
    const f = gl.createShader(gl.FRAGMENT_SHADER);
    const src = `#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DArray;\nin vec2 vUv;\n` + frag;
    gl.shaderSource(f, src); gl.compileShader(f);
    const p = gl.createProgram();
    gl.attachShader(p, this.vs); gl.attachShader(p, f); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getShaderInfoLog(f) + gl.getProgramInfoLog(p);
      const m = /ERROR: \d+:(\d+)/.exec(log); let ctx = '';
      if (m) { const L = src.split('\n'); const n = +m[1]; ctx = L.slice(Math.max(0, n - 3), n + 2).join('\n'); }
      throw new Error(`GP program ${name}: ${log}\n${ctx}`);
    }
    const uniforms = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    let unit = 0;
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(p, i);
      const base = a.name.replace(/\[0\]$/, '');
      const loc = gl.getUniformLocation(p, a.name);
      const u = { loc, type: a.type, size: a.size };
      if ([gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_SHADOW].includes(a.type)) u.unit = unit++;
      uniforms[base] = u;
    }
    return { p, uniforms, name, src: frag };
  }
  tex(target, w, h, d, internal, format, type, opt = {}) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(target, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const levels = opt.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
    if (target === gl.TEXTURE_2D) {
      gl.texStorage2D(target, levels, internal, w, h);
      if (opt.data) gl.texSubImage2D(target, 0, 0, 0, w, h, format, type, opt.data);
    } else {
      gl.texStorage3D(target, levels, internal, w, h, d);
      if (opt.data) gl.texSubImage3D(target, 0, 0, 0, 0, w, h, d, format, type, opt.data);
    }
    const lin = opt.linear !== false;
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, opt.mips ? gl.LINEAR_MIPMAP_LINEAR : lin ? gl.LINEAR : gl.NEAREST);
    const wrapS = opt.wrapS || opt.wrap || gl.CLAMP_TO_EDGE, wrapT = opt.wrapT || opt.wrap || gl.CLAMP_TO_EDGE;
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrapS);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrapT);
    if (target === gl.TEXTURE_3D) gl.texParameteri(target, gl.TEXTURE_WRAP_R, opt.wrap || gl.CLAMP_TO_EDGE);
    if (opt.aniso) { const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(target, e.TEXTURE_MAX_ANISOTROPY_EXT, opt.aniso); }
    return { t, target, w, h, d, levels, id: ++this.fbId };
  }
  tex2D(w, h, kind = 'rgba16f', opt) { const f = this.fmt(kind); return this.tex(this.gl.TEXTURE_2D, w, h, 1, f[0], f[1], f[2], opt); }
  texArray(w, h, d, kind = 'rgba16f', opt) { const f = this.fmt(kind); return this.tex(this.gl.TEXTURE_2D_ARRAY, w, h, d, f[0], f[1], f[2], opt); }
  tex3D(w, h, d, kind = 'rgba8', opt) { const f = this.fmt(kind); return this.tex(this.gl.TEXTURE_3D, w, h, d, f[0], f[1], f[2], opt); }
  fmt(k) {
    const g = this.gl;
    return {
      rgba16f: [g.RGBA16F, g.RGBA, g.HALF_FLOAT], rgba32f: [g.RGBA32F, g.RGBA, g.FLOAT],
      rg16f: [g.RG16F, g.RG, g.HALF_FLOAT], r16f: [g.R16F, g.RED, g.HALF_FLOAT], r32f: [g.R32F, g.RED, g.FLOAT],
      rgba8: [g.RGBA8, g.RGBA, g.UNSIGNED_BYTE], r8: [g.R8, g.RED, g.UNSIGNED_BYTE],
    }[k];
  }
  // attachments: array of tex or {tex, layer}
  target(atts) {
    const gl = this.gl;
    const key = atts.map(a => a.tex ? `${a.tex.id}:${a.layer || 0}` : `${a.id}`).join('|');
    let f = this.fb.get(key);
    if (!f) {
      f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      const bufs = [];
      atts.forEach((a, i) => {
        const t = a.tex || a; const at = gl.COLOR_ATTACHMENT0 + i; bufs.push(at);
        if (t.target === gl.TEXTURE_2D) gl.framebufferTexture2D(gl.FRAMEBUFFER, at, gl.TEXTURE_2D, t.t, 0);
        else gl.framebufferTextureLayer(gl.FRAMEBUFFER, at, t.t, 0, a.layer || 0);
      });
      gl.drawBuffers(bufs);
      const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (s !== gl.FRAMEBUFFER_COMPLETE) throw new Error('GP framebuffer incomplete ' + s);
      this.fb.set(key, f);
    }
    return f;
  }
  begin() {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.STENCIL_TEST);
    gl.colorMask(true, true, true, true); gl.depthMask(false);
  }
  run(prog, atts, vp, uniforms, blend) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target(atts));
    gl.viewport(vp[0], vp[1], vp[2], vp[3]);
    gl.useProgram(prog.p);
    for (const k in uniforms) {
      const u = prog.uniforms[k]; if (!u) continue;
      const v = uniforms[k];
      if (u.unit !== undefined) {
        gl.activeTexture(gl.TEXTURE0 + u.unit);
        const t = v.t || v; gl.bindTexture(v.target || gl.TEXTURE_2D, t); gl.uniform1i(u.loc, u.unit);
      } else switch (u.type) {
        case gl.FLOAT: v.length !== undefined ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(u.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, arr(v)); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, arr(v)); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, arr(v)); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v.elements || v); break;
        case gl.INT_VEC2: gl.uniform2iv(u.loc, v); break;
        default: throw new Error('uniform type ' + k);
      }
    }
    if (blend) { gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendColor(0, 0, 0, blend); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (blend) gl.disable(gl.BLEND);
  }
  mips(t) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(t.target, t.t); gl.generateMipmap(t.target); }
}
function arr(v) {
  if (v.isVector2) return [v.x, v.y];
  if (v.isColor) return [v.r, v.g, v.b];
  if (v.isVector3) return [v.x, v.y, v.z];
  if (v.isVector4) return [v.x, v.y, v.z, v.w];
  return v;
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
