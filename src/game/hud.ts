import type { Font } from '../art/font';
import type { Region } from '../gpu/atlas';
import { VIEW_H, VIEW_W } from '../gpu/device';
import type { SpriteBatch } from '../gpu/spriteBatch';
import { touchMode } from './input';
import { FOCUS_MAX, GUARD_MAX, SLASH_COST } from './player';
import type { World } from './world';

type R = (name: string) => Region;
const INK: [number, number, number, number] = [0.03, 0.02, 0.05, 1];

function box(h: SpriteBatch, R: R, x: number, y: number, w: number, hh: number, fill: [number, number, number, number]) {
  const white = R('white');
  h.rect(white, x - 3, y - 3, w + 6, hh + 6, INK);
  h.rect(white, x, y, w, hh, fill);
}

export function drawHud(h: SpriteBatch, R: R, font: Font, w: World, showFps: boolean, fps: number, adapter: string) {
  const p = w.player;
  const panel: [number, number, number, number] = [0.1, 0.05, 0.16, 0.92];

  // bottom-left: lives, health, ammo
  const bx = 16;
  // on touch screens the thumbs cover the bottom corners → move the panel up
  const by = touchMode.on ? 14 : VIEW_H - 70;
  box(h, R, bx, by, 300, 54, panel);
  h.draw(R('cat_idle_0'), bx + 26, by + 16, 64, 50);
  font.draw(h, `×${Math.max(0, p.lives)}`, bx + 8, by + 42, 15, { color: [1, 1, 1, 1] });
  for (let i = 0; i < p.maxHealth; i++) {
    const full = i < p.health;
    const pulse = full && p.health <= 2 ? 1 + Math.sin(w.time * 10) * 0.12 : 1;
    h.draw(R(full ? 'paw' : 'paw_empty'), bx + 104 + i * 26, by + 18, 24 * pulse, 24 * pulse);
  }
  // guard (stance) and focus bars
  const white = R('white');
  const barX = bx + 94;
  const barW = 156;
  const gk = Math.max(0, p.guard / GUARD_MAX);
  h.rect(white, barX, by + 34, barW, 6, [0.02, 0.02, 0.05, 1]);
  const gCol: [number, number, number, number] = p.brokenT > 0 ? [1, 0.2, 0.2, 1] : p.blocking ? [0.6, 0.95, 1.4, 1] : [0.35, 0.7, 1, 1];
  h.rect(white, barX + 1, by + 35, (barW - 2) * gk, 4, gCol);
  const fk = Math.max(0, p.focus / FOCUS_MAX);
  const ready = p.focus >= SLASH_COST;
  const fp = ready ? 0.85 + 0.15 * Math.sin(w.time * 8) : 1;
  h.rect(white, barX, by + 43, barW, 7, [0.02, 0.02, 0.05, 1]);
  h.rect(white, barX + 1, by + 44, (barW - 2) * fk, 5, ready ? [1.3 * fp, 0.3 * fp, 0.9 * fp, 1] : [0.7, 0.2, 0.5, 1]);
  h.rect(white, barX + barW * (SLASH_COST / FOCUS_MAX), by + 42, 2, 9, [1, 1, 1, 0.8]);
  font.draw(h, 'СТОЙКА', barX - 4, by + 37, 9, { align: 1, color: [0.6, 0.85, 1, 1] });
  font.draw(h, 'ФОКУС', barX - 4, by + 47, 9, { align: 1, color: [1, 0.5, 0.85, 1] });
  h.draw(R('yarn'), bx + 276, by + 15, 18, 18);
  font.draw(h, `${p.ammo}`, bx + 276, by + 38, 14, { align: 0.5, color: [1, 0.55, 0.85, 1] });

  // top-right: score
  const score = `ОЧКИ ${String(p.score).padStart(7, '0')}`;
  const sw = font.measure(score, 18) + 24;
  // touch: the pause/sound buttons live in the top-right corner → score goes top-center
  const sx = touchMode.on ? (VIEW_W - sw) / 2 : VIEW_W - sw - 16;
  box(h, R, sx, 16, sw, 30, panel);
  font.draw(h, score, sx + sw / 2, 31, 18, { align: 0.5, color: [1, 0.9, 0.3, 1] });

  if (showFps) {
    font.draw(h, `${fps.toFixed(0)} FPS · ${w.enemies.length} врагов`, VIEW_W - 16, 62, 12, { align: 1, color: [0.6, 1, 0.7, 1] });
    if (adapter) font.draw(h, adapter.slice(0, 48), VIEW_W - 16, 78, 10, { align: 1, color: [0.7, 0.7, 0.9, 1] });
  }

  // boss bar
  const boss = w.boss;
  if (boss && w.bossActive && !boss.dead) {
    const bw = 420;
    // keep clear of the bottom-left player panel on keyboard layouts
    const x = touchMode.on ? (VIEW_W - bw) / 2 : Math.max((VIEW_W - bw) / 2, 340);
    const y = VIEW_H - 46;
    box(h, R, x, y, bw, 22, panel);
    const k = Math.max(0, boss.hp / boss.maxHp);
    h.rect(R('white'), x + 3, y + 3, (bw - 6) * k, 16, boss.phase2 ? [1.3, 0.15, 0.25, 1] : [1.1, 0.4, 0.15, 1]);
    font.draw(h, boss.name, x + bw / 2, y - 12, 16, { align: 0.5, color: [1, 0.35, 0.4, 1] });
  }
}
