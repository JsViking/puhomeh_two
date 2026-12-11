import type { Region } from '../gpu/atlas';
import { VIEW_H, VIEW_W } from '../gpu/device';
import { type Particles, PK } from '../gpu/particles';
import type { SpriteBatch } from '../gpu/spriteBatch';
import type { Font } from '../art/font';
import type { Audio } from './audio';
import { type Boss, Drone, Enemy, Rat, Turret } from './enemies';
import { type Action, type Controls, type Input, key, settings, touchMode } from './input';
import { RatBoss } from './ratBoss';
import { buildLevel1, groundYAt, type Level, type MovingPlatformDef, type Panel, T, TILE, tileAt } from './level';
import { overlap } from './physics';
import { Player } from './player';

export type RGBA = [number, number, number, number];

export interface Gfx {
  b: SpriteBatch; // world layer
  o: SpriteBatch; // overlay layer (on top of particles)
  R: (name: string) => Region;
  font: Font;
}

export class Mover {
  x: number;
  y: number;
  w = 96;
  h = 12;
  dx = 0;
  private phase = 0;
  private x0: number;
  private x1: number;
  private y0: number;
  private y1: number;
  private rate: number;
  constructor(d: MovingPlatformDef) {
    this.x0 = d.c0 * TILE;
    this.x1 = d.c1 * TILE;
    this.y0 = d.r0 * TILE;
    this.y1 = d.r1 * TILE;
    this.x = this.x0;
    this.y = this.y0;
    const dist = Math.max(1, Math.hypot(this.x1 - this.x0, this.y1 - this.y0));
    this.rate = (d.speed / dist) * Math.PI * 0.5;
  }
  update(dt: number) {
    this.phase += this.rate * dt;
    const k = 0.5 - 0.5 * Math.cos(this.phase);
    const nx = this.x0 + (this.x1 - this.x0) * k;
    this.dx = nx - this.x;
    this.x = nx;
    this.y = this.y0 + (this.y1 - this.y0) * k;
  }
}

export type ProjKind = 'yarn' | 'plasma' | 'missile' | 'shock' | 'cheese';

export interface Projectile {
  kind: ProjKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hostile: boolean;
  dmg: number;
  life: number;
  rot: number;
  dead: boolean;
  owner?: Enemy;
  unblockable?: boolean;
}

export interface HitOpts {
  source?: Enemy; // melee attacker (gets staggered on parry)
  proj?: Projectile; // projectile (gets reflected on parry)
  unblockable?: boolean; // red-telegraphed attacks: only dodging helps
  contact?: boolean; // body contact: blockable, never parryable
  hazard?: boolean;
  guardDmg?: number;
}

export type DefenceResult = 'hit' | 'block' | 'parry' | 'none';

export type PickupKind = 'fish' | 'yarn' | 'mouse';

interface Pickup {
  kind: PickupKind;
  x: number;
  y: number;
  t: number;
  vy: number;
  dynamic: boolean;
  taken: boolean;
}

export interface EffectDef {
  name: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  rot?: number;
  flip?: boolean;
  life: number;
  color?: RGBA;
  additive?: boolean;
  grow?: number;
}

interface Effect extends EffectDef {
  t: number;
}

interface Popup {
  text: string;
  x: number;
  y: number;
  t: number;
  scale: number;
  rot: number;
}

interface FloatText {
  text: string;
  x: number;
  y: number;
  t: number;
  color: [number, number, number];
}

interface Bubble {
  text: string;
  at: () => { x: number; y: number };
  t: number;
  life: number;
}

/** Scripted "gamepad" for cutscenes: the cat walks where the script says. */
class ScriptControls implements Controls {
  held = new Set<Action>();
  down(a: Action) {
    return this.held.has(a);
  }
  pressed(_a: Action) {
    return false;
  }
  consume(_a: Action) {}
}

interface ScriptLine {
  who: 'don' | 'cat' | 'caption';
  text: string;
  dur: number;
  /** runs when the line starts */
  act?: (w: World) => void;
}

const HINT_LIFE = 5;
const HIT_WORDS = ['ВЖИХ!', 'ДЗАНЬ!', 'ХРЯСЬ!', 'ШИНГ!', 'ВЖУХ!', 'КРАК!', 'РУБ!'];
const BIG_WORDS = ['МЯУ-ХРЯСЬ!', 'КАТАНА!', 'РУБИЛОВО!', 'КЬЯ-А!'];

export class World {
  level: Level;
  player: Player;
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  pickups: Pickup[] = [];
  movers: Mover[] = [];
  effects: Effect[] = [];
  popups: Popup[] = [];
  texts: FloatText[] = [];
  bubbles: Bubble[] = [];
  boss: RatBoss | Boss | null = null;
  bossActive = false;
  /** pipes in the boss arena: x = center, y = ground under the pipe */
  pipes: { x: number; y: number }[] = [];
  arenaFloor = 14 * TILE;
  /** cutscene: player input is replaced by the script */
  cinematic = false;
  private script = new ScriptControls();
  private scriptLines: ScriptLine[] = [];
  private scriptIdx = -1;
  private scriptT = 0;
  /** caption box text override (cutscenes) */
  storyCaption = '';

  panelIdx = 0;
  cam = { x: 0, y: 0 };
  private shakeAmt = 0;
  shakeX = 0;
  shakeY = 0;
  hitstop = 0;
  time = 0;
  glitch = 0;
  damage = 0;
  transition = 0; // 0 = none, (0,1) running
  wantSnapshot = false;
  captionT = 0;
  gameOver = false;
  timeScale = 1;
  private slowT = 0;
  private hintsShown = new Set<string>();
  private hintQueue: string[] = [];
  private hintText = '';
  private hintT = 0;
  private hintLife = HINT_LIFE;
  victory = false;
  victoryT = -1;
  gfx!: Gfx;

