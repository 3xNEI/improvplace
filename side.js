// improvPLACE side view (2D): Pedro's templateSIDE layout grown procedurally.
// A frontal wall of buildings (his facades + facades grown from his walls/doors/windows), a floor strip,
// semi-transparent shadows (bunting, wires, the opposite street's roofline), coloured bunting in front,
// a hazy far row behind, ImprovPose walkers. Everything heavy is pre-rendered into chunk canvases once,
// so a frame is a few dozen draw calls (the 3D strip renderer needed ~3,400 and ran at 1.7 fps on the tablet).
// URL: ?seed= &pan=0.6 (m/s) &tod=morning|noon|evening|night|cycle &crowd=8 &res=1 &clean=1 &zoom=1 &still=1
const Q = new URLSearchParams(location.search);
let SEED = +(Q.get('seed') || (Date.now() % 100000));
let rs = SEED; const rnd = () => { rs |= 0; rs = rs + 0x6D2B79F5 | 0; let t = Math.imul(rs ^ rs >>> 15, 1 | rs); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rr = (a, b) => a + (b - a) * rnd(), pick = a => a[Math.floor(rnd() * a.length)];
const ZOOM = +(Q.get('zoom') || 0.8), PXM = 150 * ZOOM;   // design px per metre (design frame is 1080 tall)
const FL = 850;                                          // floor line (wall foot) in design px
const CH = 1024;                                         // chunk width, design px
const PAN = +(Q.get('pan') || 0.6) * PXM;                // camera px/s
const STILL = Q.has('still'), CLEAN = Q.has('clean');

// ---------- assets ----------
const DEF = {
  facades: ['citywalls-60', 'citywalls-67', 'citywalls-7', 'citywalls-72', 'citywalls-78', 'citywalls-97', 'citywalls-98'],
  walls: ['walls-1', 'walls-3', 'walls-6'], doors: ['doors-6', 'doors-8', 'doors-10'],
  windows: ['window-1', 'window-11', 'window-16', 'window-18', 'window-26'], floors: ['floors-1', 'floors-3'],
};
const IMG = {}, LIST = {};
const loadImg = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
async function loadAssets() {
  let idx = DEF; try { idx = await (await fetch('assets/index.json')).json(); } catch {}
  for (const k of Object.keys(DEF)) {
    LIST[k] = [];
    let names = idx[k] || DEF[k];
    if (k === 'facades' && names.length > 18) { const a = [...names]; names = []; while (names.length < 18 && a.length) names.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); }   // a random 18 of his 100 per seed
    await Promise.all(names.map(async n => { const i = await loadImg(`assets/${k}/${n}.png`); if (i) { IMG[k + '/' + n] = i; LIST[k].push(i); } }));
  }
}
let CAST = [];
async function loadCast() {
  try {
    const man = await (await fetch('assets/cast/manifest.json')).json();
    await Promise.all(man.map(async c => {
      c.sideList = c.sides && c.sides.length ? c.sides : [];             // every QA-passing side clip (build_cast.py)
      c.actList = c.actsAll && c.actsAll.length ? c.actsAll : Object.values(c.acts || {});
      if (!c.sideList.length && !c.actList.length) return;
      CAST.push(c);
    }));
  } catch (e) { console.warn('no cast', e); }
}
function actImg(a) { if (!a.img && !a.loading) { a.loading = true; loadImg('assets/cast/' + a.file).then(i => { a.img = i; }); } return a.img; }

// ---------- canvas ----------
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
let S = 1, VW = 1920;                                    // S: canvas px per design px; VW: view width in design px
function resize() {
  const res = +(Q.get('res') || 1), dpr = Math.min(2, devicePixelRatio || 1) * res;
  cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
  S = cv.height / 1080; VW = cv.width / S; CHUNKS.clear(); FAR.clear(); FG.clear(); floorPat = null;
  if (B.length) { B = []; bEnd = Math.floor(camX / CH) * CH - CH * 2; }
}
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };

