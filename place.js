// improvPLACE: procedural streets grown from Pedro's hand-drawn atoms, walked by the ImprovPose cast.
// Walls are drawn as thin vertical strips in true perspective, so the camera can turn and
// streets can bend (more than one vanishing point), as in his templatePOV studies.
// Keys: space pause · N next experiment · H hide HUD · F fullscreen · arrows speed.
// URL: ?seed=7 &exp=3 (preset index) &cycle=40 (new experiment every 40 s) &still=1 &clean=1 &res=1 (render scale) &s=14 (start metres)
'use strict';
const Q = new URLSearchParams(location.search);
let SEED = +(Q.get('seed') || (Date.now() % 100000));
const STILL = Q.has('still');
const CYCLE = +(Q.get('cycle') || 0);
let EXP = Q.has('exp') ? +Q.get('exp') : -1;
if (Q.has('clean')) document.body.classList.add('clean');

// ---------- seeded random ----------
let _s = 1;
function srand(s) { _s = (s >>> 0) || 1; }
function rnd() { _s ^= _s << 13; _s >>>= 0; _s ^= _s >> 17; _s ^= _s << 5; _s >>>= 0; return _s / 4294967296; }
const rr = (a, b) => a + (b - a) * rnd();
const pick = a => a[Math.floor(rnd() * a.length)];
const mrand = (a, b) => a + (b - a) * Math.random();

// ---------- experiment presets ----------
const LIGHTS = [
  { name: 'morning', sky: ['#8fc0d8', '#c4e0ec', '#efe3cf'], fog: [196, 224, 236], k: 1.1, sh: 0.30, tint: null },
  { name: 'noon', sky: ['#6fb0dc', '#b8dcf0', '#e8eef0'], fog: [200, 226, 240], k: 0.45, sh: 0.26, tint: null },
  { name: 'golden hour', sky: ['#7aa6c8', '#f0c890', '#f6a860'], fog: [240, 200, 150], k: 1.7, sh: 0.34, tint: ['#ffb060', 0.22] },
  { name: 'dusk', sky: ['#2c3160', '#8a5a78', '#f08a5a'], fog: [150, 110, 120], k: 2.2, sh: 0.30, tint: ['#5a4a90', 0.3], lamps: true },
];
const STREETS = [
  { name: 'straight', w: [5.5, 8], bendP: 0.08, bend: 0.08, h: 1 },
  { name: 'winding', w: [5, 7.5], bendP: 0.6, bend: 0.3, h: 1 },
  { name: 'alley', w: [3.6, 4.6], bendP: 0.35, bend: 0.22, h: 1.25 },
  { name: 'avenue', w: [9, 11.5], bendP: 0.2, bend: 0.12, h: 1.15 },
];
const PROPS = [
  { name: 'quiet', wire: 0.2, bunting: 0, awning: 0.1 },
  { name: 'wired', wire: 0.9, bunting: 0.15, awning: 0.25 },
  { name: 'festival', wire: 0.9, bunting: 0.85, awning: 0.3 },
  { name: 'market', wire: 0.5, bunting: 0.3, awning: 0.75 },
];
const CROWDS = [{ name: 'empty', n: 3 }, { name: 'some people', n: 10 }, { name: 'busy', n: 22 }];
let P = { light: LIGHTS[0], street: STREETS[0], props: PROPS[1], crowd: CROWDS[1] };
function choosePreset(i) {
  if (i < 0) { srand(SEED * 7 + 1); P = { light: pick(LIGHTS), street: pick(STREETS), props: pick(PROPS), crowd: pick(CROWDS) }; return; }
  // walk the grid so consecutive experiments change more than one thing
  P = { light: LIGHTS[i % 4], street: STREETS[(i * 3 + 1) % 4], props: PROPS[(i * 5 + 2) % 4], crowd: CROWDS[(i * 2 + 1) % 3] };
}

// ---------- atoms ----------
const A = {
  facades: ['citywalls-7', 'citywalls-60', 'citywalls-67', 'citywalls-72', 'citywalls-78', 'citywalls-97', 'citywalls-98'],
  windows: ['window-1', 'window-11', 'window-16', 'window-18', 'window-26'],
  doors: ['doors-6', 'doors-8', 'doors-10'],
  walls: ['walls-1', 'walls-3', 'walls-6'],
  floors: ['floors-1', 'floors-3'],
};
const IMG = {};
const loadImg = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
async function load(dir, name) { IMG[name] = await loadImg(`assets/${dir}/${name}.png`); }

// ---------- cast (ImprovPose characters) ----------
let CAST = [];
async function loadCast() {
  try {
    const man = await (await fetch('assets/cast/manifest.json')).json();
    for (const c of man) {
      for (const v of Object.keys(c.walk)) { const w = c.walk[v]; w.img = await loadImg('assets/cast/' + w.file); }
      if (Object.values(c.walk).every(w => w.img)) CAST.push(c);
    }
  } catch (e) { console.warn('no cast', e); }
}
function actImg(a) {                       // in-place action strips load only when first used
  if (!a.img && !a.loading) { a.loading = true; loadImg('assets/cast/' + a.file).then(i => { a.img = i; }); }
  return a.img;
}

