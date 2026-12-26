// Aurelia Vale — The Sunshard Trail
// An original isometric open world in one canvas: a river vale with a market
// town, a harbour, windmill farms, a crystal observatory, an ember forge and
// the Sunspire, crossed on foot or in the Dune Runner while following a
// five-step quest trail. No assets, no network: every pixel is drawn here.
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
}
window.addEventListener('resize', resize); resize();

// ---------- deterministic noise ----------
function hash(x, y) {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return hash(xi, yi) * (1 - u) * (1 - v) + hash(xi + 1, yi) * u * (1 - v) +
         hash(xi, yi + 1) * (1 - u) * v + hash(xi + 1, yi + 1) * u * v;
}
function fbm(x, y) {
  return vnoise(x, y) * 0.55 + vnoise(x * 2.1, y * 2.1) * 0.28 + vnoise(x * 4.3, y * 4.3) * 0.17;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
function mulberry(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ---------- world layout ----------
const WORLD = 110;                 // tiles per side
const LANDMARKS = [
  { id: 'town',    name: 'Emberwick Market', x: 52, y: 58, icon: '⌂', color: '#ffb454' },
  { id: 'spire',   name: 'The Sunspire',     x: 38, y: 34, icon: '▲', color: '#ffd94d' },
  { id: 'harbour', name: 'Lumen Harbour',    x: 82, y: 74, icon: '⚓', color: '#4dd8ff' },
  { id: 'mills',   name: 'Windmill Farms',   x: 70, y: 40, icon: '✿', color: '#9dff70' },
  { id: 'observ',  name: 'Crystal Observatory', x: 26, y: 78, icon: '◆', color: '#c792ff' },
  { id: 'forge',   name: 'Ember Forge',      x: 88, y: 24, icon: '♨', color: '#ff7a4d' },
  { id: 'arch',    name: 'Ruined Arch',      x: 60, y: 88, icon: '∩', color: '#ffe9b0' },
  { id: 'bridge',  name: 'Skybridge',        x: 44, y: 50, icon: '═', color: '#7dffce' },
];
const ROADS = [
  [[52,58],[48,52],[44,50],[40,42],[38,36]],
  [[52,58],[60,62],[70,68],[80,73]],
  [[52,58],[60,50],[68,43],[70,41]],
  [[52,58],[46,66],[36,73],[28,77]],
  [[70,40],[78,33],[86,26]],
  [[52,58],[56,72],[59,86]],
  [[44,50],[52,58]],
];
function roadDist(x, y) {
  let best = 1e9;
  for (const road of ROADS) for (let i = 0; i < road.length - 1; i++) {
    const [ax, ay] = road[i], [bx, by] = road[i + 1];
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / L2, 0, 1);
    best = Math.min(best, dist(x, y, ax + dx * t, ay + dy * t));
  }
  return best;
}
// River: a spline from the north-west peaks to the south-east sea.
function riverX(y) { return 30 + Math.sin(y * 0.055) * 9 + y * 0.42; }
function riverDist(x, y) { return Math.abs(x - riverX(y)) * 0.92; }

function rawHeight(x, y) {
  let h = fbm(x * 0.045, y * 0.045) * 3.1;
  h += Math.max(0, (34 - y) / 34) ** 2 * 9;                    // northern peaks
  h += Math.max(0, (x - 76) / 34) ** 2 * 6.5;                  // ember highlands
  h += Math.max(0, (30 - x) / 30) ** 2 * 3.5;                  // western hills
  h -= Math.max(0, (y - 84) / 26) ** 2 * 4.5;                  // southern shore
  h -= Math.max(0, (x + y - 148) / 58) ** 2 * 10;               // south-east sea
  const rd = riverDist(x, y);
  if (rd < 4.2) h = lerp(-0.9, h, clamp((rd - 1.1) / 3.1, 0, 1)); // carve river
  return h;
}
const flatSpots = LANDMARKS.map(l => ({ x: l.x, y: l.y, r: l.id === 'town' ? 11 : 7.5, h: 0 }));
for (const s of flatSpots) s.h = clamp(rawHeight(s.x, s.y), 0.7, 3.4);
function heightAt(x, y) {
  let h = rawHeight(x, y);
  for (const s of flatSpots) {
    const d = dist(x, y, s.x, s.y);
    if (d < s.r) h = lerp(s.h, h, clamp((d - s.r * 0.45) / (s.r * 0.55), 0, 1) ** 1.4);
  }
  const rd = roadDist(x, y);
  if (rd < 2.4 && h > 0.1) h = lerp(Math.round(h * 2) / 2, h, clamp(rd / 2.4, 0, 1));
  return h;
}
function biomeAt(x, y, h) {
  if (h < -0.25) return 'water';
  if (h < 0.28) return 'sand';
  if (h > 7.4) return 'snow';
  if (h > 5.6) return 'rock';
  if (x > 78 && y < 44 && h > 2.2) return 'ember';
  if (y > 82 && x < 62) return 'meadow';
  const m = fbm(x * 0.03 + 40, y * 0.03 + 9);
  if (m > 0.62) return 'forest';
  if (m < 0.34 && y > 62) return 'dry';
  return 'grass';
}

// ---------- scatter: trees, rocks, flowers, houses ----------
const rng = mulberry(20261224);
const decor = [];
for (let i = 0; i < 9800; i++) {
  const x = 3 + rng() * (WORLD - 6), y = 3 + rng() * (WORLD - 6);
  const h = heightAt(x, y), b = biomeAt(x, y, h);
  if (b === 'water' || roadDist(x, y) < 2.7) continue;
  if (LANDMARKS.some(l => dist(x, y, l.x, l.y) < (l.id === 'town' ? 5 : 7.5))) continue;
  const nearTown = dist(x, y, 52, 58) < 9;
  const r = rng();
  if (b === 'forest' && r < 0.85) decor.push({ k: rng() < 0.6 ? 'pine' : 'oak', x, y, s: 1.05 + rng() * 0.85, v: rng() });
  else if ((b === 'grass' || b === 'meadow') && r < 0.52) decor.push({ k: rng() < 0.5 ? 'oak' : 'flower', x, y, s: 0.95 + rng() * 0.9, v: rng() });
  else if (b === 'sand' && r < 0.16) decor.push({ k: 'palm', x, y, s: 0.8 + rng() * 0.5, v: rng() });
  else if ((b === 'rock' || b === 'snow' || b === 'ember') && r < 0.3) decor.push({ k: 'rock', x, y, s: 0.6 + rng() * 1.1, v: rng() });
  else if (b === 'dry' && r < 0.2) decor.push({ k: 'cactus', x, y, s: 0.7 + rng() * 0.6, v: rng() });
  else if (!nearTown && r < 0.16) decor.push({ k: 'bush', x, y, s: 0.7 + rng() * 0.6, v: rng() });
}
const houses = [];
{
  const spots = [[47,54],[57,54],[46,61],[58,62],[50,64],[55,65],[49,51],[56,51],[43,57],[61,58],[52,66],[60,66],[44,63],[63,54],[45,50],[59,48]];
  const roofs = ['#c94f3d','#8a5fd6','#2e8f86','#d98a2b','#b03a5b','#3d6fc9'];
  spots.forEach(([x, y], i) => houses.push({ x, y, w: 2.7 + (i % 3) * 0.6, d: 2.4 + (i % 2) * 0.7, h: 2.1 + (i % 4) * 0.6, roof: roofs[i % roofs.length], wall: ['#f3e2c2','#eed9b8','#e8d3ae','#f6e8cc'][i % 4] }));
  // harbour cottages + farm barns
  [[78,70],[85,70],[86,78],[76,79]].forEach(([x, y], i) => houses.push({ x, y, w: 2, d: 1.8, h: 1.5, roof: '#2e7fa8', wall: '#eef3f0' }));
  [[66,44],[74,45],[67,36]].forEach(([x, y]) => houses.push({ x, y, w: 2.6, d: 2, h: 1.7, roof: '#a03d2e', wall: '#e5c9a0' }));
}
const shards = [
  { x: 44, y: 50, got: false }, { x: 60, y: 88, got: false }, { x: 70, y: 40, got: false },
  { x: 38, y: 34, got: false }, { x: 88, y: 24, got: false },
];
const npcs = [
  { name: 'Mira the Mapmaker', x: 49, y: 59.5, c: '#ff8fb2', t: rng() * 9 },
  { name: 'Old Fen', x: 55, y: 60, c: '#8fd0ff', t: rng() * 9 },
  { name: 'Captain Sula', x: 81, y: 72, c: '#ffd94d', t: rng() * 9 },
  { name: 'Pip', x: 48.8, y: 63.8, c: '#9dff70', t: rng() * 9 },
  { name: 'Sister Vale', x: 29.5, y: 80.5, c: '#c792ff', t: rng() * 9 },
];
const critters = [];
for (let i = 0; i < 26; i++) critters.push({
  k: ['deer', 'fox', 'rabbit'][i % 3], x: 18 + rng() * 76, y: 18 + rng() * 76,
  a: rng() * 6.28, t: rng() * 9, s: 0.8 + rng() * 0.4,
});
const birds = [];
for (let i = 0; i < 22; i++) birds.push({ x: rng() * WORLD, y: rng() * WORLD, z: 7 + rng() * 6, a: rng() * 6.28, sp: 1.6 + rng() * 1.6, ph: rng() * 9 });

// ---------- quests ----------
const QUESTS = [
  { title: 'The Sunshard Trail', goal: 'Reach the Sunspire', x: 38, y: 34, xp: 120,
    text: 'The vale\'s five sunshards have scattered. Begin where the light is kept: the Sunspire.' },
  { title: 'Shards of Morning', goal: 'Gather 3 sunshards', x: 44, y: 50, xp: 180, needShards: 3,
    text: 'Sunshards hum near old places — the Skybridge, the Ruined Arch, the Windmill Farms.' },
  { title: 'Wheels of the Vale', goal: 'Drive the Dune Runner to Lumen Harbour', x: 82, y: 74, xp: 220, needVehicle: true,
    text: 'Your Dune Runner waits by the market. Press E to climb in, then take the coast road east.' },
  { title: 'Light the Harbour', goal: 'Kindle the lighthouse beacon', x: 84, y: 80, xp: 260,
    text: 'Stand at the lighthouse door and press E. The fleet comes home by that light.' },
  { title: 'The Last Observatory', goal: 'Bring the shards to the Crystal Observatory', x: 26, y: 78, xp: 400,
    text: 'Sister Vale will set the shards in the great lens. The vale will remember this dawn.' },
];

// ---------- state ----------
const S = {
  t: 0, clock: 8.2,               // hours of day
  px: 52, py: 60.5, dir: -0.6, moving: false, speedNow: 0, hop: 0,
  vx: 49.2, vy: 62.5, va: 0.7, inVehicle: false, vSpeed: 0,
  zoom: 1.24, camX: 52, camY: 60.5, peekX: 0, peekY: 0,
  quest: 0, xp: 340, level: 3, coins: 128, hp: 86, stamina: 100,
  shardsGot: 0, beaconLit: false, done: false,
  mapOpen: false, rain: 0, rainTarget: 0, toast: '', toastT: 0,
  waypoint: null, started: false, muted: false,
};
const keys = {};
let mouse = { x: 0, y: 0, down: false, dragMoved: 0 };
window.addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(e.key.toLowerCase())) e.preventDefault();
  if (e.key.toLowerCase() === 'e') interact();
  if (e.key.toLowerCase() === 'm') S.mapOpen = !S.mapOpen;
  if (e.key.toLowerCase() === 'r') { S.rainTarget = S.rainTarget ? 0 : 1; toast(S.rainTarget ? 'Rain rolls over the vale…' : 'The rain eases off.'); }
  if (e.key === ' ') S.hop = 1;
  S.started = true;
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('mousedown', e => { mouse.down = true; mouse.dragMoved = 0; mouse.x = e.clientX; mouse.y = e.clientY; S.started = true; initAudio(); });
window.addEventListener('mouseup', e => {
  if (mouse.down && mouse.dragMoved < 6 && !S.mapOpen) setWaypoint(e.clientX, e.clientY);
  mouse.down = false; S.peekX = 0; S.peekY = 0;
});
window.addEventListener('mousemove', e => {
  if (mouse.down) {
    mouse.dragMoved += Math.abs(e.clientX - mouse.x) + Math.abs(e.clientY - mouse.y);
    S.peekX = clamp(S.peekX - (e.clientX - mouse.x) * 0.02, -14, 14);
    S.peekY = clamp(S.peekY - (e.clientY - mouse.y) * 0.02, -14, 14);
  }
  mouse.x = e.clientX; mouse.y = e.clientY;
});
window.addEventListener('wheel', e => { S.zoom = clamp(S.zoom * (e.deltaY < 0 ? 1.1 : 0.9), 0.55, 2.1); }, { passive: true });

function toast(msg) { S.toast = msg; S.toastT = 4.2; statusEl.textContent = msg; }
function setWaypoint(sx, sy) {
  const p = screenToWorld(sx, sy);
  if (p) { S.waypoint = p; toast('Waypoint set — follow the dotted route.'); blip(880, 0.08); }
}

// ---------- projection ----------
const TW = 62, TH = 31, ZH = 19;
function project(x, y, z = 0) {
  const cx = S.camX + S.peekX, cy = S.camY + S.peekY;
  return [
    W / 2 + ((x - y) - (cx - cy)) * (TW / 2) * S.zoom,
    H * 0.56 + ((x + y) - (cx + cy)) * (TH / 2) * S.zoom - z * ZH * S.zoom,
  ];
}
function screenToWorld(sx, sy) {
  const cx = S.camX + S.peekX, cy = S.camY + S.peekY;
  const a = (sx - W / 2) / ((TW / 2) * S.zoom) + (cx - cy);
  const b = (sy - H * 0.56) / ((TH / 2) * S.zoom) + (cx + cy);
  const x = (a + b) / 2, y = (b - a) / 2;
  if (x < 1 || y < 1 || x > WORLD - 1 || y > WORLD - 1) return null;
  return { x, y };
}
function daylight() {  // 0 night .. 1 noon
  const c = S.clock;
  return clamp(Math.sin((c - 6) / 12 * Math.PI) * 1.95, 0, 1);
}
function skyColors() {
  const d = daylight(), c = S.clock;
  const dawn = clamp(1 - Math.abs(c - 7) / 2.2, 0, 1) + clamp(1 - Math.abs(c - 18.6) / 2.2, 0, 1);
  const mix = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));
  let top = mix([10, 14, 44], [64, 150, 235], d);
  let bot = mix([24, 26, 64], [196, 232, 250], d);
  top = mix(top, [86, 64, 140], dawn * 0.45);
  bot = mix(bot, [255, 166, 88], dawn * 0.75);
  if (S.rain > 0.03) { top = mix(top, [70, 84, 104], S.rain * 0.7); bot = mix(bot, [140, 156, 172], S.rain * 0.7); }
  const css = a => `rgb(${a[0]},${a[1]},${a[2]})`;
  return { top: css(top), bot: css(bot), d, dawn: clamp(dawn, 0, 1) };
}

