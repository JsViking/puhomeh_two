// Level 1 "Неоновые крыши Мур-Сити": tile map built with a tiny builder API,
// split into comic panels (each panel = one camera region).

export const TILE = 32;
export const ROWS = 17;

export const enum T {
  Empty = 0,
  Solid = 1,
  Plat = 2,
  Spike = 3,
  Vent = 4,
}

export type SpawnKind = 'rat' | 'drone' | 'turret' | 'fish' | 'yarn' | 'mouse' | 'boss' | 'pipe';

export interface Spawn {
  kind: SpawnKind;
  col: number;
  row: number;
}

export interface MovingPlatformDef {
  c0: number;
  c1: number;
  r0: number;
  r1: number;
  speed: number;
}

export interface Decor {
  name: string;
  /** center position in world px */
  x: number;
  y: number;
  additive?: boolean;
  flicker?: boolean;
}

export interface Panel {
  c0: number;
  c1: number; // exclusive
  startCol: number;
  caption: string;
  speech?: string;
  tint: number;
  arena?: boolean;
}

export interface Level {
  cols: number;
  rows: number;
  tiles: Uint8Array;
  variant: Uint8Array;
  spawns: Spawn[];
  decor: Decor[];
  movers: MovingPlatformDef[];
  panels: Panel[];
}

class Builder {
  tiles: Uint8Array;
  spawns: Spawn[] = [];
  decor: Decor[] = [];
  movers: MovingPlatformDef[] = [];
  panels: Panel[] = [];
  constructor(public cols: number) {
    this.tiles = new Uint8Array(cols * ROWS);
  }
  set(c: number, r: number, t: T) {
    if (c < 0 || c >= this.cols || r < 0 || r >= ROWS) return;
    this.tiles[r * this.cols + c] = t;
  }
  /** Solid ground from row `top` to the bottom, columns c0..c1 inclusive. */
  ground(c0: number, c1: number, top = 14) {
    this.block(c0, top, c1, ROWS - 1);
  }
  block(c0: number, r0: number, c1: number, r1: number) {
    for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) this.set(c, r, T.Solid);
  }
  plat(c0: number, c1: number, row: number) {
    for (let c = c0; c <= c1; c++) this.set(c, row, T.Plat);
  }
  spikes(c0: number, c1: number, row: number) {
    for (let c = c0; c <= c1; c++) this.set(c, row, T.Spike);
  }
  vent(c: number, row: number) {
    this.set(c, row, T.Vent);
  }
  spawn(kind: SpawnKind, col: number, row: number) {
    this.spawns.push({ kind, col, row });
  }
  /** decor anchored at the bottom-center of a tile cell, h = sprite height */
  prop(name: string, col: number, row: number, h: number, extra: Partial<Decor> = {}) {
    this.decor.push({ name, x: col * TILE + TILE / 2, y: (row + 1) * TILE - h / 2, ...extra });
  }
  mover(c0: number, c1: number, r0: number, r1: number, speed: number) {
    this.movers.push({ c0, c1, r0, r1, speed });
  }
}

