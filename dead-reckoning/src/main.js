import { LiveGame as Game } from './live.js';
const P = new URLSearchParams(location.search);
const msg = document.getElementById('loadmsg'), bar = document.getElementById('loadbar'), load = document.getElementById('load');
const T0 = performance.now(); window.__t = []; const progress = (f, m) => { window.__t.push([m, Math.round(performance.now() - T0)]); bar.style.width = `${Math.round(f * 100)}%`; if (m) msg.textContent = m; return new Promise(r => setTimeout(r, 0)); };
const opt = Object.fromEntries(P); if (!opt.q && !opt.shot) { try { opt.q = localStorage.getItem('dr-quality') || undefined; } catch { /* private mode */ } }
const game = (window.game = new Game(document.getElementById('gl'), opt));
game.init(progress).then(() => game.start()).then(() => { load.classList.add('off'); setTimeout(() => load.remove(), P.has('shot') ? 0 : 900); }).catch(e => { console.error(e); window.__error = String(e && e.stack || e); msg.textContent = 'This device could not start the simulator: ' + (e.message || e); });