// ---------- grown facades (pollination: many candidates, autoQC keeps the survivors) ----------
const TINTS = ['#c98a3a', '#a58b6c', '#b8a07c', '#8e9a7a', '#b49a96', '#9aa6a8', '#c4b49a', '#a07858'];
function growFacade() {
  const W = 1500, H = 600, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const split = rr(0.38, 0.55) * H;
  const band = (y0, y1, tex, tint, a) => {
    g.drawImage(IMG[tex], 0, 0, IMG[tex].width, IMG[tex].height * 0.6, 0, y0, W, y1 - y0);
    g.globalAlpha = a; g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(0, y0, W, y1 - y0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  };
  band(0, split, pick(A.walls), pick(TINTS), rr(0.35, 0.8));
  band(split, H, pick(A.walls), pick(TINTS), rr(0.2, 0.7));
  if (rnd() < 0.5) band(H - rr(50, 110), H, 'walls-1', '#9a9a9a', 0.3);
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, W, 14);
  const wins = [];
  const shadowed = (img, x, y, w, h, isWin) => {
    g.fillStyle = 'rgba(30,20,10,.28)'; g.fillRect(x + w * 0.08, y + h * 0.05, w, h);
    g.drawImage(img, x, y, w, h); if (isWin) wins.push([x / W, y / H, w / W, h / H]);
  };
  const occ = [];
  const nd = rnd() < 0.25 ? 2 : 1;
  for (let i = 0; i < nd; i++) {
    const dh = (H - split) * rr(0.62, 0.8), fw = dh * 0.7, x = rr(0.08, 0.86) * W;
    if (occ.some(o => Math.abs(o - x) < fw * 1.4)) continue;
    occ.push(x);
    shadowed(IMG['doors-1-frame'], x - fw / 2, H - dh, fw, dh);
    g.drawImage(IMG[pick(A.doors)], x - fw * 0.36, H - dh * 0.9, fw * 0.62, dh * 0.9);
  }
  const placeRow = (y0, y1, img, n, avoid) => {
    const wh = (y1 - y0) * rr(0.55, 0.75), ww = wh * img.width / img.height;
    const yy = y0 + (y1 - y0 - wh) * rr(0.35, 0.55);
    let put = 0;
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) / n * W;
      if (avoid.some(o => Math.abs(o - x) < ww * 1.2 + 80)) continue;
      shadowed(img, x - ww / 2, yy, ww, wh, true); put++;
    }
    return put * ww * wh;
  };
  let area = placeRow(8, split, IMG[pick(A.windows)], Math.floor(rr(3, 8)), []);
  area += placeRow(split, H, IMG[pick(A.windows)], Math.floor(rr(2, 6)), occ);
  const ratio = area / (W * H);
  const score = (occ.length ? 1 : 0) - Math.abs(ratio - 0.18) * 4;
  return { canvas: c, score, aspect: W / H, wins };
}
// night version of a facade: window glass glows warm (for dusk experiments)
function litVersion(f) {
  if (f.lit) return f.lit;
  const src = f.canvas, c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d'); g.drawImage(src, 0, 0);
  const wins = f.wins || [];
  g.globalCompositeOperation = 'screen';
  for (const [x, y, w, h] of wins) if (Math.random() < 0.6) {
    const gr = g.createRadialGradient((x + w / 2) * c.width, (y + h / 2) * c.height, 2, (x + w / 2) * c.width, (y + h / 2) * c.height, Math.max(w * c.width, h * c.height) * 0.8);
    gr.addColorStop(0, 'rgba(255,190,90,.85)'); gr.addColorStop(1, 'rgba(255,150,60,0)');
    g.fillStyle = gr; g.fillRect((x - w * 0.3) * c.width, (y - h * 0.3) * c.height, w * 1.6 * c.width, h * 1.6 * c.height);
  }
  return (f.lit = c);
}

// ---------- world ----------
const LIB = [];
let GROWN = 0, KEPT = 0;
let modules = [], camS = 0, speed = 1.4, paused = STILL;
const SUN = { k: 1, side: 1 };

function buildLibrary() {
  if (LIB.length) return;                     // grown once per page; experiments reuse it
  for (const f of A.facades) if (IMG[f]) LIB.push({ canvas: IMG[f], aspect: IMG[f].width / IMG[f].height, pedro: true, wins: null });
  const cand = [];
  for (let i = 0; i < 40; i++) cand.push(growFacade());
  cand.sort((a, b) => b.score - a.score);
  GROWN = cand.length; KEPT = 14;
  for (const c of cand.slice(0, KEPT)) LIB.push(c);
  for (const f of LIB) f.canvas = small(f.canvas);
}
function small(src) {
  if (src.width <= TEXW) return src;
  const c = document.createElement('canvas'); c.width = TEXW; c.height = Math.round(src.height * TEXW / src.width);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c;
}

function building(len, side) {
  const fac = pick(LIB.filter(f => !f.pedro || !P.light.lamps || true));
  const floors = rnd() < 0.7 ? 2 : 3;
  const h = (floors === 2 ? rr(6.4, 7.6) : rr(9.5, 11)) * P.street.h;
  const fw = h * fac.aspect;
  return { fac, h, len, side, setback: rnd() < 0.15 ? rr(0.8, 2) : rr(0, 0.35),
    u0: rnd() * Math.max(0, 1 - len / fw), fw, gap: false, awning: rnd() < P.props.awning };
}