export function buildLevel1(): Level {
  const b = new Builder(190);

  // ---------------- Panel 1: tutorial rooftops ----------------
  b.panels.push({
    c0: 0,
    c1: 40,
    startCol: 3,
    tint: 0,
    caption: 'Мур-Сити. Три дня после пожара в Усатовке. След крысиных фургонов ведёт на эти крыши.',
    speech: 'Семья Хвостини... Начнём с вас.',
  });
  b.ground(0, 15);
  b.ground(19, 39);
  b.block(23, 12, 26, 13);
  b.plat(29, 32, 10);
  b.prop('tank', 5, 13, 90);
  b.prop('antenna', 9, 13, 80);
  b.prop('sign_ramen', 13, 9, 44, { flicker: true });
  b.prop('ac', 34, 13, 36);
  b.prop('sign_arrow', 37, 11, 44);
  b.spawn('yarn', 7, 13);
  b.spawn('rat', 12, 13);
  b.spawn('fish', 25, 11);
  b.spawn('mouse', 30, 9);
  b.spawn('mouse', 31, 9);
  b.spawn('rat', 34, 13);

  // ---------------- Panel 2: over the neon market ----------------
  b.panels.push({ c0: 40, c1: 80, startCol: 42, tint: 0.2, caption: 'Неоновый рынок. Крысы торгуют здесь всем — даже тем, что вынесли из Усатовки.' });
  b.ground(40, 47);
  b.plat(49, 51, 11);
  b.ground(53, 66);
  b.spikes(56, 57, 13);
  b.vent(63, 13);
  b.plat(59, 66, 5);
  b.ground(70, 79);
  b.prop('ac', 42, 13, 36);
  b.prop('sign_fish', 45, 8, 46, { flicker: true });
  b.prop('billboard', 57, 3, 120, { additive: true, flicker: true });
  b.prop('sign_danger', 56.5, 10, 40);
  b.prop('antenna', 74, 13, 80);
  b.spawn('drone', 50, 7);
  b.spawn('mouse', 60, 4);
  b.spawn('mouse', 62, 4);
  b.spawn('fish', 64, 4);
  b.spawn('mouse', 66, 4);
  b.spawn('rat', 60, 13);
  b.spawn('drone', 68, 6);
  b.spawn('turret', 76, 13);
  b.spawn('yarn', 72, 13);

  // ---------------- Panel 3: vent quarter, moving platforms ----------------
  b.panels.push({ c0: 80, c1: 120, startCol: 82, tint: 0.4, caption: 'Вентиляционный квартал. Сыроварня уже близко: тянет плесенью и деньгами.' });
  b.ground(80, 86);
  b.mover(87, 93, 12, 12, 80);
  b.block(96, 11, 99, ROWS - 1);
  b.vent(98, 10);
  b.mover(101, 106, 9, 9, 95);
  b.ground(110, 119);
  b.prop('antenna', 83, 13, 80);
  b.prop('sign_danger', 91, 7, 40, { flicker: true });
  b.prop('sign_meow', 113, 8, 50, { flicker: true });
  b.prop('tank', 117, 13, 90);
  b.spawn('fish', 97, 10);
  b.spawn('mouse', 97, 3);
  b.spawn('mouse', 98, 3);
  b.spawn('mouse', 99, 3);
  b.spawn('drone', 92, 6);
  b.spawn('drone', 105, 5);
  b.spawn('rat', 115, 13);
  b.spawn('yarn', 112, 13);

  // ---------------- Panel 4: rat mafia lair ----------------
  b.panels.push({ c0: 120, c1: 160, startCol: 122, tint: 0.6, caption: 'Задворки Семьи Хвостини. Пахнет сыром и проблемами.' });
  b.ground(120, 159);
  b.block(126, 12, 128, 13);
  b.spikes(131, 134, 13);
  b.plat(130, 135, 10);
  b.block(140, 11, 143, 13);
  b.plat(146, 150, 10);
  b.prop('sign_fish', 123, 8, 46, { flicker: true });
  b.prop('billboard', 133, 2, 120, { additive: true, flicker: true });
  b.prop('ac', 137, 13, 36);
  b.prop('door', 158, 13, 80);
  b.spawn('rat', 125, 13);
  b.spawn('yarn', 127, 11);
  b.spawn('mouse', 131, 9);
  b.spawn('mouse', 133, 9);
  b.spawn('mouse', 135, 9);
  b.spawn('rat', 137, 13);
  b.spawn('fish', 138, 13);
  b.spawn('turret', 142, 10);
  b.spawn('drone', 148, 6);
  b.spawn('yarn', 148, 9);
  b.spawn('rat', 152, 13);
  b.spawn('turret', 156, 13);

  // ---------------- Panel 5: boss arena ----------------
  b.panels.push({ c0: 160, c1: 190, startCol: 163, tint: 1, caption: 'Сыроварня «Сырный король». Здесь заседает сам Дон Шмыг.', arena: true });
  b.ground(160, 189);
  b.block(160, 0, 160, 13);
  b.block(189, 0, 189, 13);
  b.plat(165, 168, 10);
  b.plat(181, 184, 10);
  b.prop('sign_danger', 174.5, 4, 40, { flicker: true });
  // pipes the Don dives into (phase 2)
  for (const [c, r] of [[164, 13], [175, 13], [186, 13], [166.5, 9], [182.5, 9]]) {
    b.prop('pipe', c, r, 46);
    b.spawn('pipe', c, r);
  }
  b.spawn('boss', 178, 13);

  // tile variants for visual noise
  const variant = new Uint8Array(b.cols * ROWS);
  for (let i = 0; i < variant.length; i++) {
    const h = Math.sin(i * 91.17) * 43758.5453;
    const r = h - Math.floor(h);
    variant[i] = r < 0.7 ? 0 : r < 0.8 ? 1 : r < 0.9 ? 2 : 3;
  }

  return { cols: b.cols, rows: ROWS, tiles: b.tiles, variant, spawns: b.spawns, decor: b.decor, movers: b.movers, panels: b.panels };
}

export function tileAt(l: Level, c: number, r: number): T {
  if (c < 0 || c >= l.cols) return T.Solid; // world edges are walls
  if (r < 0 || r >= l.rows) return T.Empty;
  return l.tiles[r * l.cols + c] as T;
}

/** World-space Y of the first ground (solid or platform) at or below row. */
export function groundYAt(l: Level, col: number, fromRow = 0): number {
  for (let r = fromRow; r < l.rows; r++) {
    const t = tileAt(l, col, r);
    if (t === T.Solid || t === T.Plat) return r * TILE;
  }
  return l.rows * TILE;
}