  constructor(
    public input: Input,
    public audio: Audio,
    public particles: Particles,
  ) {
    this.level = buildLevel1();
    const p0 = this.level.panels[0];
    this.player = new Player(p0.startCol * TILE, groundYAt(this.level, p0.startCol) - 40);
    for (const m of this.level.movers) this.movers.push(new Mover(m));
    for (const s of this.level.spawns) {
      const cx = s.col * TILE + TILE / 2;
      const feet = (s.row + 1) * TILE;
      switch (s.kind) {
        case 'rat':
          this.enemies.push(new Rat(cx, feet));
          break;
        case 'drone':
          this.enemies.push(new Drone(cx, s.row * TILE + TILE / 2));
          break;
        case 'turret':
          this.enemies.push(new Turret(cx, feet));
          break;
        case 'boss':
          this.boss = new RatBoss(cx, feet);
          this.enemies.push(this.boss);
          this.arenaFloor = feet;
          break;
        case 'pipe':
          this.pipes.push({ x: cx, y: feet });
          break;
        default:
          this.pickups.push({ kind: s.kind, x: cx, y: s.row * TILE + TILE / 2, t: Math.random() * 6, vy: 0, dynamic: false, taken: false });
      }
    }
    this.snapCamera();
    this.startPanelStory();
  }

  /** What drives the cat: the player, or the cutscene script. */
  get controls(): Controls {
    return this.cinematic ? this.script : this.input;
  }

  get panel(): Panel {
    return this.level.panels[this.panelIdx];
  }

  // ------------------------------------------------------------------ API used by entities

  shake(a: number) {
    this.shakeAmt = Math.max(this.shakeAmt, a);
  }

  addEffect(e: EffectDef) {
    this.effects.push({ ...e, t: 0 });
  }

  popup(text: string, x: number, y: number, scale = 1) {
    this.popups.push({ text, x, y, t: 0, scale, rot: (Math.random() - 0.5) * 0.4 });
  }

  floatText(text: string, x: number, y: number, color: [number, number, number]) {
    this.texts.push({ text, x, y, t: 0, color });
  }

  say(text: string, at: () => { x: number; y: number }, life = 2.5) {
    this.bubbles = this.bubbles.filter((b) => b.at !== at);
    this.bubbles.push({ text, at, t: 0, life });
  }

  spawnProjectile(p: Omit<Projectile, 'rot' | 'dead'>) {
    this.projectiles.push({ ...p, rot: 0, dead: false });
  }

  spawnPickup(kind: PickupKind, x: number, y: number) {
    this.pickups.push({ kind, x, y, t: 0, vy: -320, dynamic: true, taken: false });
  }

  impact(x: number, y: number, size: 'small' | 'big', dir: number) {
    const big = size === 'big';
    this.hitstop = big ? 0.09 : 0.05;
    this.shake(big ? 9 : 4);
    this.audio.play(big ? 'kick' : 'hit');
    this.particles.burst(x, y, big ? 40 : 22, big ? 620 : 420, [2.0, 1.5, 0.6], { size: 2.6, dir: dir > 0 ? 0 : Math.PI, spread: 2.2, life: 0.45 });
    this.particles.burst(x, y, 6, 80, [1.4, 0.5, 1.6], { kind: PK.Glow, size: 14, life: 0.3 });
    this.addEffect({ name: 'glow', x, y, w: big ? 90 : 60, h: big ? 90 : 60, life: 0.12, color: [2.5, 2.2, 1.6, 1], additive: true });
    if (big || Math.random() < 0.55) {
      const words = big ? BIG_WORDS : HIT_WORDS;
      this.popup(words[Math.floor(Math.random() * words.length)], x + dir * 20, y - 40, big ? 1.1 : 0.8);
    }
  }

  explode(x: number, y: number, scale: number) {
    this.audio.play('boom');
    this.shake(6 * scale);
    this.particles.burst(x, y, Math.floor(50 * scale), 520 * Math.sqrt(scale), [2.2, 1.2, 0.4], { size: 3, life: 0.7 });
    this.particles.burst(x, y, Math.floor(16 * scale), 160 * scale, [1.6, 0.5, 1.2], { kind: PK.Glow, size: 16 * scale, life: 0.8 });
    this.particles.burst(x, y, Math.floor(14 * scale), 420, [0.6, 0.6, 0.75], { kind: PK.Debris, size: 4, life: 1.4, dir: -Math.PI / 2, spread: 2.4, alpha: 1 });
    this.addEffect({ name: 'ring', x, y, w: 40 * scale, h: 40 * scale, life: 0.35, color: [2, 1.2, 0.6, 1], additive: true, grow: 4 });
    this.addEffect({ name: 'glow', x, y, w: 140 * scale, h: 140 * scale, life: 0.25, color: [2.5, 1.4, 0.6, 1], additive: true });
  }

  /** Resolve an incoming attack against the cat: parry, block or take damage. */
  hurtPlayer(dmg: number, fromX: number, o: HitOpts = {}): DefenceResult {
    const p = this.player;
    if (p.untouchable || this.transition > 0 || this.victory || this.cinematic) return 'none';
    const frontal = Math.abs(fromX - p.cx) < 6 || Math.sign(fromX - p.cx) === p.facing;
    if (p.blocking && frontal && !o.hazard) {
      if (o.unblockable) {
        p.guardBreak(this); // and the hit goes through
      } else if (p.parryWindow > 0 && !o.contact) {
        this.parry(o, fromX);
        return 'parry';
      } else {
        this.block(o, dmg);
        return 'block';
      }
    }
    p.health -= dmg;
    p.invuln = 1.3;
    p.hurtT = 0.35;
    p.atk = 0;
    const dir = p.cx >= fromX ? 1 : -1;
    p.body.vx = dir * 300;
    p.body.vy = -380;
    p.platform = null;
    this.glitch = 0.9;
    this.damage = 1;
    this.shake(9);
    this.hitstop = 0.06;
    this.audio.play('hurt');
    this.particles.burst(p.cx, p.cy, 30, 400, [2.0, 0.3, 0.5], { size: 3 });
    this.popup('АЙ!', p.cx, p.body.y - 20, 0.75);
    if (p.health <= 0) this.killPlayer();
    return 'hit';
  }

