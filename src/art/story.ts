// Story paintings for the intro comic and the ending: big Canvas2D illustrations
// baked into their own atlas. Each painting is PW×PH world units.
import type { AtlasBuilder } from '../gpu/atlas';
import { circle, type Ctx, INK, ink, neonText, roundRect } from './sprites';

export const PW = 880;
export const PH = 480;

const SIL = '#07050d';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function vgrad(ctx: Ctx, y0: number, y1: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

function glowDisc(ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

function stars(ctx: Ctx, n: number, yMax: number, seed: number) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * PW;
    const y = r() * yMax;
    const s = r() * 1.4 + 0.3;
    ctx.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`;
    ctx.fillRect(x, y, s, s);
  }
}

/** Halftone dot shading over the current clip, comic style. */
function halftone(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, color: string, step = 7, rMax = 1.8) {
  ctx.fillStyle = color;
  for (let y = y0; y < y1; y += step) {
    for (let x = x0 + ((y / step) % 2) * (step / 2); x < x1; x += step) {
      const k = (y - y0) / (y1 - y0);
      const r = rMax * k;
      if (r < 0.2) continue;
      circle(ctx, x, y, r);
      ctx.fill();
    }
  }
}

function house(ctx: Ctx, x: number, y: number, w: number, h: number, body: string, roof: string, lit: string | null, r: () => number) {
  ctx.beginPath();
  ctx.rect(x, y - h, w, h);
  ink(ctx, body, 2);
  ctx.beginPath();
  ctx.moveTo(x - 5, y - h);
  ctx.lineTo(x + w / 2, y - h - w * 0.45);
  ctx.lineTo(x + w + 5, y - h);
  ctx.closePath();
  ink(ctx, roof, 2);
  if (lit) {
    const n = Math.max(1, Math.floor(w / 16));
    for (let i = 0; i < n; i++) {
      if (r() < 0.25) continue;
      const wx = x + 5 + i * ((w - 10) / n);
      ctx.fillStyle = lit;
      ctx.fillRect(wx, y - h + 7, 7, 8);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(wx, y - h + 7, 7, 8);
    }
  }
}

interface CatSil {
  s: number;
  bow?: boolean;
  shawl?: boolean;
  band?: boolean;
  tail?: number;
  rim?: string;
}

/** Sitting cat seen from behind (silhouette with a rim light). */
function catBack(ctx: Ctx, x: number, y: number, o: CatSil) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(o.s, o.s);
  const path = () => {
    ctx.beginPath();
    ctx.ellipse(0, -18, 15, 19, 0, 0, Math.PI * 2);
    ctx.moveTo(14, -44);
    ctx.ellipse(0, -44, 13, 12, 0, 0, Math.PI * 2);
    // ears
    ctx.moveTo(-12, -50);
    ctx.lineTo(-9, -66);
    ctx.lineTo(-2, -54);
    ctx.moveTo(12, -50);
    ctx.lineTo(9, -66);
    ctx.lineTo(2, -54);
  };
  // tail
  ctx.beginPath();
  ctx.moveTo(8, -4);
  ctx.bezierCurveTo(30, 0, 30, -20, 24 + (o.tail ?? 0), -30);
  ctx.strokeStyle = SIL;
  ctx.lineWidth = 7;
  ctx.stroke();
  path();
  ctx.fillStyle = SIL;
  ctx.fill();
  if (o.rim) {
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = o.rim;
    ctx.lineWidth = 3;
    ctx.translate(-2, 2);
    path();
    ctx.stroke();
    ctx.restore();
  }
  if (o.shawl) {
    ctx.beginPath();
    ctx.moveTo(-16, -34);
    ctx.quadraticCurveTo(0, -24, 16, -34);
    ctx.lineTo(12, -16);
    ctx.lineTo(-12, -16);
    ctx.closePath();
    ctx.fillStyle = '#5a2a4a';
    ctx.fill();
  }
  if (o.band) {
    ctx.fillStyle = '#e8193c';
    ctx.fillRect(-13, -48, 26, 4);
    ctx.beginPath();
    ctx.moveTo(-12, -46);
    ctx.quadraticCurveTo(-26, -44, -32, -36);
    ctx.lineTo(-28, -34);
    ctx.quadraticCurveTo(-22, -40, -12, -43);
    ctx.closePath();
    ctx.fill();
  }
  if (o.bow) {
    ctx.fillStyle = '#ff5fa8';
    ctx.beginPath();
    ctx.moveTo(6, -54);
    ctx.lineTo(16, -60);
    ctx.lineTo(16, -50);
    ctx.closePath();
    ctx.moveTo(6, -54);
    ctx.lineTo(-4, -60);
    ctx.lineTo(-4, -50);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Angular robo-dog silhouette standing, facing left; red eye. */
function roboDog(ctx: Ctx, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = SIL;
  ctx.beginPath();
  ctx.moveTo(-30, -34);
  ctx.lineTo(-42, -40);
  ctx.lineTo(-56, -38);
  ctx.lineTo(-58, -30);
  ctx.lineTo(-44, -26);
  ctx.lineTo(-34, -22);
  ctx.lineTo(24, -26);
  ctx.lineTo(36, -36);
  ctx.lineTo(34, -24);
  ctx.lineTo(28, -14);
  ctx.lineTo(28, 0);
  ctx.lineTo(22, 0);
  ctx.lineTo(18, -14);
  ctx.lineTo(-20, -14);
  ctx.lineTo(-24, 0);
  ctx.lineTo(-30, 0);
  ctx.lineTo(-30, -18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,90,70,0.85)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // ears
  ctx.beginPath();
  ctx.moveTo(-40, -40);
  ctx.lineTo(-36, -56);
  ctx.lineTo(-32, -38);
  ctx.fill();
  ctx.fillStyle = '#ff2a3a';
  ctx.fillRect(-50, -36, 6, 3);
  ctx.restore();
}

/** Bulldog in a suit, three-quarter view facing left, with a steel jaw. */
function bulldog(ctx: Ctx, x: number, y: number, s: number, lit: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  const body = lit ? '#2a2236' : SIL;
  // shoulders / suit
  ctx.beginPath();
  ctx.moveTo(-90, 0);
  ctx.quadraticCurveTo(-88, -70, -40, -86);
  ctx.lineTo(40, -86);
  ctx.quadraticCurveTo(90, -70, 92, 0);
  ctx.closePath();
  ink(ctx, body, 3);
  if (lit) {
    // white shirt + red tie
    ctx.beginPath();
    ctx.moveTo(-16, -86);
    ctx.lineTo(0, -40);
    ctx.lineTo(16, -86);
    ctx.closePath();
    ink(ctx, '#e8e2d4', 2);
    ctx.beginPath();
    ctx.moveTo(-5, -80);
    ctx.lineTo(5, -80);
    ctx.lineTo(3, -46);
    ctx.lineTo(0, -40);
    ctx.lineTo(-3, -46);
    ctx.closePath();
    ink(ctx, '#c4102e', 1.6);
  }
  // head
  ctx.save();
  ctx.translate(-6, -112);
  ctx.beginPath();
  ctx.ellipse(0, 0, 46, 38, 0, 0, Math.PI * 2);
  ink(ctx, lit ? '#8a7a68' : SIL, 3);
  // ears
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sx * 30, -28);
    ctx.quadraticCurveTo(sx * 52, -44, sx * 48, -18);
    ctx.closePath();
    ink(ctx, lit ? '#5e5042' : SIL, 2.4);
  }
  // jowls
  ctx.beginPath();
  ctx.moveTo(-46, 6);
  ctx.quadraticCurveTo(-50, 40, -14, 40);
  ctx.lineTo(18, 40);
  ctx.quadraticCurveTo(50, 40, 44, 6);
  ctx.closePath();
  ink(ctx, lit ? '#9a8a76' : SIL, 3);
  // steel cyber-jaw
  roundRect(ctx, -30, 26, 58, 16, 5);
  ink(ctx, '#9aa0b4', 2.4);
  ctx.fillStyle = '#ff2a3a';
  ctx.fillRect(-24, 32, 46, 3);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = '#e6ecff';
    ctx.beginPath();
    ctx.moveTo(-24 + i * 11, 26);
    ctx.lineTo(-19 + i * 11, 18);
    ctx.lineTo(-14 + i * 11, 26);
    ctx.fill();
  }
  // brow + eyes
  ctx.fillStyle = INK;
  ctx.fillRect(-32, -10, 24, 5);
  ctx.fillRect(8, -10, 24, 5);
  ctx.fillStyle = lit ? '#ff2a3a' : '#ff1a2a';
  ctx.fillRect(-26, -3, 12, 4);
  ctx.fillRect(14, -3, 12, 4);
  // nose
  ctx.beginPath();
  ctx.ellipse(0, 8, 10, 6, 0, 0, Math.PI * 2);
  ink(ctx, '#1a1418', 2);
  ctx.restore();
  ctx.restore();
}

/** Rat thug silhouette standing, facing right, with a rim light. */
function ratSil(ctx: Ctx, x: number, y: number, s: number, rim = 'rgba(255,140,60,0.95)') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  const shape = () => {
    ctx.beginPath();
    ctx.ellipse(0, -20, 12, 18, -0.2, 0, Math.PI * 2);
    ctx.moveTo(18, -42);
    ctx.ellipse(8, -42, 10, 8, 0.2, 0, Math.PI * 2);
    ctx.moveTo(14, -46);
    ctx.lineTo(28, -40);
    ctx.lineTo(14, -36);
    ctx.moveTo(7, -50);
    ctx.arc(2, -50, 5, 0, Math.PI * 2);
  };
  // tail
  ctx.beginPath();
  ctx.moveTo(-8, -8);
  ctx.quadraticCurveTo(-26, -4, -30, -22);
  ctx.strokeStyle = SIL;
  ctx.lineWidth = 3;
  ctx.stroke();
  shape();
  ctx.fillStyle = SIL;
  ctx.fill();
  ctx.fillRect(-8, -4, 5, 6);
  ctx.fillRect(4, -4, 5, 6);
  ctx.save();
  shape();
  ctx.clip();
  ctx.translate(-2, 1.5);
  shape();
  ctx.strokeStyle = rim;
  ctx.lineWidth = 2.4 / s + 1;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#ff2a3a';
  ctx.fillRect(10, -45, 3, 2);
  ctx.restore();
}

function flame(ctx: Ctx, x: number, y: number, w: number, h: number, r: () => number) {
  const g = ctx.createLinearGradient(0, y - h, 0, y);
  g.addColorStop(0, 'rgba(255,240,140,0)');
  g.addColorStop(0.3, '#ffd23c');
  g.addColorStop(0.7, '#ff6a1a');
  g.addColorStop(1, '#c4102e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  const n = 5;
  for (let i = 0; i <= n; i++) {
    const fx = x - w / 2 + (i / n) * w;
    const tip = y - h * (0.5 + r() * 0.5);
    ctx.quadraticCurveTo(fx - w / (n * 2), y - h * 0.3, fx, tip);
  }
  ctx.lineTo(x + w / 2, y);
  ctx.closePath();
  ctx.fill();
}

function lighthouse(ctx: Ctx, x: number, base: number, h: number, broken: boolean) {
  ctx.beginPath();
  ctx.moveTo(x - 18, base);
  ctx.lineTo(x - 11, base - h);
  ctx.lineTo(x + 11, base - h);
  ctx.lineTo(x + 18, base);
  ctx.closePath();
  ink(ctx, broken ? '#3a3040' : '#e8e2f0', 2.4);
  if (!broken) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#c4102e';
    for (let i = 0; i < 4; i++) ctx.fillRect(x - 20, base - h + 14 + i * (h / 4), 40, h / 8);
    ctx.restore();
    roundRect(ctx, x - 14, base - h - 22, 28, 22, 4);
    ink(ctx, '#ffe58a', 2.2);
    ctx.beginPath();
    ctx.moveTo(x - 17, base - h - 22);
    ctx.lineTo(x, base - h - 36);
    ctx.lineTo(x + 17, base - h - 22);
    ctx.closePath();
    ink(ctx, '#3a2448', 2);
  } else {
    // jagged broken top
    ctx.beginPath();
    ctx.moveTo(x - 12, base - h);
    ctx.lineTo(x - 6, base - h - 14);
    ctx.lineTo(x, base - h - 4);
    ctx.lineTo(x + 6, base - h - 18);
    ctx.lineTo(x + 12, base - h);
    ctx.closePath();
    ink(ctx, '#2a2230', 2);
  }
}

function frame(ctx: Ctx) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, PW - 6, PH - 6);
}

// ---------------------------------------------------------------- 1. Усатовка

function village(ctx: Ctx) {
  const r = rng(11);
  ctx.fillStyle = vgrad(ctx, 0, 330, [[0, '#070b2a'], [0.55, '#221a58'], [1, '#6b3a7c']]);
  ctx.fillRect(0, 0, PW, 340);
  stars(ctx, 160, 260, 3);
  glowDisc(ctx, 640, 110, 170, 'rgba(255,230,170,0.45)');
  circle(ctx, 640, 110, 50);
  ctx.fillStyle = '#fff1c8';
  ctx.fill();
  ctx.fillStyle = 'rgba(200,170,120,0.35)';
  for (const [dx, dy, rr] of [[-14, -10, 9], [12, 8, 6], [-4, 18, 5]]) {
    circle(ctx, 640 + dx, 110 + dy, rr);
    ctx.fill();
  }
  // sea
  ctx.fillStyle = vgrad(ctx, 330, PH, [[0, '#1d1f56'], [1, '#07081c']]);
  ctx.fillRect(0, 330, PW, PH - 330);
  for (let i = 0; i < 22; i++) {
    const y = 336 + i * 6.5;
    const w = 90 - i * 2.5 + r() * 30;
    ctx.fillStyle = `rgba(255,230,170,${0.55 - i * 0.02})`;
    ctx.fillRect(640 - w / 2 + (r() - 0.5) * 20, y, w, 2);
  }
  // boats
  for (const [bx, by, s] of [[470, 352, 1], [780, 362, 0.8]]) {
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(s, s);
    ctx.fillStyle = SIL;
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(26, 0);
    ctx.lineTo(18, 9);
    ctx.lineTo(-18, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-1, -30, 2.5, 30);
    ctx.beginPath();
    ctx.moveTo(2, -28);
    ctx.lineTo(18, -4);
    ctx.lineTo(2, -4);
    ctx.fill();
    ctx.restore();
  }
  // hill with the town
  ctx.beginPath();
  ctx.moveTo(0, 250);
  ctx.quadraticCurveTo(260, 230, 420, 330);
  ctx.lineTo(470, PH);
  ctx.lineTo(0, PH);
  ctx.closePath();
  ctx.fillStyle = '#141028';
  ctx.fill();
  lighthouse(ctx, 70, 250, 150, false);
  const hs: [number, number, number, number][] = [
    [120, 262, 44, 34],
    [172, 268, 36, 28],
    [214, 280, 50, 38],
    [270, 298, 40, 30],
    [318, 322, 46, 34],
    [130, 318, 40, 32],
    [190, 330, 54, 40],
    [256, 352, 44, 32],
  ];
  for (const [x, y, w, h] of hs) house(ctx, x, y, w, h, '#2a2044', '#4a2a5a', '#ffcf6a', r);
  // pier
  ctx.fillStyle = '#1a1226';
  ctx.fillRect(380, 392, 500, 16);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(380, 392, 500, 16);
  for (let x = 400; x < PW; x += 60) {
    ctx.fillStyle = '#120c1c';
    ctx.fillRect(x, 408, 9, 80);
  }
  // grandma, Пухомех, Пельмешка on the pier, looking at the moon
  catBack(ctx, 612, 392, { s: 1.05, shawl: true, rim: 'rgba(255,220,160,0.9)', tail: -6 });
  catBack(ctx, 672, 392, { s: 1.15, band: true, rim: 'rgba(255,220,160,0.9)' });
  catBack(ctx, 724, 392, { s: 0.7, bow: true, rim: 'rgba(255,220,160,0.9)', tail: 4 });
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 330, PW, PH);
  ctx.clip();
  halftone(ctx, 0, 410, PW, PH, 'rgba(0,0,0,0.35)');
  ctx.restore();
  frame(ctx);
}

// ---------------------------------------------------------------- 2. мурилий и «Церберус»

function crystal(ctx: Ctx) {
  const r = rng(23);
  // left: the cave
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(450, 0);
  ctx.lineTo(400, PH);
  ctx.lineTo(0, PH);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = vgrad(ctx, 0, PH, [[0, '#120a20'], [1, '#05030a']]);
  ctx.fillRect(0, 0, 460, PH);
  // cave rocks
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    const x = r() * 460;
    const y = r() < 0.5 ? r() * 80 : PH - r() * 90;
    ctx.ellipse(x, y, 40 + r() * 50, 20 + r() * 30, r() * 3, 0, Math.PI * 2);
    ctx.fillStyle = '#1e1430';
    ctx.fill();
  }
  glowDisc(ctx, 210, 300, 260, 'rgba(90,240,255,0.35)');
  glowDisc(ctx, 230, 280, 140, 'rgba(255,90,220,0.35)');
  // crystal cluster
  const cs: [number, number, number, number, string][] = [
    [210, 380, 38, 190, '#7ef2ff'],
    [160, 390, 26, 120, '#c48bff'],
    [262, 392, 30, 140, '#ff7ad8'],
    [120, 400, 20, 80, '#7ef2ff'],
    [300, 402, 22, 90, '#c48bff'],
  ];
  for (const [x, y, w, h, col] of cs) {
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x - w / 2 + 4, y - h * 0.8);
    ctx.lineTo(x, y - h);
    ctx.lineTo(x + w / 2 - 4, y - h * 0.8);
    ctx.lineTo(x + w / 2, y);
    ctx.closePath();
    ink(ctx, col, 2.6);
    ctx.beginPath();
    ctx.moveTo(x, y - h);
    ctx.lineTo(x - 2, y);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = '#0e0818';
  ctx.fillRect(0, 400, 460, 80);
  // little Пельмешка purring at the crystals
  catBack(ctx, 84, 404, { s: 0.75, bow: true, rim: 'rgba(130,245,255,0.95)', tail: 6 });
  ctx.restore();

  // right: the Cerberus office
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(470, 0);
  ctx.lineTo(PW, 0);
  ctx.lineTo(PW, PH);
  ctx.lineTo(420, PH);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = vgrad(ctx, 0, PH, [[0, '#1a0410'], [1, '#3a0a1a']]);
  ctx.fillRect(400, 0, 480, PH);
  // city behind the window
  for (let i = 0; i < 16; i++) {
    const x = 420 + i * 30 + r() * 10;
    const h = 120 + r() * 220;
    ctx.fillStyle = '#12060e';
    ctx.fillRect(x, PH - h, 26, h);
    for (let y = PH - h + 8; y < PH; y += 14) {
      if (r() < 0.4) {
        ctx.fillStyle = r() < 0.5 ? 'rgba(255,60,90,0.7)' : 'rgba(255,170,80,0.6)';
        ctx.fillRect(x + 5 + Math.floor(r() * 3) * 6, y, 4, 5);
      }
    }
  }
  // window frame
  ctx.strokeStyle = '#2a0a16';
  ctx.lineWidth = 12;
  for (const x of [560, 700, 840]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, PH);
    ctx.stroke();
  }
  // hologram of the crystal over the desk
  glowDisc(ctx, 560, 230, 90, 'rgba(90,240,255,0.5)');
  ctx.strokeStyle = 'rgba(140,250,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(560, 160);
  ctx.lineTo(585, 220);
  ctx.lineTo(560, 290);
  ctx.lineTo(535, 220);
  ctx.closePath();
  ctx.stroke();
  for (let y = 170; y < 290; y += 8) {
    ctx.fillStyle = 'rgba(140,250,255,0.25)';
    ctx.fillRect(530, y, 60, 1.5);
  }
  // desk
  ctx.fillStyle = '#0c0408';
  ctx.fillRect(440, 380, 440, 100);
  ctx.fillStyle = '#c4102e';
  ctx.fillRect(440, 380, 440, 4);
  // Бульдор
  bulldog(ctx, 730, 420, 1.35, false);
  ctx.restore();
  // diagonal gutter between the halves
  ctx.beginPath();
  ctx.moveTo(450, 0);
  ctx.lineTo(470, 0);
  ctx.lineTo(420, PH);
  ctx.lineTo(400, PH);
  ctx.closePath();
  ctx.fillStyle = '#f3ead2';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.stroke();
  frame(ctx);
}

// ---------------------------------------------------------------- 3. налёт

function raid(ctx: Ctx) {
  const r = rng(37);
  ctx.fillStyle = vgrad(ctx, 0, 330, [[0, '#14030a'], [0.6, '#5a0c14'], [1, '#c2361a']]);
  ctx.fillRect(0, 0, PW, PH);
  // smoke
  for (let i = 0; i < 26; i++) {
    ctx.beginPath();
    ctx.ellipse(r() * PW, 40 + r() * 200, 60 + r() * 80, 26 + r() * 30, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(20,8,12,${0.35 + r() * 0.35})`;
    ctx.fill();
  }
  // searchlight beams
  for (const [x, a] of [[700, -2.3], [820, -1.9]]) {
    ctx.save();
    ctx.translate(x, 250);
    ctx.rotate(a);
    const g = ctx.createLinearGradient(0, 0, 420, 0);
    g.addColorStop(0, 'rgba(255,120,120,0.55)');
    g.addColorStop(1, 'rgba(255,120,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(420, -50);
    ctx.lineTo(420, 50);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  lighthouse(ctx, 120, 300, 140, false);
  // burning town: a hillside of houses, some ablaze
  ctx.beginPath();
  ctx.moveTo(0, 300);
  ctx.quadraticCurveTo(260, 270, 600, 340);
  ctx.lineTo(600, PH);
  ctx.lineTo(0, PH);
  ctx.closePath();
  ctx.fillStyle = '#1a070c';
  ctx.fill();
  const town: [number, number, number, number, boolean][] = [
    [170, 300, 54, 40, true],
    [240, 306, 40, 30, false],
    [292, 316, 60, 44, true],
    [372, 330, 42, 30, false],
    [430, 342, 56, 40, true],
    [200, 352, 46, 34, false],
    [266, 364, 64, 46, true],
    [350, 376, 40, 28, false],
    [40, 340, 50, 36, true],
  ];
  for (const [x, y, w, h, burning] of town) {
    if (burning) flame(ctx, x + w / 2, y - h * 0.6, w * 1.3, 70 + r() * 70, r);
    house(ctx, x, y, w, h, '#22090f', '#36101a', burning ? '#ffb040' : null, r);
    if (burning) flame(ctx, x + w * 0.3, y - h - w * 0.3, w * 0.6, 40 + r() * 40, r);
  }
  // ridge with robo-dogs
  ctx.beginPath();
  ctx.moveTo(560, 300);
  ctx.quadraticCurveTo(720, 240, PW, 250);
  ctx.lineTo(PW, PH);
  ctx.lineTo(560, PH);
  ctx.closePath();
  ctx.fillStyle = '#0a0306';
  ctx.fill();
  for (const [x, y, s] of [[650, 288, 1.7], [745, 268, 2.0], [835, 256, 1.5]]) roboDog(ctx, x, y, s);
  // ground, lit by the fire
  ctx.fillStyle = vgrad(ctx, 380, PH, [[0, '#5a1a10'], [1, '#2a0a08']]);
  ctx.fillRect(0, 380, PW, 100);
  // rat van
  ctx.save();
  ctx.translate(250, 452);
  roundRect(ctx, -170, -110, 250, 100, 8);
  ink(ctx, '#1d1424', 3);
  ctx.beginPath();
  ctx.moveTo(80, -80);
  ctx.lineTo(140, -80);
  ctx.lineTo(160, -40);
  ctx.lineTo(160, -10);
  ctx.lineTo(80, -10);
  ctx.closePath();
  ink(ctx, '#251a2e', 3);
  ctx.fillStyle = '#ffb060';
  ctx.fillRect(100, -72, 34, 24);
  for (const wx of [-120, 30, 120]) {
    circle(ctx, wx, -6, 18);
    ink(ctx, '#0a0608', 3);
    circle(ctx, wx, -6, 7);
    ctx.fillStyle = '#5a5262';
    ctx.fill();
  }
  neonText(ctx, 'ХВОСТИНИ', -45, -62, 30, '#ff2fb4');
  ctx.restore();
  // rats herding cats into the van
  ratSil(ctx, 470, 470, 1.6);
  ratSil(ctx, 545, 470, 1.4);
  catBack(ctx, 410, 470, { s: 0.9, rim: 'rgba(255,140,80,0.9)' });
  catBack(ctx, 365, 470, { s: 0.65, rim: 'rgba(255,140,80,0.9)' });
  frame(ctx);
}

// ---------------------------------------------------------------- 4. Пельмешка

function puggy(ctx: Ctx) {
  // inside the van: dark, cage bars, fire glow through the door gap
  ctx.fillStyle = vgrad(ctx, 0, PH, [[0, '#120a18'], [1, '#05030a']]);
  ctx.fillRect(0, 0, PW, PH);
  // door gap with fire outside
  ctx.save();
  ctx.beginPath();
  ctx.rect(640, 30, 200, 420);
  ctx.clip();
  ctx.fillStyle = vgrad(ctx, 30, 450, [[0, '#3a0a10'], [0.6, '#d0461a'], [1, '#ffcf6a']]);
  ctx.fillRect(640, 30, 200, 420);
  const r = rng(51);
  for (let i = 0; i < 6; i++) flame(ctx, 650 + i * 36, 450, 50, 140 + r() * 120, r);
  // a rat slamming the door
  ratSil(ctx, 730, 452, 4.2, 'rgba(255,200,90,0.95)');
  ctx.restore();
  // the door itself, sliding shut
  ctx.fillStyle = '#1d1424';
  ctx.fillRect(560, 20, 110, 440);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.strokeRect(560, 20, 110, 440);
  ctx.fillStyle = '#2a1e34';
  for (let y = 50; y < 450; y += 60) ctx.fillRect(572, y, 86, 8);
  glowDisc(ctx, 670, 240, 160, 'rgba(255,120,40,0.45)');

  // Пельмешка
  ctx.save();
  ctx.translate(300, 300);
  // body
  ctx.beginPath();
  ctx.ellipse(0, 70, 70, 80, 0, 0, Math.PI * 2);
  ink(ctx, '#d8b48a', 3.5);
  ctx.beginPath();
  ctx.ellipse(0, 90, 40, 54, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#f2e2c8';
  ctx.fill();
  // head
  ctx.beginPath();
  ctx.ellipse(0, -40, 92, 78, 0, 0, Math.PI * 2);
  ink(ctx, '#d8b48a', 3.5);
  // stripes
  ctx.fillStyle = '#b8895a';
  for (const [x, w] of [[-12, 8], [4, 8], [-30, 6], [22, 6]]) {
    ctx.beginPath();
    ctx.moveTo(x, -116);
    ctx.lineTo(x + w, -116);
    ctx.lineTo(x + w / 2, -84);
    ctx.closePath();
    ctx.fill();
  }
  // ears
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sx * 50, -96);
    ctx.lineTo(sx * 78, -150);
    ctx.lineTo(sx * 86, -78);
    ctx.closePath();
    ink(ctx, '#d8b48a', 3.5);
    ctx.beginPath();
    ctx.moveTo(sx * 58, -96);
    ctx.lineTo(sx * 76, -134);
    ctx.lineTo(sx * 78, -88);
    ctx.closePath();
    ctx.fillStyle = '#f5a0b8';
    ctx.fill();
  }
  // pink bow
  ctx.save();
  ctx.translate(52, -104);
  ctx.rotate(0.3);
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(sx * 26, -14);
    ctx.lineTo(sx * 26, 14);
    ctx.closePath();
    ink(ctx, '#ff5fa8', 2.6);
  }
  circle(ctx, 0, 0, 7);
  ink(ctx, '#ff2f8a', 2);
  ctx.restore();
  // big teary eyes
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sx * 36, -40, 22, 26, 0, 0, Math.PI * 2);
    ink(ctx, '#ffffff', 3);
    ctx.beginPath();
    ctx.ellipse(sx * 34, -36, 15, 19, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#3aa0c8';
    ctx.fill();
    circle(ctx, sx * 33, -34, 8);
    ctx.fillStyle = INK;
    ctx.fill();
    circle(ctx, sx * 28, -44, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    // tear
    ctx.beginPath();
    ctx.moveTo(sx * 40, -14);
    ctx.quadraticCurveTo(sx * 48, 6, sx * 40, 16);
    ctx.quadraticCurveTo(sx * 32, 6, sx * 40, -14);
    ink(ctx, '#9fe8ff', 1.6);
  }
  // nose + crying mouth
  ctx.beginPath();
  ctx.moveTo(-7, -8);
  ctx.lineTo(7, -8);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ink(ctx, '#f07a98', 1.6);
  ctx.beginPath();
  ctx.ellipse(0, 16, 14, 10, 0, 0, Math.PI);
  ink(ctx, '#7a1a2a', 2.2);
  // paw reaching through the bars
  ctx.beginPath();
  ctx.ellipse(120, 60, 34, 20, -0.4, 0, Math.PI * 2);
  ink(ctx, '#d8b48a', 3);
  ctx.restore();
  // cage bars in front
  for (let x = 90; x < 560; x += 46) {
    roundRect(ctx, x, 10, 12, 470, 5);
    ink(ctx, '#5a5a6e', 2.6);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x + 3, 14, 2.5, 460);
  }
  roundRect(ctx, 70, 60, 500, 14, 5);
  ink(ctx, '#4a4a5c', 2.6);
  roundRect(ctx, 70, 420, 500, 14, 5);
  ink(ctx, '#4a4a5c', 2.6);
  frame(ctx);
}