// ---------- palettes / time of day ----------
const TINTS = ['#d9a25a', '#b89a78', '#c9b28a', '#9fae8a', '#c7aaa4', '#a9b6b8', '#d6c6a8', '#b08868', '#8fa3b8', '#c98f6a'];
const BUNT = [['#3f9a4f', '#e98a8a'], ['#3f9a4f', '#e98a8a', '#f2d16b'], ['#c0503a', '#e0a040', '#4a8fb0', '#7a5a9a'], ['#2f6fa0', '#f0f0e0']];
const TOD = {
  morning: { sky: ['#9ccbe0', '#e6f1f2'], grade: null, shade: 'rgba(30,40,70,.30)', haze: 'rgba(214,232,240,.55)' },
  noon: { sky: ['#6fb3d6', '#cfe6ef'], grade: null, shade: 'rgba(20,25,45,.36)', haze: 'rgba(200,225,238,.5)' },
  evening: { sky: ['#f0c23a', '#f3e48a'], grade: 'rgba(255,170,60,.18)', shade: 'rgba(70,30,20,.38)', haze: 'rgba(245,215,120,.5)' },
  night: { sky: ['#0d1430', '#2a3560'], grade: 'rgba(30,45,110,.55)', shade: 'rgba(5,8,25,.35)', haze: 'rgba(30,40,80,.55)' },
};
const TODS = Object.keys(TOD);
let tod = TOD[Q.get('tod')] ? Q.get('tod') : 'morning';