// ---------- audio (synthesised, starts on first click) ----------
let AC = null;
function initAudio() {
  if (AC || S.muted) return;
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { AC = null; }
}
function blip(freq, dur = 0.15, type = 'sine', gain = 0.05) {
  if (!AC) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(gain, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + dur);
  o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + dur);
}
function fanfare() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.35, 'triangle', 0.07), i * 110)); }

// ---------- gameplay ----------
function interact() {
  initAudio();
  if (S.inVehicle) {
    S.inVehicle = false;
    S.px = S.vx + Math.cos(S.va + 1.57) * 1.1; S.py = S.vy + Math.sin(S.va + 1.57) * 1.1;
    toast('You hop out of the Dune Runner.'); blip(330, 0.12); return;
  }
  if (dist(S.px, S.py, S.vx, S.vy) < 2.4) {
    S.inVehicle = true; toast('Dune Runner: W/S drive, A/D steer, E to hop out.'); blip(196, 0.25, 'sawtooth', 0.04); return;
  }
  if (dist(S.px, S.py, 84, 80) < 3.2 && !S.beaconLit) {
    S.beaconLit = true; toast('The lighthouse beacon flares to life!'); fanfare();
    advanceQuest('beacon'); return;
  }
  for (const n of npcs) if (dist(S.px, S.py, n.x, n.y) < 2.2) {
    toast(`${n.name}: “${npcLine(n.name)}”`); blip(660, 0.1); return;
  }
}
function npcLine(name) {
  return {
    'Mira the Mapmaker': 'Press M for the full map. The dotted route never lies.',
    'Old Fen': 'Rain coming? Press R and watch the vale change its mood.',
    'Captain Sula': 'Light my beacon and the fleet sails home safe.',
    'Pip': 'Your Runner goes faster on roads. And everywhere, honestly.',
    'Sister Vale': 'Bring me the shards, little dawn-bringer.',
  }[name] || 'Fine day in the vale.';
}
function gainXp(n) {
  S.xp += n;
  const need = S.level * 300;
  if (S.xp >= need) { S.xp -= need; S.level++; S.hp = 100; toast(`Level ${S.level}! The vale feels smaller already.`); fanfare(); }
}
function advanceQuest(why) {
  const q = QUESTS[S.quest];
  if (!q) return;
  gainXp(q.xp); S.coins += 25 + S.quest * 15;
  S.quest++;
  if (S.quest >= QUESTS.length) {
    S.done = true;
    toast('✦ The Sunshard Trail is complete — Aurelia Vale dawns again! Free roam unlocked.');
    fanfare();
  } else {
    toast(`Quest complete: ${q.title}  •  Next: ${QUESTS[S.quest].goal}`);
    blip(784, 0.2, 'triangle', 0.06);
  }
}
function questTarget() {
  const q = QUESTS[S.quest];
  if (!q) return null;
  if (q.needShards) {
    const open = shards.filter(s => !s.got);
    if (open.length) {
      open.sort((a, b) => dist(S.px, S.py, a.x, a.y) - dist(S.px, S.py, b.x, b.y));
      return open[0];
    }
  }
  return q;
}
const particles = [];
function burst(x, y, z, color, n = 26) {
  for (let i = 0; i < n; i++) particles.push({
    x, y, z, vx: (Math.random() - 0.5) * 2.4, vy: (Math.random() - 0.5) * 2.4,
    vz: 1.6 + Math.random() * 2.4, life: 0.9 + Math.random() * 0.7, color,
  });
}

function update(dt) {
  S.t += dt;
  S.clock = (S.clock + dt / 150) % 24;            // a full day in 60 minutes
  S.rain += (S.rainTarget - S.rain) * Math.min(1, dt * 0.7);
  if (S.toastT > 0) S.toastT -= dt;
  S.hop = Math.max(0, S.hop - dt * 2.4);

  const fwd = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0);
  const side = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);

  if (S.inVehicle) {
    const accel = fwd * 7.5, maxV = roadDist(S.vx, S.vy) < 1.6 ? 13.5 : 9.5;
    S.vSpeed = clamp(S.vSpeed + accel * dt, -4.5, maxV);
    if (!fwd) S.vSpeed *= Math.pow(0.35, dt);
    if (Math.abs(S.vSpeed) > 0.25) S.va += side * dt * 1.55 * Math.sign(S.vSpeed) * clamp(Math.abs(S.vSpeed) / 6, 0.3, 1);
    const nx = S.vx + Math.cos(S.va) * S.vSpeed * dt;
    const ny = S.vy + Math.sin(S.va) * S.vSpeed * dt;
    if (heightAt(nx, ny) > -0.15) { S.vx = clamp(nx, 2, WORLD - 2); S.vy = clamp(ny, 2, WORLD - 2); }
    else S.vSpeed *= 0.4;
    S.px = S.vx; S.py = S.vy; S.dir = S.va; S.moving = Math.abs(S.vSpeed) > 0.4;
    S.speedNow = Math.abs(S.vSpeed);
    if (S.moving && Math.random() < dt * 22) {
      particles.push({ x: S.vx - Math.cos(S.va) * 1.1, y: S.vy - Math.sin(S.va) * 1.1, z: 0.25,
        vx: -Math.cos(S.va) * 1.4, vy: -Math.sin(S.va) * 1.4, vz: 1.1, life: 0.7, color: 'rgba(216,190,150,0.8)' });
    }
  } else {
    // Screen-relative movement: screen-up is world (-1,-1)/√2 and
    // screen-right is world (+1,-1)/√2 under the iso projection.
    const mx = (side - fwd) * 0.7071;
    const my = (-side - fwd) * 0.7071;
    const sprint = (keys.shift && S.stamina > 1) ? 1.75 : 1;
    const inWater = heightAt(S.px, S.py) < -0.2;
    const speed = 5.4 * sprint * (inWater ? 0.45 : 1);
    S.moving = !!(fwd || side);
    if (S.moving) {
      const L = Math.hypot(mx, my) || 1;
      const nx = S.px + mx / L * speed * dt, ny = S.py + my / L * speed * dt;
      if (heightAt(nx, S.py) > -1.15) S.px = clamp(nx, 2, WORLD - 2);
      if (heightAt(S.px, ny) > -1.15) S.py = clamp(ny, 2, WORLD - 2);
      S.dir = Math.atan2(my, mx);
      S.speedNow = speed;
      S.stamina = clamp(S.stamina + (sprint > 1 ? -22 : 9) * dt, 0, 100);
    } else {
      S.speedNow = 0;
      S.stamina = clamp(S.stamina + 16 * dt, 0, 100);
    }
  }

  // camera eases after the player / vehicle
  const tx = S.inVehicle ? S.vx : S.px, ty = S.inVehicle ? S.vy : S.py;
  S.camX += (tx - S.camX) * Math.min(1, dt * 3.2);
  S.camY += (ty - S.camY) * Math.min(1, dt * 3.2);

  // shards
  for (const s of shards) {
    if (!s.got && dist(S.px, S.py, s.x, s.y) < 1.7) {
      s.got = true; S.shardsGot++;
      burst(s.x, s.y, heightAt(s.x, s.y) + 1.4, '#ffd94d', 34);
      toast(`✦ Sunshard gathered (${S.shardsGot}/5)`); blip(1175, 0.3, 'triangle', 0.07);
      gainXp(40);
      const q = QUESTS[S.quest];
      if (q && q.needShards && S.shardsGot >= q.needShards) advanceQuest('shards');
    }
  }
  // quest arrival checks
  const q = QUESTS[S.quest];
  if (q && !q.needShards) {
    const arrived = dist(S.px, S.py, q.x, q.y) < 3.4;
    if (arrived && q.needVehicle && S.inVehicle) advanceQuest('drive');
    else if (arrived && !q.needVehicle && S.quest !== 3) advanceQuest('arrive');
    // quest 3 (index 3) completes by lighting the beacon with E
  }
  if (S.waypoint && dist(S.px, S.py, S.waypoint.x, S.waypoint.y) < 1.6) {
    toast('Waypoint reached.'); S.waypoint = null; blip(990, 0.15);
  }
  // ambient life
  for (const n of npcs) { n.t += dt; n.x += Math.sin(n.t * 0.35) * dt * 0.55; n.y += Math.cos(n.t * 0.27) * dt * 0.55; }
  for (const c of critters) {
    c.t += dt;
    if (Math.sin(c.t * 0.4) > 0.25) {
      const nx = c.x + Math.cos(c.a) * dt * 1.5, ny = c.y + Math.sin(c.a) * dt * 1.5;
      if (heightAt(nx, ny) > 0.15 && nx > 4 && ny > 4 && nx < WORLD - 4 && ny < WORLD - 4) { c.x = nx; c.y = ny; }
      else c.a += 2.1;
    }
    if (hash(Math.floor(c.t), c.x | 0) > 0.997) c.a += (Math.random() - 0.5) * 2;
  }
  for (const b of birds) {
    b.x += Math.cos(b.a) * b.sp * dt; b.y += Math.sin(b.a) * b.sp * dt;
    if (b.x < 0 || b.x > WORLD || b.y < 0 || b.y > WORLD) b.a += Math.PI;
    b.x = clamp(b.x, 0, WORLD); b.y = clamp(b.y, 0, WORLD);
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= 4.4 * dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

// ---------- drawing helpers ----------
function poly(pts, fill) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) * f, 0, 255) | 0;
  const g = clamp(((n >> 8) & 255) * f, 0, 255) | 0;
  const b = clamp((n & 255) * f, 0, 255) | 0;
  return `rgb(${r},${g},${b})`;
}
const BIOME_COLORS = {
  grass: ['#5fb84a', '#54aa40', '#6cc456', '#7cc75e'], meadow: ['#7cc75e', '#8fd16a', '#6fba52', '#a5d96e'],
  forest: ['#3f9448', '#357f3e', '#4aa653', '#2e7038'], dry: ['#d9b96a', '#cda856', '#e6c97e', '#c29a4a'],
  sand: ['#f2ddaa', '#e9d198', '#f8e8bc', '#e2c98e'], rock: ['#8d8fa3', '#7a7d92', '#9a9cb0', '#6d7086'],
  snow: ['#f2f6fc', '#e4edf8', '#ffffff', '#dbe7f5'], ember: ['#75564a', '#63463c', '#866252', '#54382f'],
};
let nightF = 0;   // 0 day .. 1 deep night, set per frame
function lit(hex, f = 1) {
  const d = 1 - nightF * 0.36;
  return shade(hex, f * d * (1 - S.rain * 0.18));
}

function drawTerrain() {
  const view = 30 / S.zoom + 8;
  const cx = S.camX + S.peekX, cy = S.camY + S.peekY;
  const x0 = Math.max(0, Math.floor(cx - view)), x1 = Math.min(WORLD - 1, Math.ceil(cx + view));
  const y0 = Math.max(0, Math.floor(cy - view)), y1 = Math.min(WORLD - 1, Math.ceil(cy + view));
  for (let s = x0 + y0; s <= x1 + y1; s++) {
    for (let x = Math.max(x0, s - y1); x <= Math.min(x1, s - y0); x++) {
      const y = s - x;
      const h = heightAt(x + 0.5, y + 0.5);
      const b = biomeAt(x + 0.5, y + 0.5, h);
      const z = Math.max(h, -0.32);
      const [sx, sy] = project(x + 0.5, y + 0.5, z);
      const hw = TW / 2 * S.zoom + 1, hh = TH / 2 * S.zoom + 0.6;
      if (sx < -90 || sx > W + 90 || sy < -90 || sy > H + 90) continue;
      // cliff faces toward the viewer
      const hS = heightAt(x + 0.5, y + 1.5), hE = heightAt(x + 1.5, y + 0.5);
      const dropS = (z - Math.max(hS, -0.32)) * ZH * S.zoom;
      const dropE = (z - Math.max(hE, -0.32)) * ZH * S.zoom;
      if (dropS > 6) poly([[sx - hw, sy], [sx, sy + hh], [sx, sy + hh + dropS], [sx - hw, sy + dropS]], lit('#8a7355', 0.9));
      if (dropE > 6) poly([[sx + hw, sy], [sx, sy + hh], [sx, sy + hh + dropE], [sx + hw, sy + dropE]], lit('#77603f', 0.78));
      let fill;
      if (b === 'water') {
        const wob = Math.sin(S.t * 1.6 + x * 0.8 + y * 0.6) * 0.5 + 0.5;
        fill = shade('#2f9fd8', (0.82 + wob * 0.3) * (1 - nightF * 0.45));
      } else {
        const cols = BIOME_COLORS[b];
        const patch = fbm(x * 0.09 + 7, y * 0.09 + 3);
        fill = lit(cols[Math.floor(patch * 3.99)], 0.88 + patch * 0.24);
        const rd = roadDist(x + 0.5, y + 0.5);
        if (rd < 0.88 && h > 0.05) fill = lit(rd < 0.58 ? '#dec294' : '#d2b47e', 0.97 + hash(x, y) * 0.06);
        if (b === 'ember' && hash(x * 9, y * 4) > 0.93) fill = '#ff8a3d';
      }
      poly([[sx, sy - hh], [sx + hw, sy], [sx, sy + hh], [sx - hw, sy]], fill);
      if (b === 'water' && hash(x * 5, y * 11) > 0.82) {
        ctx.strokeStyle = `rgba(255,255,255,${0.35 * (1 - nightF * 0.5)})`;
        ctx.lineWidth = 1.4 * S.zoom;
        const ox = (hash(x, y * 3) - 0.5) * hw, oy = (hash(x * 7, y) - 0.5) * hh;
        ctx.beginPath(); ctx.moveTo(sx + ox - 7 * S.zoom, sy + oy); ctx.lineTo(sx + ox + 7 * S.zoom, sy + oy); ctx.stroke();
      }
    }
  }
}

// iso box: centre (x,y), footprint w×d tiles, height h tiles, base z
function box(x, y, w, d, h, z, top, left, right) {
  const c = [
    project(x - w / 2, y - d / 2, z + h), project(x + w / 2, y - d / 2, z + h),
    project(x + w / 2, y + d / 2, z + h), project(x - w / 2, y + d / 2, z + h),
  ];
  const drop = h * ZH * S.zoom;
  poly([c[3], c[2], [c[2][0], c[2][1] + drop], [c[3][0], c[3][1] + drop]], left);
  poly([c[1], c[2], [c[2][0], c[2][1] + drop], [c[1][0], c[1][1] + drop]], right);
  poly(c, top);
  return c;
}
function roof(x, y, w, d, z, h, color) {
  const a = project(x - w / 2 - 0.16, y, z + h), b = project(x + w / 2 + 0.16, y, z + h);
  const e1 = project(x - w / 2 - 0.16, y + d / 2 + 0.16, z), e2 = project(x + w / 2 + 0.16, y + d / 2 + 0.16, z);
  const e3 = project(x + w / 2 + 0.16, y - d / 2 - 0.16, z), e4 = project(x - w / 2 - 0.16, y - d / 2 - 0.16, z);
  poly([a, b, e2, e1], lit(color, 0.92));
  poly([a, b, e3, e4], lit(color, 0.7));
  poly([b, e2, e3], lit(color, 0.8));
  poly([a, e1, e4], lit(color, 0.6));
}
function windowGlow(x, y, z, wdt = 0.16) {
  const [sx, sy] = project(x, y, z);
  const s = S.zoom;
  ctx.fillStyle = nightF > 0.25 ? '#ffd94d' : 'rgba(70,110,140,0.85)';
  ctx.fillRect(sx - wdt * 30 * s, sy - 6 * s, wdt * 60 * s, 11 * s);
  if (nightF > 0.25) {
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, 26 * s);
    g.addColorStop(0, 'rgba(255,205,80,0.4)'); g.addColorStop(1, 'rgba(255,205,80,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 26 * s, 0, 7); ctx.fill();
  }
}
function shadow(x, y, rx) {
  const [sx, sy] = project(x, y, heightAt(x, y) + 0.03);
  ctx.fillStyle = `rgba(20,40,25,${0.28 * (1 - nightF * 0.6)})`;
  ctx.beginPath(); ctx.ellipse(sx, sy, rx * S.zoom, rx * 0.42 * S.zoom, 0, 0, 7); ctx.fill();
}

