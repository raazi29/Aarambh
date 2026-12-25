// Lighting environment shared by every material: panorama IBL, SH irradiance, sun shadow atlas, haze.
import * as THREE from 'three';
import { PANO } from './glsl.js';

export const ext = () => new THREE.ExternalTexture(null);
export const U = {
  uTime: { value: 0 }, uCam: { value: new THREE.Vector3() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uSunView: { value: new THREE.Vector3() },
  uPano: { value: ext() }, uPanoLod: { value: 6 }, uSH: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) },
  uHazeD: { value: 2e-5 }, uHazeTint: { value: new THREE.Color(1, 1, 1) }, uHalo: { value: new THREE.Color(0, 0, 0) },
  uShMap: { value: null }, uShMat: { value: [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()] }, uShTexel: { value: new THREE.Vector4() },
  uNoise: { value: ext() }, uGrunge: { value: ext() }, uFlash: { value: new THREE.Vector4(0, 0, 0, 0) }, uWet: { value: 0 }, uNight: { value: 0 },
  uShipInv: { value: new THREE.Matrix4() }, uSunK: { value: 1 }, uClip: { value: -1e5 },
};
export const ENV_GLSL = `
${PANO}
uniform sampler2D uPano; uniform float uPanoLod; uniform vec3 uSH[9]; uniform vec3 uCam; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uHazeD; uniform vec3 uHazeTint,uHalo; uniform float uTime; uniform vec4 uFlash; uniform float uSunK; uniform float uClip; uniform float uNight;
vec3 shIrr(vec3 n){ return max(vec3(0.),(uSH[0]*0.886227+ (uSH[1]*n.y+uSH[2]*n.z+uSH[3]*n.x)*1.023328 + uSH[4]*0.858086*n.x*n.y+uSH[5]*0.858086*n.y*n.z+uSH[7]*0.858086*n.x*n.z+uSH[6]*(0.743125*n.z*n.z-0.247708)+uSH[8]*0.429043*(n.x*n.x-n.y*n.y))) + uFlash.rgb*uFlash.a*(.6+.4*n.y)*.6; }
vec3 panoL(vec3 d,float lod){ vec3 c=textureLod(uPano,dirToPano(vec3(d.x,abs(d.y),d.z)),lod).rgb; return d.y<0.? mix(c,c*vec3(.18,.22,.24),smoothstep(0.,-.12,d.y)):c; }
/* low sun shining through the haze: a golden glow that pools round the sun and along the horizon */ vec3 halo(vec3 d){ float a=acos(clamp(dot(d,uSunDir),-1.,1.)); return uHalo*(1.5*exp(-a*24.)+.80*exp(-a*7.5)+.13*exp(-a*2.2))*mix(.50,1.,exp(-abs(d.y)*4.5)); }
vec3 hazeCol(vec3 d){ return textureLod(uPano,dirToPano(normalize(vec3(d.x,max(d.y,0.)+.022,d.z))),4.).rgb*uHazeTint+halo(vec3(d.x,max(d.y,0.),d.z))*.55; }
float hazeF(float dist,float y0,float y1){ float H=420.; float a=exp(-max(y0,0.)/H),b=exp(-max(y1,0.)/H); dist*=dist/(dist+700.); /* clear air close by, haze only with distance */ return 1.-exp(-dist*uHazeD*.5*(a+b)); }
vec3 haze(vec3 c,vec3 wp){ vec3 v=wp-uCam; float d=length(v); return mix(c,hazeCol(v/d),hazeF(d,uCam.y,wp.y)); }
`;
export const SHADOW_GLSL = `
uniform highp sampler2DShadow uShMap; uniform mat4 uShMat[4]; uniform vec4 uShTexel;
float shTap(int c, vec3 q, float r){ vec2 o=vec2(float(c&1),float(c>>1))*.5; vec2 uv=clamp(q.xy*.5+.5,.002,.998)*.5+o; float s=0.; float px=r/4096.; 
  s+=texture(uShMap,vec3(uv+vec2(-.35,-.93)*px,q.z)); s+=texture(uShMap,vec3(uv+vec2(.93,-.35)*px,q.z)); s+=texture(uShMap,vec3(uv+vec2(.35,.93)*px,q.z)); s+=texture(uShMap,vec3(uv+vec2(-.93,.35)*px,q.z)); s+=texture(uShMap,vec3(uv,q.z)); return s*.2; }
float sunShadow(vec3 wp, vec3 n){ float sb=1.5+2.8*(1.-max(dot(n,uSunDir),0.)); for(int c=0;c<4;c++){ vec4 p=uShMat[c]*vec4(wp+n*uShTexel[c]*sb+uSunDir*uShTexel[c]*1.2,1.); vec3 q=p.xyz; vec2 a=abs(q.xy); float m=max(a.x,a.y); if(m<.97){ float s=shTap(c,q,1.6); return c==3?mix(s,1.,smoothstep(.85,.97,m)):s; } } return 1.; }
`;

