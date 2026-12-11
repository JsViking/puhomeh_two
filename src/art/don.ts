// Дон Шмыг — head of the Hvostini rat family — and his throne-walker.
import type { AtlasBuilder } from '../gpu/atlas';
import { circle, type Ctx, INK, ink, limb, roundRect } from './sprites';

const SUIT = '#3b2244';
const SUIT_L = '#5a3866';
const FUR = '#7d716b';
const FUR_L = '#a39790';
const PINK = '#e48aa6';
const GOLD = '#ffc93c';
const GOLD_D = '#b5821e';
const HAT = '#1a141f';

export interface DonPose {
  /** walk phase; undefined = standing still */
  legPh?: number;
  seated?: boolean;
  kneel?: boolean;
  /** front arm angle (0 = forward, negative = raised) */
  arm?: number;
  knife?: boolean;
  /** holds a cheese bomb in the raised hand */
  cheese?: boolean;
  mouth?: number;
  hurt?: boolean;
  lean?: number;
  /** paws raised in surrender */
  beg?: boolean;
}

export const DON_W = 76;
export const DON_H = 76;

/** Fat mafia rat. Cell 76×76, feet at (38, 74), facing right. */
export function drawDon(ctx: Ctx, p: DonPose) {
  ctx.save();
  ctx.translate(38, 74);
  ctx.scale(0.86, 0.86); // keep the fedora inside the cell
  const kneel = p.kneel ? 8 : 0;
  ctx.translate(0, kneel);
  ctx.rotate(p.lean ?? 0);

  // tail
  ctx.beginPath();
  ctx.moveTo(-14, -10);
  ctx.bezierCurveTo(-30, -6, -32, -26, -36, -30 + Math.sin(p.legPh ?? 0) * 3);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5.5;
  ctx.stroke();
  ctx.strokeStyle = PINK;
  ctx.lineWidth = 3;
  ctx.stroke();

  // legs
  if (!p.seated) {
    if (p.kneel) {
      limb(ctx, -6, -10, -14, -2, 6, SUIT);
      limb(ctx, 8, -10, 14, -4, 6, SUIT);
    } else {
      const s = Math.sin(p.legPh ?? 0) * (p.legPh === undefined ? 0 : 7);
      limb(ctx, -7, -12, -7 - s, -1, 6.5, SUIT);
      limb(ctx, 7, -12, 7 + s, -1, 6.5, SUIT);
      // shoes
      for (const [x] of [[-7 - s], [7 + s]]) {
        ctx.beginPath();
        ctx.ellipse(x + 3, -1, 6, 3, 0, 0, Math.PI * 2);
        ink(ctx, '#140d14', 1.4);
      }
    }
  }

  // back arm
  if (p.beg) limb(ctx, -8, -36, -14, -56, 6, SUIT_L);
  else limb(ctx, -10, -34, -16, -22, 6, SUIT_L);

  // body: pinstripe suit, big belly
  ctx.beginPath();
  ctx.ellipse(0, -28, 19, 21, 0, 0, Math.PI * 2);
  ink(ctx, SUIT, 2.6);
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(220,180,255,0.35)';
  ctx.lineWidth = 0.9;
  for (let x = -20; x <= 20; x += 5) {
    ctx.beginPath();
    ctx.moveTo(x, -50);
    ctx.lineTo(x + 2, -6);
    ctx.stroke();
  }
  ctx.restore();
  // shirt + tie
  ctx.beginPath();
  ctx.moveTo(4, -46);
  ctx.lineTo(16, -42);
  ctx.lineTo(12, -24);
  ctx.closePath();
  ink(ctx, '#f2ead8', 1.4);
  ctx.beginPath();
  ctx.moveTo(10, -44);
  ctx.lineTo(13, -40);
  ctx.lineTo(11, -28);
  ctx.lineTo(8, -40);
  ctx.closePath();
  ink(ctx, '#e8193c', 1.1);
  // gold chain over the belly
  ctx.beginPath();
  ctx.moveTo(-10, -40);
  ctx.quadraticCurveTo(2, -20, 16, -34);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.6;
  ctx.stroke();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  circle(ctx, 3, -27, 3.2);
  ink(ctx, GOLD, 1.2);

  // head
  ctx.save();
  ctx.translate(10, -52);
  // ears
  circle(ctx, -8, -6, 7);
  ink(ctx, PINK, 2);
  circle(ctx, -8, -6, 3.5);
  ctx.fillStyle = '#c06882';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 11, 0.12, 0, Math.PI * 2);
  ink(ctx, FUR, 2.4);
  // snout
  const m = p.mouth ?? 0;
  ctx.beginPath();
  ctx.moveTo(8, -5);
  ctx.quadraticCurveTo(24, -1, 23, 3);
  ctx.quadraticCurveTo(14, 9 + m * 3, 5, 6);
  ctx.closePath();
  ink(ctx, FUR_L, 2);
  circle(ctx, 23, 2, 2.4);
  ink(ctx, '#ff6f9b', 1.2);
  // whiskers
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.8;
  for (const dy of [-1, 2]) {
    ctx.beginPath();
    ctx.moveTo(19, 2);
    ctx.lineTo(30, dy * 2);
    ctx.stroke();
  }
  // mouth + gold teeth
  if (m > 0.2) {
    ctx.beginPath();
    ctx.ellipse(13, 8, 5, 2 + m * 3, 0, 0, Math.PI * 2);
    ink(ctx, '#3a0f1a', 1.2);
  }
  ctx.fillStyle = GOLD;
  ctx.fillRect(11, 6, 3, 3.4);
  ctx.fillRect(15, 6, 3, 3.4);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(11, 6, 3, 3.4);
  ctx.strokeRect(15, 6, 3, 3.4);
  // cigar (not while screaming)
  if (m < 0.5) {
    ctx.save();
    ctx.translate(18, 8);
    ctx.rotate(0.25);
    roundRect(ctx, 0, -1.6, 12, 3.6, 1.5);
    ink(ctx, '#7a4a2a', 1);
    ctx.fillStyle = '#ff7a2a';
    ctx.fillRect(11, -1.4, 2, 3.2);
    ctx.restore();
  }
  // golden cyber-monocle
  circle(ctx, 6, -3, 4.2);
  ink(ctx, p.hurt ? '#ffffff' : '#ffe15a', 1.6);
  circle(ctx, 6, -3, 1.6);
  ctx.fillStyle = p.hurt ? '#888' : '#ff3a2a';
  ctx.fill();
  // fedora
  ctx.save();
  ctx.translate(-1, -9);
  ctx.rotate(-0.12);
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 4, 0, 0, Math.PI * 2);
  ink(ctx, HAT, 2);
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(-8, -12);
  ctx.quadraticCurveTo(0, -16, 8, -12);
  ctx.lineTo(10, 0);
  ctx.closePath();
  ink(ctx, HAT, 2);
  ctx.fillStyle = '#e8193c';
  ctx.fillRect(-9.5, -4, 19, 3.2);
  ctx.restore();
  ctx.restore();

  // front arm
  ctx.save();
  ctx.translate(8, -36);
  if (p.beg) {
    limb(ctx, 0, 0, 6, -20, 6.5, SUIT_L);
    circle(ctx, 6, -22, 3.6);
    ink(ctx, FUR_L, 1.4);
  } else {
    const a = p.arm ?? 0.9;
    const hx = Math.cos(a) * 15;
    const hy = Math.sin(a) * 15;
    limb(ctx, 0, 0, hx, hy, 6.5, SUIT_L);
    circle(ctx, hx, hy, 3.6);
    ink(ctx, FUR_L, 1.4);
    if (p.knife) {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(a);
      roundRect(ctx, -2, -2, 8, 4, 1.5);
      ink(ctx, GOLD_D, 1);
      ctx.beginPath();
      ctx.moveTo(6, -2);
      ctx.lineTo(20, -0.5);
      ctx.lineTo(6, 2);
      ctx.closePath();
      ink(ctx, '#e6ecff', 1.1);
      ctx.restore();
    }
    if (p.cheese) cheeseWedge(ctx, hx, hy - 6, 0.8);
  }
  ctx.restore();
  ctx.restore();
}