// ---------- world: buildings grown along x ----------
let B = [], bEnd = 0, BUNTS = [], WIRES = [], SHADOW = [], sEnd = 0;
function stoneFrame(g, x, y, w, h, t) {                  // Pedro's light stone jambs with a dark reveal
  g.fillStyle = '#d4d2cc'; g.fillRect(x - t, y - t, w + 2 * t, h + t);
  g.fillStyle = 'rgba(0,0,0,.06)'; for (let i = 0; i < (w + h) * 0.6; i++) g.fillRect(x - t + rnd() * (w + 2 * t), y - t + rnd() * (h + t), 1.5, 1.5);
  g.fillStyle = '#8e8c88'; g.fillRect(x, y, w, h);      // reveal
}
function growFacade(h) {                                 // one candidate front; returns {c, score}
  const w = Math.round(PXM * rr(7, 15) / 10) * 10, c = mk(w * S, h * S), g = c.getContext('2d'); g.scale(S, S);
  const wall = pick(LIST.walls), tint = pick(TINTS);
  const pat = g.createPattern(wall, 'repeat'); const k = (PXM * 3) / wall.width;
  g.save(); g.scale(k, k); g.fillStyle = pat; g.fillRect(0, 0, w / k, h / k); g.restore();
  g.globalCompositeOperation = 'multiply'; g.globalAlpha = rr(0.35, 0.8); g.fillStyle = tint; g.fillRect(0, 0, w, h); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  const plinth = PXM * rr(0.6, 1.1);                    // grey base band, as in his citywalls
  if (rnd() < 0.7) { g.save(); g.beginPath(); g.rect(0, h - plinth, w, plinth); g.clip(); g.scale(k, k); g.fillStyle = g.createPattern(pick(LIST.walls), 'repeat'); g.fillRect(0, (h - plinth) / k, w / k, plinth / k); g.restore(); g.fillStyle = 'rgba(150,150,150,.35)'; g.fillRect(0, h - plinth, w, plinth); }
  g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, w, PXM * 0.12);           // cornice shadow line
  g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, w, PXM * 0.05);
  // openings on a grid: doors on the ground, windows in rows; autoQC scores rhythm and coverage
  const bay = PXM * rr(1.8, 2.6), nb = Math.max(2, Math.floor(w / bay)), m = (w - nb * bay) / 2;
  const doorEvery = rnd() < 0.5 ? 2 : 3, dOff = Math.floor(rnd() * doorEvery), rows = Math.max(0, Math.floor((h - PXM * 3.2) / (PXM * 3)));
  const dImg = pick(LIST.doors), wImg = pick(LIST.windows), wImg2 = rnd() < 0.3 ? pick(LIST.windows) : wImg;
  let area = 0, nDoor = 0;
  for (let i = 0; i < nb; i++) {
    const cx = m + bay * (i + 0.5);
    if ((i + dOff) % doorEvery === 0) {                  // door
      const dh = PXM * rr(2.2, 2.5), dw = dh * dImg.width / dImg.height;
      stoneFrame(g, cx - dw / 2, h - dh, dw, dh, PXM * 0.16); g.drawImage(dImg, cx - dw / 2 + PXM * 0.05, h - dh + PXM * 0.05, dw - PXM * 0.05, dh - PXM * 0.05);
      area += dw * dh; nDoor++;
    } else if (h - plinth > PXM * 2.4 && rnd() < 0.8) { // ground-floor window
      const wh = PXM * 1.3, ww = wh * wImg.width / wImg.height, y = h - PXM * 2.5;
      g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(cx - ww / 2 + PXM * 0.07, y + PXM * 0.09, ww, wh);
      g.drawImage(wImg, cx - ww / 2, y, ww, wh); area += ww * wh;
    }
    for (let r = 0; r < rows; r++) {                     // upper rows
      const im = r % 2 ? wImg2 : wImg, wh = PXM * 1.45, ww = wh * im.width / im.height, y = h - PXM * (3.2 + 3 * r) - wh - PXM * 0.6;
      if (y < PXM * 0.4) break;
      g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(cx - ww / 2 + PXM * 0.07, y + PXM * 0.09, ww, wh);
      g.drawImage(im, cx - ww / 2, y, ww, wh); area += ww * wh;
    }
  }
  const cov = area / (w * h), score = -Math.abs(cov - 0.22) * 4 - (nDoor === 0 ? 1 : 0) - Math.abs(m) / PXM * 0.2 + rnd() * 0.1;
  return { c, w, score };
}
function growBuilding(x0) {
  const h = PXM * pick([4.2, 4.8, 6, 7.5, 9, 10.5]) * rr(0.95, 1.05);
  if (LIST.facades.length && rnd() < 0.3) {              // one of Pedro's facades as is
    const img = pick(LIST.facades), hh = PXM * rr(6.5, 8), w = img.width * hh / img.height, c = mk(w * S, hh * S), g = c.getContext('2d');
    g.drawImage(img, 0, 0, c.width, c.height); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, c.width, PXM * 0.1 * S);
    return { x0, w, h: hh, c, kind: 'pedro' };
  }
  let best = null; for (let i = 0; i < 10; i++) { const f = growFacade(h); if (!best || f.score > best.score) best = f; }   // pollinate, keep the fittest
  return { x0, w: best.w, h, c: best.c, kind: 'grown' };
}
function ensureWorld(xMax) {
  while (bEnd < xMax) { const b = growBuilding(bEnd); B.push(b); bEnd += b.w + (rnd() < 0.25 ? PXM * rr(0.3, 1.2) : 0); }
  while (sEnd < xMax) {                                  // opposite roofline shadow: steps with 45° ends (templateSIDE2)
    const len = PXM * rr(5, 14), y = rnd() < 0.25 ? 1300 : rr(150, 900);
    SHADOW.push({ x: sEnd, len, y }); sEnd += len;
  }
}
// bunting and wires: placed per chunk so they are deterministic per chunk index
function chunkDeco(ci) {
  let s = SEED * 7 + ci * 9973; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const out = { bunt: [], wires: [] }, x0 = ci * CH;
  if (r() < 0.5) for (let n = 0, N = 1 + Math.floor(r() * 2); n < N; n++) {
    const a = x0 + r() * CH, len = PXM * (5 + r() * 7);
    out.bunt.push({ x1: a, y1: 40 + r() * 220, x2: a + len, y2: 40 + r() * 220, sag: 60 + r() * 140, pal: BUNT[Math.floor(r() * BUNT.length)], sz: 26 + r() * 10 });
  }
  if (r() < 0.45) { const a = x0 + r() * CH; out.wires.push({ x1: a, y1: 250 + r() * 200, x2: a + PXM * (6 + r() * 10), y2: 250 + r() * 200, sag: 40 + r() * 120, n: 1 + Math.floor(r() * 3) }); }
  return out;
}
const cat = (d, t) => [d.x1 + (d.x2 - d.x1) * t, d.y1 + (d.y2 - d.y1) * t + d.sag * 4 * t * (1 - t)];
function drawBunting(g, d, dx, dy, shadow) {
  const L = Math.hypot(d.x2 - d.x1, d.y2 - d.y1), n = Math.max(4, Math.floor(L / (d.sz * 1.15)));
  g.lineWidth = 2; g.strokeStyle = shadow ? 'rgba(0,0,0,1)' : '#2b2420'; g.beginPath();
  for (let i = 0; i <= 40; i++) { const [x, y] = cat(d, i / 40); i ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy); } g.stroke();
  for (let i = 0; i < n; i++) {
    const [ax, ay] = cat(d, i / n), [bx, by] = cat(d, (i + 0.85) / n), mx = (ax + bx) / 2, my = (ay + by) / 2;
    g.fillStyle = shadow ? '#000' : d.pal[i % d.pal.length]; g.beginPath(); g.moveTo(ax + dx, ay + dy); g.lineTo(bx + dx, by + dy); g.lineTo(mx + dx + 2, my + dy + d.sz); g.closePath(); g.fill();
    if (!shadow) { g.strokeStyle = 'rgba(40,30,25,.6)'; g.lineWidth = 1; g.stroke(); }
  }
}
function drawWire(g, d, dx, dy, shadow) {
  g.strokeStyle = shadow ? '#000' : '#1d1a18'; g.lineWidth = shadow ? 3 : 2.5;
  for (let k = 0; k < d.n; k++) { g.beginPath(); for (let i = 0; i <= 30; i++) { const [x, y] = cat({ ...d, sag: d.sag + k * 18, y1: d.y1 + k * 6 }, i / 30); i ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy); } g.stroke(); }
}
const LIGHT = [150, 300];                                // shadow offset of things in front of the wall (design px)

