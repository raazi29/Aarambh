// Funnel exhaust: soft sprites that leave the pipes, rise, spread and drift off with the wind felt aboard.
import * as THREE from 'three';
import { ENV_GLSL, U } from '../core/shared.js';
import { BR } from './outfit.js';
const N = 40, LIFE = 15;
export class Smoke {
  constructor(game) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: N }, (_, i) => i / N)), 1)); g.instanceCount = N;
    this.u = { uT: { value: 0 }, uRel: { value: new THREE.Vector3() }, uSrc: { value: new THREE.Vector3() }, uAmt: { value: 0.5 }, uNz: { value: U.uNoise.value } }; for (const k in U) this.u[k] = U[k];
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute float aI; uniform float uT; uniform vec3 uRel,uSrc; varying vec2 vU; varying float vA,vS; varying vec3 vW; void main(){ float a=fract(aI+uT/${LIFE}.), t=a*${LIFE}.; float k=floor(aI+uT/${LIFE}.)+aI*37.; vec3 j=fract(sin(vec3(k,k+3.1,k+7.7)*vec3(12.98,78.23,37.7))*4375.85)-.5; vec3 p=uSrc+uRel*(t-1.6*(1.-exp(-t/1.6)))+vec3(0.,9.*(1.-exp(-t/1.8))+.9*t,0.)+j*vec3(2.,1.6,2.)*(.4+t*.42); p.x+=(j.z>0.?.7:-.7); float r=.8+1.15*pow(t,.82); vec3 c=normalize(cameraPosition-p), x=normalize(cross(vec3(0.,1.,0.),c)), y=cross(c,x); float s=sin(k*3.+t*.12), q=cos(k*3.+t*.12); vec2 o=mat2(q,s,-s,q)*position.xy; vU=position.xy*.5+.5; vS=k; vA=smoothstep(0.,.03,a)*pow(1.-a,1.7)/(1.+t*.22); vW=p+(x*o.x+y*o.y)*r; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
      fragmentShader: `${ENV_GLSL} uniform sampler2D uNz; uniform float uAmt; varying vec2 vU; varying float vA,vS; varying vec3 vW; void main(){ vec2 c=vU*2.-1.; float r=length(c); float n=texture(uNz,vU*.21+fract(vS*.137)).r*.6+texture(uNz,vU*.55+fract(vS*.317)).g*.4; float d=smoothstep(1.,.15,r+(n-.5)*1.1); float al=d*vA*uAmt; if(al<.004) discard; vec3 E=shIrr(vec3(0.,1.,0.))*.6+shIrr(normalize(uCam-vW))*.4; float ph=.35+1.1*pow(max(dot(normalize(vW-uCam),uSunDir),0.),4.); vec3 col=vec3(.17,.155,.145)*(E*.3183+uSunCol*.10*ph*(1.-.5*d)); gl_FragColor=vec4(haze(col,vW),al); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.mesh.renderOrder = 7; this.v = new THREE.Vector3(); this.game = game;
  }
  update(origin) {
    const g = this.game, s = g.state, w = g.w, u = this.u; void origin; u.uT.value = g.time % (LIFE * 1000); this.v.set(0, BR + 9.6, 82).applyMatrix4(g.ship.group.matrixWorld); u.uSrc.value.copy(this.v);
    const k = Math.min(1, 16 / Math.max(1, w.windMs)); u.uRel.value.set(w.windTo[0] * w.windMs * 0.8 - Math.sin(s.psi) * s.u, 0, w.windTo[1] * w.windMs * 0.8 + Math.cos(s.psi) * s.u); u.uAmt.value = (0.28 + 0.5 * Math.min(1, Math.abs(s.rpm) / 90)) * (0.4 + 0.6 * k) * 1.15;
  }
}
