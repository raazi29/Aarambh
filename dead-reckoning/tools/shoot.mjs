// Captures the reference shots from the running dev server: node tools/shoot.mjs [shots] [outDir] [query]
import { createRequire } from 'node:module'; import fs from 'node:fs';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const [, , list = '1,2,3,4,5,6,7,8', out = 'shots', query = '', size = '1920x1080'] = process.argv; const [W, H] = size.split('x').map(Number); fs.mkdirSync(out, { recursive: true });
const b = await pw.chromium.launch(); let bad = 0;
for (const n of list.split(',')) {
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }); const log = []; p.on('console', m => { if (['error', 'warning'].includes(m.type())) log.push(m.text().slice(0, 1800)); }); p.on('pageerror', e => log.push('PAGEERROR ' + e.message));
  const t = Date.now(); await p.goto(`${process.env.BASE || 'http://localhost:5199'}/?shot=${n}&${query}`); try { await p.waitForFunction(() => window.__ready || window.__error, null, { timeout: 280000, polling: 250 }); } catch { log.push('TIMEOUT'); }
  const e = await p.evaluate(() => window.__error || (window.game && window.game.err) || ''); if (e) { log.push(String(e)); bad = 1; } if (process.env.T) console.log(JSON.stringify(await p.evaluate(() => window.__t))); await p.waitForTimeout(150); await p.screenshot({ path: `${out}/shot${n}.png`, timeout: 120000 }); console.log(`shot ${n}: ${((Date.now() - t) / 1000).toFixed(1)}s`, [...new Set(log)].slice(0, 6).join('\n')); await p.close();
}
await b.close(); process.exit(bad);
