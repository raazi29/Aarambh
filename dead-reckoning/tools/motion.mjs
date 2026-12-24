// Motion check: node tools/motion.mjs OUTDIR [clip,...]  Steps the live game, saves consecutive frames and flags jumps.
// clips: sea (chase, force 8), bow (bow-quarter, force 8), wake (chase, harbour), walk (first person on the main deck, force 8), storm (bridge, force 12)
import { createRequire } from 'node:module'; import fs from 'node:fs';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [, , out = 'motion', list = 'sea,bow,wake,walk,storm'] = process.argv; const base = process.env.BASE || 'http://localhost:5199'; fs.mkdirSync(out, { recursive: true });
const CLIPS = { sea: ['sea', 'chase', 37], bow: ['sea', 'bow', 37], wake: ['entry', 'chase', 15], walk: ['walk', 'walk', 37], storm: ['storm', 'bridge', 66] }; const N = 16, SUB = 3, DT = 1 / 30;
const b = await pw.chromium.launch(); let bad = 0;
for (const c of list.split(',')) {
  const [go, cam, kts] = CLIPS[c]; const p = await b.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 }); const errs = []; p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 300))); p.on('pageerror', e => errs.push(e.message));
  await p.goto(`${base}/?go=${go}&manual=1&q=medium&fixed`); await p.waitForFunction(() => window.__ready || window.__error, null, { timeout: 280000 });
  await p.evaluate(async ([cam, kts]) => { const g = window.game; g.w.kts = g.w.target = kts; g.setCam(cam); const R = g.render.bind(g); g.render = () => {}; for (let i = 0; i < 40; i++) { g.frame(0.1); if (i % 5 === 0) await new Promise(r => setTimeout(r, 0)); } g.render = R; document.getElementById('hud').style.display = 'none'; }, [cam, kts]);
  if (cam === 'walk') await p.keyboard.down('KeyW');
  const rows = [];
  for (let i = 0; i < N; i++) { rows.push(await p.evaluate(([n, dt, cam]) => { const g = window.game; for (let k = 0; k < n; k++) { if (k < n - 1) { const R = g.render; g.render = () => {}; g.frame(dt); g.render = R; } else g.frame(dt); } g.r.getContext().finish(); const s = g.state, d = 57.2958; return [s.heave, s.pitch * d, s.roll * d, g.camera.position.x + g.origin.x, g.camera.position.y, g.camera.position.z + g.origin.z]; }, [SUB, DT, cam])); await p.screenshot({ path: `${out}/${c}_${String(i).padStart(2, '0')}.png`, timeout: 120000 }); }
  // second differences: smooth motion has small ones, a jump or jitter shows up as an outlier
  const names = ['heave', 'pitch', 'roll', 'camX', 'camY', 'camZ']; const res = names.map((n, k) => { const v = rows.map(r => r[k]); const dd = []; for (let i = 2; i < v.length; i++) dd.push(Math.abs(v[i] - 2 * v[i - 1] + v[i - 2])); const mx = Math.max(...dd), md = dd.slice().sort((a, b) => a - b)[dd.length >> 1]; return `${n} ${(Math.max(...v) - Math.min(...v)).toFixed(2)} (kink ${mx.toFixed(3)}, usual ${md.toFixed(3)})`; });
  if (errs.length) bad = 1; console.log(`${c}: ${res.join(' | ')}${errs.length ? '\n  ERRORS ' + errs.slice(0, 4).join('\n') : ''}`); await p.close();
}
await b.close(); process.exit(bad);