function addModule() {
  const prev = modules[modules.length - 1];
  const start = prev ? prev.end : { x: 0, z: -6 };
  const dir = prev ? prev.dir + (rnd() < P.street.bendP ? rr(-P.street.bend, P.street.bend) : 0) : 0;
  const len = rr(7, 15);
  const w = prev && rnd() < 0.7 ? prev.w : rr(...P.street.w);
  const m = { start, dir, len, w, end: { x: start.x + Math.sin(dir) * len, z: start.z + Math.cos(dir) * len },
    s0: prev ? prev.s0 + prev.len : 0, sides: {} };
  for (const side of [-1, 1]) {
    const b = building(len, side);
    if (rnd() < 0.1) { b.gap = true; b.setback = rr(3, 6); b.h = rr(5, 9); b.awning = false; }
    m.sides[side] = b;
  }
  m.wire = rnd() < P.props.wire; m.bunting = rnd() < P.props.bunting; m.wireT = rr(0.2, 0.8);
  m.lamp = rnd() < 0.5; m.lampT = rr(0.2, 0.8); m.lampSide = rnd() < 0.5 ? -1 : 1;
  modules.push(m);
}

function wallPt(m, t, side, out) {
  const nx = Math.cos(m.dir) * side, nz = -Math.sin(m.dir) * side;
  const off = m.w / 2 + out;
  return { x: m.start.x + Math.sin(m.dir) * t + nx * off, z: m.start.z + Math.cos(m.dir) * t + nz * off };
}

// ---------- camera ----------
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
let W = 0, H = 0, F = 0, HOR = 0;
const cam = { x: 0, y: 1.6, z: 0, yaw: 0 };
function resize() {
  const dpr = Q.has('res') ? +Q.get('res') : Math.min(1.5, window.devicePixelRatio || 1);
  W = cv.width = Math.round(innerWidth * dpr); H = cv.height = Math.round(innerHeight * dpr);
  F = Math.max(W, H * 1.6) * 0.62; HOR = H * 0.6;
}
function moduleAt(s) {
  for (const m of modules) if (s >= m.s0 && s <= m.s0 + m.len) return m;
  return s < modules[0].s0 ? modules[0] : modules[modules.length - 1];
}
function pathAt(s, lat = 0) {
  const m = moduleAt(s), t = Math.max(0, Math.min(m.len, s - m.s0));
  return { x: m.start.x + Math.sin(m.dir) * t + Math.cos(m.dir) * lat, z: m.start.z + Math.cos(m.dir) * t - Math.sin(m.dir) * lat, m };
}
function toCam(x, y, z) {
  const dx = x - cam.x, dz = z - cam.z, c = Math.cos(cam.yaw), s = Math.sin(cam.yaw);
  return { x: dx * c - dz * s, y: y - cam.y, z: dx * s + dz * c };
}
const NEAR = 0.25;
function proj(p) { return { x: W / 2 + F * p.x / p.z, y: HOR - F * p.y / p.z, z: p.z }; }
function polyScreen(pts) {
  const c = pts.map(p => toCam(p.x, p.y, p.z)), out = [];
  for (let i = 0; i < c.length; i++) {
    const a = c[i], b = c[(i + 1) % c.length];
    if (a.z >= NEAR) out.push(a);
    if ((a.z >= NEAR) !== (b.z >= NEAR)) {
      const t = (NEAR - a.z) / (b.z - a.z);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: NEAR });
    }
  }
  return out.map(proj);
}
function fillPoly(pts, style, stroke, lw) {
  const s = polyScreen(pts); if (s.length < 3) return;
  ctx.beginPath(); ctx.moveTo(s[0].x, s[0].y); for (const p of s) ctx.lineTo(p.x, p.y); ctx.closePath();
  ctx.fillStyle = style; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
}
const fogA = z => Math.min(0.85, Math.max(0, (z - 25) / 110));