// Weathered metal/paint layers, evaluated in object space (metres)
export const WEATHER_GLSL = `
uniform sampler2D uGrunge; uniform sampler2D uNoise; uniform float uWet;
vec4 tri(sampler2D t, vec3 p, vec3 n, float s){ vec3 w=pow(abs(n),vec3(6.)); w/=w.x+w.y+w.z; return texture(t,p.zy*s)*w.x+texture(t,p.xz*s)*w.y+texture(t,p.xy*s)*w.z; }
`;
const VARY = `varying vec3 vLP; varying vec3 vLN; varying vec3 vWP;`;

// opts: color code hooks (GLSL strings) and flags
export function patch(mat, o = {}) {
  const key = (o.key || '') + (o.interior ? 'I' : '') + (o.pars || '').length + (o.color || '').length + (o.normal || '').length + (o.noHaze ? 'H' : '') + (o.vert || '').length;
  mat.customProgramCacheKey = () => key + mat.type;
  mat.onBeforeCompile = (s) => {
    for (const k of Object.keys(U)) s.uniforms[k] = U[k];
    if (o.uniforms) Object.assign(s.uniforms, o.uniforms);
    mat.userData.shader = s;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VARY}\n${o.vpars || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n ${o.vert || ''}\n vLP=transformed; vLN=objectNormal;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4=vec4(transformed,1.);
        #ifdef USE_INSTANCING
         wp4=instanceMatrix*wp4;
        #endif
        vWP=(modelMatrix*wp4).xyz;`);
    let f = s.fragmentShader;
    f = f.replace('#include <common>', `#include <common>\n${VARY}\nuniform vec3 uSunView;\n${ENV_GLSL}\n${SHADOW_GLSL}\n${WEATHER_GLSL}\n${o.pars || ''}`);
    f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n if(vWP.y<uClip) discard; float occl=1.; float sunK=uSunK;\n ${o.color || ''}`);
    f = f.replace('#include <clearcoat_normal_fragment_begin>', `${o.normal || ''}\n#include <clearcoat_normal_fragment_begin>`);
    f = f.replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
      vec3 wN=inverseTransformDirection(normal,viewMatrix); material.multiScatteringCompensation=vec3(1.); material.specularF90=mix(1.,.22,smoothstep(.08,.45,material.roughness)); /* rough paint shades itself at grazing angles */ material.specularColor*=mix(1.,.35,smoothstep(.48,.62,material.roughness));
      { vec3 gN=normalize(cross(dFdx(vWP),dFdy(vWP))); if(dot(gN,uCam-vWP)<0.) gN=-gN; directLight.direction=uSunView; float ndl=dot(wN,uSunDir); directLight.visible=ndl>0.; if(ndl>0.){ directLight.color=uSunCol*sunK*sunShadow(vWP,gN); RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);} }`);
    const irr = o.interior ? (o.interiorIrr || 'interiorIrr(wN,vWP)') : 'shIrr(wN)';
    f = f.replace('#include <lights_fragment_maps>', `
      { vec3 rv=reflect(-normalize(uCam-vWP),wN); irradiance+=${irr}*occl; radiance+=${o.interior ? `interiorRad(rv,wN,vWP,material.roughness)` : 'panoL(normalize(mix(rv,wN,material.roughness*material.roughness)),sqrt(material.roughness)*uPanoLod)*mix(1.,.55,smoothstep(.2,-.3,rv.y))'}*occl; ${o.light || ''} }`);
    f = f.replace('#include <opaque_fragment>', `${o.out || ''}\n#include <opaque_fragment>\n${o.noHaze ? '' : 'gl_FragColor.rgb=haze(gl_FragColor.rgb,vWP);'}`);
    f = f.replace('#include <fog_fragment>', '').replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '');
    s.fragmentShader = f;
  };
  return mat;
}