// ---------------------------------------------------------------- 5. пепелище

function ruins(ctx: Ctx) {
  const r = rng(73);
  ctx.fillStyle = vgrad(ctx, 0, 330, [[0, '#1a1428'], [0.7, '#4a3a5c'], [1, '#a2687a']]);
  ctx.fillRect(0, 0, PW, PH);
  // Мур-Сити on the horizon
  for (let i = 0; i < 40; i++) {
    const x = 380 + i * 12 + r() * 6;
    const h = 30 + r() * 110;
    ctx.fillStyle = '#2a1a36';
    ctx.fillRect(x, 300 - h, 11, h);
    if (r() < 0.5) {
      ctx.fillStyle = r() < 0.5 ? '#ff4fb4' : '#4ff0ff';
      ctx.fillRect(x + 3, 300 - h + 6 + r() * 20, 4, 3);
    }
  }
  glowDisc(ctx, 600, 260, 220, 'rgba(255,80,200,0.25)');
  glowDisc(ctx, 720, 280, 160, 'rgba(80,230,255,0.2)');
  // smoke columns
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    ctx.ellipse(80 + r() * 300, 60 + r() * 220, 30 + r() * 40, 50 + r() * 60, 0.2, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(30,24,40,${0.4 + r() * 0.3})`;
    ctx.fill();
  }
  // ground
  ctx.fillStyle = '#100a14';
  ctx.beginPath();
  ctx.moveTo(0, 310);
  ctx.quadraticCurveTo(300, 290, PW, 330);
  ctx.lineTo(PW, PH);
  ctx.lineTo(0, PH);
  ctx.closePath();
  ctx.fill();
  lighthouse(ctx, 110, 320, 110, true);
  // charred house frames
  for (const [x, w, h] of [[180, 70, 60], [300, 60, 46], [40, 50, 40]]) {
    ctx.strokeStyle = '#05030a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x, 330);
    ctx.lineTo(x, 330 - h);
    ctx.lineTo(x + w * 0.4, 330 - h - 26);
    ctx.moveTo(x + w, 330);
    ctx.lineTo(x + w, 330 - h + 10);
    ctx.moveTo(x, 330 - h / 2);
    ctx.lineTo(x + w, 330 - h / 2 + 6);
    ctx.stroke();
    // embers
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = `rgba(255,${120 + r() * 80},40,${0.5 + r() * 0.5})`;
      ctx.fillRect(x + r() * w, 330 - r() * 10, 3, 3);
    }
  }
  // rubble mound the hero stands on
  ctx.beginPath();
  ctx.moveTo(480, PH);
  ctx.lineTo(520, 400);
  ctx.lineTo(580, 384);
  ctx.lineTo(650, 392);
  ctx.lineTo(720, 410);
  ctx.lineTo(780, PH);
  ctx.closePath();
  ink(ctx, '#0a060e', 3);

  // Пухомех from behind, katana in hand, headband tails in the wind
  ctx.save();
  ctx.translate(615, 388);
  // tail
  ctx.beginPath();
  ctx.moveTo(-14, -30);
  ctx.bezierCurveTo(-60, -20, -70, -70, -52, -96);
  ctx.strokeStyle = SIL;
  ctx.lineWidth = 15;
  ctx.stroke();
  // legs
  ctx.fillStyle = SIL;
  ctx.fillRect(-26, -40, 18, 40);
  ctx.fillRect(8, -40, 18, 40);
  // body
  ctx.beginPath();
  ctx.ellipse(0, -80, 40, 54, 0, 0, Math.PI * 2);
  ctx.fill();
  // head + ears
  ctx.beginPath();
  ctx.ellipse(0, -150, 36, 32, 0, 0, Math.PI * 2);
  ctx.moveTo(-30, -162);
  ctx.lineTo(-24, -204);
  ctx.lineTo(-6, -176);
  ctx.moveTo(30, -162);
  ctx.lineTo(24, -204);
  ctx.lineTo(6, -176);
  ctx.fill();
  // rim light (neon city ahead)
  ctx.strokeStyle = 'rgba(255,110,210,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, -150, 36, 32, 0, -1.2, 0.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, -80, 40, 54, 0, -1.0, 0.5);
  ctx.stroke();
  // red headband + flying tails
  ctx.fillStyle = '#e8193c';
  ctx.fillRect(-34, -168, 68, 10);
  ctx.beginPath();
  ctx.moveTo(-30, -164);
  ctx.bezierCurveTo(-80, -170, -100, -150, -140, -160);
  ctx.lineTo(-136, -150);
  ctx.bezierCurveTo(-100, -138, -80, -156, -30, -156);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-30, -160);
  ctx.bezierCurveTo(-70, -150, -90, -120, -126, -124);
  ctx.lineTo(-122, -116);
  ctx.bezierCurveTo(-86, -110, -70, -140, -30, -152);
  ctx.closePath();
  ctx.fill();
  // arm + katana held low
  ctx.strokeStyle = SIL;
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.moveTo(32, -100);
  ctx.lineTo(52, -50);
  ctx.stroke();
  ctx.save();
  ctx.translate(54, -46);
  ctx.rotate(0.55);
  roundRect(ctx, -6, -4, 26, 8, 3);
  ink(ctx, '#2a1a1e', 2);
  ctx.beginPath();
  ctx.moveTo(20, -4);
  ctx.lineTo(150, -1);
  ctx.lineTo(160, 3);
  ctx.lineTo(20, 4);
  ctx.closePath();
  ink(ctx, '#dfe6ff', 2);
  ctx.restore();
  ctx.restore();
  // ash halftone
  ctx.save();
  halftone(ctx, 0, 380, PW, PH, 'rgba(0,0,0,0.4)', 8, 2.2);
  ctx.restore();
  frame(ctx);
}

// ---------------------------------------------------------------- 6. башня «Конура» (ending)

function tower(ctx: Ctx) {
  const r = rng(97);
  ctx.fillStyle = vgrad(ctx, 0, PH, [[0, '#0e0208'], [0.6, '#3a0612'], [1, '#7a1020']]);
  ctx.fillRect(0, 0, PW, PH);
  stars(ctx, 60, 200, 9);
  // city
  for (let i = 0; i < 30; i++) {
    const x = i * 30 + r() * 10;
    const h = 80 + r() * 160;
    ctx.fillStyle = '#12040a';
    ctx.fillRect(x, PH - h, 28, h);
    for (let y = PH - h + 8; y < PH; y += 13) {
      if (r() < 0.3) {
        ctx.fillStyle = 'rgba(255,80,100,0.6)';
        ctx.fillRect(x + 6 + Math.floor(r() * 3) * 6, y, 4, 4);
      }
    }
  }
  // searchlights
  for (const [x, a] of [[300, -1.9], [580, -1.25]]) {
    ctx.save();
    ctx.translate(x, PH);
    ctx.rotate(a);
    const g = ctx.createLinearGradient(0, 0, 520, 0);
    g.addColorStop(0, 'rgba(255,90,110,0.4)');
    g.addColorStop(1, 'rgba(255,90,110,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(520, -40);
    ctx.lineTo(520, 40);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // the tower
  ctx.beginPath();
  ctx.moveTo(340, PH);
  ctx.lineTo(370, 90);
  ctx.lineTo(440, 30);
  ctx.lineTo(510, 90);
  ctx.lineTo(540, PH);
  ctx.closePath();
  ink(ctx, '#1a0810', 4);
  for (let y = 120; y < PH; y += 16) {
    for (let x = 380; x < 500; x += 14) {
      if (r() < 0.25) {
        ctx.fillStyle = 'rgba(255,60,80,0.55)';
        ctx.fillRect(x, y, 6, 6);
      }
    }
  }
  // lit top-floor window with Бульдор's silhouette
  ctx.fillStyle = '#ff3a4a';
  ctx.fillRect(400, 100, 80, 46);
  ctx.save();
  ctx.beginPath();
  ctx.rect(400, 100, 80, 46);
  ctx.clip();
  bulldog(ctx, 440, 150, 0.42, false);
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeRect(400, 100, 80, 46);
  // three-headed logo
  const logoY = 200;
  for (const [dx, s] of [[-34, 0.8], [0, 1], [34, 0.8]]) {
    ctx.save();
    ctx.translate(440 + dx, logoY);
    ctx.scale(s, s);
    ctx.strokeStyle = '#ff2a3a';
    ctx.shadowColor = '#ff2a3a';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-14, 10);
    ctx.lineTo(-16, -12);
    ctx.lineTo(-8, -4);
    ctx.lineTo(8, -4);
    ctx.lineTo(16, -12);
    ctx.lineTo(14, 10);
    ctx.lineTo(0, 20);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
  neonText(ctx, 'ЦЕРБЕРУС', 440, 250, 26, '#ff2a3a');
  // the port cranes ("Псарня") on the left
  ctx.strokeStyle = '#0a0206';
  ctx.lineWidth = 7;
  for (const x of [80, 190]) {
    ctx.beginPath();
    ctx.moveTo(x, PH);
    ctx.lineTo(x, 250);
    ctx.lineTo(x + 90, 250);
    ctx.moveTo(x, 280);
    ctx.lineTo(x + 40, 250);
    ctx.stroke();
  }
  frame(ctx);
}

export const STORY_ART = ['st_village', 'st_crystal', 'st_raid', 'st_puggy', 'st_ruins', 'st_tower'] as const;

export function buildStory(atlas: AtlasBuilder, scale: number) {
  const fns = [village, crystal, raid, puggy, ruins, tower];
  STORY_ART.forEach((name, i) => atlas.add(name, PW, PH, fns[i], scale));
}