// ---------- textured wall: vertical strips ----------
function shaded(tex, shade) {
  if (shade <= 0.03) return tex;
  const key = '_sh' + shade; if (tex[key]) return tex[key];
  const c = document.createElement('canvas'); c.width = tex.width; c.height = tex.height; const g = c.getContext('2d');
  g.drawImage(tex, 0, 0); g.fillStyle = `rgba(25,15,10,${shade})`; g.fillRect(0, 0, c.width, c.height);
  return (tex[key] = c);
}
function wallStrips(a, b, h, tex, u0, u1, shade, lowShadowH) {
  const ca = toCam(a.x, 0, a.z), cb = toCam(b.x, 0, b.z);
  if (ca.z < NEAR && cb.z < NEAR) return;
  const pa = ca.z > NEAR ? W / 2 + F * ca.x / ca.z : null, pb = cb.z > NEAR ? W / 2 + F * cb.x / cb.z : null;
  if (pa !== null && pb !== null && Math.max(pa, pb) < 0) return;
  if (pa !== null && pb !== null && Math.min(pa, pb) > W) return;
  let n = pa !== null && pb !== null ? Math.ceil(Math.abs(pb - pa) / STRIP) : 260;
  n = Math.max(2, Math.min(420, n));
  const tw = tex.width, th = tex.height, fog = P.light.fog;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n;
    const c0x = ca.x + (cb.x - ca.x) * t0, c0z = ca.z + (cb.z - ca.z) * t0;
    const c1x = ca.x + (cb.x - ca.x) * t1, c1z = ca.z + (cb.z - ca.z) * t1;
    if (c0z < NEAR || c1z < NEAR) continue;
    const x0 = W / 2 + F * c0x / c0z, x1 = W / 2 + F * c1x / c1z;
    if (Math.max(x0, x1) < 0 || Math.min(x0, x1) > W) continue;
    const zm = (c0z + c1z) / 2;
    const yb = HOR + F * cam.y / zm, yt = HOR - F * (h - cam.y) / zm;
    let u = u0 + (u1 - u0) * (t0 + t1) / 2; u -= Math.floor(u);
    const sx = Math.min(tw - 2, u * tw), sw = Math.max(1, Math.abs(u1 - u0) * tw / n);
    const L = Math.max(-2, Math.min(x0, x1)), R = Math.min(W + 2, Math.max(x0, x1) + 0.8);
    // crop to the screen: near the camera a strip can be tens of thousands of px tall, which mobile GPUs rasterise in full
    const vt = Math.max(0, yt), vb = Math.min(H, yb); if (vb <= vt) continue;
    const sy0 = (vt - yt) / (yb - yt) * th, sy1 = (vb - yt) / (yb - yt) * th;
    ctx.drawImage(tex, sx, sy0, Math.min(sw, tw - sx), Math.max(0.5, sy1 - sy0), L, vt, R - L, vb - vt);
    const Li = Math.round(L), Ri = Math.round(Math.min(W + 2, Math.max(x0, x1))), wI = Ri - Li;
    if (wI <= 0) continue;
    if (shade > 0.03) { ctx.fillStyle = `rgba(25,15,10,${shade})`; ctx.fillRect(Li, vt, wI, vb - vt); }
    if (lowShadowH > 0) { const ys = Math.max(vt, HOR - F * (Math.min(h, lowShadowH) - cam.y) / zm); if (vb > ys) { ctx.fillStyle = `rgba(25,15,10,${P.light.sh})`; ctx.fillRect(Li, ys, wI, vb - ys); } }
    const fa = fogA(zm); if (fa > 0) { ctx.fillStyle = `rgba(${fog},${fa})`; ctx.fillRect(Li, vt, wI, vb - vt); }
  }
}
let STRIP = 3, VIEW = 140, TEXW = 900;

// ---------- textured floor ----------
let FLOOR = null, PAT = null, FLOORCELL = 1;
function tri(p0, p1, p2, u0, v0, u1, v1, u2, v2) {
  const cx = (p0.x + p1.x + p2.x) / 3, cy = (p0.y + p1.y + p2.y) / 3, g = q => ({ x: q.x + Math.sign(q.x - cx) * 0.7, y: q.y + Math.sign(q.y - cy) * 0.7 });
  const a = g(p0), b = g(p1), c = g(p2);
  const d = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1); if (!d) return;
  ctx.save(); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.closePath(); ctx.clip();
  ctx.setTransform(
    (p0.x * (v1 - v2) + p1.x * (v2 - v0) + p2.x * (v0 - v1)) / d, (p0.y * (v1 - v2) + p1.y * (v2 - v0) + p2.y * (v0 - v1)) / d,
    (p0.x * (u2 - u1) + p1.x * (u0 - u2) + p2.x * (u1 - u0)) / d, (p0.y * (u2 - u1) + p1.y * (u0 - u2) + p2.y * (u1 - u0)) / d,
    (p0.x * (u1 * v2 - u2 * v1) + p1.x * (u2 * v0 - u0 * v2) + p2.x * (u0 * v1 - u1 * v0)) / d,
    (p0.y * (u1 * v2 - u2 * v1) + p1.y * (u2 * v0 - u0 * v2) + p2.y * (u0 * v1 - u1 * v0)) / d);
  const ux = Math.min(u0, u1, u2) - 2, vy = Math.min(v0, v1, v2) - 2, uw = Math.max(u0, u1, u2) - ux + 4, vh = Math.max(v0, v1, v2) - vy + 4;
  ctx.fillStyle = PAT; ctx.fillRect(ux, vy, uw, vh);
  ctx.fillStyle = 'rgba(214,180,140,.55)'; ctx.fillRect(ux, vy, uw, vh);
  ctx.restore();
}
function floorModule(m) {
  const tw = FLOOR.width, th = FLOOR.height, TILE = 3;
  const nA = Math.max(2, Math.ceil(m.len / FLOORCELL)), nX = 1, wTot = m.w + 1.2;
  const P2 = (t, k) => { const p = wallPt(m, t, -1, 0.6), q = wallPt(m, t, 1, 0.6); return { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k }; };
  for (let i = 0; i < nA; i++) for (let j = 0; j < nX; j++) {
    const t0 = i * m.len / nA, t1 = (i + 1) * m.len / nA, k0 = j / nX, k1 = (j + 1) / nX;
    const w = [P2(t0, k0), P2(t0, k1), P2(t1, k1), P2(t1, k0)].map(p => toCam(p.x, 0, p.z));
    if (w.some(p => p.z < NEAR)) continue;
    const s = w.map(proj);
    if (Math.max(s[0].x, s[1].x, s[2].x, s[3].x) < 0 || Math.min(s[0].x, s[1].x, s[2].x, s[3].x) > W) continue;
    const va = (m.s0 + t0) / TILE * th, vb = (m.s0 + t1) / TILE * th;
    const ua = k0 * wTot / TILE * tw, ub = k1 * wTot / TILE * tw;
    tri(s[0], s[1], s[2], ua, va, ub, va, ub, vb);
    tri(s[0], s[2], s[3], ua, va, ub, vb, ua, vb);
  }
}