// ---------- chunk layers (pre-rendered) ----------
const CHUNKS = new Map(), FAR = new Map(), FG = new Map();
function wallChunk(ci) {
  if (CHUNKS.has(ci)) return CHUNKS.get(ci);
  const x0 = ci * CH, c = mk(CH * S, 1080 * S), g = c.getContext('2d');
  for (const b of B) if (b.x0 < x0 + CH && b.x0 + b.w > x0) {
    g.drawImage(b.c, (b.x0 - x0) * S, (FL - b.h) * S);
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect((b.x0 - x0) * S, (FL - b.h) * S, 3 * S, b.h * S);   // seam
  }
  // shadows of bunting and wires from this and the neighbouring chunks, clipped to the walls
  g.save(); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.28; g.scale(S, S);
  const sh = mk(CH * S, 1080 * S), sg = sh.getContext('2d'); sg.scale(S, S);
  for (let k = ci - 2; k <= ci; k++) { const d = chunkDeco(k); d.bunt.forEach(b => drawBunting(sg, b, LIGHT[0] - x0, LIGHT[1], true)); d.wires.forEach(w => drawWire(sg, w, LIGHT[0] - x0, LIGHT[1] * 0.8, true)); }
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(sh, 0, 0); g.restore();
  CHUNKS.set(ci, c); if (CHUNKS.size > 8) CHUNKS.delete(CHUNKS.keys().next().value);
  return c;
}
function fgChunk(ci) {
  if (FG.has(ci)) return FG.get(ci);
  const x0 = ci * CH, c = mk((CH + 900) * S, 600 * S), g = c.getContext('2d'); g.scale(S, S);
  const d = chunkDeco(ci); d.wires.forEach(w => drawWire(g, w, -x0, 0, false)); d.bunt.forEach(b => drawBunting(g, b, -x0, 0, false));
  FG.set(ci, c); if (FG.size > 8) FG.delete(FG.keys().next().value); return c;
}
function farChunk(ci) {                                   // hazy row of Pedro's facades, further up the hill
  if (FAR.has(ci)) return FAR.get(ci);
  let s = SEED * 3 + ci * 7919; const r = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  const c = mk(CH * S, 1080 * S), g = c.getContext('2d'); let x = -r() * 300;
  while (x < CH && LIST.facades.length) {
    const img = LIST.facades[Math.floor(r() * LIST.facades.length)], h = 240 + r() * 150, w = img.width * h / img.height, base = 330 + r() * 70;
    g.drawImage(img, x * S, (base - h) * S, w * S, h * S); x += w - 4;
  }
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = TOD[tod].haze; g.fillRect(0, 0, c.width, c.height);
  FAR.set(ci, c); if (FAR.size > 8) FAR.delete(FAR.keys().next().value); return c;
}
let floorPat = null;
function floorPattern() {
  if (floorPat) return floorPat;
  const f = pick(LIST.floors), k = (PXM * 2.4) / f.width, c = mk(f.width * k * S, f.height * k * S * 0.45), g = c.getContext('2d');
  g.drawImage(f, 0, 0, c.width, c.height); floorPat = ctx.createPattern(c, 'repeat'); return floorPat;
}

