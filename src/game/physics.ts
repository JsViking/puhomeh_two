import { type Level, T, TILE, tileAt } from './level';

export interface Body {
  x: number; // top-left
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  onGround: boolean;
  hitWall: number; // -1 / 0 / 1
}

export function makeBody(x: number, y: number, w: number, h: number): Body {
  return { x, y, w, h, vx: 0, vy: 0, onGround: false, hitWall: 0 };
}

const EPS = 0.001;

function isSolid(t: T) {
  return t === T.Solid;
}

/** Move a body through the tile map, resolving collisions axis by axis. */
export function moveBody(l: Level, b: Body, dt: number, dropThrough = false) {
  b.hitWall = 0;
  // ---- X ----
  b.x += b.vx * dt;
  {
    const r0 = Math.floor(b.y / TILE);
    const r1 = Math.floor((b.y + b.h - EPS) / TILE);
    if (b.vx > 0) {
      const c = Math.floor((b.x + b.w - EPS) / TILE);
      for (let r = r0; r <= r1; r++)
        if (isSolid(tileAt(l, c, r))) {
          b.x = c * TILE - b.w;
          b.vx = 0;
          b.hitWall = 1;
          break;
        }
    } else if (b.vx < 0) {
      const c = Math.floor(b.x / TILE);
      for (let r = r0; r <= r1; r++)
        if (isSolid(tileAt(l, c, r))) {
          b.x = (c + 1) * TILE;
          b.vx = 0;
          b.hitWall = -1;
          break;
        }
    }
  }
  // ---- Y ----
  const prevBottom = b.y + b.h;
  b.y += b.vy * dt;
  b.onGround = false;
  const c0 = Math.floor(b.x / TILE);
  const c1 = Math.floor((b.x + b.w - EPS) / TILE);
  if (b.vy > 0) {
    const r = Math.floor((b.y + b.h - EPS) / TILE);
    for (let c = c0; c <= c1; c++) {
      const t = tileAt(l, c, r);
      const top = r * TILE;
      if (isSolid(t) || (t === T.Plat && !dropThrough && prevBottom <= top + 2)) {
        b.y = top - b.h;
        b.vy = 0;
        b.onGround = true;
        break;
      }
    }
  } else if (b.vy < 0) {
    const r = Math.floor(b.y / TILE);
    for (let c = c0; c <= c1; c++)
      if (isSolid(tileAt(l, c, r))) {
        b.y = (r + 1) * TILE;
        b.vy = 0;
        break;
      }
  }
}

/** Is there ground under the point (x, y+2)? */
export function groundBelow(l: Level, x: number, y: number): boolean {
  const t = tileAt(l, Math.floor(x / TILE), Math.floor((y + 2) / TILE));
  return t === T.Solid || t === T.Plat;
}

export function wallAt(l: Level, x: number, y: number): boolean {
  return tileAt(l, Math.floor(x / TILE), Math.floor(y / TILE)) === T.Solid;
}

export function overlap(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}
