// Quality presets. `auto` picks phone mode for touch devices; the game can also scale resolution to hold its frame rate.
export const QUALITY = {
  high: { name: 'high', N: 256, f32: true, panoW: 5120, panoStrips: 128, cloudSteps: 64, noise3D: 96, cloudShadow: 384, wakeRes: 1024, wakeSpan: 768, foamRes: 1024, foamSpan: 512, foamTex: 1024, oceanK: 3.2, shadow: 4096, msaa: 4, ao: true, aoHalf: true, reflect: 0.5, scale: 1, target: 60, particles: 9000, bloomLevels: 6 },
  medium: { name: 'medium', N: 256, f32: true, panoW: 4096, panoStrips: 96, cloudSteps: 48, noise3D: 64, cloudShadow: 256, wakeRes: 768, wakeSpan: 768, foamRes: 1024, foamSpan: 512, foamTex: 1024, oceanK: 2.6, shadow: 4096, msaa: 4, ao: true, aoHalf: true, reflect: 0.35, scale: 1, target: 60, particles: 6000, bloomLevels: 6 },
  phone: { name: 'phone', N: 128, f32: false, panoW: 1536, panoStrips: 72, cloudSteps: 24, noise3D: 48, cloudShadow: 128, wakeRes: 512, wakeSpan: 640, foamRes: 512, foamSpan: 384, foamTex: 512, oceanK: 1.7, shadow: 2048, msaa: 0, ao: false, aoHalf: true, reflect: 0, scale: 0.75, target: 30, particles: 2200, bloomLevels: 4 },
};
export function pickQuality(name) {
  if (name && QUALITY[name]) return { ...QUALITY[name] };
  const touch = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
  return { ...QUALITY[touch ? 'phone' : 'high'] };
}
