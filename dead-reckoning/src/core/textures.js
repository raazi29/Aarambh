// Procedural, tileable textures generated on the GPU at load time.
import { HASH, TNOISE } from './glsl.js';
export function makeTextures(gp, q) {
  const gl = gp.gl; const R = gl.REPEAT; const T = {};
  const gen = (name, w, h, body, opt = {}) => {
    const t = gp.tex2D(w, h, 'rgba8', { wrap: R, mips: true, aniso: 8, ...opt });
    const p = gp.program(name, `${HASH}${TNOISE} layout(location=0) out vec4 o; ${body}`);
    gp.run(p, [t], [0, 0, w, h], {}); gp.mips(t); gl.deleteProgram(p.p); return t;
  };
  // R soft fbm, G worley fbm, B fine grain, A vertical streaks (v = down)
  T.noise = gen('noise', 512, 512, `void main(){ vec2 u=vUv;
    float a=fbm2(u*6.,ivec2(6),1,6)*.9+.5; float w=1.-(worley2(u*8.,ivec2(8),3).x*.6+worley2(u*16.,ivec2(16),4).x*.3+worley2(u*32.,ivec2(32),5).x*.15);
    float f=fbm2(u*48.,ivec2(48),9,3)*.9+.5; float s=fbm2(u*vec2(48.,3.),ivec2(48,3),20,4)*1.1+.5; s*=0.6+0.8*(fbm2(u*vec2(12.,4.),ivec2(12,4),31,3)+.4);
    o=vec4(a,w,f,s); }`);
  // Foam: R lace web, G dense bubble structure, B wind streaks, A patch breakup
  const F = q.foamTex || 1024;
  T.foam = gen('foam', F, F, `
    float web(vec2 u,int c,int s,float wd){ vec3 w=worley2(u*float(c),ivec2(c),s); return 1.-smoothstep(0.,wd,w.y-w.x); }
    void main(){ vec2 u=vUv; vec2 w=vec2(fbm2(u*5.,ivec2(5),1,5),fbm2(u*5.,ivec2(5),7,5)); vec2 q=u+w*.085; vec2 w2=vec2(fbm2(u*14.,ivec2(14),11,3),fbm2(u*14.,ivec2(14),17,3));
      float n=fbm2(u*7.,ivec2(7),40,4)+.5; float n2=fbm2(u*18.,ivec2(18),44,3)+.5;
      float a=web(q+w2*.012,9,3,.62), b=web(q+w2*.018,19,5,.6), c=web(u+w2*.02+w*.05,41,8,.65);
      float lace=max(a*(.62+.5*n), max(b*(.35+.6*n2), c*(.2+.55*n)))*.92; lace=lace*.86+.14*(fbm2(u*60.,ivec2(60),70,3)+.5);
      float d1=worley2(u*70.+w*2.,ivec2(70),21).x, d2=worley2(u*150.,ivec2(150),22).x; float dense=clamp(1.15-d1*.75-d2*.35+fbm2(u*22.,ivec2(22),50,4)*.8,0.,1.);
      float st=fbm2(vec2(u.x*40.+w.x*3.,u.y*5.),ivec2(40,5),60,5)+.5; o=vec4(clamp(lace,0.,1.),dense,st,n); }`);
  // Metal weathering: R rust patches, G scratches, B dirt/grime, A dents
  T.grunge = gen('grunge', 1024, 1024, `void main(){ vec2 u=vUv; vec2 w=vec2(fbm2(u*8.,ivec2(8),1,4),fbm2(u*8.,ivec2(8),5,4));
      float r=fbm2(u*9.+w*1.5,ivec2(9),12,7)+.5; float r2=1.-worley2(u*26.+w*3.,ivec2(26),14).x; r=clamp(r*.8+r2*.28-.06,0.,1.);
      float sc=0.; for(int i=0;i<4;i++){ float a=hash3i(ivec3(i,3,9)).x; ivec2 pr=ivec2(3+i,110+i*31); sc=max(sc, smoothstep(.32,.5,gnoise2((i%2==0?u:u.yx)*vec2(pr)+w*.4,pr,80+i))); }
      float g=fbm2(u*vec2(14.,5.)+w,ivec2(14,5),33,6)+.5; float d=fbm2(u*5.,ivec2(5),51,3)+.5; o=vec4(r,sc,g,d); }`);
  return T;
}
export function make3D(gp, n) {
  const gl = gp.gl; const t = gp.tex3D(n, n, n, 'rgba8', { wrap: gl.REPEAT, mips: true });
  const p = gp.program('n3', `${HASH}${TNOISE} uniform float uZ; layout(location=0) out vec4 o; float rm(float x,float a,float b){return clamp((x-a)/(b-a),0.,1.);}
   float wf(vec3 p,int f,int s){ return (1.-worley3(p*float(f),f,s))*.625+(1.-worley3(p*float(f*2),f*2,s+1))*.25+(1.-worley3(p*float(f*4),f*4,s+2))*.125; }
   void main(){ vec3 p=vec3(vUv,uZ); float pf=0.,a=.5; int f=4; for(int i=0;i<4;i++){ pf+=a*gnoise3(p*float(f),f,i); f*=2; a*=.5; } pf=clamp(pf*.9+.5,0.,1.);
    float w1=wf(p,4,10), w2=wf(p,8,20); float pw=clamp((pf-(1.-w1)*.0)/(1.),0.,1.); pw=rm(pf, w1*-.0-(1.-w1)*.0, 1.); pw=mix(pf, rm(pf,(1.-w1)*.55,1.), .85); o=vec4(pw,w1,w2,(1.-worley3(p*16.,16,31))); }`);
  for (let z = 0; z < n; z++) gp.run(p, [{ tex: t, layer: z }], [0, 0, n, n], { uZ: (z + 0.5) / n });
  gp.mips(t); gl.deleteProgram(p.p); return t;
}
// Baked foam ranks (tools/bakefoam.c): R young and broken, G settling, B old stretched lace
export async function loadLace(gp, q) {
  const url = q.name === 'phone' ? new URL('../assets/foam1k.webp', import.meta.url) : new URL('../assets/foam2k.webp', import.meta.url);
  const im = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); const gl = gp.gl; gp.begin();
  const t = gp.tex2D(im.width, im.height, 'rgba8', { wrap: gl.REPEAT, mips: true, aniso: 8 }); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, im); gp.mips(t); return t;
}
