// Opening comic: the backstory of Usatovka, told in five painted pages with
// typewriter captions, speech bubbles and onomatopoeia. Also draws the ending page.

import type { Font } from '../art/font';
import { PH, PW } from '../art/story';
import type { Region } from '../gpu/atlas';
import { VIEW_H, VIEW_W } from '../gpu/device';
import { type Particles, PK } from '../gpu/particles';
import type { SpriteBatch } from '../gpu/spriteBatch';
import type { Audio } from './audio';
import { type Controls, touchMode } from './input';

type RGBA = [number, number, number, number];
const PX = (VIEW_W - PW) / 2;
const PY = (VIEW_H - PH) / 2;
const CPS = 38; // typewriter speed, chars per second

interface Glow {
  x: number;
  y: number;
  w: number;
  h: number;
  color: RGBA;
  /** flicker / pulse speed */
  f?: number;
  rot?: number;
  /** sweeping beam: rotation amplitude */
  sweep?: number;
}

interface Page {
  art: string;
  caption: string;
  bubble?: { text: string; x: number; y: number };
  pops?: { text: string; x: number; y: number; rot: number }[];
  glows?: Glow[];
  embers?: boolean;
  /** big closing line after everything else */
  final?: string;
  /** caption box at the bottom-left instead of the top-left */
  captionLow?: boolean;
}

const PAGES: Page[] = [
  {
    art: 'st_village',
    caption: 'Усатовка. Тихий рыбацкий городок вдали от неона Мур-Сити. Здесь Пухомех спрятал свой клинок и начал жить заново.',
    bubble: { text: 'Братик, смотри — луна как рыбка!', x: 735, y: 300 },
    captionLow: true,
    glows: [
      { x: 640, y: 110, w: 260, h: 260, color: [0.5, 0.45, 0.3, 1], f: 0.8 },
      { x: 70, y: 82, w: 70, h: 70, color: [2.2, 1.8, 0.8, 1], f: 3 },
      { x: 70, y: 82, w: 520, h: 34, color: [0.9, 0.8, 0.45, 1], rot: 0, sweep: 0.5 },
    ],
  },
  {
    art: 'st_crystal',
    caption: 'Под городком спал мурилий — кристалл, что светится от кошачьего мурлыканья. Корпорация «Церберус» хотела его любой ценой.',
    bubble: { text: 'Бродячие не продают. Бродячих — зачищают.', x: 640, y: 120 },
    glows: [
      { x: 210, y: 300, w: 300, h: 300, color: [0.3, 1.2, 1.4, 1], f: 2.2 },
      { x: 560, y: 225, w: 150, h: 170, color: [0.3, 1.2, 1.4, 1], f: 9 },
      { x: 722, y: 268, w: 110, h: 40, color: [2.0, 0.15, 0.25, 1], f: 1.5 },
    ],
  },
  {
    art: 'st_raid',
    caption: 'Однажды ночью связь оборвалась. Пришли робопсы «Церберуса». А крысы Семьи Хвостини грузили жителей в фургоны.',
    pops: [
      { text: 'ГАВ!', x: 760, y: 190, rot: 0.15 },
      { text: 'БАБАХ!', x: 330, y: 150, rot: -0.2 },
    ],
    glows: [
      { x: 330, y: 280, w: 700, h: 220, color: [1.3, 0.4, 0.1, 1], f: 7 },
      { x: 700, y: 250, w: 600, h: 60, color: [1.0, 0.25, 0.25, 1], rot: -2.3, sweep: 0.35 },
      { x: 820, y: 250, w: 600, h: 60, color: [1.0, 0.25, 0.25, 1], rot: -1.9, sweep: 0.3 },
      { x: 568, y: 228, w: 34, h: 22, color: [2.6, 0.2, 0.3, 1], f: 2 },
      { x: 648, y: 197, w: 38, h: 24, color: [2.6, 0.2, 0.3, 1], f: 2.3 },
      { x: 762, y: 203, w: 32, h: 20, color: [2.6, 0.2, 0.3, 1], f: 1.7 },
    ],
    embers: true,
  },
  {
    art: 'st_puggy',
    caption: 'Они забрали всех. Бабушку. Соседей. И Пельмешку.',
    bubble: { text: 'Братик!..', x: 450, y: 200 },
    glows: [{ x: 740, y: 240, w: 380, h: 480, color: [1.5, 0.5, 0.12, 1], f: 6 }],
    embers: true,
  },
  {
    art: 'st_ruins',
    caption: 'Они сожгли мой дом. Они забрали Пельмешку. Я обещал никогда не возвращаться в Мур-Сити...',
    final: '...Я СОВРАЛ.',
    glows: [
      { x: 620, y: 260, w: 520, h: 160, color: [1.1, 0.3, 0.8, 1], f: 1.2 },
      { x: 770, y: 404, w: 56, h: 56, color: [1.6, 1.7, 2.2, 1], f: 0.6 },
    ],
    embers: true,
  },
];