// ---------- props ----------
function line3(pts, color, widthM, minPx) {
  const c = pts.map(p => toCam(p.x, p.y, p.z)); ctx.strokeStyle = color; ctx.lineCap = 'round';
  for (let i = 0; i < c.length - 1; i++) {
    const a = c[i], b = c[i + 1]; if (a.z < NEAR || b.z < NEAR) continue;
    const pa = proj(a), pb = proj(b); ctx.lineWidth = Math.max(minPx || 1, F * widthM / ((a.z + b.z) / 2));
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
  }
}
function catenary(p, q, sag, n) {
  const out = []; for (let i = 0; i <= n; i++) { const t = i / n; out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t - sag * 4 * t * (1 - t), z: p.z + (q.z - p.z) * t }); } return out;
}
const FLAG = ['#d9822b', '#4f8a8b', '#6b3b5a', '#e0c05a', '#b4473a'];
function wires(m, time) {
  srand(SEED * 31 + Math.round(m.s0 * 10));
  const t = m.wireT * m.len, L = m.sides[-1], R = m.sides[1];
  const hy = Math.min(L.h, R.h) * rr(0.62, 0.8);
  const n = Math.floor(rr(1, 4));
  for (let k = 0; k < n; k++) {
    const a = wallPt(m, t + rr(-1.5, 1.5), -1, L.setback), b = wallPt(m, t + rr(-1.5, 1.5), 1, R.setback);
    const pts = catenary({ x: a.x, y: hy + rr(-0.3, 0.4), z: a.z }, { x: b.x, y: hy + rr(-0.3, 0.4), z: b.z }, rr(0.3, 0.9), 18);
    line3(pts, '#141414', 0.025, 1);
    if (m.bunting && k === 0) {
      for (let i = 1; i < pts.length - 1; i++) {
        const p = pts[i], q = pts[i + 1], sway = Math.sin(time * 2.2 + i * 0.9 + m.s0) * 0.12;
        const mid = { x: (p.x + q.x) / 2 + Math.cos(m.dir) * 0 , y: (p.y + q.y) / 2 - 0.45, z: (p.z + q.z) / 2 + sway };
        fillPoly([p, q, mid], FLAG[i % FLAG.length], 'rgba(20,10,5,.7)', 1);
      }
    }
  }
}
function awning(m, side, time) {
  const b = m.sides[side];
  srand(SEED * 17 + Math.round(m.s0 * 10) + side);
  const t0 = rr(0.1, 0.4) * m.len, t1 = Math.min(m.len - 0.5, t0 + rr(3.5, 6)), hT = rr(2.9, 3.4), out = rr(1.6, 2.4), poles = 3;
  const cloth = pick(['#a9805a', '#b4473a', '#4f8a8b', '#c9a36a', '#6b3b5a']);
  const P3 = (t, o, y) => { const p = wallPt(m, t, side, b.setback - o); return { x: p.x, y, z: p.z }; };
  fillPoly([P3(t0, 0, 0.01), P3(t1, 0, 0.01), P3(t1, out + 0.9, 0.01), P3(t0, out + 0.9, 0.01)], 'rgba(40,20,10,.16)');
  const edge = [], inner = [];
  for (let i = 0; i <= 10; i++) {
    const t = t0 + (t1 - t0) * i / 10, flap = Math.sin(time * 1.7 + i * 0.6 + m.s0) * 0.05;
    inner.push(P3(t, 0, hT)); edge.push(P3(t, out, hT - 0.9 - 0.3 * Math.sin(Math.PI * ((i * poles / 10) % 1)) + flap));
  }
  fillPoly(inner.concat(edge.reverse()), cloth, '#2a1a10', 2);
  for (let i = 0; i < poles; i++) { const t = t0 + (t1 - t0) * i / (poles - 1); line3([P3(t, out, 0), P3(t, out, hT - 0.75)], '#b48c5c', 0.09, 2); }
}
function streetLamp(m, time) {
  const b = m.sides[m.lampSide], t = m.lampT * m.len;
  const base = wallPt(m, t, m.lampSide, b.setback - 0.15), tip = wallPt(m, t, m.lampSide, b.setback - 1.1);
  const y = Math.min(4.6, b.h - 0.8);
  line3([{ x: base.x, y, z: base.z }, { x: tip.x, y: y + 0.15, z: tip.z }], '#1d1d1c', 0.05, 1.5);
  line3([{ x: tip.x, y: y + 0.15, z: tip.z }, { x: tip.x, y: y - 0.2, z: tip.z }], '#1d1d1c', 0.03, 1);
  const c = toCam(tip.x, y - 0.35, tip.z); if (c.z < NEAR) return;
  const p = proj(c), r = F * 0.16 / c.z;
  ctx.fillStyle = '#2a2a28'; ctx.fillRect(p.x - r * 0.7, p.y - r * 1.2, r * 1.4, r * 1.3);
  if (P.light.lamps) {
    const flick = 0.92 + 0.08 * Math.sin(time * 13 + m.s0);
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 9);
    g.addColorStop(0, `rgba(255,214,140,${0.75 * flick})`); g.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(p.x - r * 9, p.y - r * 9, r * 18, r * 18);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ffe6a8'; ctx.fillRect(p.x - r * 0.5, p.y - r * 0.3, r, r * 0.5);
  }
}