function cheeseWedge(ctx: Ctx, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(-10, 6);
  ctx.lineTo(10, 6);
  ctx.lineTo(10, -4);
  ctx.lineTo(-10, 2);
  ctx.closePath();
  ink(ctx, '#ffd23c', 1.6);
  ctx.beginPath();
  ctx.moveTo(-10, 2);
  ctx.lineTo(10, -4);
  ctx.lineTo(6, -7);
  ctx.closePath();
  ink(ctx, '#ffe98a', 1.4);
  ctx.fillStyle = '#c99a1a';
  for (const [hx, hy, r] of [[-3, 3, 1.6], [4, 1, 1.2], [7, 4, 1]]) {
    circle(ctx, hx, hy, r);
    ctx.fill();
  }
  // fuse
  ctx.beginPath();
  ctx.moveTo(6, -6);
  ctx.quadraticCurveTo(9, -12, 12, -11);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- the throne-walker

function rivets(ctx: Ctx, x0: number, y: number, x1: number, step: number) {
  ctx.fillStyle = '#c9c2d8';
  for (let x = x0; x <= x1; x += step) {
    circle(ctx, x, y, 1.3);
    ctx.fill();
  }
}

function mechBody(ctx: Ctx) {
  // cell 140×88, facing right; the Don sits at (58, 46)
  // armored hull
  ctx.beginPath();
  ctx.moveTo(10, 50);
  ctx.lineTo(130, 50);
  ctx.lineTo(120, 84);
  ctx.lineTo(22, 84);
  ctx.closePath();
  ink(ctx, '#3e3550', 2.6);
  ctx.beginPath();
  ctx.moveTo(10, 50);
  ctx.lineTo(130, 50);
  ctx.lineTo(127, 58);
  ctx.lineTo(13, 58);
  ctx.closePath();
  ink(ctx, GOLD, 1.8);
  rivets(ctx, 28, 72, 116, 11);
  // headlight / grille
  roundRect(ctx, 104, 62, 18, 10, 3);
  ink(ctx, '#1c1626', 1.6);
  ctx.fillStyle = '#ff3a5a';
  ctx.fillRect(107, 65, 12, 4);
  // "Х" family crest
  circle(ctx, 66, 70, 9);
  ink(ctx, '#e8193c', 2);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(61, 65);
  ctx.lineTo(71, 75);
  ctx.moveTo(71, 65);
  ctx.lineTo(61, 75);
  ctx.stroke();
  // throne back (gold frame, red velvet)
  ctx.beginPath();
  ctx.moveTo(24, 52);
  ctx.lineTo(22, 8);
  ctx.quadraticCurveTo(38, -2, 54, 8);
  ctx.lineTo(54, 52);
  ctx.closePath();
  ink(ctx, GOLD, 2.4);
  ctx.beginPath();
  ctx.moveTo(29, 50);
  ctx.lineTo(28, 13);
  ctx.quadraticCurveTo(38, 6, 49, 13);
  ctx.lineTo(49, 50);
  ctx.closePath();
  ink(ctx, '#9e1030', 1.6);
  circle(ctx, 38, 4, 4);
  ink(ctx, GOLD, 1.6);
  // armrest
  roundRect(ctx, 70, 38, 26, 8, 3);
  ink(ctx, GOLD, 1.8);
  // cheese cannon on the back
  ctx.save();
  ctx.translate(16, 30);
  ctx.rotate(-0.55);
  roundRect(ctx, -6, -9, 40, 18, 5);
  ink(ctx, '#6b6280', 2.2);
  roundRect(ctx, 30, -11, 9, 22, 3);
  ink(ctx, GOLD, 1.8);
  rivets(ctx, 0, 0, 24, 8);
  ctx.restore();
}

function mechLegPart(ctx: Ctx, w: number, h: number, piston: boolean) {
  roundRect(ctx, 2, 2, w - 4, h - 4, w * 0.35);
  ink(ctx, '#4a4160', 2.2);
  if (piston) {
    roundRect(ctx, w / 2 - 2.5, 6, 5, h - 14, 2);
    ink(ctx, '#c9c2d8', 1.2);
  }
  circle(ctx, w / 2, 7, 4);
  ink(ctx, GOLD, 1.4);
}

function mechFoot(ctx: Ctx) {
  // 46×16, three claws pointing right
  ctx.beginPath();
  ctx.moveTo(6, 4);
  ctx.lineTo(30, 4);
  ctx.lineTo(44, 14);
  ctx.lineTo(4, 14);
  ctx.closePath();
  ink(ctx, '#4a4160', 2);
  ctx.fillStyle = GOLD;
  for (const x of [30, 37]) {
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.lineTo(x + 8, 14);
    ctx.lineTo(x, 14);
    ctx.closePath();
    ctx.fill();
  }
}

function mechArm(ctx: Ctx, open: number) {
  // 92×34: shoulder at the left (x≈6, y=17), claw at the right
  roundRect(ctx, 2, 11, 60, 12, 6);
  ink(ctx, '#4a4160', 2.2);
  roundRect(ctx, 10, 14.5, 44, 5, 2);
  ink(ctx, '#c9c2d8', 1.2);
  circle(ctx, 8, 17, 7);
  ink(ctx, GOLD, 1.8);
  // claw
  ctx.save();
  ctx.translate(62, 17);
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.rotate(s * (0.25 + open * 0.5));
    ctx.beginPath();
    ctx.moveTo(0, s * 3);
    ctx.quadraticCurveTo(18, s * 10, 28, s * 2);
    ctx.lineTo(22, s * 1);
    ctx.quadraticCurveTo(14, s * 4, 2, 0);
    ctx.closePath();
    ink(ctx, '#b9b2cc', 2);
    ctx.restore();
  }
  circle(ctx, 0, 0, 5);
  ink(ctx, '#e8193c', 1.6);
  ctx.restore();
}