export interface IntroGfx {
  page: SpriteBatch; // scene layer, main atlas (background, ink)
  story: SpriteBatch; // scene layer, story atlas (paintings)
  o: SpriteBatch; // overlay: glows (bloomed, scene layer)
  hud: SpriteBatch; // text and boxes, drawn after post-FX so lights never wash them out
  R: (n: string) => Region;
  font: Font;
}

export class Intro {
  idx = 0;
  t = 0;
  done = false;
  transition = 0;
  wantSnapshot = false;

  constructor(private audio: Audio) {}

  private get page() {
    return PAGES[this.idx];
  }

  private captionEnd() {
    return this.page.caption.length / CPS;
  }

  private bubbleAt() {
    return this.captionEnd() + 0.5;
  }

  private finalAt() {
    const p = this.page;
    return (p.bubble || p.pops ? this.bubbleAt() + 1.2 : this.captionEnd() + 0.8);
  }

  private endAt() {
    return this.page.final ? this.finalAt() + 2.6 : this.finalAt() + 3.2;
  }

  update(dt: number, inp: Controls, particles: Particles) {
    if (this.done) return;
    if (inp.pressed('pause')) {
      this.done = true;
      return;
    }
    if (this.transition > 0) {
      this.transition += dt / 0.9;
      if (this.transition >= 1) this.transition = 0;
      return;
    }
    this.t += dt;
    if (inp.pressed('start') || inp.pressed('jump') || inp.pressed('attack')) {
      if (this.t < this.finalAt()) this.t = this.finalAt();
      else this.next();
    } else if (this.t > this.endAt()) this.next();

    // drifting embers / ash
    if (this.page.embers && Math.random() < 0.5) {
      const x = PX + Math.random() * PW;
      particles.emit(x, PY + PH - 10, (Math.random() - 0.5) * 40, -60 - Math.random() * 80, 2.2, 0.9, 0.3, 0.9, 1.6 + Math.random(), 3, PK.Spark);
    }
  }

  private next() {
    if (this.idx >= PAGES.length - 1) {
      this.done = true;
      return;
    }
    this.idx++;
    this.t = 0;
    this.wantSnapshot = true;
    this.transition = 0.0001;
    this.audio.play('page');
  }