  private bladePoint() {
    const p = this.player;
    return { x: p.cx + p.facing * 24, y: p.cy - 10 };
  }

  private block(o: HitOpts, dmg: number) {
    const p = this.player;
    p.guard -= o.guardDmg ?? 28 * dmg;
    p.guardDelay = 0.8;
    p.armor = 0.25;
    if (p.guard <= 0) {
      p.guardBreak(this);
      return;
    }
    const bp = this.bladePoint();
    p.body.vx = -p.facing * 200;
    p.addFocus(this, 4);
    this.audio.play('block');
    this.shake(3);
    this.hitstop = 0.04;
    this.particles.burst(bp.x, bp.y, 16, 300, [2.0, 1.8, 1.2], { size: 2, life: 0.3, dir: p.facing > 0 ? Math.PI : 0, spread: 2 });
    if (Math.random() < 0.5) this.popup('ТЫНЬ!', bp.x, bp.y - 30, 0.6);
    if (o.proj) {
      o.proj.dead = true;
      if (o.proj.kind === 'missile') this.explode(o.proj.x, o.proj.y, 0.5);
    }
    this.hint('block', `Блок держит, но тратит стойку (голубая шкала). Нажми ${key('block')} ТОЧНО в момент удара — ПАРИРОВАНИЕ!`);
  }

  private parry(o: HitOpts, _fromX: number) {
    const p = this.player;
    const bp = this.bladePoint();
    p.parryPoseT = 0.28;
    p.armor = 0.35;
    p.guard = Math.min(100, p.guard + 30);
    p.parryWindow = 0;
    p.addFocus(this, 35);
    p.score += 150;
    this.audio.play('parry');
    this.hitstop = 0.1;
    this.slowmo(0.3, 0.4);
    this.shake(6);
    this.glitch = Math.max(this.glitch, 0.25);
    this.particles.burst(bp.x, bp.y, 40, 520, [2.4, 2.2, 1.6], { size: 2.4, life: 0.4 });
    this.addEffect({ name: 'glint', x: bp.x, y: bp.y, w: 70, h: 70, life: 0.3, color: [2.5, 2.5, 2.8, 1], additive: true, grow: 1.5, rot: 0.4 });
    this.addEffect({ name: 'ring', x: bp.x, y: bp.y, w: 30, h: 30, life: 0.3, color: [1.5, 1.8, 2.5, 1], additive: true, grow: 4 });
    this.popup('ПАРИРОВАНО!', bp.x, bp.y - 40, 1.0);
    if (o.source && !o.source.dead) o.source.stagger(this, o.source === this.boss ? 1.8 : 1.5);
    if (o.proj) {
      // reflect it back at whoever fired it
      const pr = o.proj;
      pr.hostile = false;
      pr.dmg = 3;
      pr.life = 3;
      const owner = pr.owner && !pr.owner.dead ? pr.owner : null;
      const tx = owner ? owner.cx : pr.x - pr.vx;
      const ty = owner ? owner.cy : pr.y - pr.vy;
      const d = Math.hypot(tx - pr.x, ty - pr.y) || 1;
      const sp = Math.max(420, Math.hypot(pr.vx, pr.vy) * 1.6);
      pr.vx = ((tx - pr.x) / d) * sp;
      pr.vy = ((ty - pr.y) / d) * sp;
      this.floatText('Отражено!', bp.x, bp.y - 16, [0.5, 1, 1]);
    }
  }

  /** The cat's blade bounced off an enemy's guard. */
  deflect(x: number, y: number) {
    this.audio.play('block');
    this.hitstop = 0.05;
    this.shake(3);
    this.particles.burst(x, y, 18, 320, [1.6, 1.8, 2.2], { size: 2, life: 0.3 });
    this.popup('ТЫНЬ!', x, y - 30, 0.6);
  }

  /** Finisher on a staggered enemy. */
  execute(e: Enemy) {
    const p = this.player;
    this.audio.play('execute');
    this.hitstop = 0.14;
    this.slowmo(0.25, 0.6);
    this.shake(14);
    this.glitch = Math.max(this.glitch, 0.35);
    p.addFocus(this, 25);
    for (const r of [0.8, -0.8]) {
      this.addEffect({ name: 'slash', x: e.cx, y: e.cy, w: 150, h: 150, rot: r, life: 0.35, color: [2.6, 0.3, 0.5, 1], additive: true });
    }
    this.addEffect({ name: 'glow', x: e.cx, y: e.cy, w: 220, h: 220, life: 0.3, color: [2.4, 0.6, 0.8, 1], additive: true });
    this.particles.burst(e.cx, e.cy, 70, 700, [2.4, 0.4, 0.6], { size: 3, life: 0.6 });
    this.popup('КАЗНЬ!', e.cx, e.body.y - 40, 1.5);
  }

  /** Telegraph an enemy attack: white = parryable, red = unblockable. */
  tell(x: number, y: number, red: boolean) {
    this.audio.play(red ? 'danger' : 'tell');
    this.addEffect({ name: 'glint', x, y, w: 46, h: 46, life: 0.35, color: red ? [2.8, 0.25, 0.3, 1] : [2.6, 2.6, 2.6, 1], additive: true, grow: 0.8, rot: 0.3 });
    this.addEffect({ name: 'glow', x, y, w: 60, h: 60, life: 0.3, color: red ? [1.6, 0.1, 0.2, 1] : [1.2, 1.2, 1.4, 1], additive: true });
    if (!red) this.hint('parry', `Белая вспышка — враг бьёт! Нажми ${key('block')} в этот момент — ПАРИРОВАНИЕ`);
  }

  slowmo(scale: number, dur: number) {
    this.timeScale = scale;
    this.slowT = dur;
  }

  /** Tutorial hint: only in the first location, once each, and only while hints are on. */
  hint(key: string, text: string) {
    if (!settings.hints || this.panelIdx > 0 || this.hintsShown.has(key)) return;
    this.hintsShown.add(key);
    this.hintQueue.push(text);
  }