export class SunShadows {
  constructor(size = 4096) {
    this.size = size; const rt = this.rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, format: THREE.RedFormat, depthBuffer: true, generateMipmaps: false });
    rt.depthTexture = new THREE.DepthTexture(size, size, THREE.FloatType); rt.depthTexture.magFilter = rt.depthTexture.minFilter = THREE.LinearFilter;
    this.cams = [0, 1, 2, 3].map(() => { const c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); c.layers.set(2); return c; });
    this.mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); this.mat.colorWrite = false; this.frame = 0;
  }
  // regions: [{center:Vector3, r}] smallest first
  render(renderer, scene, sun, regions, force) {
    const rev = renderer.capabilities.reversedDepthBuffer; this.rt.depthTexture.compareFunction = rev ? THREE.GreaterEqualCompare : THREE.LessEqualCompare;
    const h = this.size / 2; const old = scene.overrideMaterial; scene.overrideMaterial = this.mat; const ac = renderer.autoClear; renderer.autoClear = false;
    const up = Math.abs(sun.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    regions.forEach((g, i) => {
      if (!force && i >= 2 && this.frame % 4 !== i - 2 && this.frame > 4) return; // far cascades refresh in turn
      const c = this.cams[i], r = g.r, D = Math.max(r * 2.5, 700);
      c.left = c.bottom = -r; c.right = c.top = r; c.near = 0; c.far = D * 2;
      c.up.copy(up); c.position.copy(g.center).addScaledVector(sun, D); c.lookAt(g.center); c.updateMatrixWorld(true); c.updateProjectionMatrix();
      // snap to texels so shadows do not crawl
      const t = (2 * r) / h; const p = g.center.clone().applyMatrix4(c.matrixWorldInverse); const sx = Math.round(p.x / t) * t - p.x; void sx;
      const o = new THREE.Vector3(0, 0, 0).applyMatrix4(c.matrixWorldInverse); const dx = o.x - Math.round(o.x / t) * t, dy = o.y - Math.round(o.y / t) * t;
      c.position.add(new THREE.Vector3(dx, dy, 0).applyQuaternion(c.quaternion)); c.updateMatrixWorld(true);
      this.rt.viewport.set((i & 1) * h, (i >> 1) * h, h, h); this.rt.scissor.copy(this.rt.viewport); this.rt.scissorTest = true;
      renderer.setRenderTarget(this.rt); renderer.clear(true, true, false); renderer.render(scene, c);
      const m = U.uShMat.value[i].multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      if (!rev) { const s = new THREE.Matrix4().makeScale(1, 1, 0.5).setPosition(0, 0, 0.5); m.premultiply(s); }
      U.uShTexel.value.setComponent(i, t);
    });
    scene.overrideMaterial = old; renderer.autoClear = ac; this.frame++; U.uShMap.value = this.rt.depthTexture; renderer.setRenderTarget(null);
  }
}