  draw(g: IntroGfx, time: number) {
    const p = this.page;
    drawPaintedPage(g, p.art, p.glows ?? [], time);
    if (this.transition > 0) return;
    const { hud: o, R, font } = g;

    // caption box with typewriter text
    const shown = Math.min(p.caption.length, Math.floor(this.t * CPS));
    const all = font.wrap(p.caption, 17, 420);
    const w = Math.max(...all.map((l) => font.measure(l, 17))) + 30;
    const h = all.length * 23 + 18;
    const cx = PX + 18;
    const cy = p.captionLow ? PY + PH - h - 18 : PY + 18;
    const white = R('white');
    o.rect(white, cx - 3, cy - 3, w + 6, h + 6, [0.03, 0.02, 0.05, 1], true);
    o.rect(white, cx, cy, w, h, [1, 0.87, 0.35, 1], true);
    let left = shown;
    all.forEach((line, i) => {
      if (left <= 0) return;
      const part = line.slice(0, left);
      left -= line.length + 1;
      font.draw(o, part, cx + 15, cy + 21 + i * 23, 17, { screen: true, plain: true, color: [0.08, 0.04, 0.1, 1] });
    });

    // speech bubble
    if (p.bubble && this.t > this.bubbleAt()) {
      const k = Math.min(1, (this.t - this.bubbleAt()) * 6);
      speech(g, p.bubble.text, PX + p.bubble.x, PY + p.bubble.y, k);
    }
    // onomatopoeia
    if (p.pops) {
      p.pops.forEach((pp, i) => {
        const tt = this.t - this.bubbleAt() - i * 0.35;
        if (tt < 0) return;
        const s = tt < 0.15 ? (tt / 0.15) * 1.3 : tt < 0.25 ? 1.3 - ((tt - 0.15) / 0.1) * 0.3 : 1;
        const tw = font.measure(pp.text, 34);
        o.draw(R('burst'), PX + pp.x, PY + pp.y, (tw + 70) * s, 100 * s, { rot: pp.rot, screen: true });
        font.draw(o, pp.text, PX + pp.x, PY + pp.y, 34 * s, { align: 0.5, rot: pp.rot, screen: true, color: [1, 0.18, 0.15, 1] });
      });
    }
    // closing line
    if (p.final && this.t > this.finalAt()) {
      const tt = this.t - this.finalAt();
      const s = tt < 0.2 ? 1.6 - tt * 3 : 1;
      const jitter = tt < 0.6 ? (Math.random() - 0.5) * 6 : 0;
      font.draw(g.o, p.final, VIEW_W / 2 + jitter, PY + PH - 70, 54 * s, { align: 0.5, screen: true, color: [2.4, 0.25, 0.35, 1] });
    }

    // controls hint
    const hint = touchMode.on ? 'Коснись — дальше    II — пропустить' : 'ENTER — дальше    ESC — пропустить';
    font.draw(o, hint, VIEW_W - PX - 6, VIEW_H - 8, 11, { align: 1, screen: true, color: [0.75, 0.7, 0.85, 1] });
    // page dots
    for (let i = 0; i < PAGES.length; i++) {
      const on = i === this.idx;
      o.rect(white, PX + 6 + i * 16, VIEW_H - 14, 10, 6, on ? [1.6, 0.3, 0.9, 1] : [0.35, 0.3, 0.45, 1], true);
    }
  }

  /** Post-FX glitch: a burst when the closing line lands. */
  get glitch() {
    const p = this.page;
    if (!p.final || this.transition > 0) return 0;
    const tt = this.t - this.finalAt();
    return tt > 0 && tt < 0.5 ? 0.9 * (1 - tt / 0.5) : 0;
  }

  /** Should the main loop take a snapshot for the page-turn effect this frame? */
  takeSnapshot() {
    const s = this.wantSnapshot;
    this.wantSnapshot = false;
    return s;
  }
}

/** A painted page: dark comic page, the painting, and its animated lights. */
export function drawPaintedPage(g: IntroGfx, art: string, glows: Glow[], time: number) {
  const white = g.R('white');
  g.page.rect(white, 0, 0, VIEW_W, VIEW_H, [0.06, 0.035, 0.09, 1], true);
  g.page.rect(white, PX - 5, PY - 5, PW + 10, PH + 10, [0.01, 0.005, 0.02, 1], true);
  g.story.draw(g.R(art), VIEW_W / 2, VIEW_H / 2, PW, PH, { screen: true });
  for (const gl of glows) {
    const k = gl.f ? 0.75 + 0.25 * Math.sin(time * gl.f + gl.x) * Math.sin(time * gl.f * 1.7) : 1;
    const rot = (gl.rot ?? 0) + (gl.sweep ? Math.sin(time * 0.7 + gl.x) * gl.sweep : 0);
    const off = gl.sweep ? gl.w / 2 : 0; // beams start at their origin
    const x = PX + gl.x + Math.cos(rot) * off;
    const y = PY + gl.y + Math.sin(rot) * off;
    g.o.draw(g.R('glow'), x, y, gl.w, gl.h, { additive: true, screen: true, rot, color: [gl.color[0] * k, gl.color[1] * k, gl.color[2] * k, 1] });
  }
}