  killPlayer() {
    const p = this.player;
    if (p.dead) return;
    p.health = 0;
    p.dead = true;
    p.deadT = 0;
    p.body.vy = -520;
    p.body.vx = -p.facing * 80;
    p.lives--;
    this.glitch = 1;
    this.damage = 1;
    this.shake(12);
    this.audio.play('meow');
  }

  onBossDefeated() {
    this.bossActive = false;
    this.cinematic = true;
    this.projectiles = [];
    for (const e of this.enemies) if (e !== this.boss && !e.dead) e.die(this);
    this.audio.music('title');
    this.slowmo(0.35, 0.8);
    this.popup('ПОЩАДЫ!', this.boss!.cx, this.boss!.body.y - 30, 1.2);
    const boss = this.boss as RatBoss;
    // the interrogation
    this.scriptLines = [
      { who: 'don', text: 'Ладно, ладно! Не руби! Это был просто заказ!', dur: 2.8 },
      { who: 'cat', text: 'Чей заказ? Где жители Усатовки?', dur: 2.4 },
      { who: 'don', text: 'Нам платили псы... «Церберус»! Сам Бульдор!', dur: 3 },
      { who: 'don', text: 'Котов везли в порт, на Псарню. А оттуда — в Конуру.', dur: 3.2 },
      { who: 'cat', text: 'И Пельмешку?', dur: 1.8 },
      { who: 'don', text: 'Всех! Клянусь хвостом! И ещё, кот...', dur: 2.6 },
      { who: 'don', text: 'Бульдор знал, что ты придёшь. Велел передать: «С возвращением, мой лучший щенок».', dur: 4.2 },
      { who: 'cat', text: '...', dur: 1.6, act: () => boss.flee(this) },
      { who: 'caption', text: 'Порт «Псарня». Конура. Бульдор. Пухомех знал эти имена слишком хорошо.', dur: 3.6 },
      { who: 'cat', text: 'Беги, Шмыг. Я иду за твоим хозяином.', dur: 3 },
    ];
    this.scriptIdx = -1;
    this.scriptT = 0;
  }

  private updateScript(dt: number) {
    const p = this.player;
    const boss = this.boss;
    this.script.held.clear();
    if (this.scriptIdx < 0) {
      // walk up to the Don and face him
      this.scriptT += dt;
      if (boss && !boss.dead && p.body.onGround) {
        const dx = boss.cx - p.cx;
        if (Math.abs(dx) > 78 && this.scriptT < 3) this.script.held.add(dx > 0 ? 'right' : 'left');
        else {
          if (Math.sign(dx) !== p.facing) p.facing = Math.sign(dx) || 1;
          if (this.scriptT > 1.4) this.nextLine();
        }
      }
      return;
    }
    if (this.scriptIdx >= this.scriptLines.length) return;
    this.scriptT += dt;
    const line = this.scriptLines[this.scriptIdx];
    // any action button skips to the next line
    const skip = this.scriptT > 0.4 && (this.input.pressed('attack') || this.input.pressed('jump') || this.input.pressed('start'));
    if (this.scriptT > line.dur || skip) this.nextLine();
  }

  private nextLine() {
    this.scriptIdx++;
    this.scriptT = 0;
    this.storyCaption = '';
    if (this.scriptIdx >= this.scriptLines.length) {
      this.victoryT = 0;
      return;
    }
    const line = this.scriptLines[this.scriptIdx];
    line.act?.(this);
    const boss = this.boss;
    if (line.who === 'caption') {
      this.storyCaption = line.text;
      this.captionT = 0;
    } else if (line.who === 'don' && boss) this.say(line.text, () => ({ x: boss.cx + 10, y: boss.body.y - 6 }), line.dur);
    else this.say(line.text, () => ({ x: this.player.cx, y: this.player.body.y - 10 }), line.dur);
  }

  // ------------------------------------------------------------------ panels

  private startPanelStory() {
    this.captionT = 0;
    const p = this.panel;
    if (p.speech) {
      const sp = p.speech;
      setTimeout(() => this.say(sp, () => ({ x: this.player.cx, y: this.player.body.y - 10 }), 3), 900);
    }
  }

  private panelStartPos() {
    const c = this.panel.startCol;
    return { x: c * TILE + 5, y: groundYAt(this.level, c) - 40 };
  }

  private snapCamera() {
    this.cam.x = this.clampCam(this.player.cx - VIEW_W * 0.4);
    this.cam.y = 0;
  }

  private clampCam(x: number) {
    const p = this.panel;
    return Math.max(p.c0 * TILE, Math.min(p.c1 * TILE - VIEW_W, x));
  }

  /** H / "?" button: turn the tutorial hints on or off, with a short notice. */
  toggleHints() {
    settings.setHints(!settings.hints);
    this.hintQueue.length = 0;
    this.hintText = settings.hints ? `Подсказки включены (${touchMode.on ? '?' : 'H'})` : `Подсказки выключены (${touchMode.on ? '?' : 'H'})`;
    this.hintT = 0;
    this.hintLife = 1.8;
  }

  private nextPanel() {
    this.wantSnapshot = true; // main loop copies the last rendered frame before drawing the new one
    this.transition = 0.0001;
    this.panelIdx++;
    // tutorial is over after the first location
    this.hintQueue.length = 0;
    this.hintText = '';
    const s = this.panelStartPos();
    this.player.body.x = s.x;
    this.player.body.y = s.y;
    this.player.body.vx = 0;
    this.player.body.vy = 0;
    this.player.platform = null;
    this.player.atk = 0;
    this.player.dashT = 0;
    this.projectiles = [];
    this.bubbles = [];
    this.snapCamera();
    this.audio.play('page');
    this.startPanelStory();
  }

  private respawnPlayer() {
    if (this.player.lives <= 0) {
      this.gameOver = true;
      return;
    }
    const s = this.panelStartPos();
    this.player.respawn(s.x, s.y);
    this.timeScale = 1;
    this.slowT = 0;
    this.projectiles = [];
    if (this.panel.arena && this.boss) {
      // reset the boss fight (and send his boys home)
      for (const e of this.enemies) if (e.summoned) e.remove = true;
      this.enemies = this.enemies.filter((e) => !e.remove);
      const idx = this.enemies.indexOf(this.boss);
      const nb = new RatBoss(this.boss.spawnX, this.arenaFloor);
      if (idx >= 0) this.enemies[idx] = nb;
      else this.enemies.push(nb);
      this.boss = nb;
      this.bossActive = false;
      this.bubbles = [];
      nb.begin();
      this.audio.music('level');
    }
    this.snapCamera();
  }