// ---------- walkers ----------
let W = [];
function spawn(x) {
  const c = pick(CAST), dir = rnd() < 0.5 ? 1 : -1, lane = rr(FL + 50, 1050);
  const side = c.sideList.length ? pick(c.sideList) : null;            // a different clip for every walker
  const w = { c, x, lane, dir, side, v: rr(0.8, 1.15), t: rnd() * 10, mode: side ? 'walk' : 'act', until: 1e9 };
  if (!side) w.act = pick(c.actList);                                   // characters with walks on hold perform in place
  if (side) actImg(side); return w;
}
function drawWalker(w, camX, time) {
  const persp = 0.85 + 0.25 * (w.lane - FL) / (1080 - FL);
  const cl = w.mode === 'act' ? w.act : w.side; if (!cl || !actImg(cl)) return;
  const k = (w.c.heightM * PXM * persp) / cl.stand, fps = cl.fps || 12;
  const f = Math.floor(w.t * fps) % cl.frames;
  const sx = (w.x - camX) * S, sy = w.lane * S, dw = cl.cellW * k * S, dh = cl.cellH * k * S;
  if (sx + dw < 0 || sx - dw > cv.width) return;
  ctx.fillStyle = 'rgba(25,15,8,.28)'; ctx.beginPath(); ctx.ellipse(sx, sy, PXM * 0.32 * persp * S, PXM * 0.07 * persp * S, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(sx, sy - cl.groundY * k * S);
  if (w.mode !== 'act' && (w.dir < 0) === (cl.facing !== 'left')) ctx.scale(-1, 1);
  ctx.drawImage(cl.img, f * cl.cellW, 0, cl.cellW, cl.cellH, -dw / 2, 0, dw, dh); ctx.restore();
}

// ---------- frame ----------
let camX = 0, last = 0, T0 = 0, fpsN = 0, fpsT = 0, fpsV = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now; T0 += dt;
  if (Q.get('tod') === 'cycle') { const t2 = TODS[Math.floor(T0 / 40) % TODS.length]; if (t2 !== tod) { tod = t2; FAR.clear(); } }
  camX += PAN * dt; ensureWorld(camX + VW + CH * 2);
  const T = TOD[tod], H = cv.height;
  // sky
  const sk = ctx.createLinearGradient(0, 0, 0, FL * S); sk.addColorStop(0, T.sky[0]); sk.addColorStop(1, T.sky[1]); ctx.fillStyle = sk; ctx.fillRect(0, 0, cv.width, FL * S);
  // far row (parallax .45)
  const fx = camX * 0.45; for (let ci = Math.floor(fx / CH); ci * CH < fx + VW; ci++) ctx.drawImage(farChunk(ci), Math.round((ci * CH - fx) * S), 0);
  // wall (parallax 1)
  for (let ci = Math.floor(camX / CH); ci * CH < camX + VW; ci++) ctx.drawImage(wallChunk(ci), Math.round((ci * CH - camX) * S), 0);
  // floor
  ctx.save(); ctx.translate(-((camX * S) % 4096), 0); ctx.fillStyle = floorPattern(); ctx.fillRect(0, FL * S, cv.width + 4096, H - FL * S); ctx.restore();
  const ao = ctx.createLinearGradient(0, FL * S, 0, (FL + 60) * S); ao.addColorStop(0, 'rgba(0,0,0,.35)'); ao.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = ao; ctx.fillRect(0, FL * S, cv.width, 60 * S);
  // walkers
  if (CAST.length) {
    while (W.length < +(Q.get('crowd') || 8)) W.push(spawn(camX + rr(-200, VW + 400)));
    for (const w of W) {
      w.t += dt;
      if (w.mode === 'walk') { const sd = w.side, k = (w.c.heightM * PXM * (0.85 + 0.25 * (w.lane - FL) / (1080 - FL))) / sd.stand; w.x += w.dir * (sd.speed || 6) * (sd.fps || 12) * k * dt; if (rnd() < dt * 0.04 && w.c.actList.length) { w.mode = 'act'; w.act = pick(w.c.actList); w.until = w.t + rr(3, 6); } }
      else if (w.t > w.until && w.side) { w.mode = 'walk'; if (rnd() < 0.5) w.side = pick(w.c.sideList); }
      else if (!w.side && w.t > w.next) { w.act = pick(w.c.actList); w.next = w.t + rr(4, 8); }
      if (w.next === undefined) w.next = w.t + rr(4, 8);
    }
    W = W.filter(w => w.x > camX - 600 && w.x < camX + VW + 900);
    W.sort((a, b) => a.lane - b.lane).forEach(w => drawWalker(w, camX, T0));
  }
  // opposite roofline shadow over wall, floor and people (one path)
  ctx.fillStyle = T.shade; ctx.beginPath(); ctx.moveTo(-50, H); let py = null;
  for (const s of SHADOW) {
    if (s.x + s.len < camX - 1500 || s.x > camX + VW + 1500) continue;
    const x = (s.x - camX) * S; if (py === null) py = s.y;
    ctx.lineTo(x, py * S); ctx.lineTo(x + Math.abs(py - s.y) * S, s.y * S); ctx.lineTo((s.x + s.len - camX) * S, s.y * S); py = s.y;
  }
  ctx.lineTo(cv.width + 50, H); ctx.closePath(); ctx.fill();
  // foreground bunting and wires (parallax 1.15)
  const gx = camX * 1.15; for (let ci = Math.floor(gx / CH) - 1; ci * CH < gx + VW; ci++) ctx.drawImage(fgChunk(ci), Math.round((ci * CH - gx) * S), 0);
  if (T.grade) { ctx.fillStyle = T.grade; ctx.fillRect(0, 0, cv.width, H); }
  // hud
  fpsN++; if (now - fpsT > 1000) { fpsV = fpsN * 1000 / (now - fpsT); fpsN = 0; fpsT = now; }
  if (!CLEAN) { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, 420 * S, 34 * S); ctx.fillStyle = '#fff'; ctx.font = `${18 * S}px system-ui`; ctx.fillText(`improvPLACE side · seed ${SEED} · ${tod} · ${fpsV.toFixed(0)} fps`, 10 * S, 23 * S); }
  window.__fps = fpsV;
  if (!STILL) requestAnimationFrame(frame);
}
addEventListener('resize', resize);
addEventListener('click', () => document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}));
(async () => {
  await Promise.all([loadAssets(), loadCast()]); resize(); rs = SEED;
  ensureWorld(VW + CH * 3);
  if (STILL) { frame(performance.now()); frame(performance.now() + 16); } else requestAnimationFrame(frame);
})();