function speech(g: IntroGfx, text: string, x: number, y: number, k: number) {
  const { hud: o, R, font } = g;
  const lines = font.wrap(text, 17, 300);
  const w = (Math.max(...lines.map((l) => font.measure(l, 17))) + 30) * k;
  const h = (lines.length * 23 + 16) * k;
  const white = R('white');
  const bx = Math.min(PX + PW - w - 10, Math.max(PX + 10, x - w / 2));
  const by = y - h - 16;
  o.rect(white, bx - 3, by - 3, w + 6, h + 6, [0.03, 0.02, 0.05, 1], true);
  o.rect(white, bx, by, w, h, [1, 1, 1, 1], true);
  o.draw(R('bubble_tail'), x, by + h + 8, 20, 20, { screen: true });
  if (k < 1) return;
  lines.forEach((l, i) => font.draw(o, l, bx + w / 2, by + 19 + i * 23, 17, { align: 0.5, screen: true, plain: true, color: [0.08, 0.04, 0.1, 1] }));
}

/** Ending page: the Cerberus tower, with chapter text. */
export function drawEnding(g: IntroGfx, time: number, t: number, score: number, lives: number) {
  drawPaintedPage(
    g,
    'st_tower',
    [
      { x: 440, y: 123, w: 110, h: 64, color: [0.9, 0.1, 0.15, 1], f: 1.3 },
      { x: 440, y: 210, w: 150, h: 70, color: [0.7, 0.05, 0.1, 1], f: 4 },
      { x: 300, y: PH, w: 700, h: 70, color: [0.9, 0.25, 0.3, 1], rot: -1.9, sweep: 0.25 },
      { x: 580, y: PH, w: 700, h: 70, color: [0.9, 0.25, 0.3, 1], rot: -1.25, sweep: 0.25 },
    ],
    time,
  );
  const { hud: o, font, R } = g;
  const a = Math.min(1, t * 2);
  const white = R('white');
  o.rect(white, PX + 18, PY + 18, 330, 112, [0.03, 0.02, 0.05, a], true);
  o.rect(white, PX + 21, PY + 21, 324, 106, [1, 0.87, 0.35, a], true);
  font.draw(o, 'ГЛАВА 1 ПРОЙДЕНА', PX + 36, PY + 46, 24, { screen: true, plain: true, color: [0.75, 0.05, 0.3, a] });
  font.draw(o, `Очки: ${score}    Жизней: ${lives}`, PX + 36, PY + 76, 16, { screen: true, plain: true, color: [0.08, 0.04, 0.1, a] });
  font.draw(o, 'Далее: ПОРТ «ПСАРНЯ»', PX + 36, PY + 104, 16, { screen: true, plain: true, color: [0.08, 0.04, 0.1, a] });
  if (t > 1) {
    font.draw(o, 'Продолжение следует...', VIEW_W / 2, PY + PH - 56, 30, { align: 0.5, screen: true, color: [1, 0.9, 0.95, Math.min(1, t - 1)] });
    const again = touchMode.on ? 'Коснись — сыграть ещё' : 'ENTER — сыграть ещё';
    if (t > 2) font.draw(o, again, VIEW_W / 2, PY + PH - 24, 16, { align: 0.5, screen: true, color: [1, 0.6, 0.85, Math.min(1, t - 2)] });
  }
}