function mechWreck(ctx: Ctx) {
  // 150×60
  ctx.beginPath();
  ctx.moveTo(8, 58);
  ctx.lineTo(20, 30);
  ctx.lineTo(40, 34);
  ctx.lineTo(52, 14);
  ctx.lineTo(70, 26);
  ctx.lineTo(96, 20);
  ctx.lineTo(110, 36);
  ctx.lineTo(134, 32);
  ctx.lineTo(144, 58);
  ctx.closePath();
  ink(ctx, '#2c2538', 2.6);
  ctx.beginPath();
  ctx.moveTo(52, 14);
  ctx.lineTo(56, 2);
  ctx.lineTo(66, 4);
  ctx.lineTo(70, 26);
  ctx.closePath();
  ink(ctx, GOLD_D, 2);
  roundRect(ctx, 96, 40, 40, 9, 4);
  ink(ctx, '#4a4160', 2);
  circle(ctx, 30, 46, 6);
  ink(ctx, '#e8193c', 1.6);
  rivets(ctx, 20, 52, 130, 12);
}

function pipe(ctx: Ctx) {
  // 44×46, stands on the ground
  roundRect(ctx, 8, 10, 28, 36, 2);
  ink(ctx, '#3f6b5a', 2.4);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(12, 12, 5, 32);
  roundRect(ctx, 3, 3, 38, 11, 3);
  ink(ctx, '#4f8a72', 2.4);
  ctx.beginPath();
  ctx.ellipse(22, 7, 14, 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#0b1210';
  ctx.fill();
  ctx.fillStyle = '#9fe0c4';
  for (const y of [22, 34]) ctx.fillRect(8, y, 28, 2);
}

export function buildDonSprites(atlas: AtlasBuilder) {
  const don = (name: string, p: DonPose) => atlas.add(name, DON_W, DON_H, (ctx) => drawDon(ctx, p));
  don('don_seat_0', { seated: true, arm: 0.4 });
  don('don_seat_1', { seated: true, arm: -1.0, mouth: 1 });
  don('don_idle_0', { arm: 0.9, knife: true });
  don('don_idle_1', { arm: 0.8, knife: true, lean: 0.03 });
  for (let i = 0; i < 4; i++) don(`don_run_${i}`, { legPh: (i / 4) * Math.PI * 2, arm: 0.6, knife: true, lean: 0.1 });
  don('don_stab_prep', { arm: -1.6, knife: true, lean: -0.1, mouth: 0.7 });
  don('don_stab', { arm: 0.05, knife: true, lean: 0.2, mouth: 1 });
  don('don_throw', { arm: -1.3, cheese: true, mouth: 0.6 });
  don('don_hurt', { arm: 1.4, hurt: true, lean: -0.2, mouth: 1 });
  don('don_beg', { kneel: true, beg: true, mouth: 0.6 });
  atlas.add('mech_body', 140, 88, mechBody);
  atlas.add('mech_thigh', 18, 48, (ctx) => mechLegPart(ctx, 18, 48, false));
  atlas.add('mech_shin', 16, 52, (ctx) => mechLegPart(ctx, 16, 52, true));
  atlas.add('mech_foot', 46, 16, mechFoot);
  atlas.add('mech_arm_0', 92, 34, (ctx) => mechArm(ctx, 0));
  atlas.add('mech_arm_1', 92, 34, (ctx) => mechArm(ctx, 1));
  atlas.add('mech_wreck', 150, 60, mechWreck);
  atlas.add('pipe', 44, 46, pipe);
  atlas.add('cheese', 26, 22, (ctx) => cheeseWedge(ctx, 12, 13, 0.95));
}