function drawHouse(hs) {
  const z = heightAt(hs.x, hs.y);
  shadow(hs.x, hs.y, hs.w * 20);
  box(hs.x, hs.y, hs.w, hs.d, hs.h, z, lit(hs.wall, 1.02), lit(hs.wall, 0.86), lit(hs.wall, 0.7));
  roof(hs.x, hs.y, hs.w, hs.d, z + hs.h, hs.h * 0.62, hs.roof);
  windowGlow(hs.x - hs.w * 0.22, hs.y + hs.d / 2 + 0.02, z + hs.h * 0.55);
  windowGlow(hs.x + hs.w * 0.24, hs.y + hs.d / 2 + 0.02, z + hs.h * 0.55);
  const [dx, dy] = project(hs.x + 0.02, hs.y + hs.d / 2 + 0.03, z + hs.h * 0.34);
  ctx.fillStyle = lit('#6e4a2f'); ctx.fillRect(dx - 5 * S.zoom, dy - 9 * S.zoom, 10 * S.zoom, 18 * S.zoom);
  // chimney smoke
  const [cxp, cyp] = project(hs.x + hs.w * 0.3, hs.y - hs.d * 0.2, z + hs.h * 1.55);
  for (let i = 0; i < 3; i++) {
    const ph = (S.t * 0.35 + i / 3 + hs.x * 0.13) % 1;
    ctx.fillStyle = `rgba(240,244,248,${0.4 * (1 - ph)})`;
    ctx.beginPath(); ctx.arc(cxp + ph * 14 * S.zoom, cyp - ph * 34 * S.zoom, (3 + ph * 7) * S.zoom, 0, 7); ctx.fill();
  }
}

function drawTree(d) {
  const z = heightAt(d.x, d.y), s = d.s * S.zoom;
  const [sx, sy] = project(d.x, d.y, z);
  shadow(d.x, d.y, 13 * d.s);
  const sway = Math.sin(S.t * 1.3 + d.x * 2 + d.y) * 1.6 * s;
  ctx.fillStyle = lit('#6e4a2f');
  ctx.fillRect(sx - 2.2 * s, sy - 15 * s, 4.4 * s, 15 * s);
  if (d.k === 'pine') {
    const cols = ['#2e7d46', '#359453', '#3fae5f'];
    for (let i = 0; i < 3; i++) {
      const wdt = (21 - i * 5) * s, top = sy - (30 + i * 15) * s, bot = sy - (11 + i * 13) * s;
      poly([[sx + sway * (i + 1) * 0.5, top], [sx + wdt, bot], [sx - wdt, bot]], lit(cols[i]));
    }
    if (heightAt(d.x, d.y) > 4.2) poly([[sx + sway * 1.5, sy - 62 * s], [sx + 7 * s, sy - 50 * s], [sx - 7 * s, sy - 50 * s]], lit('#ffffff'));
  } else if (d.k === 'palm') {
    ctx.strokeStyle = lit('#8a6a42'); ctx.lineWidth = 3.4 * s;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + 6 * s, sy - 20 * s, sx + 12 * s + sway, sy - 34 * s); ctx.stroke();
    ctx.strokeStyle = lit('#3fae5f'); ctx.lineWidth = 3 * s;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * 6.28 + d.v;
      ctx.beginPath(); ctx.moveTo(sx + 12 * s + sway, sy - 34 * s);
      ctx.quadraticCurveTo(sx + 12 * s + Math.cos(a) * 16 * s, sy - 42 * s,
        sx + 12 * s + Math.cos(a) * 24 * s, sy - 30 * s + Math.abs(Math.sin(a)) * 6 * s); ctx.stroke();
    }
  } else { // oak
    const cols = d.v > 0.82 ? ['#e8913d', '#f2a84e', '#f7bc66'] : ['#4da653', '#5cb862', '#71cc74'];
    [[0, -30, 19], [-13, -21, 13], [13, -21, 13], [0, -40, 14]].forEach(([ox, oy, r], i) => {
      ctx.fillStyle = lit(cols[i % 3]);
      ctx.beginPath(); ctx.arc(sx + ox * s + sway, sy + oy * s, r * s, 0, 7); ctx.fill();
    });
    if (d.v > 0.6) { ctx.fillStyle = '#ff6b6b'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(sx + (hash(d.x, i) - 0.5) * 30 * s, sy - (22 + hash(i, d.y) * 20) * s, 2.1 * s, 0, 7); ctx.fill(); } }
  }
}
function drawDecor(d) {
  const z = heightAt(d.x, d.y), s = d.s * S.zoom;
  const [sx, sy] = project(d.x, d.y, z);
  if (d.k === 'pine' || d.k === 'oak' || d.k === 'palm') return drawTree(d);
  if (d.k === 'rock') {
    shadow(d.x, d.y, 12 * d.s);
    poly([[sx - 14 * s, sy], [sx - 6 * s, sy - 15 * s], [sx + 5 * s, sy - 19 * s], [sx + 14 * s, sy - 4 * s], [sx + 9 * s, sy]], lit('#9296a8'));
    poly([[sx - 6 * s, sy - 15 * s], [sx + 5 * s, sy - 19 * s], [sx + 3 * s, sy - 6 * s], [sx - 4 * s, sy - 5 * s]], lit('#aab0c2'));
  } else if (d.k === 'flower') {
    const cols = ['#ff8fb2', '#ffd94d', '#c792ff', '#ffffff', '#ff7a4d'];
    for (let i = 0; i < 6; i++) {
      const ox = (hash(d.x * 9, i) - 0.5) * 30 * s, oy = (hash(i, d.y * 9) - 0.5) * 13 * s;
      ctx.strokeStyle = lit('#4da653'); ctx.lineWidth = 1.4 * s;
      ctx.beginPath(); ctx.moveTo(sx + ox, sy + oy); ctx.lineTo(sx + ox, sy + oy - 6 * s); ctx.stroke();
      ctx.fillStyle = cols[(i + Math.floor(d.v * 5)) % 5];
      ctx.beginPath(); ctx.arc(sx + ox, sy + oy - 8 * s, 2.9 * s, 0, 7); ctx.fill();
    }
  } else if (d.k === 'cactus') {
    ctx.fillStyle = lit('#3d9970');
    ctx.fillRect(sx - 4 * s, sy - 30 * s, 8 * s, 30 * s);
    ctx.fillRect(sx - 13 * s, sy - 22 * s, 6 * s, 13 * s); ctx.fillRect(sx - 13 * s, sy - 22 * s, 10 * s, 5 * s);
    ctx.fillRect(sx + 8 * s, sy - 26 * s, 6 * s, 15 * s); ctx.fillRect(sx + 3 * s, sy - 26 * s, 10 * s, 5 * s);
    ctx.fillStyle = '#ff8fb2'; ctx.beginPath(); ctx.arc(sx, sy - 32 * s, 3.4 * s, 0, 7); ctx.fill();
  } else { // bush
    ctx.fillStyle = lit('#4da653');
    [[-8, -6, 9], [7, -7, 10], [0, -12, 11]].forEach(([ox, oy, r]) => {
      ctx.beginPath(); ctx.arc(sx + ox * s, sy + oy * s, r * s, 0, 7); ctx.fill();
    });
    ctx.fillStyle = '#ff8fb2';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(sx + (hash(d.x, i * 3) - 0.5) * 22 * s, sy - (6 + hash(i, d.y) * 10) * s, 1.9 * s, 0, 7); ctx.fill(); }
  }
}