  // ------------------------------------------------------------------ update

  update(realDt: number) {
    // slow motion (parries, executions)
    if (this.slowT > 0) {
      this.slowT -= realDt;
      if (this.slowT <= 0) this.timeScale = 1;
    }
    // tutorial hints
    this.hintT += realDt;
    const captionUp = !this.storyCaption && this.captionT < 6;
    if (this.hintT > this.hintLife || !this.hintText) {
      // wait for the panel caption to go: they share the top of the screen
      const next = captionUp ? undefined : this.hintQueue.shift();
      if (next) {
        this.hintText = next;
        this.hintT = 0;
        this.hintLife = HINT_LIFE;
      } else if (this.hintT > this.hintLife) this.hintText = '';
    }
    const dt = realDt * this.timeScale;
    this.time += dt;
    this.glitch = Math.max(0, this.glitch - dt * 1.6);
    this.damage = Math.max(0, this.damage - dt * 2.2);

    // shake
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 40);
    this.shakeX = (Math.random() - 0.5) * this.shakeAmt;
    this.shakeY = (Math.random() - 0.5) * this.shakeAmt;

    if (this.transition > 0) {
      this.transition += dt / 0.9;
      if (this.transition >= 1) {
        this.transition = 0;
        if (this.panel.arena && this.boss && this.boss.state === 'wait') this.boss.begin();
      }
      return;
    }

    this.captionT += dt;
    if (this.cinematic) this.updateScript(dt);
    if (this.panelIdx === 0 && this.captionT > 5) this.hint('basics', `${key('attack')} — удар катаной (комбо ×3) · ${key('block')} — блок · ${key('dash')} — рывок · ${key('throw')} — клубок`);
    for (const b of this.bubbles) b.t += dt;
    this.bubbles = this.bubbles.filter((b) => b.t < b.life);

    this.updateTexts(dt);

    if (this.hitstop > 0) {
      this.hitstop -= dt;
      return;
    }

    for (const m of this.movers) m.update(dt);

    const p = this.player;
    p.update(this, dt);
    if (p.dead && p.deadT > 1.5) this.respawnPlayer();

    const camL = this.cam.x - 200;
    const camR = this.cam.x + VIEW_W + 200;
    for (const e of this.enemies) {
      if (e.dead) continue;
      // only simulate enemies near the camera (and the boss)
      if (e !== this.boss && (e.cx < camL || e.cx > camR)) continue;
      e.update(this, dt);
    }
    this.enemies = this.enemies.filter((e) => !e.remove);

    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateAmbient(dt);

    // camera follow with look-ahead
    const target = this.clampCam(p.cx - VIEW_W * 0.42 + p.facing * 60);
    this.cam.x += (target - this.cam.x) * Math.min(1, dt * 5);

    // page turn
    const pan = this.panel;
    if (!pan.arena && !p.dead && p.body.x + p.body.w > pan.c1 * TILE - 2 && this.panelIdx < this.level.panels.length - 1) {
      this.nextPanel();
    }

