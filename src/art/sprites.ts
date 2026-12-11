// All game art, drawn procedurally with Canvas2D into the atlas.
// Comic style: thick ink outlines, flat fills, neon accents.
import type { AtlasBuilder } from '../gpu/atlas';

export const INK = '#0b0610';
export type Ctx = CanvasRenderingContext2D;

// ---------------------------------------------------------------- helpers

export function ink(ctx: Ctx, fill: string, lw = 2.2) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

export function limb(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, w: number, color: string) {
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = w + 3;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}

/** Fluffy (fur-edged) ellipse path. */
export function fluffy(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, tufts = 14, amp = 0.09, phase = 0) {
  ctx.beginPath();
  const n = 64;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + amp * Math.pow(Math.abs(Math.sin(a * tufts * 0.5 + phase)), 0.6);
    const x = cx + Math.cos(a) * rx * k;
    const y = cy + Math.sin(a) * ry * k;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function circle(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function neonText(ctx: Ctx, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center') {
  ctx.save();
  ctx.font = `900 ${size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = size * 0.5;
  ctx.strokeStyle = color;
  ctx.lineWidth = size * 0.12;
  ctx.strokeText(text, x, y);
  ctx.shadowBlur = size * 0.2;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, y);
  ctx.restore();
}

// ---------------------------------------------------------------- Пухомех

interface CatPose {
  bob?: number;
  lean?: number;
  fl?: number; // front leg angle (0 = straight down, + = forward)
  bl?: number; // back leg angle
  arm?: number; // front arm angle (0 = down, PI/2 = forward, PI = up)
  armLen?: number;
  sword?: number; // katana blade direction (same convention as arm); undefined = sheathed
  tail?: number;
  eyes?: 'open' | 'closed' | 'x' | 'angry';
  squash?: number;
  wave?: number; // headband ribbon phase
}

const FUR = '#4a5080';
const FUR_D = '#32365c';
const FUR_L = '#646b9e';
const CREAM = '#b7ab8c';
const BAND = '#e8193c';
const STEEL = '#5f6478';
const CYBER = '#ff2a3a';

/** Cat frames are 112×88 world px; the feet anchor sits at (CAT_OX, CAT_OY). */
export const CAT_W = 112;
export const CAT_H = 88;
const CAT_OX = 44;
const CAT_OY = 84;

function katana(ctx: Ctx, px: number, py: number, a: number) {
  const dx = Math.sin(a);
  const dy = Math.cos(a);
  const nx = -dy;
  const ny = dx;
  // hilt (behind the paw)
  limb(ctx, px - dx * 10, py - dy * 10, px, py, 3.6, '#7a0f22');
  ctx.strokeStyle = '#e8c35a';
  ctx.lineWidth = 0.9;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(px - dx * i * 2.6 - nx * 1.6, py - dy * i * 2.6 - ny * 1.6);
    ctx.lineTo(px - dx * i * 2.6 + nx * 1.6, py - dy * i * 2.6 + ny * 1.6);
    ctx.stroke();
  }
  // blade: slightly curved
  const L = 46;
  const bx = px + dx * 2;
  const by = py + dy * 2;
  const tx = px + dx * L;
  const ty = py + dy * L;
  const curve = 3.6;
  const hw = 2.6;
  ctx.beginPath();
  ctx.moveTo(bx + nx * hw, by + ny * hw);
  ctx.quadraticCurveTo((bx + tx) / 2 + nx * (hw + curve), (by + ty) / 2 + ny * (hw + curve), tx, ty);
  ctx.quadraticCurveTo((bx + tx) / 2 + nx * (-hw + curve), (by + ty) / 2 + ny * (-hw + curve), bx - nx * hw, by - ny * hw);
  ctx.closePath();
  ink(ctx, '#e9eff9', 1.6);
  // blood-red glowing edge
  ctx.beginPath();
  ctx.moveTo(bx - nx * 1.4, by - ny * 1.4);
  ctx.quadraticCurveTo((bx + tx) / 2 + nx * (-1.4 + curve), (by + ty) / 2 + ny * (-1.4 + curve), tx, ty);
  ctx.strokeStyle = '#ff2a3a';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  // tsuba (guard)
  ctx.beginPath();
  ctx.ellipse(px + dx * 1.5, py + dy * 1.5, 4.2, 2.2, Math.atan2(ny, nx), 0, Math.PI * 2);
  ink(ctx, '#2a2a33', 1.2);
}

function drawCat(ctx: Ctx, p: CatPose) {
  const bob = p.bob ?? 0;
  const sq = p.squash ?? 0;
  const tail = p.tail ?? 0;
  const wave = p.wave ?? 0;
  ctx.save();
  ctx.translate(CAT_OX, CAT_OY);
  ctx.rotate(p.lean ?? 0);
  ctx.scale(1 + sq, 1 - sq);
  ctx.translate(0, bob);

  // tail: big, ragged, with a cyber ring
  ctx.save();
  ctx.lineCap = 'round';
  const t1x = -24, t1y = -30 - tail * 10;
  const t2x = -27 + tail * 4, t2y = -50 - tail * 6;
  ctx.beginPath();
  ctx.moveTo(-12, -22);
  ctx.bezierCurveTo(t1x, t1y + 8, t1x - 4, t1y, t2x, t2y);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 14;
  ctx.stroke();
  ctx.strokeStyle = FUR_D;
  ctx.lineWidth = 10.5;
  ctx.stroke();
  circle(ctx, t1x - 1, t1y + 2, 4.8);
  ink(ctx, STEEL, 1.6);
  ctx.fillStyle = CYBER;
  ctx.fillRect(t1x - 3, t1y + 1, 4, 1.6);
  ctx.restore();

  // sheath on the back (handle sticks out when the katana is sheathed)
  ctx.save();
  ctx.translate(-6, -30);
  ctx.rotate(-0.85);
  roundRect(ctx, -2.4, -12, 4.8, 32, 2);
  ink(ctx, '#24101b', 1.6);
  ctx.fillStyle = '#b3122f';
  ctx.fillRect(-2.4, -2, 4.8, 2);
  if (p.sword === undefined) {
    roundRect(ctx, -2, -26, 4, 12, 1.5);
    ink(ctx, '#7a0f22', 1.6);
    roundRect(ctx, -4.5, -15, 9, 3, 1);
    ink(ctx, '#2a2a33', 1.4);
  }
  ctx.restore();

  // back legs
  const bl = p.bl ?? 0;
  const fl = p.fl ?? 0;
  limb(ctx, -9, -16, -9 + Math.sin(bl) * 14, -16 + Math.cos(bl) * 14, 8, FUR_D);
  circle(ctx, -9 + Math.sin(bl) * 15, -16 + Math.cos(bl) * 15, 4);
  ink(ctx, FUR_D, 1.8);

  // body: broad, scruffy
  fluffy(ctx, -1, -25, 18.5, 13.5, 22, 0.2);
  ink(ctx, FUR, 2.6);
  ctx.strokeStyle = FUR_D;
  ctx.lineWidth = 2.6;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-13 + i * 6, -36);
    ctx.lineTo(-10 + i * 6, -29);
    ctx.lineTo(-14 + i * 6, -22);
    ctx.stroke();
  }
  // chest fur + harness strap
  fluffy(ctx, 10, -25, 8, 9.5, 12, 0.22, 1);
  ink(ctx, CREAM, 1.8);
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(-10, -37);
  ctx.lineTo(14, -15);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#3a2430';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.lineCap = 'round';
  roundRect(ctx, 1, -28, 6, 5, 1);
  ink(ctx, '#8d93a6', 1.2);

  // front leg
  limb(ctx, 7, -16, 7 + Math.sin(fl) * 14, -16 + Math.cos(fl) * 14, 8, FUR);
  circle(ctx, 7 + Math.sin(fl) * 15, -16 + Math.cos(fl) * 15, 4.2);
  ink(ctx, FUR_L, 1.8);

  // head
  ctx.save();
  ctx.translate(13, -41);
  // ears (back ear torn)
  ctx.beginPath();
  ctx.moveTo(-11, -5);
  ctx.lineTo(-9, -20);
  ctx.lineTo(-6, -15);
  ctx.lineTo(-3, -17);
  ctx.lineTo(1, -9);
  ctx.closePath();
  ink(ctx, FUR_D, 2);
  ctx.beginPath();
  ctx.moveTo(2, -10);
  ctx.lineTo(11, -22);
  ctx.lineTo(14, -6);
  ctx.closePath();
  ink(ctx, FUR, 2);
  ctx.beginPath();
  ctx.moveTo(5.5, -10);
  ctx.lineTo(10.5, -17);
  ctx.lineTo(12, -8);
  ctx.closePath();
  ctx.fillStyle = '#b8667f';
  ctx.fill();
  // ear rings
  circle(ctx, 12.5, -10, 1.6);
  ctx.strokeStyle = '#d8dbe6';
  ctx.lineWidth = 1;
  ctx.stroke();

  // skull: wider, flatter, heavy jaw
  fluffy(ctx, 0, 0, 15, 12.5, 22, 0.14, 0.5);
  ink(ctx, FUR, 2.6);
  fluffy(ctx, 9, 5, 8, 5.5, 10, 0.28);
  ink(ctx, CREAM, 1.6);

  // headband + long ribbons
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-14, -4);
  ctx.quadraticCurveTo(0, -9, 14, -6);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = BAND;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  for (let r = 0; r < 2; r++) {
    ctx.beginPath();
    ctx.moveTo(-13, -4);
    const w1 = Math.sin(wave + r * 1.3) * 4;
    const w2 = Math.sin(wave * 1.3 + r * 2.1 + 1) * 5;
    ctx.bezierCurveTo(-19, -5 + w1 + r * 3, -25, -3 + w2 + r * 3, -33 + r * 3, 0 + w2 + r * 5);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5.5;
    ctx.stroke();
    ctx.strokeStyle = BAND;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  circle(ctx, -13, -4, 3.2);
  ink(ctx, BAND, 1.6);

  const eyes = p.eyes ?? 'angry';
  if (eyes === 'x') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    for (const ex of [1, 9.5]) {
      ctx.beginPath();
      ctx.moveTo(ex - 2.5, -3.5);
      ctx.lineTo(ex + 2.5, 1.5);
      ctx.moveTo(ex + 2.5, -3.5);
      ctx.lineTo(ex - 2.5, 1.5);
      ctx.stroke();
    }
  } else {
    // natural eye: narrowed, heavy lid
    if (eyes === 'closed') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-1.5, -0.5);
      ctx.lineTo(4.5, -0.5);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-1.8, -1.6);
      ctx.lineTo(4.8, -2.4);
      ctx.quadraticCurveTo(4, 2.2, 1.2, 2);
      ctx.quadraticCurveTo(-1.6, 1.4, -1.8, -1.6);
      ink(ctx, '#ffd23a', 1.5);
      ctx.fillStyle = INK;
      ctx.fillRect(1.4, -2, 1.5, 3.8);
    }
    // cyber eye: red lens in a steel socket plate
    ctx.beginPath();
    ctx.moveTo(5.5, -6.5);
    ctx.lineTo(14, -6);
    ctx.lineTo(14.5, 3);
    ctx.lineTo(6.5, 3.5);
    ctx.closePath();
    ink(ctx, STEEL, 1.6);
    ctx.fillStyle = '#c9ccd8';
    circle(ctx, 7, -4.6, 0.8);
    ctx.fill();
    circle(ctx, 13, 1.8, 0.8);
    ctx.fill();
    circle(ctx, 10, -1.3, 3);
    ink(ctx, '#1a0a10', 1.2);
    circle(ctx, 10, -1.3, 1.9);
    ctx.fillStyle = CYBER;
    ctx.fill();
    circle(ctx, 10.6, -1.9, 0.6);
    ctx.fillStyle = '#ffd0d6';
    ctx.fill();
    // heavy brow
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-3, -5);
    ctx.lineTo(5.5, -3.2);
    ctx.stroke();
    // scar over the natural eye
    ctx.strokeStyle = '#d9798f';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2.5, -3);
    ctx.lineTo(3.5, 8);
    ctx.stroke();
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 3; i++) {
      const sy = -1.5 + i * 3.8;
      const sx = -2.5 + (sy + 3) * 0.545;
      ctx.beginPath();
      ctx.moveTo(sx - 1.6, sy + 0.6);
      ctx.lineTo(sx + 1.6, sy - 0.6);
      ctx.stroke();
    }
  }
  // nose, grim mouth, fang
  ctx.beginPath();
  ctx.moveTo(13, 2.5);
  ctx.lineTo(16.5, 2.2);
  ctx.lineTo(14.6, 5);
  ctx.closePath();
  ink(ctx, '#7a3d4f', 1.2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(15.5, 7.5);
  ctx.lineTo(9, 7);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(12.6, 7.2);
  ctx.lineTo(13.6, 10.2);
  ctx.lineTo(14.6, 7.3);
  ctx.closePath();
  ink(ctx, '#fff6dc', 0.8);
  // whiskers (one broken)
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(13, 5.5);
  ctx.lineTo(23, 3.5);
  ctx.moveTo(13, 6.5);
  ctx.lineTo(18, 7.2);
  ctx.stroke();
  ctx.restore();

  // front arm (+ katana)
  const arm = p.arm ?? 0.3;
  const len = p.armLen ?? 13;
  const sx = 9, sy = -29;
  const ex = sx + Math.sin(arm) * len;
  const ey = sy + Math.cos(arm) * len;
  limb(ctx, sx, sy, ex, ey, 7.5, FUR_L);
  if (p.sword !== undefined) katana(ctx, ex, ey, p.sword);
  circle(ctx, ex, ey, 4.4);
  ink(ctx, FUR_L, 1.8);
  // steel shoulder pauldron
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(arm * 0.25);
  ctx.beginPath();
  ctx.moveTo(-8, 2);
  ctx.quadraticCurveTo(-7, -9, 4, -8);
  ctx.quadraticCurveTo(10, -6, 9, 3);
  ctx.quadraticCurveTo(1, 0, -8, 2);
  ctx.closePath();
  ink(ctx, STEEL, 2);
  ctx.fillStyle = BAND;
  ctx.fillRect(-4, -5.5, 9, 1.8);
  ctx.fillStyle = '#c9ccd8';
  circle(ctx, -3, -1, 0.9);
  ctx.fill();
  circle(ctx, 5, -1, 0.9);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function catFrames(atlas: AtlasBuilder) {
  const add = (name: string, pose: CatPose) => atlas.add(name, CAT_W, CAT_H, (ctx) => drawCat(ctx, pose));
  for (let i = 0; i < 4; i++) {
    const s = Math.sin((i / 4) * Math.PI * 2);
    // ready stance: blade forward and low
    add(`cat_idle_${i}`, { bob: (1 - Math.cos((i / 4) * Math.PI * 2)) * 0.8, tail: s * 0.4, wave: i * 1.5, eyes: i === 3 ? 'closed' : 'angry', arm: 0.55 + s * 0.03, armLen: 12, sword: 1.2 + s * 0.04 });
  }
  for (let i = 0; i < 8; i++) {
    const ph = (i / 8) * Math.PI * 2;
    // ninja run: blade trailing behind
    add(`cat_run_${i}`, {
      fl: Math.sin(ph) * 0.95,
      bl: -Math.sin(ph) * 0.95,
      bob: -Math.abs(Math.sin(ph)) * 3,
      lean: 0.2,
      arm: -0.5 - Math.sin(ph) * 0.15,
      sword: -1.75 - Math.sin(ph) * 0.1,
      tail: Math.sin(ph) * 0.4 - 0.4,
      wave: ph * 2,
    });
  }
  add('cat_jump', { fl: -0.7, bl: 0.9, arm: 1.6, sword: -2.5, tail: 0.9, lean: -0.08, wave: 1, squash: -0.06 });
  add('cat_fall', { fl: 0.4, bl: -0.5, arm: 2.4, sword: 2.9, tail: -0.9, wave: 3 });
  // 1: horizontal cut
  add('cat_atk1a', { arm: -0.9, sword: -2.2, lean: -0.12, fl: 0.3, bl: -0.3, wave: 2 });
  add('cat_atk1b', { arm: 1.55, armLen: 17, sword: 1.5, lean: 0.28, fl: 0.7, bl: -0.7, wave: 4 });
  // 2: overhead chop
  add('cat_atk2a', { arm: 2.9, sword: -2.75, lean: -0.08, fl: 0.2, bl: -0.2, wave: 1 });
  add('cat_atk2b', { arm: 0.95, armLen: 17, sword: 0.7, lean: 0.32, fl: 0.75, bl: -0.55, wave: 5 });
  // 3: low draw → rising slash
  add('cat_atk3a', { squash: 0.12, arm: 0.25, sword: -0.7, fl: 0.45, bl: -0.5, wave: 2 });
  add('cat_atk3b', { fl: 0.9, bl: -0.6, lean: -0.18, arm: 2.45, armLen: 17, sword: 2.35, tail: 0.8, wave: 6, squash: -0.05 });
  add('cat_dash', { lean: 0.5, fl: 1.25, bl: -1.35, arm: 1.7, armLen: 16, sword: 1.75, tail: -1.1, wave: 7 });
  add('cat_hurt', { lean: -0.35, eyes: 'x', arm: 2.6, sword: 2.2, fl: -0.4, bl: 0.4, tail: 1 });
  // guard: blade held diagonally in front, wide stance
  add('cat_block', { arm: 1.25, armLen: 11, sword: 2.75, lean: -0.06, fl: 0.55, bl: -0.65, squash: 0.06, wave: 2 });
  // parry flick
  add('cat_parry', { arm: 2.0, armLen: 15, sword: 2.25, lean: -0.16, fl: 0.6, bl: -0.6, wave: 5 });
  add('cat_throw', { arm: 2.0, armLen: 16, lean: 0.18, fl: 0.4, bl: -0.4, wave: 3 });
}


// ---------------------------------------------------------------- Крысопанк

function drawRat(ctx: Ctx, legPh: number, pipe: number, hurt: boolean) {
  ctx.save();
  ctx.translate(28, 55);
  // tail
  ctx.beginPath();
  ctx.moveTo(-10, -14);
  ctx.bezierCurveTo(-24, -10, -22, -30, -27, -36 + Math.sin(legPh) * 3);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.strokeStyle = '#e48aa6';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // legs
  limb(ctx, -6, -10, -6 - Math.sin(legPh) * 6, 0, 5, '#57525e');
  limb(ctx, 6, -10, 6 + Math.sin(legPh) * 6, 0, 5, '#57525e');
  // body (hunched, in a leather jacket)
  ctx.beginPath();
  ctx.ellipse(0, -20, 13, 13, -0.3, 0, Math.PI * 2);
  ink(ctx, '#2b2733', 2.4);
  // jacket studs
  ctx.fillStyle = '#d8d8e8';
  for (let i = 0; i < 4; i++) {
    circle(ctx, -6 + i * 3.5, -28 + i * 1.2, 1);
    ctx.fill();
  }
  // belly
  ctx.beginPath();
  ctx.ellipse(5, -16, 6, 8, -0.3, 0, Math.PI * 2);
  ink(ctx, '#8d8796', 1.6);
  // head
  ctx.save();
  ctx.translate(10, -34);
  // mohawk
  ctx.beginPath();
  ctx.moveTo(-10, -2);
  for (let i = 0; i < 5; i++) {
    ctx.lineTo(-9 + i * 3.6, -14 + (i % 2) * 2);
    ctx.lineTo(-7 + i * 3.6, -5);
  }
  ctx.closePath();
  ink(ctx, '#ff2fb4', 1.6);
  ctx.beginPath();
  ctx.ellipse(0, 0, 10, 8, 0.15, 0, Math.PI * 2);
  ink(ctx, '#6f6a78', 2.2);
  // snout
  ctx.beginPath();
  ctx.moveTo(6, -4);
  ctx.quadraticCurveTo(18, 0, 17, 3);
  ctx.quadraticCurveTo(10, 7, 4, 5);
  ctx.closePath();
  ink(ctx, '#8d8796', 2);
  circle(ctx, 17, 2, 2);
  ink(ctx, '#ff6f9b', 1.2);
  // teeth
  ctx.fillStyle = '#fff6d5';
  ctx.fillRect(10, 5, 2.5, 3);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(10, 5, 2.5, 3);
  // ear
  circle(ctx, -5, -6, 5);
  ink(ctx, '#e48aa6', 1.8);
  // cyber eye
  circle(ctx, 4, -2, 3);
  ink(ctx, hurt ? '#ffffff' : '#ff2a2a', 1.4);
  ctx.restore();
  // pipe
  ctx.save();
  ctx.translate(8, -22);
  ctx.rotate(pipe);
  roundRect(ctx, -2, -26, 4.5, 28, 2);
  ink(ctx, '#b14dff', 1.8);
  ctx.fillStyle = '#f0c8ff';
  ctx.fillRect(-0.6, -24, 1.4, 20);
  ctx.restore();
  // arm holding pipe
  limb(ctx, 2, -24, 8, -22, 4.5, '#6f6a78');
  ctx.restore();
}

// ---------------------------------------------------------------- дрон

function drawDrone(ctx: Ctx, f: number) {
  ctx.save();
  ctx.translate(26, 18);
  // arms
  limb(ctx, -18, -6, 18, -6, 3, '#4c5068');
  // rotors (motion blur)
  for (const x of [-18, 18]) {
    ctx.beginPath();
    ctx.ellipse(x, -9, 9, 2 + f, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(200,230,255,0.45)';
    ctx.fill();
    roundRect(ctx, x - 2, -10, 4, 5, 1);
    ink(ctx, '#2d3045', 1.2);
  }
  // body
  ctx.beginPath();
  ctx.ellipse(0, 0, 14, 9, 0, 0, Math.PI * 2);
  ink(ctx, '#3a3e57', 2.2);
  // hazard band
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, 14, 9, 0, 0, Math.PI * 2);
  ctx.clip();
  for (let i = -16; i < 16; i += 6) {
    ctx.fillStyle = '#ffd400';
    ctx.beginPath();
    ctx.moveTo(i, 4);
    ctx.lineTo(i + 3, 4);
    ctx.lineTo(i + 6, 9);
    ctx.lineTo(i + 3, 9);
    ctx.fill();
  }
  ctx.restore();
  // eye
  circle(ctx, 5, -1, 4.5);
  ink(ctx, '#1a1020', 1.4);
  circle(ctx, 5, -1, 2.6);
  ctx.fillStyle = '#ff3355';
  ctx.fill();
  // gun
  roundRect(ctx, -3, 7, 6, 8, 1.5);
  ink(ctx, '#2a2c3c', 1.4);
  ctx.restore();
}

// ---------------------------------------------------------------- Робопёс (boss)

interface DogPose {
  legPh?: number;
  crouch?: number;
  jaw?: number;
  lean?: number;
  jump?: boolean;
}

function drawDog(ctx: Ctx, p: DogPose) {
  const ph = p.legPh ?? 0;
  const cr = p.crouch ?? 0;
  const jaw = p.jaw ?? 0;
  ctx.save();
  ctx.translate(85, 118);
  ctx.rotate(p.lean ?? 0);
  const bodyY = -58 + cr * 12;
  const steel = '#4a5070';
  const steelL = '#7a83a8';
  const steelD = '#2c3048';
  // legs (pistons)
  const leg = (hx: number, a: number, col: string) => {
    const kx = hx + Math.sin(a) * 18;
    const ky = bodyY + 18 + Math.cos(a) * 16 - cr * 4;
    const fx = p.jump ? kx + Math.sin(a) * 4 : hx + Math.sin(a) * 10;
    const fy = p.jump ? ky + 18 : -2;
    limb(ctx, hx, bodyY + 10, kx, ky, 11, col);
    limb(ctx, kx, ky, fx, fy, 8, steelL);
    roundRect(ctx, fx - 9, fy - 5, 20, 8, 3);
    ink(ctx, steelD, 2);
  };
  leg(-38, -Math.sin(ph) * 0.6 + (p.jump ? -0.8 : 0), steelD);
  leg(30, Math.sin(ph) * 0.6 + (p.jump ? 0.8 : 0), steelD);
  // tail antenna
  limb(ctx, -54, bodyY - 6, -70, bodyY - 30, 4, steelL);
  circle(ctx, -70, bodyY - 32, 4);
  ink(ctx, '#ff3355', 1.6);
  // torso
  roundRect(ctx, -60, bodyY - 26, 105, 50, 18);
  ink(ctx, steel, 3);
  // plates & rivets
  ctx.strokeStyle = steelD;
  ctx.lineWidth = 2;
  for (const x of [-30, 0, 25]) {
    ctx.beginPath();
    ctx.moveTo(x, bodyY - 24);
    ctx.lineTo(x - 4, bodyY + 22);
    ctx.stroke();
  }
  ctx.fillStyle = steelL;
  for (let i = 0; i < 6; i++) {
    circle(ctx, -50 + i * 18, bodyY - 18, 2);
    ctx.fill();
  }
  // glowing reactor core
  circle(ctx, -14, bodyY, 9);
  ink(ctx, '#ff8a00', 2.2);
  circle(ctx, -14, bodyY, 4.5);
  ctx.fillStyle = '#fff2a0';
  ctx.fill();
  // front legs (near side)
  leg(-24, Math.sin(ph) * 0.6 + (p.jump ? -0.6 : 0), steel);
  leg(40, -Math.sin(ph) * 0.6 + (p.jump ? 0.6 : 0), steel);
  // spiked collar
  roundRect(ctx, 24, bodyY - 30, 16, 44, 5);
  ink(ctx, '#1e1e2a', 2);
  ctx.fillStyle = '#e8e8f8';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(40, bodyY - 26 + i * 11);
    ctx.lineTo(47, bodyY - 22 + i * 11);
    ctx.lineTo(40, bodyY - 18 + i * 11);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // head
  ctx.save();
  ctx.translate(58, bodyY - 30 + cr * 10);
  // ear
  ctx.beginPath();
  ctx.moveTo(-14, -18);
  ctx.lineTo(-22, -40);
  ctx.lineTo(-2, -24);
  ctx.closePath();
  ink(ctx, steelD, 2.2);
  // skull
  roundRect(ctx, -20, -24, 44, 34, 12);
  ink(ctx, steel, 3);
  // upper jaw / muzzle
  roundRect(ctx, 6, -10, 30, 16, 6);
  ink(ctx, steelL, 2.6);
  // nose
  roundRect(ctx, 30, -10, 8, 7, 3);
  ink(ctx, '#151520', 1.6);
  // lower jaw (opens)
  ctx.save();
  ctx.translate(4, 8);
  ctx.rotate(jaw * 0.6);
  roundRect(ctx, 0, -2, 30, 10, 4);
  ink(ctx, steelD, 2.6);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(5 + i * 5, -2);
    ctx.lineTo(7.5 + i * 5, -7);
    ctx.lineTo(10 + i * 5, -2);
    ctx.fill();
  }
  ctx.restore();
  if (jaw > 0.2) {
    // glowing mouth cannon
    circle(ctx, 22, 6, 4 + jaw * 3);
    ctx.fillStyle = '#ff4060';
    ctx.fill();
  }
  // upper teeth
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(8 + i * 5, 6);
    ctx.lineTo(10.5 + i * 5, 11);
    ctx.lineTo(13 + i * 5, 6);
    ctx.fill();
  }
  // visor
  roundRect(ctx, -12, -18, 34, 8, 4);
  ink(ctx, '#ff1f45', 2.2);
  ctx.fillStyle = '#ffc0cc';
  ctx.fillRect(-6, -16, 22, 2);
  ctx.restore();
  ctx.restore();
}

// ---------------------------------------------------------------- items & props

function drawFishBattery(ctx: Ctx) {
  ctx.save();
  ctx.translate(15, 9);
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.lineTo(-14, -7);
  ctx.lineTo(-14, 7);
  ctx.closePath();
  ink(ctx, '#3fe0ff', 1.8);
  ctx.beginPath();
  ctx.ellipse(1, 0, 10, 6.5, 0, 0, Math.PI * 2);
  ink(ctx, '#3fe0ff', 2);
  roundRect(ctx, 10, -2.5, 4, 5, 1);
  ink(ctx, '#d8d8e8', 1.2);
  ctx.fillStyle = INK;
  circle(ctx, 6, -1.5, 1.4);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(2, 0);
  ctx.moveTo(-1, -3);
  ctx.lineTo(-1, 3);
  ctx.stroke();
  ctx.restore();
}

function drawYarn(ctx: Ctx, size: number, blades: boolean) {
  const c = size / 2;
  ctx.save();
  ctx.translate(c, c);
  if (blades) {
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      ctx.beginPath();
      ctx.moveTo(-3, -4);
      ctx.lineTo(0, -c + 0.5);
      ctx.lineTo(3, -4);
      ctx.closePath();
      ink(ctx, '#dde6f5', 1.4);
      ctx.restore();
    }
  }
  const r = blades ? c * 0.5 : c - 1.5;
  circle(ctx, 0, 0, r);
  ink(ctx, '#ff4fa3', 1.8);
  ctx.strokeStyle = '#ffb3d8';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(-r * 0.4 + i * r * 0.3, 0, r * 0.8, -1, 1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMouse(ctx: Ctx) {
  ctx.save();
  ctx.translate(13, 10);
  ctx.beginPath();
  ctx.moveTo(-9, 2);
  ctx.bezierCurveTo(-16, 4, -14, -6, -12, -4);
  ctx.strokeStyle = '#ffd400';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 1, 10, 6.5, 0, Math.PI, 0);
  ctx.lineTo(10, 4);
  ctx.lineTo(-10, 4);
  ctx.closePath();
  ink(ctx, '#c9cfe0', 1.8);
  circle(ctx, 3, -5, 3);
  ink(ctx, '#c9cfe0', 1.4);
  circle(ctx, 7, -1, 1.5);
  ctx.fillStyle = '#39ff7a';
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- tiles

function brick(ctx: Ctx, variant: number) {
  ctx.fillStyle = '#251d33';
  ctx.fillRect(0, 0, 32, 32);
  ctx.strokeStyle = '#17111f';
  ctx.lineWidth = 1.4;
  for (let row = 0; row < 4; row++) {
    const y = row * 8;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(32, y);
    ctx.stroke();
    const off = row % 2 ? 8 : 0;
    for (let x = off; x < 32; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 8);
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  ctx.fillRect(0, 0, 32, 3);
  if (variant === 1) {
    // pipe
    ctx.fillStyle = '#3c3553';
    ctx.fillRect(0, 13, 32, 7);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-2, 13, 36, 7);
    ctx.fillStyle = '#7b6fa0';
    ctx.fillRect(14, 12, 4, 9);
  } else if (variant === 2) {
    // vent grill with faint light
    ctx.fillStyle = '#120c18';
    ctx.fillRect(7, 8, 18, 14);
    ctx.fillStyle = '#ff9a3c';
    for (let i = 0; i < 4; i++) ctx.fillRect(9, 10 + i * 3, 14, 1);
    ctx.strokeStyle = INK;
    ctx.strokeRect(7, 8, 18, 14);
  } else if (variant === 3) {
    // cables
    ctx.strokeStyle = '#0d0a12';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.quadraticCurveTo(16, 20, 32, 9);
    ctx.stroke();
    ctx.strokeStyle = '#2bd9ff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.quadraticCurveTo(16, 26, 32, 14);
    ctx.stroke();
  }
}

function tiles(atlas: AtlasBuilder) {
  for (let v = 0; v < 4; v++) atlas.add(`tile_fill_${v}`, 32, 32, (ctx) => brick(ctx, v));
  atlas.add('tile_top', 32, 32, (ctx) => {
    brick(ctx, 0);
    ctx.fillStyle = '#4b4064';
    ctx.fillRect(0, 0, 32, 7);
    ctx.fillStyle = '#6d5f90';
    ctx.fillRect(0, 0, 32, 2);
    ctx.fillStyle = '#ff3fa8';
    ctx.fillRect(0, 7, 32, 2);
    ctx.fillStyle = INK;
    ctx.fillRect(0, 9, 32, 1.2);
  });
  atlas.add('plat', 32, 12, (ctx) => {
    ctx.fillStyle = '#ffd400';
    ctx.fillRect(0, 0, 32, 8);
    ctx.fillStyle = '#16121c';
    for (let i = -8; i < 40; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, 8);
      ctx.lineTo(i + 4, 8);
      ctx.lineTo(i + 8, 0);
      ctx.lineTo(i + 4, 0);
      ctx.fill();
    }
    ctx.fillStyle = '#3b3550';
    ctx.fillRect(0, 8, 32, 4);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(0, 0.8, 32, 10.4);
  });
  atlas.add('spikes', 32, 20, (ctx) => {
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 8, 20);
      ctx.lineTo(i * 8 + 4, 2);
      ctx.lineTo(i * 8 + 8, 20);
      ctx.closePath();
      ink(ctx, '#29e7ff', 1.6);
      ctx.fillStyle = '#d9fbff';
      ctx.fillRect(i * 8 + 3.4, 7, 1.2, 10);
    }
  });
  atlas.add('vent', 32, 14, (ctx) => {
    roundRect(ctx, 1, 2, 30, 12, 2);
    ink(ctx, '#3b3550', 1.8);
    ctx.fillStyle = '#0e0b14';
    ctx.fillRect(4, 4, 24, 8);
    ctx.fillStyle = '#7dff9a';
    for (let i = 0; i < 5; i++) ctx.fillRect(5 + i * 5, 5, 2, 6);
  });
  atlas.add('mplat', 96, 18, (ctx) => {
    roundRect(ctx, 2, 1, 92, 11, 5);
    ink(ctx, '#3e4560', 2);
    ctx.fillStyle = '#29e7ff';
    ctx.fillRect(8, 5, 80, 2);
    for (const x of [14, 48, 82]) {
      ctx.beginPath();
      ctx.moveTo(x - 6, 12);
      ctx.lineTo(x + 6, 12);
      ctx.lineTo(x + 3, 17);
      ctx.lineTo(x - 3, 17);
      ctx.closePath();
      ink(ctx, '#232838', 1.4);
    }
  });
}

function props(atlas: AtlasBuilder) {
  atlas.add('ac', 46, 36, (ctx) => {
    roundRect(ctx, 1, 2, 44, 32, 3);
    ink(ctx, '#7d8299', 2);
    circle(ctx, 16, 18, 11);
    ink(ctx, '#353a4d', 1.6);
    ctx.strokeStyle = '#a0a6bd';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(16, 18, 7, i * 2.1, i * 2.1 + 1.1);
      ctx.stroke();
    }
    ctx.fillStyle = '#4c5168';
    for (let i = 0; i < 5; i++) ctx.fillRect(31, 8 + i * 5, 11, 2);
  });
  atlas.add('antenna', 24, 80, (ctx) => {
    limb(ctx, 12, 80, 12, 10, 2.5, '#6c7088');
    limb(ctx, 4, 30, 20, 30, 2, '#6c7088');
    limb(ctx, 6, 50, 18, 50, 2, '#6c7088');
    circle(ctx, 12, 8, 4);
    ink(ctx, '#ff3355', 1.4);
  });
  atlas.add('tank', 64, 90, (ctx) => {
    limb(ctx, 12, 60, 8, 90, 3, '#4a4560');
    limb(ctx, 52, 60, 56, 90, 3, '#4a4560');
    limb(ctx, 10, 78, 54, 72, 2, '#4a4560');
    ctx.beginPath();
    ctx.moveTo(6, 22);
    ctx.lineTo(32, 4);
    ctx.lineTo(58, 22);
    ctx.lineTo(58, 62);
    ctx.lineTo(6, 62);
    ctx.closePath();
    ink(ctx, '#5a3f3a', 2.2);
    ctx.strokeStyle = '#3f2b28';
    ctx.lineWidth = 2;
    for (let y = 30; y < 62; y += 9) {
      ctx.beginPath();
      ctx.moveTo(7, y);
      ctx.lineTo(57, y);
      ctx.stroke();
    }
  });
  const sign = (name: string, w: number, h: number, text: string, color: string, size: number) =>
    atlas.add(name, w, h, (ctx) => {
      roundRect(ctx, 3, 3, w - 6, h - 6, 6);
      ctx.fillStyle = 'rgba(10,5,20,0.75)';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.stroke();
      ctx.shadowBlur = 0;
      neonText(ctx, text, w / 2, h / 2 + 1, size, color);
    });
  sign('sign_fish', 150, 46, 'РЫБА 24/7', '#ff3fa8', 22);
  sign('sign_meow', 160, 50, 'МЯУ-КОЛА', '#2bf0ff', 24);
  sign('sign_ramen', 120, 44, 'РАМЕН', '#ffd23a', 24);
  sign('sign_arrow', 70, 44, '→', '#7dff9a', 32);
  sign('sign_danger', 150, 40, 'ОПАСНО!', '#ff3355', 20);
  atlas.add('billboard', 220, 120, (ctx) => {
    ctx.fillStyle = 'rgba(40,200,255,0.18)';
    ctx.fillRect(0, 0, 220, 120);
    ctx.strokeStyle = '#6ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 216, 116);
    // can of cat food
    roundRect(ctx, 18, 30, 54, 70, 8);
    ctx.fillStyle = 'rgba(120,255,255,0.5)';
    ctx.fill();
    ctx.stroke();
    neonText(ctx, 'ХРУСТ', 140, 40, 26, '#7ff');
    neonText(ctx, '2077', 140, 78, 30, '#f7f');
    neonText(ctx, 'МЯУ', 45, 64, 13, '#7ff');
    ctx.fillStyle = 'rgba(180,255,255,0.12)';
    for (let y = 0; y < 120; y += 4) ctx.fillRect(0, y, 220, 1.5);
  });
  atlas.add('door', 56, 80, (ctx) => {
    roundRect(ctx, 4, 4, 48, 76, 4);
    ink(ctx, '#2a2438', 2.4);
    ctx.strokeStyle = '#7dff9a';
    ctx.shadowColor = '#7dff9a';
    ctx.shadowBlur = 8;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(9, 9, 38, 68);
    ctx.shadowBlur = 0;
    neonText(ctx, 'ВЫХОД', 28, 22, 10, '#7dff9a');
  });
}

// ---------------------------------------------------------------- FX / UI

function fx(atlas: AtlasBuilder) {
  atlas.add('white', 8, 8, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(-1, -1, 10, 10);
  }, 1);
  atlas.add('glow', 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }, 1);
  atlas.add('slash', 80, 80, (ctx) => {
    ctx.translate(40, 40);
    for (let i = 0; i < 12; i++) {
      const t = i / 12;
      ctx.beginPath();
      ctx.arc(0, 0, 30 - t * 4, -1.3 + t * 0.1, 1.3 - t * 0.2);
      ctx.strokeStyle = `rgba(255,255,255,${0.12 + t * 0.08})`;
      ctx.lineWidth = 10 - t * 7;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 30, -1.2, 1.2);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  });
  atlas.add('glint', 48, 48, (ctx) => {
    ctx.translate(24, 24);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 ? 3 : 23;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  });
  atlas.add('ring', 64, 64, (ctx) => {
    circle(ctx, 32, 32, 26);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 5;
    ctx.stroke();
  });
  atlas.add('burst', 150, 96, (ctx) => {
    ctx.translate(75, 48);
    ctx.beginPath();
    const n = 18;
    for (let i = 0; i <= n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2;
      const r = i % 2 ? 1 : 0.72 + ((i * 37) % 7) / 40;
      const x = Math.cos(a) * 72 * r;
      const y = Math.sin(a) * 45 * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffe23a';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ff3a2f';
    ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = INK;
    ctx.stroke();
    // halftone dots
    ctx.fillStyle = 'rgba(255,120,0,0.35)';
    for (let y = -36; y < 36; y += 6)
      for (let x = -60; x < 60; x += 6) {
        if ((x * x) / 3600 + (y * y) / 1296 < 0.5) {
          circle(ctx, x + (y % 12 ? 3 : 0), y, 1.2);
          ctx.fill();
        }
      }
  });
  atlas.add('bubble_tail', 24, 24, (ctx) => {
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.lineTo(20, 0);
    ctx.lineTo(6, 22);
    ctx.closePath();
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.lineTo(6, 22);
    ctx.lineTo(20, 0);
    ctx.stroke();
  });
  atlas.add('paw', 24, 24, (ctx) => {
    ctx.translate(12, 13);
    ctx.beginPath();
    ctx.ellipse(0, 3, 6.5, 5.5, 0, 0, Math.PI * 2);
    ink(ctx, '#ff5fa2', 1.8);
    for (const [x, y] of [[-6.5, -4], [-2.2, -8], [2.2, -8], [6.5, -4]]) {
      circle(ctx, x, y, 2.6);
      ink(ctx, '#ff5fa2', 1.5);
    }
  });
  atlas.add('paw_empty', 24, 24, (ctx) => {
    ctx.translate(12, 13);
    ctx.beginPath();
    ctx.ellipse(0, 3, 6.5, 5.5, 0, 0, Math.PI * 2);
    ink(ctx, '#3a3048', 1.8);
    for (const [x, y] of [[-6.5, -4], [-2.2, -8], [2.2, -8], [6.5, -4]]) {
      circle(ctx, x, y, 2.6);
      ink(ctx, '#3a3048', 1.5);
    }
  });
  atlas.add('missile', 28, 12, (ctx) => {
    ctx.beginPath();
    ctx.moveTo(4, 2);
    ctx.lineTo(20, 2);
    ctx.lineTo(27, 6);
    ctx.lineTo(20, 10);
    ctx.lineTo(4, 10);
    ctx.closePath();
    ink(ctx, '#cfd3e0', 1.6);
    ctx.fillStyle = '#ff3355';
    ctx.fillRect(14, 2.8, 3, 6.4);
    ctx.beginPath();
    ctx.moveTo(4, 2);
    ctx.lineTo(0, -1);
    ctx.lineTo(0, 13);
    ctx.lineTo(4, 10);
    ctx.closePath();
    ink(ctx, '#7b8099', 1.2);
  });
  atlas.add('shock', 56, 30, (ctx) => {
    const g = ctx.createLinearGradient(0, 30, 0, 0);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 30);
    ctx.quadraticCurveTo(28, -14, 56, 30);
    ctx.closePath();
    ctx.fill();
  });
}

// ---------------------------------------------------------------- build everything

export function buildSprites(atlas: AtlasBuilder) {
  fx(atlas);
  catFrames(atlas);
  for (let i = 0; i < 4; i++) atlas.add(`rat_walk_${i}`, 56, 56, (ctx) => drawRat(ctx, (i / 4) * Math.PI * 2, 0.5, false));
  atlas.add('rat_atk_0', 56, 56, (ctx) => drawRat(ctx, 0, -0.9, false));
  atlas.add('rat_atk_1', 56, 56, (ctx) => drawRat(ctx, 0.6, 1.6, false));
  atlas.add('rat_hurt', 56, 56, (ctx) => drawRat(ctx, 1, -0.3, true));
  atlas.add('rat_guard', 56, 56, (ctx) => drawRat(ctx, 0.3, 0.12, false));
  for (let i = 0; i < 2; i++) atlas.add(`drone_${i}`, 52, 36, (ctx) => drawDrone(ctx, i));
  atlas.add('turret_base', 44, 30, (ctx) => {
    ctx.beginPath();
    ctx.moveTo(2, 30);
    ctx.lineTo(8, 10);
    ctx.lineTo(36, 10);
    ctx.lineTo(42, 30);
    ctx.closePath();
    ink(ctx, '#41465f', 2.2);
    circle(ctx, 22, 12, 9);
    ink(ctx, '#2c3044', 2);
    circle(ctx, 22, 12, 3.2);
    ctx.fillStyle = '#ff3355';
    ctx.fill();
  });
  atlas.add('turret_gun', 34, 12, (ctx) => {
    roundRect(ctx, 0, 2, 30, 8, 3);
    ink(ctx, '#6c7290', 1.8);
    roundRect(ctx, 26, 0.5, 7, 11, 2);
    ink(ctx, '#2c3044', 1.6);
  });
  const dog = (name: string, p: DogPose) => atlas.add(name, 170, 124, (ctx) => drawDog(ctx, p));
  dog('dog_idle_0', {});
  dog('dog_idle_1', { crouch: 0.15 });
  for (let i = 0; i < 4; i++) dog(`dog_run_${i}`, { legPh: (i / 4) * Math.PI * 2, lean: 0.04 });
  dog('dog_prep', { crouch: 0.8, lean: 0.08 });
  dog('dog_jump', { jump: true, lean: -0.1 });
  dog('dog_charge', { legPh: 1.2, lean: 0.12, crouch: 0.3, jaw: 0.4 });
  dog('dog_fire', { jaw: 1 });
  dog('dog_hurt', { crouch: 0.3, lean: -0.12, jaw: 0.6 });

  atlas.add('fish', 30, 18, drawFishBattery);
  atlas.add('yarn', 20, 20, (ctx) => drawYarn(ctx, 20, false));
  atlas.add('yarn_star', 24, 24, (ctx) => drawYarn(ctx, 24, true));
  atlas.add('mouse', 26, 18, drawMouse);
  tiles(atlas);
  props(atlas);
}