// ---------- walkers ----------
let walkers = [];
function spawnWalker(sMin, sMax) {
  const c = CAST[Math.floor(Math.random() * CAST.length)];
  const s = mrand(sMin, sMax), m = moduleAt(s), half = Math.max(1.0, m.w / 2 - 0.9);
  return { c, s, lat: (Math.random() < 0.5 ? -1 : 1) * mrand(Math.min(0.9, half), half), sgn: Math.random() < 0.55 ? 1 : -1,
    v: mrand(1.0, 1.45), mode: 'along', t: Math.random() * 10, vlat: 0, act: null, until: 0 };
}
function stepWalker(w, dt) {
  w.t += dt;
  const m = moduleAt(w.s), half = Math.max(1.0, m.w / 2 - 0.9);
  if (w.mode === 'along') {
    w.s += w.sgn * w.v * dt;
    if (Math.abs(w.lat) > half) w.lat = Math.sign(w.lat) * half;
    const near = Math.abs(w.s - camS) < 45;
    if (near && Math.random() < dt * 0.05) {               // stop and do something
      const acts = Object.values(w.c.acts); if (acts.length) { w.act = acts[Math.floor(Math.random() * acts.length)]; actImg(w.act); w.mode = 'wait'; }
    } else if (Math.random() < dt * 0.025) { w.mode = 'cross'; w.vlat = -Math.sign(w.lat) * mrand(0.9, 1.3); }
  } else if (w.mode === 'cross') {
    w.lat += w.vlat * dt;
    if (Math.abs(w.lat) >= half && Math.sign(w.lat) === Math.sign(w.vlat)) { w.lat = Math.sign(w.lat) * half; w.mode = 'along'; }
  } else if (w.mode === 'wait') {
    if (w.act.img) { w.mode = 'act'; w.t = 0; w.until = (w.act.frames / (w.act.fps || 12)) * (1 + Math.floor(Math.random() * 3)); }
  } else if (w.mode === 'act') {
    if (w.t > w.until) { w.mode = 'along'; w.act = null; }
  }
}
function walkerView(w) {
  const m = moduleAt(w.s);
  let hx, hz;                                                   // world heading
  if (w.mode === 'cross') { hx = Math.cos(m.dir) * Math.sign(w.vlat); hz = -Math.sin(m.dir) * Math.sign(w.vlat); }
  else { hx = Math.sin(m.dir) * w.sgn; hz = Math.cos(m.dir) * w.sgn; }
  const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw);
  const chx = hx * c - hz * s, chz = hx * s + hz * c;            // heading in camera space
  const p = pathAt(w.s, w.lat), pc = toCam(p.x, 0, p.z), dl = Math.hypot(pc.x, pc.z) || 1;
  const cosA = -(chx * pc.x + chz * pc.z) / dl;                  // > 0: walking towards the camera
  const mirror = chx < 0;
  if (cosA > 0.8) return ['F', false];
  if (cosA < -0.8) return ['B', false];
  if (Math.abs(cosA) < 0.4) return ['S', mirror];
  return [cosA > 0 ? 'F45' : 'B45', mirror];
}
function drawWalker(w) {
  const p = pathAt(w.s, w.lat), pc = toCam(p.x, 0, p.z);
  if (pc.z < 1.3 || pc.z > 80) return;
  let clip, mirror = false;
  if (w.mode === 'act') clip = w.act;
  else { const [v, mir] = walkerView(w); clip = w.c.walk[v]; mirror = mir; }
  if (!clip || !clip.img) return;
  const fps = (clip.fps || 12) * (w.mode === 'act' ? 1 : w.v / 1.25);
  const f = Math.floor(w.t * fps) % clip.frames;
  const k = (F / pc.z) * (w.c.heightM / clip.stand);
  const sx = W / 2 + F * pc.x / pc.z, sy = HOR + F * cam.y / pc.z;
  const dw = clip.cellW * k, dh = clip.cellH * k;
  if (sx + dw < 0 || sx - dw > W) return;
  ctx.fillStyle = 'rgba(30,15,5,.25)'; ctx.beginPath(); ctx.ellipse(sx, sy, F * 0.32 / pc.z, F * 0.08 / pc.z, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(sx, sy - clip.groundY * k); if (mirror) ctx.scale(-1, 1);
  ctx.drawImage(clip.img, f * clip.cellW, 0, clip.cellW, clip.cellH, -dw / 2, 0, dw, dh);
  ctx.restore();
}

// ---------- frame ----------
function drawModule(m, time) {
  floorModule(m);
  const sh = m.sides[SUN.side];
  const len = Math.min(m.w + 0.6, sh.h * SUN.k);
  const Pp = (t, side, o) => { const p = wallPt(m, t, side, o); return { x: p.x, y: 0.01, z: p.z }; };
  fillPoly([Pp(0, SUN.side, sh.setback), Pp(m.len, SUN.side, sh.setback), Pp(m.len, SUN.side, sh.setback - len), Pp(0, SUN.side, sh.setback - len)], `rgba(40,22,12,${P.light.sh})`);
  const climb = sh.h * SUN.k > m.w ? (sh.h * SUN.k - m.w) / SUN.k : 0;
  for (const side of [-1, 1]) {
    const b = m.sides[side];
    const tex = P.light.lamps ? litVersion(b.fac) : b.fac.canvas;
    const a = wallPt(m, 0, side, b.setback), e = wallPt(m, m.len, side, b.setback);
    for (const [p, dirT] of [[a, -1], [e, 1]]) {
      const back = { x: p.x + Math.cos(m.dir) * side * 9, z: p.z - Math.sin(m.dir) * side * 9 };
      const mid = toCam((p.x + back.x) / 2, 0, (p.z + back.z) / 2);
      const nx = Math.sin(m.dir) * dirT, nz = Math.cos(m.dir) * dirT;
      if ((cam.x - p.x) * nx + (cam.z - p.z) * nz > 0 && mid.z > 0) wallStrips(p, back, b.h, tex, 0.0, 0.35, 0.32, 0);
    }
    const u1 = b.u0 + m.len / b.fw, flip = side > 0;
    wallStrips(a, e, b.h, tex, flip ? u1 : b.u0, flip ? b.u0 : u1, side === SUN.side ? 0.3 : 0.02, side === -SUN.side ? climb : 0);
    const ct = { x: a.x, y: b.h, z: a.z }, et = { x: e.x, y: b.h, z: e.z };
    const ao = wallPt(m, 0, side, b.setback - 0.35), eo = wallPt(m, m.len, side, b.setback - 0.35);
    fillPoly([ct, et, { x: eo.x, y: b.h - 0.05, z: eo.z }, { x: ao.x, y: b.h - 0.05, z: ao.z }], '#4a4a48', '#1d1d1c', 1.5);
    fillPoly([{ x: ao.x, y: b.h - 0.05, z: ao.z }, { x: eo.x, y: b.h - 0.05, z: eo.z }, { x: eo.x, y: b.h - 0.3, z: eo.z }, { x: ao.x, y: b.h - 0.3, z: ao.z }], '#6d6c68', '#1d1d1c', 1.5);
    if (b.awning) awning(m, side, time);
  }
  if (m.lamp) streetLamp(m, time);
  // walkers in this module, far to near
  const ws = walkers.filter(w => w.s >= m.s0 && w.s < m.s0 + m.len).map(w => [w, toCam(pathAt(w.s, w.lat).x, 0, pathAt(w.s, w.lat).z).z]).sort((a, b) => b[1] - a[1]);
  for (const [w] of ws) drawWalker(w);
  if (m.wire) wires(m, time);
}

let drawMs = 0, fpsAvg = 30, card = null, expStart = 0, fade = 1, TIME = 0;
function frame(ts) {
  if (!frame.t) frame.t = ts; const rawDt = (ts - frame.t) / 1000, dt = Math.min(0.1, rawDt); frame.t = ts; TIME += dt;
  if (rawDt > 0) fpsAvg += (1 / rawDt - fpsAvg) * 0.1;
  const t0 = performance.now();
  if (!paused) camS += speed * dt;
  if (CYCLE && !STILL && TIME - expStart > CYCLE) { nextExperiment(); }
  while (modules[modules.length - 1].s0 + modules[modules.length - 1].len < camS + 140) addModule();
  while (modules.length > 2 && modules[1].s0 + modules[1].len < camS - 12) modules.shift();
  // crowd
  if (!STILL || walkers.length === 0) {
    for (const w of walkers) stepWalker(w, STILL ? 0 : dt);
    walkers = walkers.filter(w => w.s > camS - 2 && w.s < camS + 100);
    while (walkers.length < P.crowd.n && CAST.length) walkers.push(spawnWalker(walkers.length < P.crowd.n / 2 && TIME < 1 ? camS + 4 : camS + 30, camS + 90));
  }
  const p = pathAt(camS), ahead = pathAt(camS + 7);
  cam.x = p.x; cam.z = p.z;
  const target = Math.atan2(ahead.x - p.x, ahead.z - p.z) + Math.sin(camS * 0.11) * 0.08;
  cam.yaw = cam.yaw === undefined ? target : cam.yaw + (target - cam.yaw) * Math.min(1, dt * 2.5 + (STILL ? 1 : 0));
  cam.y = 1.6 + Math.sin(camS * 4.2) * 0.025 * (paused ? 0 : 1);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const sky = ctx.createLinearGradient(0, 0, 0, HOR);
  sky.addColorStop(0, P.light.sky[0]); sky.addColorStop(0.75, P.light.sky[1]); sky.addColorStop(1, P.light.sky[2]);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, HOR + 2);
  ctx.fillStyle = '#b39a7c'; ctx.fillRect(0, HOR, W, H - HOR);
  const vis = modules.filter(m => m.s0 + m.len > camS - 12 && m.s0 < camS + VIEW);
  for (let i = vis.length - 1; i >= 0; i--) drawModule(vis[i], TIME);
  if (P.light.tint) {
    ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = P.light.tint[1]; ctx.fillStyle = P.light.tint[0]; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  const v = ctx.createRadialGradient(W / 2, H * 0.55, H * 0.35, W / 2, H * 0.55, H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.28)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  // experiment card + fade
  if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, W, H); fade = Math.max(0, fade - dt * 1.4); }
  if (card && TIME - expStart < 6 && !STILL) {
    const a = Math.min(1, (6 - (TIME - expStart)) / 1.2), s = H / 1080;
    ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(48 * s, H - 170 * s, Math.min(W - 96 * s, 1100 * s), 112 * s);
    ctx.fillStyle = '#fff'; ctx.font = `600 ${40 * s}px ui-sans-serif, system-ui, sans-serif`; ctx.fillText(card[0], 72 * s, H - 118 * s);
    ctx.font = `${26 * s}px ui-sans-serif, system-ui, sans-serif`; ctx.fillText(card[1], 72 * s, H - 78 * s); ctx.globalAlpha = 1;
  }
  hud.textContent = `improvPLACE · exp ${EXP < 0 ? '-' : EXP + 1} · seed ${SEED} · ${P.light.name} / ${P.street.name} / ${P.props.name} / ${P.crowd.name}\n` +
    `draw ${drawMs.toFixed(0)} ms · facades ${A.facades.length} Pedro + ${KEPT} grown (of ${GROWN}) · cast ${CAST.length} · walkers ${walkers.length} · ${camS.toFixed(0)} m · ${fpsAvg.toFixed(0)} fps`;
  drawMs += (performance.now() - t0 - drawMs) * 0.1;
  if (!STILL) requestAnimationFrame(frame);
  else {
    const im = new Image(); im.onload = () => { document.title = 'improvPLACE ready'; };
    im.src = cv.toDataURL('image/png'); im.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh';
    document.querySelectorAll('img').forEach(e => e.remove()); document.body.appendChild(im);
  }
}
const hud = document.getElementById('hud');