    if (this.victoryT >= 0) {
      this.victoryT += dt;
      if (this.victoryT > 2) this.victory = true;
    }
  }

  private updateTexts(dt: number) {
    for (const e of this.effects) e.t += dt;
    this.effects = this.effects.filter((e) => e.t < e.life);
    for (const pp of this.popups) pp.t += dt;
    this.popups = this.popups.filter((pp) => pp.t < 0.9);
    for (const t of this.texts) {
      t.t += dt;
      t.y -= 40 * dt;
    }
    this.texts = this.texts.filter((t) => t.t < 1.1);
  }

  private updateProjectiles(dt: number) {
    const p = this.player;
    for (const pr of this.projectiles) {
      if (pr.dead) continue;
      pr.life -= dt;
      if (pr.kind === 'missile') {
        // rise, then home in (reflected missiles fly straight)
        if (pr.hostile) {
          pr.vy += 500 * dt;
          const dx = p.cx - pr.x;
          pr.vx += Math.sign(dx) * 520 * dt;
          pr.vx = Math.max(-300, Math.min(300, pr.vx));
        }
        pr.rot = Math.atan2(pr.vy, pr.vx);
        if (Math.random() < 0.7) this.particles.emit(pr.x, pr.y, -pr.vx * 0.2, -pr.vy * 0.2, 1.2, 0.5, 0.2, 0.9, 0.35, 5, PK.Glow);
      } else if (pr.kind === 'yarn') {
        pr.rot += dt * 22 * Math.sign(pr.vx);
        pr.vy += 120 * dt;
        if (Math.random() < 0.6) this.particles.emit(pr.x, pr.y, 0, 0, 1.6, 0.4, 1.0, 0.8, 0.25, 6, PK.Trail);
      } else if (pr.kind === 'plasma') {
        if (Math.random() < 0.6) this.particles.emit(pr.x, pr.y, 0, 0, 1.6, 0.3, 0.5, 0.7, 0.2, 7, PK.Trail);
      } else if (pr.kind === 'cheese') {
        // lobbed cheese bomb with a sparking fuse
        if (pr.hostile) pr.vy += 900 * dt;
        pr.rot += dt * 9 * Math.sign(pr.vx || 1);
        if (Math.random() < 0.7) this.particles.emit(pr.x + 6, pr.y - 10, (Math.random() - 0.5) * 80, -60 - Math.random() * 60, 2.4, 1.4, 0.4, 1, 0.25, 3, PK.Spark);
      } else if (pr.kind === 'shock') {
        if (Math.random() < 0.8) this.particles.emit(pr.x, pr.y + 10, (Math.random() - 0.5) * 60, -120 - Math.random() * 100, 1.0, 0.6, 2.0, 0.9, 0.4, 3, PK.Spark);
      }
      // reflected shots home in on whoever fired them
      if (!pr.hostile && pr.owner && !pr.owner.dead && pr.kind !== 'yarn') {
        const sp = Math.hypot(pr.vx, pr.vy);
        const dx = pr.owner.cx - pr.x;
        const dy = pr.owner.cy - pr.y;
        const d = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, dt * 8);
        pr.vx += ((dx / d) * sp - pr.vx) * k;
        pr.vy += ((dy / d) * sp - pr.vy) * k;
        if (pr.kind === 'missile') pr.rot = Math.atan2(pr.vy, pr.vx);
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      const t = tileAt(this.level, Math.floor(pr.x / TILE), Math.floor(pr.y / TILE));
      const landed = pr.kind === 'cheese' && pr.hostile && pr.vy > 0 && t === T.Plat;
      if (pr.life <= 0 || t === T.Solid || landed || pr.y > this.level.rows * TILE) {
        pr.dead = true;
        if (pr.kind === 'cheese') {
          this.cheeseBlast(pr);
          continue;
        }
        if (t === T.Solid) {
          this.particles.burst(pr.x, pr.y, 14, 260, pr.hostile ? [2, 0.5, 0.6] : [2, 0.6, 1.4], { size: 2.2, life: 0.35 });
          if (pr.kind === 'missile') this.explode(pr.x, pr.y, 0.6);
        }
        continue;
      }

      if (pr.hostile) {
        if (!p.dead && overlap(pr.x - pr.r, pr.y - pr.r, pr.r * 2, pr.r * 2, p.body.x, p.body.y, p.body.w, p.body.h)) {
          const res = this.hurtPlayer(pr.dmg, pr.x, { proj: pr, unblockable: pr.unblockable });
          if (res === 'hit') {
            if (pr.kind !== 'shock') pr.dead = true;
            if (pr.kind === 'missile') this.explode(pr.x, pr.y, 0.6);
            if (pr.kind === 'cheese') this.cheeseBlast(pr, false);
          } else if (res === 'block' && pr.kind === 'cheese') this.cheeseBlast(pr, false);
        }
      } else {
        for (const e of this.enemies) {
          if (e.dead || !e.hittable) continue;
          const b = e.body;
          if (overlap(pr.x - pr.r, pr.y - pr.r, pr.r * 2, pr.r * 2, b.x, b.y, b.w, b.h)) {
            const res = e.hit(this, pr.dmg, Math.sign(pr.vx), 160, pr.owner !== undefined);
            if (res === 'hit') this.impact(pr.x, pr.y, 'small', Math.sign(pr.vx));
            if (pr.kind === 'cheese') this.cheeseBlast(pr, false);
            pr.dead = true;
            break;
          }
        }
      }
    }
    this.projectiles = this.projectiles.filter((pr) => !pr.dead);
  }

  /** Cheese bomb goes off: visual + (if it landed) a small blast around it. */
  private cheeseBlast(pr: Projectile, hurts = true) {
    this.explode(pr.x, pr.y - 6, 0.7);
    this.audio.play('boom');
    this.particles.burst(pr.x, pr.y, 18, 320, [2.2, 1.7, 0.4], { kind: PK.Debris, size: 4, life: 0.8, dir: -Math.PI / 2, spread: 2.2 });
    if (Math.random() < 0.5) this.popup('ХЛОП!', pr.x, pr.y - 36, 0.7);
    const p = this.player;
    if (hurts && pr.hostile && !p.dead && overlap(pr.x - 42, pr.y - 50, 84, 60, p.body.x, p.body.y, p.body.w, p.body.h)) {
      this.hurtPlayer(1, pr.x, { contact: true });
    }
  }

  private updatePickups(dt: number) {
    const p = this.player;
    for (const k of this.pickups) {
      if (k.taken) continue;
      k.t += dt;
      if (k.dynamic) {
        k.vy += 1200 * dt;
        const ny = k.y + k.vy * dt;
        const t = tileAt(this.level, Math.floor(k.x / TILE), Math.floor((ny + 10) / TILE));
        if (k.vy > 0 && (t === T.Solid || t === T.Plat)) {
          k.y = Math.floor((ny + 10) / TILE) * TILE - 12;
          k.vy = 0;
          k.dynamic = false;
        } else k.y = ny;
        if (k.y > this.level.rows * TILE) k.taken = true;
      }
      if (p.dead) continue;
      if (Math.abs(p.cx - k.x) < 24 && Math.abs(p.cy - k.y) < 30 && k.t > 0.25) {
        k.taken = true;
        if (k.kind === 'fish') {
          if (p.health < p.maxHealth) p.health++;
          else p.score += 100;
          this.audio.play('heal');
          this.floatText('+1 ♥', k.x, k.y - 10, [0.3, 1, 1]);
        } else if (k.kind === 'yarn') {
          p.ammo = Math.min(p.ammo + 5, 20);
          this.audio.play('pickup');
          this.floatText('+5 клубков', k.x, k.y - 10, [1, 0.4, 0.8]);
        } else {
          p.score += 100;
          this.audio.play('pickup');
          this.floatText('+100', k.x, k.y - 10, [1, 0.9, 0.3]);
        }
        this.particles.burst(k.x, k.y, 20, 260, [1.6, 1.4, 0.6], { kind: PK.Glow, size: 5, life: 0.4 });
      }
    }
    this.pickups = this.pickups.filter((k) => !k.taken);
  }

  private updateAmbient(_dt: number) {
    // vents breathe green mist, spikes crackle — only on screen
    const c0 = Math.floor(this.cam.x / TILE);
    const c1 = c0 + Math.ceil(VIEW_W / TILE) + 1;
    for (let c = c0; c <= c1; c++)
      for (let r = 0; r < this.level.rows; r++) {
        const t = tileAt(this.level, c, r);
        if (t === T.Vent && Math.random() < 0.35)
          this.particles.emit(c * TILE + 6 + Math.random() * 20, r * TILE + 22, (Math.random() - 0.5) * 20, -140 - Math.random() * 120, 0.3, 1.4, 0.6, 0.5, 0.7, 5, PK.Glow);
        else if (t === T.Spike && Math.random() < 0.04)
          this.particles.burst(c * TILE + Math.random() * 32, r * TILE + 14, 3, 120, [0.4, 1.6, 2.0], { size: 1.6, life: 0.25 });
      }
  }

  // ------------------------------------------------------------------ draw

  draw(g: Gfx) {
    this.gfx = g;
    const { b, R } = g;
    const t = this.time;
    const camL = this.cam.x - 260;
    const camR = this.cam.x + VIEW_W + 260;

    // decor behind
    for (const d of this.level.decor) {
      if (d.x < camL || d.x > camR) continue;
      const r = R(d.name);
      let a = 1;
      if (d.flicker) {
        const f = Math.sin(t * 13 + d.x) + Math.sin(t * 31 + d.x * 0.3);
        a = f > 1.7 ? 0.25 : 1;
      }
      if (d.additive) b.draw(r, d.x, d.y, r.w, r.h, { additive: true, color: [0.8 * a, 0.9 * a, 1.0 * a, 1] });
      else b.draw(r, d.x, d.y, r.w, r.h, { color: [a, a, a, 1] });
    }

    // tiles
    const c0 = Math.max(0, Math.floor(this.cam.x / TILE) - 1);
    const c1 = Math.min(this.level.cols - 1, c0 + Math.ceil(VIEW_W / TILE) + 2);
    const white = R('white');
    const inkC: RGBA = [0.04, 0.02, 0.06, 1];
    for (let c = c0; c <= c1; c++) {
      for (let r = 0; r < this.level.rows; r++) {
        const tt = tileAt(this.level, c, r);
        if (tt === T.Empty) continue;
        const x = c * TILE;
        const y = r * TILE;
        if (tt === T.Solid) {
          const above = tileAt(this.level, c, r - 1) === T.Solid;
          b.draw(R(above ? `tile_fill_${this.level.variant[r * this.level.cols + c]}` : 'tile_top'), x + 16, y + 16, 32, 32);
          // ink outline on exposed sides
          if (!above && r > 0) b.rect(white, x, y - 1, 32, 2.5, inkC);
          if (tileAt(this.level, c - 1, r) !== T.Solid && c > 0) b.rect(white, x - 1, y, 2.5, 32, inkC);
          if (tileAt(this.level, c + 1, r) !== T.Solid && c < this.level.cols - 1) b.rect(white, x + 30.5, y, 2.5, 32, inkC);
        } else if (tt === T.Plat) {
          b.draw(R('plat'), x + 16, y + 6, 32, 12);
        } else if (tt === T.Spike) {
          b.draw(R('spikes'), x + 16, y + 22, 32, 20);
          b.draw(R('glow'), x + 16, y + 26, 48, 26, { additive: true, color: [0.2, 0.9, 1.2, 1] });
        } else if (tt === T.Vent) {
          b.draw(R('vent'), x + 16, y + 25, 32, 14);
          b.draw(R('glow'), x + 16, y + 18, 40, 30, { additive: true, color: [0.3, 1.2, 0.5, 1] });
        }
      }
    }

    for (const m of this.movers) {
      b.draw(R('mplat'), m.x + 48, m.y + 9, 96, 18);
      for (const fx of [14, 48, 82]) b.draw(R('glow'), m.x + fx, m.y + 22, 16, 22 + Math.sin(t * 30 + fx) * 4, { additive: true, color: [0.4, 1.4, 2.0, 1] });
    }

    // pickups
    for (const k of this.pickups) {
      if (k.x < camL || k.x > camR) continue;
      const bob = k.dynamic ? 0 : Math.sin(k.t * 3) * 4;
      const glowCol: RGBA = k.kind === 'fish' ? [0.2, 1.2, 1.4, 1] : k.kind === 'yarn' ? [1.4, 0.3, 0.9, 1] : [1.2, 1.1, 0.3, 1];
      b.draw(R('glow'), k.x, k.y + bob, 46, 46, { additive: true, color: glowCol });
      b.draw(R(k.kind), k.x, k.y + bob, undefined, undefined, { rot: k.kind === 'yarn' ? Math.sin(k.t * 2) * 0.3 : 0 });
    }

    for (const e of this.enemies) {
      if (e !== this.boss && (e.cx < camL || e.cx > camR)) continue;
      e.draw(this);
    }

    this.player.draw(this);

    // projectiles
    for (const pr of this.projectiles) {
      switch (pr.kind) {
        case 'yarn':
          b.draw(R('yarn_star'), pr.x, pr.y, 24, 24, { rot: pr.rot });
          b.draw(R('glow'), pr.x, pr.y, 36, 36, { additive: true, color: [1.4, 0.3, 1.0, 1] });
          break;
        case 'plasma':
          // reflected shots turn cyan
          b.draw(R('glow'), pr.x, pr.y, 30, 30, { additive: true, color: pr.hostile ? [2.4, 0.4, 0.7, 1] : [0.4, 1.8, 2.6, 1] });
          b.draw(R('glow'), pr.x, pr.y, 12, 12, { additive: true, color: [2.5, 2.2, 2.2, 1] });
          break;
        case 'missile':
          b.draw(R('missile'), pr.x, pr.y, 28, 12, { rot: pr.rot });
          b.draw(R('glow'), pr.x - Math.cos(pr.rot) * 14, pr.y - Math.sin(pr.rot) * 14, 22, 22, { additive: true, color: [2.4, 1.0, 0.3, 1] });
          break;
        case 'cheese':
          b.draw(R('cheese'), pr.x, pr.y, 26, 22, { rot: pr.rot * 0.3, flip: pr.vx < 0 });
          b.draw(R('glow'), pr.x + 6, pr.y - 10, 20, 20, { additive: true, color: pr.hostile ? [2.6, 1.4, 0.3, 1] : [0.4, 1.8, 2.6, 1] });
          break;
        case 'shock':
          b.draw(R('shock'), pr.x, pr.y + 2, 56, 30, { additive: true, color: [1.0, 0.7, 2.2, 1], flip: pr.vx < 0 });
          b.draw(R('glow'), pr.x, pr.y + 10, 60, 30, { additive: true, color: [0.6, 0.4, 1.6, 1] });
          break;
      }
    }

    // effects
    for (const e of this.effects) {
      const k = e.t / e.life;
      const r = R(e.name);
      const grow = 1 + (e.grow ?? 0) * k;
      const c = e.color ?? [1, 1, 1, 1];
      const fade = 1 - k;
      const color: RGBA = e.additive ? [c[0] * fade, c[1] * fade, c[2] * fade, 1] : [c[0], c[1], c[2], c[3] * fade];
      b.draw(r, e.x, e.y, (e.w ?? r.w) * grow, (e.h ?? r.h) * grow, { rot: e.rot, flip: e.flip, additive: e.additive, color });
    }
  }

  /** Comic overlays: onomatopoeia, floating text, speech bubbles, captions. */
  drawOverlay(g: Gfx) {
    const { o, R, font } = g;
    for (const p of this.popups) {
      const k = p.t / 0.9;
      const pop = k < 0.15 ? (k / 0.15) * 1.25 : k < 0.25 ? 1.25 - ((k - 0.15) / 0.1) * 0.25 : 1;
      const s = p.scale * pop;
      const a = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
      const tw = font.measure(p.text, 26);
      const bw = Math.max(110, tw + 50);
      o.draw(R('burst'), p.x, p.y, bw * s, 76 * s, { rot: p.rot, color: [a, a, a, a] });
      font.draw(o, p.text, p.x, p.y, 26 * s, { align: 0.5, rot: p.rot, color: [1, 0.18, 0.15, a] });
    }
    for (const t of this.texts) {
      const a = t.t > 0.7 ? 1 - (t.t - 0.7) / 0.4 : 1;
      font.draw(o, t.text, t.x, t.y, 16, { align: 0.5, color: [t.color[0], t.color[1], t.color[2], a] });
    }
    for (const bub of this.bubbles) this.drawBubble(g, bub);

    // tutorial hint banner (screen space, top center — the panel caption is gone by then)
    if (this.hintText) {
      const a = Math.min(1, this.hintT * 4, (this.hintLife - this.hintT) * 3);
      if (a > 0) {
        const lines = font.wrap(this.hintText, 15, 500);
        const w = Math.max(...lines.map((l) => font.measure(l, 15))) + 30;
        const h = lines.length * 21 + 14;
        const x = (VIEW_W - w) / 2;
        const y = touchMode.on ? 70 : 16;
        const white = R('white');
        o.rect(white, x - 3, y - 3, w + 6, h + 6, [1.6, 0.3, 0.9, a], true);
        o.rect(white, x, y, w, h, [0.08, 0.03, 0.14, a * 0.95], true);
        lines.forEach((l, i) => font.draw(o, l, VIEW_W / 2, y + 18 + i * 21, 15, { align: 0.5, screen: true, color: [1, 0.95, 0.8, a] }));
      }
    }

    // caption box (screen space)
    const capText = this.storyCaption || this.panel.caption;
    const capLife = this.storyCaption ? 99 : 6;
    if (this.captionT < capLife && this.transition === 0) {
      const a = Math.min(1, this.captionT * 3, (capLife - this.captionT) * 2);
      const lines = font.wrap(capText, 16, 380);
      const w = Math.max(...lines.map((l) => font.measure(l, 16))) + 28;
      const h = lines.length * 22 + 18;
      const x = 22;
      const y = touchMode.on ? 86 : 22; // touch: the HUD panel sits top-left
      const white = R('white');
      o.rect(white, x - 3, y - 3, w + 6, h + 6, [0.03, 0.02, 0.05, a], true);
      o.rect(white, x, y, w, h, [1, 0.87, 0.35, a], true);
      lines.forEach((l, i) => font.draw(o, l, x + 14, y + 20 + i * 22, 16, { screen: true, plain: true, color: [0.08, 0.04, 0.1, a] }));
      // page counter
      const pg = `${this.panelIdx + 1}/${this.level.panels.length}`;
      const pw = font.measure(pg, 14) + 16;
      o.rect(white, x + w - pw - 3, y + h - 3, pw + 6, 26, [0.03, 0.02, 0.05, a], true);
      o.rect(white, x + w - pw, y + h, pw, 20, [1, 1, 1, a], true);
      font.draw(o, pg, x + w - pw / 2, y + h + 10, 14, { align: 0.5, screen: true, plain: true, color: [0.1, 0.05, 0.15, a] });
    }
  }

  private drawBubble(g: Gfx, bub: Bubble) {
    const { o, R, font } = g;
    const pos = bub.at();
    const lines = font.wrap(bub.text, 16, 230);
    const w = Math.max(...lines.map((l) => font.measure(l, 16))) + 28;
    const h = lines.length * 21 + 16;
    const pop = Math.min(1, bub.t * 8);
    let bx = pos.x - w * 0.3;
    bx = Math.max(this.cam.x + 10, Math.min(this.cam.x + VIEW_W - w - 10, bx));
    const by = Math.max(this.cam.y + 70, pos.y - h - 26);
    const white = R('white');
    const ink: RGBA = [0.03, 0.02, 0.05, 1];
    const sw = w * pop;
    const sh = h * pop;
    const ox = bx + (w - sw) / 2;
    const oy = by + (h - sh) / 2;
    o.rect(white, ox - 3, oy - 3, sw + 6, sh + 6, ink);
    o.rect(white, ox, oy, sw, sh, [1, 1, 1, 1]);
    const tx = Math.max(bx + 14, Math.min(bx + w - 26, pos.x - 6));
    o.draw(R('bubble_tail'), tx + 6, by + h + 9, 24, 24);
    if (pop >= 1) lines.forEach((l, i) => font.draw(o, l, bx + 14, by + 18 + i * 21, 16, { plain: true, color: [0.08, 0.05, 0.12, 1] }));
  }
}
