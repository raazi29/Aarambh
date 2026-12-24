// Shared GLSL snippets
export const HASH = `
uvec3 pcg3(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 hash3i(ivec3 p){ return vec3(pcg3(uvec3(p+65536)))*(1.0/4294967295.0); }
float hash12(vec2 p){ return hash3i(ivec3(floor(p),7)).x; }
int imod(int a,int b){ int r=a%b; return r<0?r+b:r; }
`;
// tileable noises, period given in cells
export const TNOISE = `
float gnoise3(vec3 p, int per, int seed){ ivec3 i=ivec3(floor(p)); vec3 f=fract(p); vec3 u=f*f*f*(f*(f*6.-15.)+10.); float r=0.;
 for(int z=0;z<2;z++)for(int y=0;y<2;y++)for(int x=0;x<2;x++){ ivec3 c=i+ivec3(x,y,z); c=ivec3(imod(c.x,per),imod(c.y,per),imod(c.z,per)); vec3 g=hash3i(c+seed*131)*2.-1.; 
  vec3 d=f-vec3(x,y,z); vec3 w=mix(1.-u,u,vec3(x,y,z)); r+=w.x*w.y*w.z*dot(normalize(g+1e-4),d);} return r*1.5; }
float worley3(vec3 p,int per,int seed){ ivec3 i=ivec3(floor(p)); vec3 f=fract(p); float m=1e9;
 for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec3 c=i+ivec3(x,y,z); c=ivec3(imod(c.x,per),imod(c.y,per),imod(c.z,per)); vec3 o=vec3(x,y,z)+hash3i(c+seed*77)-f; m=min(m,dot(o,o)); } return sqrt(m); }
float gnoise2(vec2 p, ivec2 per, int seed){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); vec2 u=f*f*f*(f*(f*6.-15.)+10.); float r=0.;
 for(int y=0;y<2;y++)for(int x=0;x<2;x++){ ivec2 c=i+ivec2(x,y); c=ivec2(imod(c.x,per.x),imod(c.y,per.y)); float a=hash3i(ivec3(c,seed)).x*6.2831853; vec2 d=f-vec2(x,y); vec2 w=mix(1.-u,u,vec2(x,y)); r+=w.x*w.y*dot(vec2(cos(a),sin(a)),d);} return r*1.42; }
vec3 worley2(vec2 p, ivec2 per, int seed){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); float a=9.,b=9.; float id=0.; 
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 c=i+ivec2(x,y); c=ivec2(imod(c.x,per.x),imod(c.y,per.y)); vec3 h=hash3i(ivec3(c,seed)); vec2 o=vec2(x,y)+h.xy-f; float d=dot(o,o); if(d<a){b=a;a=d;id=h.z;} else if(d<b) b=d; } return vec3(sqrt(a),sqrt(b),id); }
float fbm2(vec2 p, ivec2 per, int seed, int oct){ float a=.5,s=0.; for(int i=0;i<oct;i++){ s+=a*gnoise2(p,per,seed+i); p*=2.; per*=2; a*=.5; } return s; }
`;
// Sky panorama mapping: square-root elevation keeps detail near the horizon
export const PANO = `
vec2 dirToPano(vec3 d){ float e=asin(clamp(d.y,0.,1.))*0.63661977; return vec2(atan(d.x,-d.z)*0.15915494+0.5, sqrt(e)); }
vec3 panoToDir(vec2 uv){ float az=(uv.x-0.5)*6.2831853; float e=uv.y*uv.y*1.5707963; float c=cos(e); return vec3(sin(az)*c,sin(e),-cos(az)*c); }
`;