function start() {
  choosePreset(EXP);
  srand(SEED); modules = []; walkers = []; camS = +(Q.get('s') || 0); cam.yaw = undefined;
  SUN.k = P.light.k * rr(0.85, 1.15); SUN.side = rnd() < 0.5 ? -1 : 1;
  FLOOR = IMG[pick(A.floors)]; PAT = ctx.createPattern(FLOOR, 'repeat');
  buildLibrary(); srand(SEED + 99);
  addModule();
  frame.t = 0; expStart = TIME; fade = STILL ? 0 : 1;
  card = [`Experiment ${EXP < 0 ? '' : String(EXP + 1).padStart(2, '0')}`.trim(), `${P.light.name} · ${P.street.name} street · ${P.props.name} · ${P.crowd.name} · seed ${SEED}`];
  // warm up the crowd so the first frame is already populated
  if (CAST.length) { for (let i = 0; i < P.crowd.n; i++) walkers.push(spawnWalker(camS + 4, camS + 85)); }
}
function nextExperiment() { EXP = EXP + 1; SEED = Math.floor(Math.random() * 100000); start(); }
addEventListener('resize', resize);
addEventListener('keydown', e => {
  if (e.key === ' ') paused = !paused;
  if (e.key === 'n' || e.key === 'N') nextExperiment();
  if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('clean');
  if (e.key === 'f' || e.key === 'F') document.documentElement.requestFullscreen?.();
  if (e.key === 'ArrowUp') speed *= 1.5; if (e.key === 'ArrowDown') speed /= 1.5;
});
addEventListener('click', () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); });
(async () => {
  resize();
  STRIP = +(Q.get('strip') || Math.max(3, Math.round(W / 480)));
  VIEW = +(Q.get('view') || 140); FLOORCELL = +(Q.get('fcell') || 1);
  TEXW = +(Q.get('texw') || (Q.has('lite') ? 640 : 900));
  if (Q.has('lite')) { STRIP = Math.max(STRIP, 6); VIEW = Math.min(VIEW, 90); FLOORCELL = 4; }
  await Promise.all([
    ...A.facades.map(n => load('facades', n)), ...A.windows.map(n => load('windows', n)),
    ...A.doors.map(n => load('doors', n)), load('doors', 'doors-1-frame'),
    ...A.walls.map(n => load('walls', n)), ...A.floors.map(n => load('floors', n)), loadCast(),
  ]);
  if (CYCLE && EXP < 0) EXP = 0;
  start(); if (STILL) frame(performance.now()); else requestAnimationFrame(frame);
})();