// ---------- landmark structures ----------
function drawSunspire() {
  const x = 38, y = 34, z = heightAt(x, y);
  shadow(x, y, 46);
  box(x, y, 5.2, 5.2, 1.4, z, lit('#cfc4ae'), lit('#b8ab90'), lit('#9c8f74'));
  box(x, y, 3.6, 3.6, 6.4, z + 1.4, lit('#f3e6c8'), lit('#e0cfa8'), lit('#c3ae84'));
  box(x, y, 2.5, 2.5, 4.6, z + 7.8, lit('#f8eed2'), lit('#e8d8b2'), lit('#cbb98e'));
  box(x, y, 1.7, 1.7, 2.6, z + 12.4, lit('#fff6da'), lit('#efdcb2'), lit('#d3bd8a'));
  for (let i = 0; i < 6; i++) windowGlow(x - 0.85 + (i % 2) * 1.7, y + 1.82, z + 3 + i * 1.55, 0.15);
  // golden spire cone
  const [tx, ty] = project(x, y, z + 17.4);
  const [l, ly] = project(x - 1.7, y + 0.5, z + 13.4), [r, ry] = project(x + 1.7, y + 0.5, z + 13.4);
  poly([[tx, ty], [r, ry], [l, ly]], lit('#ffb52e'));
  poly([[tx, ty], [r, ry], [(l + r) / 2, (ly + ry) / 2 + 6 * S.zoom]], lit('#ffd94d'));
  // floating sun orb + rays
  const bob = Math.sin(S.t * 1.4) * 4 * S.zoom;
  const g = ctx.createRadialGradient(tx, ty - 26 * S.zoom + bob, 2, tx, ty - 26 * S.zoom + bob, 96 * S.zoom);
  g.addColorStop(0, 'rgba(255,230,140,0.95)'); g.addColorStop(0.35, 'rgba(255,190,60,0.55)'); g.addColorStop(1, 'rgba(255,170,40,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tx, ty - 26 * S.zoom + bob, 96 * S.zoom, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffe98a'; ctx.beginPath(); ctx.arc(tx, ty - 26 * S.zoom + bob, 16 * S.zoom, 0, 7); ctx.fill();
  // pillar of light into the sky
  const beam = ctx.createLinearGradient(0, ty - 420 * S.zoom, 0, ty);
  beam.addColorStop(0, 'rgba(255,220,110,0)'); beam.addColorStop(1, 'rgba(255,220,110,0.30)');
  ctx.fillStyle = beam; ctx.fillRect(tx - 9 * S.zoom, ty - 420 * S.zoom, 18 * S.zoom, 420 * S.zoom);
  ctx.strokeStyle = 'rgba(255,210,90,0.75)'; ctx.lineWidth = 2.4 * S.zoom;
  for (let i = 0; i < 8; i++) {
    const a = S.t * 0.35 + i * Math.PI / 4;
    ctx.beginPath();
    ctx.moveTo(tx + Math.cos(a) * 24 * S.zoom, ty - 26 * S.zoom + bob + Math.sin(a) * 24 * S.zoom);
    ctx.lineTo(tx + Math.cos(a) * 38 * S.zoom, ty - 26 * S.zoom + bob + Math.sin(a) * 38 * S.zoom);
    ctx.stroke();
  }
  // banners
  for (const sgn of [-1, 1]) {
    const [bx, by] = project(x + sgn * 1.9, y + 1.85, z + 7.6);
    ctx.fillStyle = '#c94f3d';
    const wave = Math.sin(S.t * 3 + sgn) * 3 * S.zoom;
    poly([[bx, by], [bx + 11 * S.zoom, by + 3 * S.zoom + wave], [bx + 9 * S.zoom, by + 30 * S.zoom], [bx, by + 34 * S.zoom]], '#c94f3d');
    ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(bx + 5 * S.zoom, by + 13 * S.zoom, 3.4 * S.zoom, 0, 7); ctx.fill();
  }
}
function drawLighthouse() {
  const x = 84, y = 80, z = Math.max(heightAt(x, y), 0.4);
  shadow(x, y, 34);
  for (let i = 0; i < 6; i++) {
    const w = 3.1 - i * 0.3;
    box(x, y, w, w, 1.6, z + i * 1.6, lit(i % 2 ? '#e84f4f' : '#f6f2e8'),
      lit(i % 2 ? '#c93d3d' : '#ddd6c4'), lit(i % 2 ? '#a83232' : '#bfb7a2'));
  }
  const topZ = z + 9.6;
  box(x, y, 2, 2, 0.4, topZ, lit('#3d4a63'), lit('#2f3a4f'), lit('#242e40'));
  const [lx, ly] = project(x, y, topZ + 1.05);
  ctx.fillStyle = S.beaconLit || nightF > 0.3 ? '#fff3b0' : '#bfe6f5';
  ctx.fillRect(lx - 13 * S.zoom, ly - 15 * S.zoom, 26 * S.zoom, 27 * S.zoom);
  ctx.strokeStyle = lit('#3d4a63'); ctx.lineWidth = 2.4 * S.zoom;
  ctx.strokeRect(lx - 13 * S.zoom, ly - 15 * S.zoom, 26 * S.zoom, 27 * S.zoom);
  const [tx, ty] = project(x, y, topZ + 3.4);
  poly([[tx, ty], [lx + 21 * S.zoom, ly - 16 * S.zoom], [lx - 21 * S.zoom, ly - 16 * S.zoom]], lit('#c94f3d'));
  if (S.beaconLit || nightF > 0.3) {
    const a = S.t * 0.55;
    for (const sgn of [0, Math.PI]) {
      const ex = lx + Math.cos(a + sgn) * 330 * S.zoom, ey = ly + Math.sin(a + sgn) * 92 * S.zoom;
      const g = ctx.createLinearGradient(lx, ly, ex, ey);
      g.addColorStop(0, 'rgba(255,240,170,0.5)'); g.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = g;
      poly([[lx, ly], [ex, ey - 26 * S.zoom], [ex, ey + 26 * S.zoom]], g);
    }
    const g2 = ctx.createRadialGradient(lx, ly, 2, lx, ly, 60 * S.zoom);
    g2.addColorStop(0, 'rgba(255,240,170,0.8)'); g2.addColorStop(1, 'rgba(255,240,170,0)');
    ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(lx, ly, 60 * S.zoom, 0, 7); ctx.fill();
  }
  // dock + boats
  for (let i = 0; i < 5; i++) {
    const [dx, dy] = project(86.5 + i * 0.9, 82.5 + i * 0.55, 0.12);
    ctx.fillStyle = lit('#8a6a42');
    ctx.fillRect(dx - 15 * S.zoom, dy - 3 * S.zoom, 30 * S.zoom, 6 * S.zoom);
  }
  drawBoat(89, 85, 0.5); drawBoat(93, 78, -0.4); drawBoat(86.5, 91, 1.1); drawBoat(95, 86, 0.2);
}
function drawBoat(x, y, a) {
  const bob = Math.sin(S.t * 1.8 + x) * 0.09;
  const [sx, sy] = project(x, y, bob);
  const s = S.zoom * 1.55, flip = Math.cos(a) >= 0 ? 1 : -1;
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 6 * s, 30 * s, 7 * s, 0, 0, 7); ctx.fill();
  poly([[sx - 26 * s * flip, sy - 4 * s], [sx + 30 * s * flip, sy - 4 * s], [sx + 18 * s * flip, sy + 8 * s], [sx - 16 * s * flip, sy + 8 * s]], lit('#a85f36'));
  poly([[sx - 26 * s * flip, sy - 4 * s], [sx + 30 * s * flip, sy - 4 * s], [sx + 26 * s * flip, sy - 9 * s], [sx - 22 * s * flip, sy - 9 * s]], lit('#c47a48'));
  ctx.strokeStyle = lit('#6e4a2f'); ctx.lineWidth = 3 * s;
  ctx.beginPath(); ctx.moveTo(sx, sy - 6 * s); ctx.lineTo(sx, sy - 46 * s); ctx.stroke();
  const sway = Math.sin(S.t * 2 + x) * 3 * s;
  poly([[sx, sy - 46 * s], [sx + (20 * flip + sway / s) * s, sy - 12 * s], [sx, sy - 12 * s]], nightF > 0.4 ? '#d8d2e8' : '#fff6e0');
  poly([[sx, sy - 46 * s], [sx + 13 * s * flip, sy - 40 * s], [sx, sy - 34 * s]], '#e84f4f');
}
function drawWindmill(x, y, ph) {
  const z = heightAt(x, y);
  shadow(x, y, 26);
  box(x, y, 2.3, 2.3, 5, z, lit('#f3e2c2'), lit('#ddc69c'), lit('#bfa67e'));
  const [tx, ty] = project(x, y, z + 6.8);
  const [lx, ly] = project(x - 1.45, y + 0.4, z + 5), [rx, ry] = project(x + 1.45, y + 0.4, z + 5);
  poly([[tx, ty], [rx, ry], [lx, ly]], lit('#8a5a34'));
  windowGlow(x, y + 0.87, z + 2.2, 0.12);
  const [hx, hy] = project(x, y + 1.3, z + 4.9);
  ctx.strokeStyle = lit('#f6f2e8'); ctx.lineWidth = 4.6 * S.zoom; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a = S.t * 0.9 + ph + i * Math.PI / 2;
    const ex = hx + Math.cos(a) * 52 * S.zoom, ey = hy + Math.sin(a) * 52 * S.zoom;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.fillStyle = lit('#ffe9b0');
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(a + 0.5);
    ctx.fillRect(-4 * S.zoom, -16 * S.zoom, 20 * S.zoom, 13 * S.zoom); ctx.restore();
  }
  ctx.fillStyle = '#c94f3d'; ctx.beginPath(); ctx.arc(hx, hy, 4.6 * S.zoom, 0, 7); ctx.fill();
}
function drawObservatory() {
  const x = 26, y = 78, z = heightAt(x, y);
  shadow(x, y, 48);
  box(x, y, 6, 6, 2.8, z, lit('#e6ddf2'), lit('#c9bce0'), lit('#a794c4'));
  box(x, y, 4.7, 4.7, 2, z + 2.8, lit('#efe8fa'), lit('#d3c4ea'), lit('#b3a0d4'));
  const [cx, cy] = project(x, y, z + 4.8);
  const dome = ctx.createRadialGradient(cx - 16 * S.zoom, cy - 26 * S.zoom, 6, cx, cy, 58 * S.zoom);
  dome.addColorStop(0, nightF > 0.4 ? '#8fd8ff' : '#bfe9ff');
  dome.addColorStop(0.6, '#5f7fd6'); dome.addColorStop(1, '#3d4a8f');
  ctx.fillStyle = dome;
  ctx.beginPath(); ctx.arc(cx, cy, 98 * S.zoom, Math.PI, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2 * S.zoom;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.ellipse(cx, cy, Math.abs(i) * 36 * S.zoom + 4, 98 * S.zoom, 0, Math.PI, 2 * Math.PI); ctx.stroke();
  }
  // telescope poking from the dome slit + beam to the stars
  ctx.save(); ctx.translate(cx + 20 * S.zoom, cy - 50 * S.zoom); ctx.rotate(-0.62);
  ctx.fillStyle = '#d9b45b'; ctx.fillRect(-8 * S.zoom, -10 * S.zoom, 84 * S.zoom, 20 * S.zoom);
  ctx.fillStyle = '#b8913d'; ctx.fillRect(55 * S.zoom, -13 * S.zoom, 20 * S.zoom, 26 * S.zoom);
  ctx.fillStyle = '#8fd8ff'; ctx.fillRect(73 * S.zoom, -8 * S.zoom, 5 * S.zoom, 16 * S.zoom);
  ctx.restore();
  if (nightF > 0.25) {
    const bg = ctx.createLinearGradient(cx, cy, cx + 340 * S.zoom, cy - 430 * S.zoom);
    bg.addColorStop(0, 'rgba(160,220,255,0.42)'); bg.addColorStop(1, 'rgba(160,220,255,0)');
    ctx.fillStyle = bg;
    poly([[cx + 52 * S.zoom, cy - 88 * S.zoom], [cx + 380 * S.zoom, cy - 470 * S.zoom], [cx + 430 * S.zoom, cy - 400 * S.zoom]], bg);
  }
  // floating crystals
  for (let i = 0; i < 5; i++) {
    const a = S.t * 0.6 + i * 1.257;
    const [px, py] = project(x + Math.cos(a) * 4.6, y + Math.sin(a) * 4.6, z + 4.6 + Math.sin(S.t * 1.7 + i) * 0.4);
    ctx.fillStyle = ['#c792ff', '#8fd8ff', '#ff8fb2'][i % 3];
    poly([[px, py - 15 * S.zoom], [px + 7 * S.zoom, py], [px, py + 15 * S.zoom], [px - 7 * S.zoom, py]], ctx.fillStyle);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    poly([[px, py - 15 * S.zoom], [px + 7 * S.zoom, py], [px, py]], 'rgba(255,255,255,0.55)');
  }
  for (let i = 0; i < 4; i++) windowGlow(x - 2 + i * 1.35, y + 3.02, z + 1.7, 0.17);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.28;
    const [lx2, ly2] = project(x + Math.cos(a) * 4.4, y + Math.sin(a) * 4.4, z + 0.9);
    ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(lx2, ly2, 4.2 * S.zoom, 0, 7); ctx.fill();
    if (nightF > 0.2) {
      const lg = ctx.createRadialGradient(lx2, ly2, 2, lx2, ly2, 40 * S.zoom);
      lg.addColorStop(0, 'rgba(255,210,90,0.5)'); lg.addColorStop(1, 'rgba(255,210,90,0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx2, ly2, 40 * S.zoom, 0, 7); ctx.fill();
    }
  }
}
function drawForge() {
  const x = 88, y = 24, z = heightAt(x, y);
  shadow(x, y, 44);
  // volcano cone behind
  const [vx, vy] = project(x + 3.5, y - 3.5, z);
  poly([[vx, vy - 215 * S.zoom], [vx + 108 * S.zoom, vy + 10 * S.zoom], [vx - 108 * S.zoom, vy + 10 * S.zoom]], lit('#5f483d'));
  poly([[vx, vy - 215 * S.zoom], [vx + 38 * S.zoom, vy - 138 * S.zoom], [vx - 38 * S.zoom, vy - 138 * S.zoom]], lit('#7d6252'));
  ctx.fillStyle = '#ff7a2e';
  ctx.beginPath(); ctx.ellipse(vx, vy - 212 * S.zoom, 25 * S.zoom, 8 * S.zoom, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ff9a3d'; ctx.lineWidth = 5 * S.zoom; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(vx - 6 * S.zoom, vy - 146 * S.zoom);
  ctx.quadraticCurveTo(vx - 22 * S.zoom, vy - 92 * S.zoom, vx - 34 * S.zoom, vy - 30 * S.zoom); ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const ph = (S.t * 0.22 + i / 4) % 1;
    ctx.fillStyle = `rgba(90,84,96,${0.45 * (1 - ph)})`;
    ctx.beginPath(); ctx.arc(vx + ph * 30 * S.zoom, vy - 156 * S.zoom - ph * 56 * S.zoom, (8 + ph * 17) * S.zoom, 0, 7); ctx.fill();
  }
  box(x, y, 3.6, 3, 2, z, lit('#8d7a68'), lit('#72614f'), lit('#57493b'));
  roof(x, y, 3.6, 3, z + 2, 1.25, '#4a3a30');
  // chimney with sparks
  box(x + 1.3, y - 0.8, 0.7, 0.7, 3.4, z, lit('#9c8a76'), lit('#7d6c5a'), lit('#5f5142'));
  const [sx, sy] = project(x + 1.3, y - 0.8, z + 3.5);
  for (let i = 0; i < 7; i++) {
    const ph = (S.t * 0.9 + i / 7) % 1;
    ctx.fillStyle = `rgba(255,${150 + ph * 80 | 0},50,${1 - ph})`;
    ctx.beginPath(); ctx.arc(sx + Math.sin(ph * 9 + i) * 9 * S.zoom, sy - ph * 44 * S.zoom, 2.4 * S.zoom, 0, 7); ctx.fill();
  }
  windowGlow(x - 0.9, y + 1.52, z + 1.1, 0.2);
  const [gx, gy] = project(x + 0.8, y + 1.55, z + 0.75);
  const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, 34 * S.zoom);
  g.addColorStop(0, 'rgba(255,140,50,0.75)'); g.addColorStop(1, 'rgba(255,140,50,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(gx, gy, 34 * S.zoom, 0, 7); ctx.fill();
}
function drawArch() {
  const x = 60, y = 88, z = heightAt(x, y);
  shadow(x, y, 40);
  for (const sgn of [-1, 1]) {
    box(x + sgn * 2.1, y, 1.15, 1.15, 4.3, z, lit('#e8dcc0'), lit('#cbbc98'), lit('#a69572'));
    box(x + sgn * 2.1, y, 1.45, 1.45, 0.5, z + 4.3, lit('#f0e4c8'), lit('#d3c29e'), lit('#b09e78'));
  }
  box(x, y, 5.6, 1.3, 0.85, z + 4.8, lit('#f0e4c8'), lit('#d3c29e'), lit('#b09e78'));
  // broken chunk + vines
  box(x + 3.6, y + 1.6, 1, 1, 0.8, z, lit('#e0d2b2'), lit('#c2b08a'), lit('#9c8a66'));
  ctx.strokeStyle = lit('#4da653'); ctx.lineWidth = 3 * S.zoom;
  for (let i = 0; i < 5; i++) {
    const [vx, vy] = project(x - 2.4 + i * 1.2, y + 0.68, z + 4.9);
    ctx.beginPath(); ctx.moveTo(vx, vy);
    ctx.quadraticCurveTo(vx + 4 * S.zoom, vy + 22 * S.zoom, vx - 2 * S.zoom, vy + (34 + hash(i, 3) * 22) * S.zoom); ctx.stroke();
  }
}
function drawSkybridge() {
  // arched bridge over the river near (44,50)
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, x = lerp(39, 49, t), y = lerp(53.5, 46.5, t);
    const z = 1.1 + Math.sin(t * Math.PI) * 1.5;
    pts.push([x, y, z]);
  }
  for (const off of [-0.85, 0.85]) {
    ctx.strokeStyle = lit('#a8763e'); ctx.lineWidth = 7 * S.zoom; ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach(([x, y, z], i) => {
      const [sx, sy] = project(x + off * 0.7, y + off * 0.7, z);
      i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
    });
    ctx.stroke();
    ctx.strokeStyle = lit('#d9a45b'); ctx.lineWidth = 3 * S.zoom;
    ctx.beginPath();
    pts.forEach(([x, y, z], i) => {
      const [sx, sy] = project(x + off * 0.7, y + off * 0.7, z + 0.55);
      i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
    });
    ctx.stroke();
  }
  for (let i = 0; i <= 12; i += 2) {
    const [x, y, z] = pts[i];
    for (const off of [-0.85, 0.85]) {
      const [sx, sy] = project(x + off * 0.7, y + off * 0.7, z);
      ctx.strokeStyle = lit('#8a5a34'); ctx.lineWidth = 3.4 * S.zoom;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 15 * S.zoom); ctx.stroke();
      ctx.fillStyle = nightF > 0.25 ? '#ffd94d' : '#fff3b0';
      ctx.beginPath(); ctx.arc(sx, sy - 18 * S.zoom, 3.6 * S.zoom, 0, 7); ctx.fill();
    }
  }
  // market stalls + fountain in town
}
function drawTownExtras() {
  const fx = 52, fy = 58, z = heightAt(fx, fy);
  const [sx, sy] = project(fx, fy, z);
  ctx.fillStyle = lit('#b9c4d4');
  ctx.beginPath(); ctx.ellipse(sx, sy, 44 * S.zoom, 19 * S.zoom, 0, 0, 7); ctx.fill();
  ctx.fillStyle = shade('#3fb6e8', 1 - nightF * 0.4);
  ctx.beginPath(); ctx.ellipse(sx, sy - 3 * S.zoom, 37 * S.zoom, 15 * S.zoom, 0, 0, 7); ctx.fill();
  ctx.fillStyle = lit('#d4dde8'); ctx.fillRect(sx - 4 * S.zoom, sy - 34 * S.zoom, 8 * S.zoom, 30 * S.zoom);
  ctx.strokeStyle = 'rgba(190,235,255,0.9)'; ctx.lineWidth = 2.6 * S.zoom;
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * 6.28 + S.t * 0.4;
    ctx.beginPath(); ctx.moveTo(sx, sy - 36 * S.zoom);
    ctx.quadraticCurveTo(sx + Math.cos(a) * 20 * S.zoom, sy - 52 * S.zoom,
      sx + Math.cos(a) * 32 * S.zoom, sy - 6 * S.zoom + Math.sin(a) * 8 * S.zoom); ctx.stroke();
  }
  // market stalls with striped canopies
  const stalls = [[48.5, 59.5, '#e84f4f'], [55.5, 59.5, '#2e8f86'], [48.5, 56.5, '#d98a2b'], [55.5, 56.5, '#8a5fd6'], [52, 62.8, '#e84f8f'], [45.8, 58, '#3d6fc9'], [58.2, 58, '#2e9e5b']];
  for (const [x, y, c] of stalls) {
    const zz = heightAt(x, y);
    box(x, y, 1.7, 1.2, 0.85, zz, lit('#a8763e'), lit('#8a5f30'), lit('#6e4a24'));
    for (let i = 0; i < 5; i++) {
      const [ax, ay] = project(x - 0.95 + i * 0.48, y + 0.75, zz + 1.85);
      const [bx, by] = project(x - 0.95 + (i + 1) * 0.48, y + 0.75, zz + 1.85);
      const [cx2, cy2] = project(x - 0.95 + (i + 1) * 0.48, y - 0.75, zz + 2.15);
      const [dx2, dy2] = project(x - 0.95 + i * 0.48, y - 0.75, zz + 2.15);
      poly([[ax, ay], [bx, by], [cx2, cy2], [dx2, dy2]], lit(i % 2 ? '#fff6e0' : c));
    }
    // goods
    for (let i = 0; i < 6; i++) {
      const [gx, gy] = project(x - 0.6 + (i % 3) * 0.55, y + 0.25 - Math.floor(i / 3) * 0.5, zz + 0.95);
      ctx.fillStyle = ['#ff6b6b', '#ffd94d', '#9dff70', '#ff9a3d'][i % 4];
      ctx.beginPath(); ctx.arc(gx, gy, 4.4 * S.zoom, 0, 7); ctx.fill();
    }
  }
  // festival bunting strung across the plaza
  for (const [ax, ay, bx, by] of [[48, 55, 56, 55], [48, 61, 56, 61], [49, 54, 49, 62], [55, 54, 55, 62]]) {
    const [x1, y1] = project(ax, ay, heightAt(ax, ay) + 3.4);
    const [x2, y2] = project(bx, by, heightAt(bx, by) + 3.4);
    ctx.strokeStyle = 'rgba(90,64,40,0.8)'; ctx.lineWidth = 1.8 * S.zoom;
    ctx.beginPath(); ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + 26 * S.zoom, x2, y2); ctx.stroke();
    const cols = ['#e84f4f', '#ffd94d', '#2e8f86', '#ff8fb2', '#8a5fd6', '#9dff70'];
    for (let i = 1; i < 11; i++) {
      const t = i / 11;
      const px = lerp(x1, x2, t), py = lerp(y1, y2, t) + Math.sin(t * Math.PI) * 24 * S.zoom;
      poly([[px - 6 * S.zoom, py], [px + 6 * S.zoom, py], [px, py + 13 * S.zoom]], cols[i % 6]);
    }
  }
  // lamp posts
  for (const [x, y] of [[49, 61], [55, 61], [49, 55], [55, 55], [52, 63.5]]) {
    const zz = heightAt(x, y);
    const [lx, ly] = project(x, y, zz);
    ctx.strokeStyle = lit('#3d4a63'); ctx.lineWidth = 3.4 * S.zoom;
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly - 34 * S.zoom); ctx.stroke();
    ctx.fillStyle = nightF > 0.2 ? '#ffd94d' : '#fff3b0';
    ctx.beginPath(); ctx.arc(lx, ly - 38 * S.zoom, 5.4 * S.zoom, 0, 7); ctx.fill();
    if (nightF > 0.2) {
      const g = ctx.createRadialGradient(lx, ly - 38 * S.zoom, 2, lx, ly - 38 * S.zoom, 44 * S.zoom);
      g.addColorStop(0, 'rgba(255,210,90,0.45)'); g.addColorStop(1, 'rgba(255,210,90,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, ly - 38 * S.zoom, 44 * S.zoom, 0, 7); ctx.fill();
    }
  }
}

