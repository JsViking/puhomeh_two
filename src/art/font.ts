// Bitmap font baked into the atlas: white glyphs with a black comic outline.
// Tinting the sprite color recolors the fill while the outline stays black.
import type { AtlasBuilder, Region } from '../gpu/atlas';
import type { DrawOpts, SpriteBatch } from '../gpu/spriteBatch';

const CHARS =
  'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя' +
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789' +
  '.,!?:;-—–\'"«»()…/+×%#*=<>[]_→←↑↓★♥· ';

export const FONT_SIZE = 32; // world px of the baked glyphs
const FAMILY = '900 32px "Arial Black", "Helvetica Neue", Arial, sans-serif';
const STROKE = 5;
const CELL_H = 44;

interface Glyph {
  r: Region;
  plain: Region;
  adv: number;
}

export class Font {
  private glyphs = new Map<string, Glyph>();
  readonly lineH = CELL_H;

  constructor(atlas: AtlasBuilder) {
    const m = atlas.ctx;
    m.save();
    m.font = FAMILY;
    for (const ch of CHARS) {
      const adv = Math.ceil(m.measureText(ch).width);
      const w = adv + STROKE * 2;
      const r = atlas.add(`glyph_${ch}`, w, CELL_H, (ctx) => {
        if (ch === ' ') return;
        ctx.font = FAMILY;
        ctx.textBaseline = 'alphabetic';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#0a0610';
        ctx.lineWidth = STROKE;
        ctx.strokeText(ch, STROKE, 34);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(ch, STROKE, 34);
      });
      // plain variant (no outline) for dark text on light comic boxes
      const plain = atlas.add(`glyphp_${ch}`, w, CELL_H, (ctx) => {
        if (ch === ' ') return;
        ctx.font = FAMILY;
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(ch, STROKE, 34);
      });
      this.glyphs.set(ch, { r, plain, adv: adv - 1 });
    }
    m.restore();
  }

  private glyph(ch: string): Glyph {
    return this.glyphs.get(ch) ?? this.glyphs.get(ch.toUpperCase()) ?? this.glyphs.get('?')!;
  }

  measure(text: string, size: number): number {
    const s = size / FONT_SIZE;
    let w = 0;
    for (const ch of text) w += this.glyph(ch).adv * s;
    return w;
  }

  /**
   * Draw text. (x, y) is the anchor of the line's vertical center.
   * align: 0 = left, 0.5 = center, 1 = right. rot rotates the whole line around the anchor.
   */
  draw(batch: SpriteBatch, text: string, x: number, y: number, size: number, opts: DrawOpts & { align?: number; wave?: number; time?: number; plain?: boolean } = {}) {
    const s = size / FONT_SIZE;
    const total = this.measure(text, size);
    const align = opts.align ?? 0;
    const rot = opts.rot ?? 0;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    let pen = -total * align;
    let idx = 0;
    for (const ch of text) {
      const g = this.glyph(ch);
      const gw = g.r.w * s;
      const gh = g.r.h * s;
      // glyph cell starts STROKE px before the pen position
      const lx = pen - STROKE * s + gw / 2;
      let ly = 0;
      if (opts.wave) ly = Math.sin((opts.time ?? 0) * 6 + idx * 0.6) * opts.wave;
      const wx = x + lx * cos - ly * sin;
      const wy = y + lx * sin + ly * cos;
      if (ch !== ' ') batch.draw(opts.plain ? g.plain : g.r, wx, wy, gw, gh, { ...opts, rot });
      pen += g.adv * s;
      idx++;
    }
  }

  /** Word-wrap into lines of at most maxW pixels at the given size. */
  wrap(text: string, size: number, maxW: number): string[] {
    const out: string[] = [];
    for (const para of text.split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const test = line ? `${line} ${word}` : word;
        if (this.measure(test, size) > maxW && line) {
          out.push(line);
          line = word;
        } else line = test;
      }
      out.push(line);
    }
    return out;
  }
}