// ---------- characters & vehicle ----------
function drawPerson(x, y, dir, opts = {}) {
  const z = heightAt(x, y);
  const [sx, sy] = project(x, y, z);
  const s = S.zoom * (opts.scale || 1);
  const walk = opts.moving ? Math.sin(S.t * 11) : 0;
  const bob = opts.moving ? Math.abs(Math.sin(S.t * 11)) * 3.2 * s : Math.sin(S.t * 2.2 + x) * 1.1 * s;
  const hopZ = (opts.hop || 0) * 16 * s;
  shadow(x, y, 11 * (opts.scale || 1));
  const base = sy - bob - hopZ;
  const cloak = opts.cloak || '#2e8f86', trim = opts.trim || '#ffd94d';
  // legs / boots
  ctx.strokeStyle = lit('#4a3a52'); ctx.lineWidth = 5 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx - 3.4 * s, base - 13 * s); ctx.lineTo(sx - 3.4 * s + walk * 6 * s, base); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx + 3.4 * s, base - 13 * s); ctx.lineTo(sx + 3.4 * s - walk * 6 * s, base); ctx.stroke();
  // cloak body (tapered, flowing)
  const sway = Math.sin(S.t * 3.1 + x * 2) * 2.2 * s + (opts.moving ? -Math.cos(dir) * 3 * s : 0);
  poly([[sx - 9.5 * s, base - 8 * s], [sx - 6.5 * s, base - 34 * s], [sx + 6.5 * s, base - 34 * s],
        [sx + 9.5 * s, base - 8 * s], [sx + sway, base - 3 * s]], lit(cloak));
  poly([[sx - 6.5 * s, base - 34 * s], [sx, base - 34 * s], [sx + sway * 0.4, base - 5 * s], [sx - 9.5 * s, base - 8 * s]], lit(cloak, 1.14));
  // belt + satchel
  ctx.fillStyle = lit('#6e4a2f'); ctx.fillRect(sx - 7 * s, base - 21 * s, 14 * s, 3.6 * s);
  ctx.fillStyle = trim; ctx.fillRect(sx - 2 * s, base - 21.4 * s, 4 * s, 4.4 * s);
  ctx.fillStyle = lit('#a8763e'); ctx.fillRect(sx + 6.5 * s, base - 20 * s, 7 * s, 8 * s);
  // arms
  ctx.strokeStyle = lit(cloak, 0.9); ctx.lineWidth = 4.6 * s;
  ctx.beginPath(); ctx.moveTo(sx - 6 * s, base - 31 * s); ctx.lineTo(sx - 10.5 * s, base - 19 * s + walk * 4 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx + 6 * s, base - 31 * s); ctx.lineTo(sx + 10.5 * s, base - 19 * s - walk * 4 * s); ctx.stroke();
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(sx - 10.5 * s, base - 18 * s + walk * 4 * s, 2.9 * s, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(sx + 10.5 * s, base - 18 * s - walk * 4 * s, 2.9 * s, 0, 7); ctx.fill();
  // scarf streaming
  ctx.strokeStyle = trim; ctx.lineWidth = 4.4 * s;
  ctx.beginPath(); ctx.moveTo(sx - 3 * s, base - 35 * s);
  ctx.quadraticCurveTo(sx - 14 * s, base - 33 * s + Math.sin(S.t * 5) * 2.4 * s,
    sx - 20 * s, base - 27 * s + Math.sin(S.t * 5 + 1) * 3.4 * s); ctx.stroke();
  // head + hood + hair
  ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(sx, base - 41 * s, 7.6 * s, 0, 7); ctx.fill();
  ctx.fillStyle = lit(cloak, 0.92);
  ctx.beginPath(); ctx.arc(sx, base - 43 * s, 8.8 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  poly([[sx - 8.8 * s, base - 43 * s], [sx - 11 * s, base - 30 * s], [sx - 5 * s, base - 33 * s]], lit(cloak, 0.92));
  poly([[sx + 8.8 * s, base - 43 * s], [sx + 11 * s, base - 30 * s], [sx + 5 * s, base - 33 * s]], lit(cloak, 0.92));
  ctx.fillStyle = opts.hair || '#5a3a22';
  ctx.beginPath(); ctx.arc(sx, base - 45.5 * s, 6.4 * s, Math.PI, 0); ctx.fill();
  // face
  ctx.fillStyle = '#33303e';
  ctx.beginPath(); ctx.arc(sx - 2.7 * s, base - 41 * s, 1.15 * s, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(sx + 2.7 * s, base - 41 * s, 1.15 * s, 0, 7); ctx.fill();
  ctx.strokeStyle = '#b06a4a'; ctx.lineWidth = 1.4 * s;
  ctx.beginPath(); ctx.arc(sx, base - 38.4 * s, 2.6 * s, 0.25, Math.PI - 0.25); ctx.stroke();
  ctx.fillStyle = 'rgba(255,140,150,0.55)';
  ctx.beginPath(); ctx.arc(sx - 5 * s, base - 38.6 * s, 2 * s, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(sx + 5 * s, base - 38.6 * s, 2 * s, 0, 7); ctx.fill();
  if (opts.name) {
    ctx.font = `600 ${11.5 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    const wdt = ctx.measureText(opts.name).width + 14 * s;
    ctx.fillStyle = 'rgba(16,20,38,0.62)';
    roundRect(sx - wdt / 2, base - 66 * s, wdt, 17 * s, 8 * s); ctx.fill();
    ctx.fillStyle = '#fff6e0'; ctx.fillText(opts.name, sx, base - 53.5 * s);
  }
  return [sx, base];
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function drawVehicle() {
  const x = S.vx, y = S.vy, z = heightAt(x, y);
  shadow(x, y, 30);
  // body as an iso box rotated by heading: draw with screen-space transform
  const [sx, sy] = project(x, y, z);
  const s = S.zoom * 1.62;
  // heading in screen space
  const [hx, hy] = project(x + Math.cos(S.va), y + Math.sin(S.va), z);
  const ang = clamp(Math.atan2(hy - sy, hx - sx), -0.22, 0.22) * (hx >= sx ? 1 : -1) * 0 + clamp(Math.atan2(hy - sy, Math.abs(hx - sx) + 0.001), -0.22, 0.22);
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang); ctx.scale(hx >= sx ? 1 : -1, 0.92);
  const bounce = S.moving && S.inVehicle ? Math.sin(S.t * 17) * 1.3 * s : 0;
  ctx.translate(0, bounce);
  // wheels
  const wheel = (wx, wy) => {
    ctx.fillStyle = '#26262e'; ctx.beginPath(); ctx.arc(wx, wy, 10.5 * s, 0, 7); ctx.fill();
    ctx.fillStyle = '#4a4a58'; ctx.beginPath(); ctx.arc(wx, wy, 6 * s, 0, 7); ctx.fill();
    ctx.strokeStyle = '#c9ccd8'; ctx.lineWidth = 2 * s;
    const rot = S.t * S.vSpeed * 1.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(wx, wy);
      ctx.lineTo(wx + Math.cos(rot + i * 2.1) * 5.4 * s, wy + Math.sin(rot + i * 2.1) * 5.4 * s); ctx.stroke();
    }
  };
  // lower body
  ctx.fillStyle = lit('#e86a2e');
  roundRect(-34 * s, -19 * s, 68 * s, 17 * s, 6 * s); ctx.fill();
  ctx.fillStyle = lit('#f2813f');
  roundRect(-34 * s, -23 * s, 68 * s, 12 * s, 6 * s); ctx.fill();
  // hood stripe + grille + headlights
  ctx.fillStyle = lit('#ffd94d'); ctx.fillRect(14 * s, -22 * s, 18 * s, 4 * s);
  ctx.fillStyle = '#33303e'; roundRect(29 * s, -17 * s, 6 * s, 11 * s, 2 * s); ctx.fill();
  ctx.fillStyle = nightF > 0.2 ? '#fff3b0' : '#ffeeb8';
  ctx.beginPath(); ctx.arc(33 * s, -19 * s, 3.6 * s, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(33 * s, -9 * s, 3.6 * s, 0, 7); ctx.fill();
  if (nightF > 0.2 && S.inVehicle) {
    const g = ctx.createLinearGradient(34 * s, 0, 150 * s, 0);
    g.addColorStop(0, 'rgba(255,240,170,0.4)'); g.addColorStop(1, 'rgba(255,240,170,0)');
    ctx.fillStyle = g;
    poly([[34 * s, -19 * s], [150 * s, -42 * s], [150 * s, 16 * s], [34 * s, -9 * s]], g);
  }
  // cabin / roll cage
  ctx.fillStyle = lit('#2e8f86');
  roundRect(-19 * s, -38 * s, 34 * s, 19 * s, 6 * s); ctx.fill();
  ctx.fillStyle = 'rgba(170,225,250,0.92)';
  roundRect(-15 * s, -35 * s, 13 * s, 13 * s, 3 * s); ctx.fill();
  roundRect(1 * s, -35 * s, 11 * s, 13 * s, 3 * s); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  poly([[-13 * s, -35 * s], [-6 * s, -35 * s], [-11 * s, -22 * s], [-15 * s, -22 * s]], 'rgba(255,255,255,0.5)');
  // roof rack + spare + flag
  ctx.strokeStyle = lit('#6e4a2f'); ctx.lineWidth = 3 * s;
  ctx.beginPath(); ctx.moveTo(-17 * s, -40 * s); ctx.lineTo(13 * s, -40 * s); ctx.stroke();
  ctx.fillStyle = lit('#c94f3d'); roundRect(-14 * s, -47 * s, 16 * s, 7 * s, 3 * s); ctx.fill();
  ctx.fillStyle = '#26262e'; ctx.beginPath(); ctx.arc(-36 * s, -22 * s, 9 * s, 0, 7); ctx.fill();
  ctx.fillStyle = '#4a4a58'; ctx.beginPath(); ctx.arc(-36 * s, -22 * s, 4.6 * s, 0, 7); ctx.fill();
  ctx.strokeStyle = '#888'; ctx.lineWidth = 2 * s;
  ctx.beginPath(); ctx.moveTo(-31 * s, -24 * s); ctx.lineTo(-31 * s, -58 * s); ctx.stroke();
  const fw = Math.sin(S.t * 7) * 3 * s;
  poly([[-31 * s, -58 * s], [-14 * s, -54 * s + fw], [-31 * s, -49 * s]], '#ffd94d');
  wheel(-21 * s, -2 * s); wheel(22 * s, -2 * s);
  ctx.restore();
  if (!shotParam && !S.inVehicle && dist(S.px, S.py, x, y) < 7) {
    const [tx, ty] = project(x, y, z + 4.4);
    ctx.font = `700 ${13 * s}px system-ui, sans-serif`; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(16,20,38,0.72)';
    roundRect(tx - 74 * s, ty - 15 * s, 148 * s, 22 * s, 11 * s); ctx.fill();
    ctx.fillStyle = '#ffd94d'; ctx.fillText('E — Drive the Dune Runner', tx, ty);
  }
}

function drawCritter(c) {
  const z = heightAt(c.x, c.y);
  if (z < 0.1) return;
  const [sx, sy] = project(c.x, c.y, z);
  const s = S.zoom * c.s;
  const hop = Math.abs(Math.sin(S.t * 6 + c.t * 3)) * (c.k === 'rabbit' ? 7 : 2.4) * s;
  shadow(c.x, c.y, 8 * c.s);
  const body = c.k === 'deer' ? '#b5814e' : c.k === 'fox' ? '#e8762e' : '#cfd4de';
  ctx.fillStyle = lit(body);
  ctx.beginPath(); ctx.ellipse(sx, sy - 11 * s - hop, 11 * s, 7 * s, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(sx + 11 * s, sy - 17 * s - hop, 5.4 * s, 0, 7); ctx.fill();
  if (c.k === 'deer') {
    ctx.strokeStyle = lit('#8a6238'); ctx.lineWidth = 1.8 * s;
    for (const sgn of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(sx + 10 * s, sy - 21 * s - hop);
      ctx.lineTo(sx + (10 + sgn * 4) * s, sy - 30 * s - hop); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx + (10 + sgn * 2.4) * s, sy - 26 * s - hop);
      ctx.lineTo(sx + (10 + sgn * 6.5) * s, sy - 28 * s - hop); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(sx + (hash(c.x, i) - 0.5) * 15 * s, sy - (9 + hash(i, c.y) * 6) * s - hop, 1.6 * s, 0, 7); ctx.fill(); }
  } else if (c.k === 'fox') {
    poly([[sx - 10 * s, sy - 13 * s - hop], [sx - 22 * s, sy - 19 * s - hop], [sx - 19 * s, sy - 6 * s - hop]], lit('#e8762e'));
    poly([[sx - 19 * s, sy - 9 * s - hop], [sx - 22 * s, sy - 19 * s - hop], [sx - 15 * s, sy - 11 * s - hop]], '#fff6e0');
    poly([[sx + 8 * s, sy - 21 * s - hop], [sx + 10 * s, sy - 28 * s - hop], [sx + 13 * s, sy - 21 * s - hop]], lit('#e8762e'));
  } else {
    ctx.fillStyle = lit('#cfd4de');
    ctx.beginPath(); ctx.ellipse(sx + 9 * s, sy - 27 * s - hop, 2.6 * s, 8 * s, 0.25, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(sx + 14 * s, sy - 27 * s - hop, 2.6 * s, 8 * s, -0.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx - 11 * s, sy - 13 * s - hop, 3.6 * s, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#26262e';
  ctx.beginPath(); ctx.arc(sx + 13.5 * s, sy - 18 * s - hop, 1.2 * s, 0, 7); ctx.fill();
  ctx.strokeStyle = lit(body, 0.8); ctx.lineWidth = 2.6 * s; ctx.lineCap = 'round';
  const lp = Math.sin(S.t * 9 + c.t * 4) * 4 * s;
  ctx.beginPath(); ctx.moveTo(sx - 7 * s, sy - 6 * s - hop); ctx.lineTo(sx - 7 * s + lp, sy - hop * 0.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx + 7 * s, sy - 6 * s - hop); ctx.lineTo(sx + 7 * s - lp, sy - hop * 0.4); ctx.stroke();
}

function drawShard(s) {
  if (s.got) return;
  const z = heightAt(s.x, s.y);
  const bob = Math.sin(S.t * 2.2 + s.x) * 0.22;
  const [sx, sy] = project(s.x, s.y, z + 1.35 + bob);
  const sc = S.zoom;
  const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, 46 * sc);
  g.addColorStop(0, 'rgba(255,220,110,0.85)'); g.addColorStop(1, 'rgba(255,190,60,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 46 * sc, 0, 7); ctx.fill();
  // light pillar
  const grad = ctx.createLinearGradient(0, sy - 130 * sc, 0, sy);
  grad.addColorStop(0, 'rgba(255,220,110,0)'); grad.addColorStop(1, 'rgba(255,220,110,0.4)');
  ctx.fillStyle = grad; ctx.fillRect(sx - 4.5 * sc, sy - 130 * sc, 9 * sc, 130 * sc);
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.sin(S.t * 1.8 + s.x) * 0.35);
  poly([[0, -21 * sc], [11 * sc, 0], [0, 21 * sc], [-11 * sc, 0]], '#ffb52e');
  poly([[0, -21 * sc], [11 * sc, 0], [0, 0]], '#ffe98a');
  poly([[0, -21 * sc], [-11 * sc, 0], [0, 0]], '#ffd94d');
  ctx.restore();
  ctx.fillStyle = '#fff6d8';
  for (let i = 0; i < 4; i++) {
    const a = S.t * 2.4 + i * 1.57;
    ctx.beginPath(); ctx.arc(sx + Math.cos(a) * 19 * sc, sy + Math.sin(a) * 12 * sc, 2.2 * sc, 0, 7); ctx.fill();
  }
}

function drawLeviathan() {
  // A colossal sky-whale circles the Sunspire, runes glowing along its flank.
  const a = S.t * 0.07;
  const x = 38 + Math.cos(a) * 11, y = 34 + Math.sin(a) * 11;
  const z = 14 + Math.sin(S.t * 0.5) * 0.8;
  const [sx, sy] = project(x, y, z);
  const s = S.zoom * 2.65;
  const flip = Math.cos(a + Math.PI / 2) >= 0 ? 1 : -1;
  const sway = Math.sin(S.t * 1.6) * 4 * s;
  ctx.save(); ctx.translate(sx, sy); ctx.scale(flip, 1);
  // tail fluke
  ctx.fillStyle = lit('#3d6fc9', 0.92);
  poly([[-52 * s, 0], [-86 * s, -20 * s + sway], [-78 * s, 2 * s], [-88 * s, 20 * s + sway]], lit('#3d6fc9', 0.92));
  // body
  const bg = ctx.createLinearGradient(0, -26 * s, 0, 26 * s);
  bg.addColorStop(0, lit('#5f9fe8')); bg.addColorStop(0.55, lit('#3d6fc9')); bg.addColorStop(1, lit('#d9ecfa'));
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.ellipse(0, 0, 62 * s, 24 * s, -0.06, 0, 7); ctx.fill();
  // belly ridges
  ctx.strokeStyle = 'rgba(90,140,190,0.55)'; ctx.lineWidth = 2 * s;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath(); ctx.arc(28 * s - i * 13 * s, 12 * s, 15 * s, 0.25, Math.PI - 0.6); ctx.stroke();
  }
  // pectoral fin
  poly([[16 * s, 14 * s], [-6 * s, 42 * s + sway], [30 * s, 24 * s]], lit('#2e5aa8'));
  // dorsal crystal spines
  for (let i = 0; i < 6; i++) {
    const ox = (38 - i * 15) * s, oy = -20 * s + Math.abs(i - 2.5) * 2.4 * s;
    poly([[ox, oy], [ox + 6 * s, oy - 17 * s], [ox + 12 * s, oy]], i % 2 ? '#c792ff' : '#8fd8ff');
  }
  // glowing runes
  ctx.fillStyle = nightF > 0.3 ? '#aef3ff' : '#dff6ff';
  for (let i = 0; i < 7; i++) {
    ctx.beginPath(); ctx.arc((40 - i * 14) * s, -4 * s + Math.sin(i * 1.4) * 5 * s, 3.1 * s, 0, 7); ctx.fill();
  }
  // eye + smile
  ctx.fillStyle = '#14213d'; ctx.beginPath(); ctx.arc(46 * s, -6 * s, 4.4 * s, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(47.5 * s, -7.5 * s, 1.6 * s, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(20,33,61,0.7)'; ctx.lineWidth = 2.4 * s;
  ctx.beginPath(); ctx.arc(50 * s, 4 * s, 9 * s, 0.35, Math.PI * 0.72); ctx.stroke();
  ctx.restore();
  // shadow far below
  const [gx, gy] = project(x, y, Math.max(heightAt(x, y), 0));
  ctx.fillStyle = 'rgba(20,40,60,0.16)';
  ctx.beginPath(); ctx.ellipse(gx, gy, 86 * S.zoom, 30 * S.zoom, 0, 0, 7); ctx.fill();
}
function drawRoute() {
  const target = S.waypoint || questTarget();
  if (!target) return;
  const sx0 = S.inVehicle ? S.vx : S.px, sy0 = S.inVehicle ? S.vy : S.py;
  // gentle curved dotted route on the ground
  const mx = (sx0 + target.x) / 2 + (target.y - sy0) * 0.14;
  const my = (sy0 + target.y) / 2 - (target.x - sx0) * 0.14;
  const steps = 46;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if ((t * steps + S.t * 6) % 3 > 1.7) continue;
    const x = (1 - t) * (1 - t) * sx0 + 2 * (1 - t) * t * mx + t * t * target.x;
    const y = (1 - t) * (1 - t) * sy0 + 2 * (1 - t) * t * my + t * t * target.y;
    const [px, py] = project(x, y, Math.max(heightAt(x, y), -0.2) + 0.16);
    const r = (3.4 + Math.sin(t * 20 - S.t * 7) * 1.1) * S.zoom;
    ctx.fillStyle = S.waypoint ? 'rgba(125,255,206,0.95)' : 'rgba(255,217,77,0.95)';
    ctx.beginPath(); ctx.ellipse(px, py, r * 1.5, r * 0.72, 0, 0, 7); ctx.fill();
  }
  // objective beacon + marker
  const tz = Math.max(heightAt(target.x, target.y), 0);
  const [tx, ty] = project(target.x, target.y, tz);
  const grad = ctx.createLinearGradient(0, ty - 210 * S.zoom, 0, ty);
  grad.addColorStop(0, 'rgba(255,217,77,0)'); grad.addColorStop(1, 'rgba(255,217,77,0.34)');
  ctx.fillStyle = grad; ctx.fillRect(tx - 7 * S.zoom, ty - 210 * S.zoom, 14 * S.zoom, 210 * S.zoom);
  const bobY = ty - 118 * S.zoom + Math.sin(S.t * 2.6) * 7 * S.zoom;
  ctx.fillStyle = '#ffd94d';
  poly([[tx, bobY + 17 * S.zoom], [tx - 13 * S.zoom, bobY - 8 * S.zoom], [tx + 13 * S.zoom, bobY - 8 * S.zoom]], '#ffd94d');
  ctx.fillStyle = '#7a4d00'; ctx.font = `900 ${15 * S.zoom}px system-ui, sans-serif`; ctx.textAlign = 'center';
  ctx.fillText('!', tx, bobY + 2 * S.zoom);
  ctx.strokeStyle = 'rgba(255,217,77,0.85)'; ctx.lineWidth = 2.6 * S.zoom;
  const rr = (26 + Math.sin(S.t * 3.4) * 6) * S.zoom;
  ctx.beginPath(); ctx.ellipse(tx, ty, rr * 1.6, rr * 0.75, 0, 0, 7); ctx.stroke();
}

// ---------- sky & atmosphere ----------
function drawSky() {
  const { top, bot, d, dawn } = skyColors();
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top); g.addColorStop(0.62, bot); g.addColorStop(1, bot);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // stars
  if (nightF > 0.12) {
    for (let i = 0; i < 150; i++) {
      const x = hash(i, 7) * W, y = hash(i, 13) * H * 0.55;
      const tw = 0.45 + 0.55 * Math.sin(S.t * 2 + i * 1.7);
      ctx.fillStyle = `rgba(255,255,255,${nightF * tw * 0.9})`;
      ctx.beginPath(); ctx.arc(x, y, hash(i, 3) * 1.7 + 0.5, 0, 7); ctx.fill();
    }
    // aurora ribbons
    if (nightF > 0.55 && S.rain < 0.4) {
      for (let band = 0; band < 3; band++) {
        ctx.beginPath();
        for (let x = 0; x <= W; x += 26) {
          const y = H * (0.1 + band * 0.055) + Math.sin(x * 0.004 + S.t * 0.5 + band * 1.8) * 30;
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.strokeStyle = ['rgba(90,255,190,0.30)', 'rgba(120,200,255,0.24)', 'rgba(200,140,255,0.20)'][band];
        ctx.lineWidth = 26 - band * 6; ctx.lineCap = 'round'; ctx.stroke();
      }
    }
    // moon
    const mx = W * 0.82, my = H * 0.14;
    const mg = ctx.createRadialGradient(mx, my, 4, mx, my, 74);
    mg.addColorStop(0, 'rgba(240,246,255,0.75)'); mg.addColorStop(1, 'rgba(240,246,255,0)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, 74, 0, 7); ctx.fill();
    ctx.fillStyle = '#f2f6ff'; ctx.beginPath(); ctx.arc(mx, my, 25, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(190,205,230,0.8)';
    [[-8, -5, 5], [7, 6, 4], [10, -10, 3.4]].forEach(([ox, oy, r]) => {
      ctx.beginPath(); ctx.arc(mx + ox, my + oy, r, 0, 7); ctx.fill();
    });
  }
  // sun
  if (d > 0.03) {
    const t = clamp((S.clock - 6) / 12, 0, 1);
    const sx = W * (0.12 + t * 0.76), sy = H * 0.42 - Math.sin(t * Math.PI) * H * 0.3;
    const sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, 230);
    sg.addColorStop(0, `rgba(255,${215 + dawn * 20 | 0},130,${0.85 * d})`);
    sg.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, 230, 0, 7); ctx.fill();
    ctx.fillStyle = dawn > 0.4 ? '#ffb45e' : '#fff0b0';
    ctx.beginPath(); ctx.arc(sx, sy, 42, 0, 7); ctx.fill();
  }
  // distant peaks: two parallax layers with snow caps
  for (const [base, amp, alpha, seed] of [[0.36, 0.24, 0.42, 3.3], [0.42, 0.17, 0.62, 8.7]]) {
    ctx.fillStyle = `rgba(${34 + d * 52 | 0},${54 + d * 70 | 0},${104 + d * 84 | 0},${alpha - dawn * 0.1})`;
    ctx.beginPath(); ctx.moveTo(0, H * base);
    const peaks = [];
    for (let x = 0; x <= W; x += 34) {
      const y = H * base - (fbm(x * 0.004 + S.camX * 0.01 + seed, seed) * H * amp);
      peaks.push([x, y]); ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H * (base + 0.08)); ctx.lineTo(0, H * (base + 0.08)); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(245,250,255,${0.5 * d + 0.18})`;
    for (const [x, y] of peaks) if (y < H * (base - amp * 0.62)) {
      poly([[x, y], [x + 15, y + 17], [x - 15, y + 17]], ctx.fillStyle);
    }
  }
  // god rays at dawn / dusk
  if (dawn > 0.25) {
    const t = clamp((S.clock - 6) / 12, 0, 1);
    const gx = W * (0.12 + t * 0.76), gy = H * 0.42 - Math.sin(t * Math.PI) * H * 0.3;
    ctx.save(); ctx.translate(gx, gy);
    for (let i = 0; i < 7; i++) {
      const a = -0.5 + i * 0.34 + Math.sin(S.t * 0.12 + i) * 0.03;
      const grad = ctx.createLinearGradient(0, 0, Math.cos(a) * W * 0.75, Math.sin(a) * W * 0.75);
      grad.addColorStop(0, `rgba(255,196,96,${0.16 * dawn})`); grad.addColorStop(1, 'rgba(255,196,96,0)');
      ctx.fillStyle = grad;
      poly([[0, 0], [Math.cos(a - 0.045) * W * 0.75, Math.sin(a - 0.045) * W * 0.75],
            [Math.cos(a + 0.045) * W * 0.75, Math.sin(a + 0.045) * W * 0.75]], grad);
    }
    ctx.restore();
  }
  // drifting clouds
  for (let i = 0; i < 14; i++) {
    const cx = ((hash(i, 21) * (W + 420) + S.t * (7 + i * 1.6)) % (W + 420)) - 210;
    const cy = 34 + hash(i, 31) * H * 0.2;
    const sc = 0.95 + hash(i, 41) * 1.25;
    ctx.fillStyle = S.rain > 0.3 ? `rgba(105,118,138,${0.75})` : `rgba(255,255,255,${0.34 + d * 0.42})`;
    [[0, 0, 44], [-38, 7, 30], [38, 7, 33], [6, -15, 32]].forEach(([ox, oy, r]) => {
      ctx.beginPath(); ctx.ellipse(cx + ox * sc, cy + oy * sc, r * sc * 1.5, r * sc * 0.62, 0, 0, 7); ctx.fill();
    });
  }
}
function drawWeather() {
  // aurora wash across the top of the frame on clear nights
  if (nightF > 0.55 && S.rain < 0.4) {
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (let x = 0; x <= W; x += 26) {
        const y = H * (0.05 + band * 0.045) + Math.sin(x * 0.004 + S.t * 0.5 + band * 1.8) * 26;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.strokeStyle = ['rgba(90,255,190,0.20)', 'rgba(120,200,255,0.16)', 'rgba(200,140,255,0.13)'][band];
      ctx.lineWidth = 30 - band * 7; ctx.lineCap = 'round'; ctx.stroke();
    }
  }
  if (S.rain > 0.03) {
    ctx.strokeStyle = `rgba(190,220,250,${0.55 * S.rain})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 260 * S.rain; i++) {
      const x = (hash(i, 51) * W + S.t * 240) % W;
      const y = (hash(i, 61) * H + S.t * 720) % H;
      ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 17);
    }
    ctx.stroke();
  }
  // fireflies / drifting motes
  const n = nightF > 0.4 ? 46 : 22;
  for (let i = 0; i < n; i++) {
    const x = (hash(i, 71) * W + Math.sin(S.t * 0.6 + i * 2.4) * 46 + W) % W;
    const y = H * 0.3 + hash(i, 81) * H * 0.6 + Math.cos(S.t * 0.8 + i * 1.9) * 26;
    const a = nightF > 0.4 ? 0.35 + 0.6 * Math.abs(Math.sin(S.t * 1.8 + i * 2.7)) : 0.3;
    ctx.fillStyle = nightF > 0.4 ? `rgba(220,255,150,${a})` : `rgba(255,250,210,${a})`;
    ctx.beginPath(); ctx.arc(x, y, nightF > 0.4 ? 2.5 : 1.9, 0, 7); ctx.fill();
  }
  // vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
  vg.addColorStop(0, 'rgba(10,14,34,0)'); vg.addColorStop(1, `rgba(10,14,34,${0.3 + nightF * 0.22})`);
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  if (nightF > 0.05) { ctx.fillStyle = `rgba(16,22,64,${nightF * 0.16})`; ctx.fillRect(0, 0, W, H); }
}

// ---------- scene ----------
function drawHorizon() {
  // Sky band + peaks over the far ground so every view has a horizon,
  // a sun or moon, and depth behind the landmarks.
  const { top, bot, d, dawn } = skyColors();
  const bandH = H * 0.30;
  const g = ctx.createLinearGradient(0, 0, 0, bandH);
  g.addColorStop(0, top); g.addColorStop(0.45, bot); g.addColorStop(0.8, bot); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, bandH);
  if (nightF > 0.12) {
    for (let i = 0; i < 130; i++) {
      const x = hash(i, 7) * W, y = hash(i, 13) * bandH * 0.8;
      ctx.fillStyle = `rgba(255,255,255,${nightF * (0.4 + 0.6 * Math.abs(Math.sin(S.t * 2 + i))) * 0.95})`;
      ctx.beginPath(); ctx.arc(x, y, hash(i, 3) * 1.7 + 0.5, 0, 7); ctx.fill();
    }
    if (nightF > 0.5 && S.rain < 0.4) for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (let x = 0; x <= W; x += 26) {
        const y = H * (0.045 + band * 0.04) + Math.sin(x * 0.004 + S.t * 0.5 + band * 1.8) * 22;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.strokeStyle = ['rgba(90,255,190,0.34)', 'rgba(120,200,255,0.26)', 'rgba(200,140,255,0.22)'][band];
      ctx.lineWidth = 24 - band * 6; ctx.lineCap = 'round'; ctx.stroke();
    }
    const mx = W * 0.84, my = H * 0.105;
    const mg = ctx.createRadialGradient(mx, my, 4, mx, my, 80);
    mg.addColorStop(0, 'rgba(240,246,255,0.8)'); mg.addColorStop(1, 'rgba(240,246,255,0)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, 80, 0, 7); ctx.fill();
    ctx.fillStyle = '#f2f6ff'; ctx.beginPath(); ctx.arc(mx, my, 26, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(190,205,230,0.85)';
    [[-8, -5, 5], [7, 6, 4], [10, -10, 3.4]].forEach(([ox, oy, r]) => {
      ctx.beginPath(); ctx.arc(mx + ox, my + oy, r, 0, 7); ctx.fill();
    });
  }
  if (d > 0.03) {
    const t = clamp((S.clock - 6) / 12, 0, 1);
    const sx = W * (0.16 + t * 0.52), sy = bandH * 0.92 - Math.sin(t * Math.PI) * bandH * 0.62;
    const sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, 240);
    sg.addColorStop(0, `rgba(255,${212 + dawn * 24 | 0},126,${0.9 * d})`);
    sg.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, 240, 0, 7); ctx.fill();
    ctx.fillStyle = dawn > 0.35 ? '#ffab52' : '#fff0b0';
    ctx.beginPath(); ctx.arc(sx, sy, 40, 0, 7); ctx.fill();
    if (dawn > 0.25) {
      ctx.save(); ctx.translate(sx, sy);
      for (let i = 0; i < 7; i++) {
        const a = -0.55 + i * 0.36 + Math.sin(S.t * 0.12 + i) * 0.03;
        const grad = ctx.createLinearGradient(0, 0, Math.cos(a) * W * 0.7, Math.sin(a) * W * 0.7);
        grad.addColorStop(0, `rgba(255,196,96,${0.15 * dawn})`); grad.addColorStop(1, 'rgba(255,196,96,0)');
        ctx.fillStyle = grad;
        poly([[0, 0], [Math.cos(a - 0.04) * W * 0.7, Math.sin(a - 0.04) * W * 0.7],
              [Math.cos(a + 0.04) * W * 0.7, Math.sin(a + 0.04) * W * 0.7]], grad);
      }
      ctx.restore();
    }
  }
  for (const [base, amp, alpha, seed] of [[0.30, 0.20, 0.5, 3.3], [0.345, 0.145, 0.72, 8.7]]) {
    ctx.fillStyle = `rgba(${36 + d * 48 | 0},${58 + d * 64 | 0},${108 + d * 76 | 0},${alpha})`;
    ctx.beginPath(); ctx.moveTo(0, H * base);
    const peaks = [];
    for (let x = 0; x <= W; x += 32) {
      const y = H * base - fbm(x * 0.004 + S.camX * 0.012 + seed, seed) * H * amp;
      peaks.push([x, y]); ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H * (base + 0.05)); ctx.lineTo(0, H * (base + 0.05)); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(245,250,255,${0.35 + 0.45 * d})`;
    for (const [x, y] of peaks) if (y < H * (base - amp * 0.6)) poly([[x, y], [x + 14, y + 16], [x - 14, y + 16]], ctx.fillStyle);
  }
  for (let i = 0; i < 12; i++) {
    const cx = ((hash(i, 21) * (W + 420) + S.t * (7 + i * 1.6)) % (W + 420)) - 210;
    const cy = 26 + hash(i, 31) * bandH * 0.55;
    const sc = 0.9 + hash(i, 41) * 1.15;
    ctx.fillStyle = dawn > 0.35 ? 'rgba(255,205,170,0.85)' : nightF > 0.4 ? 'rgba(150,165,210,0.5)' : `rgba(255,255,255,${0.5 + d * 0.4})`;
    [[0, 0, 44], [-38, 7, 30], [38, 7, 33], [6, -15, 32]].forEach(([ox, oy, r]) => {
      ctx.beginPath(); ctx.ellipse(cx + ox * sc, cy + oy * sc, r * sc * 1.5, r * sc * 0.6, 0, 0, 7); ctx.fill();
    });
  }
}
function drawScene() {
  nightF = clamp(1 - daylight() * 1.35, 0, 1);
  drawSky();
  drawTerrain();
  drawHorizon();
  drawRoute();
  // depth-sorted objects
  const items = [];
  const view = 34 / S.zoom + 10, cx = S.camX + S.peekX, cy = S.camY + S.peekY;
  const near = (x, y) => Math.abs(x - cx) < view && Math.abs(y - cy) < view;
  for (const d of decor) if (near(d.x, d.y)) items.push({ s: d.x + d.y, f: () => drawDecor(d) });
  for (const hs of houses) if (near(hs.x, hs.y)) items.push({ s: hs.x + hs.y, f: () => drawHouse(hs) });
  const structures = [
    [38, 34, drawSunspire], [84, 80, drawLighthouse],
    [70, 38.5, () => drawWindmill(70, 38.5, 0)], [74.5, 42, () => drawWindmill(74.5, 42, 2.1)],
    [66, 41.5, () => drawWindmill(66, 41.5, 4.2)],
    [26, 78, drawObservatory], [88, 24, drawForge], [60, 88, drawArch],
    [44, 50, drawSkybridge], [52, 58, drawTownExtras],
  ];
  for (const [x, y, f] of structures) if (near(x, y)) items.push({ s: x + y, f });
  for (const s of shards) if (near(s.x, s.y)) items.push({ s: s.x + s.y, f: () => drawShard(s) });
  for (const n of npcs) if (near(n.x, n.y)) items.push({ s: n.x + n.y, f: () => drawPerson(n.x, n.y, 0, { cloak: n.c, trim: '#fff6e0', name: n.name, scale: 1.42 }) });
  for (const c of critters) if (near(c.x, c.y)) items.push({ s: c.x + c.y, f: () => drawCritter(c) });
  items.push({ s: S.vx + S.vy, f: drawVehicle });
  if (!S.inVehicle) items.push({
    s: S.px + S.py,
    f: () => drawPerson(S.px, S.py, S.dir, { moving: S.moving, hop: Math.sin(S.hop * Math.PI), scale: 1.62, name: 'Wren · Lv ' + S.level }),
  });
  items.sort((a, b) => a.s - b.s);
  for (const it of items) it.f();
  drawLeviathan();
  // particles
  for (const p of particles) {
    const [px, py] = project(p.x, p.y, p.z);
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(px, py, 3.4 * S.zoom, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // birds
  ctx.strokeStyle = `rgba(40,48,72,${0.75 - nightF * 0.4})`; ctx.lineWidth = 2.2 * S.zoom; ctx.lineCap = 'round';
  for (const b of birds) {
    if (!near(b.x, b.y)) continue;
    const [bx, by] = project(b.x, b.y, b.z + Math.sin(S.t * 2 + b.ph) * 0.4);
    const flap = Math.sin(S.t * 9 + b.ph) * 6 * S.zoom;
    ctx.beginPath();
    ctx.moveTo(bx - 10 * S.zoom, by + flap);
    ctx.quadraticCurveTo(bx - 3 * S.zoom, by - 3 * S.zoom, bx, by);
    ctx.quadraticCurveTo(bx + 3 * S.zoom, by - 3 * S.zoom, bx + 10 * S.zoom, by + flap);
    ctx.stroke();
  }
  drawWeather();
}

// ---------- HUD ----------
function panel(x, y, w, h, r = 14) {
  ctx.fillStyle = 'rgba(14,18,38,0.54)';
  roundRect(x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,77,0.35)'; ctx.lineWidth = 1.4;
  roundRect(x, y, w, h, r); ctx.stroke();
}
function bar(x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(8,10,24,0.75)';
  roundRect(x, y, w, h, h / 2); ctx.fill();
  const g = ctx.createLinearGradient(x, y, x + w, y);
  g.addColorStop(0, shade(color, 0.75)); g.addColorStop(1, color);
  ctx.fillStyle = g;
  if (frac > 0.02) { roundRect(x + 1.5, y + 1.5, (w - 3) * clamp(frac, 0, 1), h - 3, (h - 3) / 2); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `700 ${h - 3}px system-ui, sans-serif`; ctx.textAlign = 'left';
  ctx.fillText(label, x + 9, y + h - 4.5);
}
function wrapText(text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { ctx.fillText(line, x, yy); line = ''; yy += lh; }
    line += w + ' ';
  }
  if (line) ctx.fillText(line, x, yy);
  return yy + lh;
}
function fmtClock() {
  const h = Math.floor(S.clock), m = Math.floor((S.clock - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
function drawMinimap(cx, cy, r, big = false) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
  ctx.fillStyle = '#79b657'; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const scale = (r * 2) / (big ? WORLD : 52);
  const ox = big ? cx - WORLD / 2 * scale : cx - S.px * scale;
  const oy = big ? cy - WORLD / 2 * scale : cy - S.py * scale;
  // terrain blocks
  const step = big ? 2 : 2;
  for (let x = 0; x < WORLD; x += step) for (let y = 0; y < WORLD; y += step) {
    const px = ox + x * scale, py = oy + y * scale;
    if (px < cx - r - 6 || px > cx + r + 6 || py < cy - r - 6 || py > cy + r + 6) continue;
    const h = heightAt(x, y), b = biomeAt(x, y, h);
    ctx.fillStyle = b === 'water' ? '#2f9fd8' : b === 'snow' ? '#f2f6fc' : b === 'rock' ? '#8d8fa3'
      : b === 'sand' ? '#eed9a4' : b === 'forest' ? '#3f8c42' : b === 'ember' ? '#7d5a48'
      : b === 'dry' ? '#cdb26a' : '#69b84f';
    ctx.fillRect(px, py, step * scale + 1, step * scale + 1);
  }
  // roads
  ctx.strokeStyle = 'rgba(240,220,175,0.95)'; ctx.lineWidth = big ? 2.6 : 2;
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, y], i) => i ? ctx.lineTo(ox + x * scale, oy + y * scale) : ctx.moveTo(ox + x * scale, oy + y * scale));
    ctx.stroke();
  }
  // route
  const target = S.waypoint || questTarget();
  if (target) {
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2.4; ctx.setLineDash([6, 5]);
    ctx.lineDashOffset = -S.t * 26;
    ctx.beginPath();
    ctx.moveTo(ox + S.px * scale, oy + S.py * scale);
    ctx.quadraticCurveTo(ox + (S.px + target.x) / 2 * scale, oy + (S.py + target.y) / 2 * scale,
      ox + target.x * scale, oy + target.y * scale);
    ctx.stroke(); ctx.setLineDash([]);
    const pulse = 5 + Math.sin(S.t * 4) * 2;
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(ox + target.x * scale, oy + target.y * scale, pulse, 0, 7); ctx.fill();
    ctx.fillStyle = '#7a4d00'; ctx.font = '900 10px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('!', ox + target.x * scale, oy + target.y * scale + 3.5);
  }
  // landmarks
  ctx.textAlign = 'center';
  for (const l of LANDMARKS) {
    const px = ox + l.x * scale, py = oy + l.y * scale;
    ctx.fillStyle = 'rgba(14,18,38,0.78)';
    ctx.beginPath(); ctx.arc(px, py, big ? 11 : 8.5, 0, 7); ctx.fill();
    ctx.strokeStyle = l.color; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = l.color; ctx.font = `${big ? 12 : 10}px system-ui`;
    ctx.fillText(l.icon, px, py + (big ? 4.5 : 3.5));
    if (big) {
      ctx.font = '600 11.5px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(14,18,38,0.75)';
      const wdt = ctx.measureText(l.name).width + 12;
      roundRect(px - wdt / 2, py + 13, wdt, 17, 8); ctx.fill();
      ctx.fillStyle = '#fff6e0'; ctx.fillText(l.name, px, py + 25.5);
    }
  }
  // shards
  for (const s of shards) if (!s.got) {
    ctx.fillStyle = '#ffe98a';
    const px = ox + s.x * scale, py = oy + s.y * scale;
    poly([[px, py - 6], [px + 4.5, py], [px, py + 6], [px - 4.5, py]], '#ffe98a');
  }
  // vehicle + player arrow
  ctx.fillStyle = '#e86a2e';
  ctx.beginPath(); ctx.arc(ox + S.vx * scale, oy + S.vy * scale, 4.6, 0, 7); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.stroke();
  const px = ox + S.px * scale, py = oy + S.py * scale;
  ctx.save(); ctx.translate(px, py); ctx.rotate(S.dir + Math.PI / 2);
  poly([[0, -8], [5.4, 6], [0, 3], [-5.4, 6]], '#ffffff');
  ctx.strokeStyle = '#2e8f86'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5.4, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.4, 6); ctx.closePath(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,217,77,0.75)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  ctx.fillStyle = '#ffd94d'; ctx.font = '900 13px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - r - 7);
}

function drawHUD() {
  const q = QUESTS[S.quest];
  // --- quest panel, top-left ---
  panel(14, 14, 334, q ? 150 : 88);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd94d'; ctx.font = '900 21px Georgia, serif';
  ctx.fillText('✦ Aurelia Vale', 32, 46);
  ctx.fillStyle = 'rgba(255,246,224,0.75)'; ctx.font = '600 11.5px system-ui, sans-serif';
  ctx.fillText('THE SUNSHARD TRAIL', 33, 64);
  if (q) {
    ctx.fillStyle = '#fff6e0'; ctx.font = '800 15.5px system-ui, sans-serif';
    ctx.fillText(`Quest ${S.quest + 1}/5 · ${q.title}`, 32, 90);
    ctx.fillStyle = '#9dffce'; ctx.font = '700 13.5px system-ui, sans-serif';
    const target = questTarget();
    const d = target ? Math.round(dist(S.px, S.py, target.x, target.y) * 12) : 0;
    ctx.fillText(`➤ ${q.goal}   ·   ${d} m`, 32, 111);
    ctx.fillStyle = 'rgba(255,246,224,0.82)'; ctx.font = '12.5px system-ui, sans-serif';
    wrapText(q.text, 30, 131, 278, 15);
  } else {
    ctx.fillStyle = '#9dffce'; ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText('✦ Trail complete — free roam!', 32, 92);
  }
  // quest progress pips
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < S.quest ? '#ffd94d' : i === S.quest ? '#fff6e0' : 'rgba(255,255,255,0.28)';
    const px = 322 - (4 - i) * 17;
    poly([[px, 30], [px + 6, 39], [px, 48], [px - 6, 39]], ctx.fillStyle);
  }
  // --- compass, top-centre ---
  const cw = 340, cx0 = W / 2 - cw / 2;
  panel(cx0, 16, cw, 40, 20);
  const heading = ((Math.atan2(Math.cos(S.dir), -Math.sin(S.dir)) * 180 / Math.PI) + 360) % 360;
  ctx.font = '800 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  const dirs = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW']];
  for (const [deg, label] of dirs) {
    let rel = ((deg - heading + 540) % 360) - 180;
    if (Math.abs(rel) > 82) continue;
    const x = W / 2 + rel * 1.85;
    ctx.fillStyle = label === 'N' ? '#ff8f8f' : 'rgba(255,246,224,0.9)';
    ctx.fillText(label, x, 41);
  }
  for (const l of LANDMARKS) {
    const bearing = (Math.atan2(l.x - S.px, -(l.y - S.py)) * 180 / Math.PI + 360) % 360;
    let rel = ((bearing - heading + 540) % 360) - 180;
    if (Math.abs(rel) > 82) continue;
    ctx.fillStyle = l.color; ctx.font = '12px system-ui';
    ctx.fillText(l.icon, W / 2 + rel * 1.85, 30);
  }
  ctx.fillStyle = '#ffd94d';
  poly([[W / 2, 50], [W / 2 - 6, 59], [W / 2 + 6, 59]], '#ffd94d');
  // --- clock + minimap, top-right ---
  const mr = 74, mcx = W - mr - 20, mcy = mr + 30;
  panel(W - 216, 14, 202, 40, 12);
  ctx.textAlign = 'left'; ctx.fillStyle = '#fff6e0'; ctx.font = '800 15px system-ui, sans-serif';
  const phase = S.clock < 5 ? '☾ Night' : S.clock < 8 ? '☀ Dawn' : S.clock < 17 ? '☀ Day' : S.clock < 20 ? '☀ Dusk' : '☾ Night';
  ctx.fillText(`${phase}  ${fmtClock()}`, W - 202, 40);
  ctx.fillStyle = S.rain > 0.4 ? '#8fd8ff' : 'rgba(255,246,224,0.75)';
  ctx.font = '700 12.5px system-ui, sans-serif';
  ctx.fillText(S.rain > 0.4 ? '☂ Rain' : '☁ Clear', W - 92, 40);
  drawMinimap(mcx, mcy + 52, mr);
  ctx.fillStyle = 'rgba(255,246,224,0.8)'; ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('M — full map', mcx, mcy + 52 + mr + 20);
  // --- player card, bottom-left (hidden in screenshot scenes) ---
  if (!shotParam) {
  panel(14, H - 112, 292, 98);
  // portrait
  const pg = ctx.createRadialGradient(58, H - 92, 4, 58, H - 92, 34);
  pg.addColorStop(0, '#ffe9b0'); pg.addColorStop(1, '#e8913d');
  ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(58, H - 92, 31, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(58, H - 96, 15, 0, 7); ctx.fill();
  ctx.fillStyle = '#2e8f86';
  ctx.beginPath(); ctx.arc(58, H - 100, 17, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillStyle = '#5a3a22'; ctx.beginPath(); ctx.arc(58, H - 104, 12.5, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#33303e';
  ctx.beginPath(); ctx.arc(52.5, H - 96, 2.1, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(63.5, H - 96, 2.1, 0, 7); ctx.fill();
  ctx.strokeStyle = '#b06a4a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(58, H - 90, 5, 0.3, Math.PI - 0.3); ctx.stroke();
  ctx.fillStyle = '#ffd94d'; ctx.font = '900 12px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('Lv ' + S.level, 58, H - 52);
  ctx.textAlign = 'left'; ctx.fillStyle = '#fff6e0'; ctx.font = '800 15.5px system-ui, sans-serif';
  ctx.fillText('Wren, Dawn-Bringer', 100, H - 104);
  bar(100, H - 96, 188, 15, S.hp / 100, '#ff6b6b', `♥ ${Math.round(S.hp)} / 100`);
  bar(100, H - 76, 188, 15, S.stamina / 100, '#9dff70', `⚡ Stamina`);
  bar(100, H - 56, 188, 15, S.xp / (S.level * 300), '#c792ff', `✦ XP ${S.xp} / ${S.level * 300}`);
  ctx.fillStyle = '#ffd94d'; ctx.font = '800 13.5px system-ui, sans-serif';
  ctx.fillText(`◉ ${S.coins} coins    ◆ ${S.shardsGot}/5 sunshards`, 100, H - 26);
  }
  // --- hotbar, bottom-centre ---
  const items = shotParam ? [] : [['🗡', 'Sunblade'], ['🏹', 'Bow'], ['🧪', 'Tonic ×3'], ['🪔', 'Lantern'], ['🗺', 'Map [M]'], ['🎣', 'Rod']];
  const hw = items.length * 54, hx = W / 2 - hw / 2, hy = H - 70;
  items.forEach(([icon, label], i) => {
    const x = hx + i * 54;
    ctx.fillStyle = i === 0 ? 'rgba(255,217,77,0.28)' : 'rgba(14,18,38,0.66)';
    roundRect(x, hy, 48, 48, 11); ctx.fill();
    ctx.strokeStyle = i === 0 ? '#ffd94d' : 'rgba(255,255,255,0.3)'; ctx.lineWidth = i === 0 ? 2.4 : 1.3;
    roundRect(x, hy, 48, 48, 11); ctx.stroke();
    ctx.font = '25px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(icon, x + 24, hy + 29);
    ctx.fillStyle = 'rgba(255,246,224,0.85)'; ctx.font = '600 9.5px system-ui, sans-serif';
    ctx.fillText(label, x + 24, hy + 44);
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '700 10px system-ui';
    ctx.fillText(String(i + 1), x + 10, hy + 15);
  });
  // --- controls / speed, bottom-right (hidden in screenshot scenes) ---
  if (!shotParam) {
  panel(W - 292, H - 128, 276, 112);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffd94d'; ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText(S.inVehicle ? '🚙 DUNE RUNNER' : '🧭 EXPLORER', W - 276, H - 104);
  ctx.fillStyle = '#fff6e0'; ctx.font = '700 12.5px system-ui, sans-serif';
  const lines = S.inVehicle
    ? ['W / S — drive & brake', 'A / D — steer    E — hop out', 'Click — set waypoint route']
    : ['WASD — walk    Shift — sprint', 'E — talk / drive / kindle', 'Click — waypoint · drag — look'];
  lines.forEach((l, i) => ctx.fillText(l, W - 276, H - 82 + i * 19));
  ctx.fillStyle = '#9dffce'; ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText(S.inVehicle ? `Speed ${Math.abs(Math.round(S.vSpeed * 4.2))} km/h` : 'Space hop · R rain · wheel zoom', W - 276, H - 26);
  } else if (S.inVehicle) {
    panel(W - 216, H - 62, 202, 46, 14);
    ctx.textAlign = 'center'; ctx.fillStyle = '#9dffce'; ctx.font = '900 19px system-ui, sans-serif';
    ctx.fillText(`🚙 ${Math.abs(Math.round(S.vSpeed * 4.2))} km/h`, W - 115, H - 33);
  }
  // --- toast ---
  if (S.toastT > 0 && S.toast) {
    ctx.font = '700 15px system-ui, sans-serif';
    const wdt = Math.min(W - 80, ctx.measureText(S.toast).width + 44);
    const a = clamp(S.toastT / 0.6, 0, 1);
    ctx.globalAlpha = a;
    panel(W / 2 - wdt / 2, H - 168, wdt, 40, 20);
    ctx.fillStyle = '#fff6e0'; ctx.textAlign = 'center';
    ctx.fillText(S.toast, W / 2, H - 142);
    ctx.globalAlpha = 1;
  }
  // --- title splash until first input ---
  if (!S.started) {
    ctx.fillStyle = 'rgba(10,14,34,0.34)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94d'; ctx.font = '900 64px Georgia, serif';
    ctx.shadowColor = 'rgba(255,170,40,0.8)'; ctx.shadowBlur = 34;
    ctx.fillText('AURELIA VALE', W / 2, H * 0.34);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff6e0'; ctx.font = '600 19px Georgia, serif';
    ctx.fillText('— The Sunshard Trail —', W / 2, H * 0.34 + 38);
    ctx.font = '600 15.5px system-ui, sans-serif';
    ctx.fillText('Walk, drive and sail the vale. Five quests, five sunshards, one dawn to bring back.', W / 2, H * 0.34 + 74);
    const pulse = 0.75 + Math.sin(S.t * 3.2) * 0.25;
    ctx.fillStyle = `rgba(255,217,77,${pulse})`; ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText('Press WASD or click to begin', W / 2, H * 0.34 + 116);
  }
  // --- full map ---
  if (S.mapOpen) {
    ctx.fillStyle = 'rgba(8,11,28,0.78)'; ctx.fillRect(0, 0, W, H);
    const r = Math.min(W, H) * 0.42;
    ctx.fillStyle = '#ffd94d'; ctx.font = '900 30px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('Map of Aurelia Vale', W / 2, 52);
    drawMinimap(W / 2, H / 2 + 26, r, true);
    ctx.fillStyle = 'rgba(255,246,224,0.85)'; ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText('Gold route = current quest · ◆ = sunshard · orange dot = Dune Runner · M to close', W / 2, H - 30);
  }
}

// ---------- screenshot scenes (?shot=1..4) ----------
// Each stages the real game state (position, quest, clock, weather) and lets
// the ordinary renderer draw it, so screenshots are true renders of play.
function stageShot(name) {
  S.started = true;
  if (name === '1') {
    // Sunset hero shot: Wren + Runner in the foreground, the Sunspire
    // towering over the river bend with its pillar of light
    S.clock = 16.7; S.px = 46.5; S.py = 43.5; S.dir = -2.3; S.moving = true;
    S.vx = 48.9; S.vy = 45.3; S.va = -0.9; S.peekX = -6.4; S.peekY = -6.4; S.zoom = 0.66;
    S.quest = 0; S.shardsGot = 0;
    toast('Quest: Reach the Sunspire — follow the golden route.');
  } else if (name === '2') {
    // Golden-hour drive into Lumen Harbour, lighthouse + sailboats ahead
    S.clock = 16.55; S.inVehicle = true; S.vSpeed = 11;
    S.vx = 76.8; S.vy = 82.4; S.va = 0.35; S.peekX = 4.2; S.peekY = 1.8; S.px = S.vx; S.py = S.vy; S.dir = S.va;
    S.zoom = 0.9; S.quest = 2;
    for (let i = 0; i < 26; i++) particles.push({ x: S.vx - i * 0.34 + (hash(i, 5) - 0.5) * 1.4, y: S.vy - i * 0.2 + (hash(i, 9) - 0.5) * 1.4, z: 0.5 + hash(i, 3) * 0.9, vx: 0, vy: 0, vz: 0, life: 0.55 + hash(i, 7) * 0.45, color: '#e8d3a8' }); S.shardsGot = 3;
    shards[0].got = shards[1].got = shards[2].got = true;
    toast('Driving the coast road to Lumen Harbour…');
  } else if (name === '3') {
    // Ember Forge under the volcano: lava, sparks, ash-dark highlands
    S.clock = 17.3; S.px = 82.5; S.py = 31.5; S.dir = -2.2; S.moving = true;
    S.vx = 79.8; S.vy = 34.6; S.va = -0.8; S.peekX = 3.4; S.peekY = -3.4; S.zoom = 0.82;
    S.quest = 1; S.shardsGot = 2; shards[0].got = true; shards[1].got = true;
    toast('The Ember Forge — the volcano breathes over the highlands.');
  } else if (name === '4') {
    // Night at the Crystal Observatory: great dome, telescope beam, aurora
    S.clock = 22.6; S.px = 32.5; S.py = 84.5; S.dir = -2.5; S.moving = true;
    S.vx = 35.8; S.vy = 86.4; S.va = -0.7; S.peekX = -3.2; S.peekY = -3.2; S.zoom = 0.9;
    S.quest = 4; S.shardsGot = 4; S.beaconLit = true;
    shards[0].got = shards[1].got = shards[2].got = shards[3].got = true;
    toast('The shards hum. Sister Vale waits at the great lens.');
  }
  S.camX = S.inVehicle ? S.vx : S.px;
  S.camY = S.inVehicle ? S.vy : S.py;
  S.toastT = 99;
}
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) stageShot(shotParam);

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (shotParam) { S.t += dt; } else update(dt);
  if (shotParam) { S.toastT = 99; }   // keep the staged caption in frame
  drawScene();
  drawHUD();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
