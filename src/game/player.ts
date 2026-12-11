import { key } from './input';
import { PK } from '../gpu/particles';
import { T, TILE, tileAt } from './level';
import { type Body, makeBody, moveBody, overlap } from './physics';
import type { World, Mover } from './world';

const RUN = 270;
const GRAV = 1900;
const JUMP_V = 650;
const JUMP2_V = 580;
const DASH_V = 640;

const ATK_DUR = [0, 0.26, 0.26, 0.36];
const ATK_WIND = [0, 0.07, 0.07, 0.12];
const ATK_DMG = [0, 1, 1, 2];
const ATK_KNOCK = [0, 180, 200, 430];

export const GUARD_MAX = 100;
export const FOCUS_MAX = 100;
export const SLASH_COST = 50;
/** Window after pressing block during which an incoming hit is parried. */
const PARRY_WINDOW = 0.17;
/** Re-pressing block faster than this gives no parry window (anti-mash). */
const PARRY_REARM = 0.35;
const SLASH_DUR = 0.22;
const SLASH_V = 1100;

export class Player {
  body: Body;
  facing = 1;
  maxHealth = 6;
  health = 6;
  lives = 9;
  ammo = 5;
  score = 0;

  jumpsLeft = 1;
  coyote = 0;
  jumpBuf = 0;
  jumpCut = false;
  dropT = 0;

  atk = 0;
  atkT = 0;
  atkQueued = false;
  atkHit = new Set<object>();
  attackId = 0;

  // defence
  blocking = false;
  blockT = 0;
  parryWindow = 0;
  lastBlockStart = -9;
  guard = GUARD_MAX;
  guardDelay = 0;
  brokenT = 0; // guard broken: stunned
  parryPoseT = 0;
  armor = 0; // short grace after a block/parry so one attack isn't counted twice

  // offence resources
  focus = 0;
  slashT = 0;
  slashEnd = 0;
  slashHit = new Set<object>();

  dashT = 0;
  dashCd = 0;
  airDash = true;
  throwCd = 0;
  throwT = 0;

  invuln = 0;
  hurtT = 0;
  dead = false;
  deadT = 0;
  t = 0;
  runT = 0;
  platform: Mover | null = null;
  ventCd = 0;
  stepT = 0;

  constructor(x: number, y: number) {
    this.body = makeBody(x, y, 22, 40);
  }

  get cx() {
    return this.body.x + this.body.w / 2;
  }
  get cy() {
    return this.body.y + this.body.h / 2;
  }
  get feet() {
    return this.body.y + this.body.h;
  }
  /** Can't be hurt right now (dash / neon slash i-frames, grace). */
  get untouchable() {
    return this.dead || this.invuln > 0 || this.dashT > 0 || this.slashT > 0 || this.armor > 0;
  }

  respawn(x: number, y: number) {
    this.body = makeBody(x, y, 22, 40);
    this.health = this.maxHealth;
    this.ammo = Math.max(this.ammo, 3);
    this.dead = false;
    this.deadT = 0;
    this.invuln = 2;
    this.atk = 0;
    this.dashT = 0;
    this.hurtT = 0;
    this.brokenT = 0;
    this.blocking = false;
    this.guard = GUARD_MAX;
    this.slashT = 0;
    this.platform = null;
    this.facing = 1;
  }

  addFocus(w: World, n: number) {
    const before = this.focus;
    this.focus = Math.min(FOCUS_MAX, this.focus + n);
    if (before < SLASH_COST && this.focus >= SLASH_COST) {
      w.audio.play('tell');
      w.floatText('Концентрация!', this.cx, this.body.y - 14, [1, 0.4, 0.8]);
      w.hint('focus', `Концентрация готова: зажми ${key('block')} и нажми ${key('attack')} — НЕОНОВЫЙ РАЗРЕЗ сквозь врагов`);
    }
  }

  guardBreak(w: World) {
    this.blocking = false;
    this.brokenT = 0.9;
    this.guard = 0;
    this.guardDelay = 1.0;
    this.atk = 0;
    this.body.vx = -this.facing * 200;
    w.audio.play('guardbreak');
    w.popup('БЛОК ПРОБИТ!', this.cx, this.body.y - 24, 0.9);
    w.shake(7);
    w.particles.burst(this.cx + this.facing * 20, this.cy - 8, 30, 380, [1.6, 1.6, 2.0], { size: 2.4 });
  }

  private startAttack(w: World, n: number) {
    this.atk = n;
    this.atkT = 0;
    this.atkQueued = false;
    this.atkHit.clear();
    this.attackId++;
    this.blocking = false;
    w.audio.play('slash');
  }

  private startSlash(w: World) {
    this.focus -= SLASH_COST;
    this.slashT = SLASH_DUR;
    this.slashHit.clear();
    this.blocking = false;
    this.atk = 0;
    this.attackId++;
    w.audio.play('execute');
    w.audio.play('dash');
    w.shake(5);
    w.popup('НЕОНОВЫЙ РАЗРЕЗ!', this.cx + this.facing * 80, this.body.y - 30, 0.85);
  }

  update(w: World, dt: number) {
    const inp = w.controls;
    const b = this.body;
    this.t += dt;

    if (this.dead) {
      this.deadT += dt;
      b.vy += GRAV * dt;
      b.y += b.vy * dt;
      b.x += b.vx * dt;
      return;
    }

    this.invuln = Math.max(0, this.invuln - dt);
    this.armor = Math.max(0, this.armor - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.brokenT = Math.max(0, this.brokenT - dt);
    this.parryPoseT = Math.max(0, this.parryPoseT - dt);
    this.parryWindow = Math.max(0, this.parryWindow - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.throwCd = Math.max(0, this.throwCd - dt);
    this.throwT = Math.max(0, this.throwT - dt);
    this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    this.dropT = Math.max(0, this.dropT - dt);
    this.ventCd = Math.max(0, this.ventCd - dt);
    this.slashEnd = Math.max(0, this.slashEnd - dt);

    const dir = (inp.down('right') ? 1 : 0) - (inp.down('left') ? 1 : 0);
    const stunned = this.hurtT > 0 || this.brokenT > 0;

    // ---- guard meter ----
    if (!this.blocking) {
      this.guardDelay -= dt;
      if (this.guardDelay <= 0) this.guard = Math.min(GUARD_MAX, this.guard + 45 * dt);
    }

    // ---- block / parry ----
    const canBlock = !stunned && this.dashT <= 0 && this.slashT <= 0 && this.atk === 0 && this.guard > 0;
    const wantBlock = inp.down('block') && canBlock;
    if (wantBlock && !this.blocking) {
      this.blocking = true;
      this.blockT = 0;
      // a fresh press opens the parry window; mashing doesn't
      this.parryWindow = this.t - this.lastBlockStart > PARRY_REARM ? PARRY_WINDOW : 0;
      this.lastBlockStart = this.t;
    } else if (!wantBlock && this.blocking) {
      this.blocking = false;
      this.guardDelay = 0.5;
    }
    if (this.blocking) this.blockT += dt;

    // ---- neon slash (block + attack) ----
    if (inp.pressed('attack') && this.blocking) {
      if (this.focus >= SLASH_COST) {
        inp.consume('attack');
        this.startSlash(w);
      } else {
        w.floatText(`Мало концентрации (${Math.floor(this.focus)}/${SLASH_COST})`, this.cx, this.body.y - 14, [1, 0.5, 0.7]);
        inp.consume('attack');
      }
    }

    // ---- dash ----
    if (inp.pressed('dash') && this.dashCd <= 0 && (b.onGround || this.airDash) && !stunned && this.slashT <= 0) {
      if (dir !== 0) this.facing = dir;
      this.dashT = 0.18;
      this.dashCd = 0.55;
      if (!b.onGround) this.airDash = false;
      this.atk = 0;
      this.blocking = false;
      w.audio.play('dash');
      w.particles.burst(this.cx, this.feet - 6, 14, 160, [0.4, 1.4, 1.6], { kind: PK.Glow, size: 8, life: 0.4, dir: this.facing > 0 ? Math.PI : 0, spread: 1.2 });
    }

    // ---- horizontal movement ----
    if (this.slashT > 0) {
      this.slashT -= dt;
      b.vx = this.facing * SLASH_V;
      b.vy = 0;
      this.slashHits(w);
      w.addEffect({ name: 'cat_dash', x: this.cx + this.facing * 12, y: this.feet - 40, life: 0.3, color: [2.2, 0.2, 0.5, 0.7], additive: true, flip: this.facing < 0 });
      w.particles.burst(this.cx, this.cy, 6, 120, [2.2, 0.3, 0.6], { kind: PK.Trail, size: 7, life: 0.35 });
      if (this.slashT <= 0) {
        this.slashEnd = 0.15;
        b.vx = this.facing * 150;
      }
    } else if (this.dashT > 0) {
      this.dashT -= dt;
      b.vx = this.facing * DASH_V;
      b.vy = 0;
      w.addEffect({ name: this.frameName(), x: this.cx + this.facing * 12, y: this.feet - 40, life: 0.22, color: [1.6, 0.25, 0.4, 0.6], additive: true, flip: this.facing < 0 });
    } else if (stunned) {
      b.vx *= Math.pow(0.02, dt);
    } else {
      const slow = this.atk > 0 && b.onGround ? 0 : this.blocking ? 0.3 : this.slashEnd > 0 ? 0 : 1;
      const target = dir * RUN * slow;
      const accel = b.onGround ? (this.atk > 0 ? 1800 : 2600) : 1700;
      if (b.vx < target) b.vx = Math.min(target, b.vx + accel * dt);
      else if (b.vx > target) b.vx = Math.max(target, b.vx - accel * dt);
      if (dir !== 0 && this.atk === 0) this.facing = dir;
    }

    // ---- jumping ----
    if (inp.pressed('jump')) this.jumpBuf = 0.12;
    if (this.jumpBuf > 0 && !stunned && this.dashT <= 0 && this.slashT <= 0) {
      const onPlat = this.standingOnPlatform(w);
      if (inp.down('down') && onPlat && b.onGround) {
        this.dropT = 0.25;
        this.jumpBuf = 0;
        b.y += 3;
        this.platform = null;
      } else if (b.onGround || this.coyote > 0) {
        b.vy = -JUMP_V;
        this.jumpBuf = 0;
        this.coyote = 0;
        this.jumpCut = false;
        this.platform = null;
        this.blocking = false;
        w.audio.play('jump');
        w.particles.burst(this.cx, this.feet, 10, 120, [0.8, 0.7, 1.0], { kind: PK.Glow, size: 6, life: 0.35, dir: -Math.PI / 2, spread: 2.5, alpha: 0.5 });
      } else if (this.jumpsLeft > 0) {
        b.vy = -JUMP2_V;
        this.jumpsLeft--;
        this.jumpBuf = 0;
        this.jumpCut = false;
        w.audio.play('jump2');
        w.addEffect({ name: 'ring', x: this.cx, y: this.feet, w: 40, h: 14, life: 0.3, color: [0.4, 1.5, 1.8, 1], additive: true, grow: 2 });
      }
    }
    if (!inp.down('jump') && b.vy < -260 && !this.jumpCut) {
      b.vy *= 0.5;
      this.jumpCut = true;
    }

    // ---- gravity ----
    if (this.dashT <= 0 && this.slashT <= 0) b.vy = Math.min(b.vy + GRAV * dt, 900);

    // ---- attack ----
    if (inp.pressed('attack') && !stunned && this.slashT <= 0) {
      if (this.atk === 0) this.startAttack(w, 1);
      else this.atkQueued = true; // buffer the next hit of the combo
    }
    if (this.atk > 0) {
      this.atkT += dt;
      const wind = ATK_WIND[this.atk];
      if (this.atkT >= wind && this.atkT < wind + 0.1) this.doHits(w);
      if (this.atkT >= wind && this.atkT - dt < wind) {
        // katana slash arc at strike start
        const rising = this.atk === 3;
        const chop = this.atk === 2;
        const f = this.facing;
        const arc = {
          name: 'slash',
          x: this.cx + f * (rising ? 34 : 40),
          y: this.cy - (rising ? 18 : chop ? 0 : 10),
          w: rising ? 130 : 112,
          h: rising ? 130 : 100,
          rot: rising ? -0.9 * f : chop ? 0.75 * f : -0.1 * f,
          flip: f < 0,
          life: 0.18,
          additive: true,
        };
        w.addEffect({ ...arc, color: rising ? [2.4, 0.5, 0.7, 1] : [2.0, 1.9, 2.2, 1] });
        w.addEffect({ ...arc, w: arc.w * 0.8, h: arc.h * 0.8, life: 0.12, color: [2.2, 0.3, 0.45, 1] });
        w.particles.burst(this.cx + f * 44, this.cy - 10, 10, 260, [2.2, 1.9, 2.0], { size: 1.8, life: 0.25, dir: f > 0 ? 0 : Math.PI, spread: 1.4 });
      }
      if (this.atkT >= ATK_DUR[this.atk]) {
        // continue the combo on a buffered press or while the key is held
        if ((this.atkQueued || inp.down('attack')) && this.atk < 3) this.startAttack(w, this.atk + 1);
        else this.atk = 0;
      }
    }

    // ---- throw ----
    if (inp.pressed('throw') && this.throwCd <= 0 && !stunned && !this.blocking) {
      if (this.ammo > 0) {
        this.ammo--;
        this.throwCd = 0.3;
        this.throwT = 0.2;
        w.spawnProjectile({ kind: 'yarn', x: this.cx + this.facing * 16, y: this.cy - 6, vx: this.facing * 640, vy: -40, hostile: false, dmg: 2, life: 1.3, r: 10 });
        w.audio.play('throw');
      } else {
        w.floatText('Нет клубков!', this.cx, this.body.y - 10, [1, 0.5, 0.6]);
        this.throwCd = 0.5;
      }
    }

    // ---- moving platform carry ----
    if (this.platform) {
      b.x += this.platform.dx;
      b.y = this.platform.y - b.h;
    }

    const prevFeet = b.y + b.h;
    moveBody(w.level, b, dt, this.dropT > 0);

    // land on moving platforms
    let onMover: Mover | null = null;
    if (b.vy >= 0 && this.dropT <= 0) {
      for (const m of w.movers) {
        if (b.x + b.w > m.x + 2 && b.x < m.x + m.w - 2 && prevFeet <= m.y + 6 && b.y + b.h >= m.y - 1) {
          b.y = m.y - b.h;
          b.vy = 0;
          b.onGround = true;
          onMover = m;
          break;
        }
      }
    }
    this.platform = onMover;

    // keep inside the current panel (left wall; the right edge triggers the page turn)
    const p = w.panel;
    const minX = p.c0 * TILE + 2;
    if (b.x < minX) {
      b.x = minX;
      b.vx = Math.max(0, b.vx);
    }
    if (p.arena) {
      const maxX = p.c1 * TILE - b.w - 2;
      if (b.x > maxX) b.x = maxX;
    }

    if (b.onGround) {
      this.coyote = 0.1;
      this.jumpsLeft = 1;
      this.airDash = true;
      if (Math.abs(b.vx) > 30 && !this.blocking) {
        this.runT += dt;
        this.stepT -= dt;
        if (this.stepT <= 0) {
          this.stepT = 0.18;
          w.audio.play('step');
        }
      }
    } else {
      this.coyote = Math.max(0, this.coyote - dt);
    }

    this.hazards(w);

    if (b.y > w.level.rows * TILE + 60) w.killPlayer();
  }

  private standingOnPlatform(w: World): boolean {
    const b = this.body;
    const r = Math.floor((b.y + b.h + 2) / TILE);
    const c0 = Math.floor(b.x / TILE);
    const c1 = Math.floor((b.x + b.w - 0.01) / TILE);
    for (let c = c0; c <= c1; c++) if (tileAt(w.level, c, r) === T.Plat) return true;
    return false;
  }

  private hazards(w: World) {
    const b = this.body;
    const c0 = Math.floor(b.x / TILE);
    const c1 = Math.floor((b.x + b.w - 0.01) / TILE);
    const r0 = Math.floor(b.y / TILE);
    const r1 = Math.floor((b.y + b.h - 0.01) / TILE);
    for (let c = c0; c <= c1; c++)
      for (let r = r0; r <= r1; r++) {
        const t = tileAt(w.level, c, r);
        if (t === T.Spike && overlap(b.x, b.y, b.w, b.h, c * TILE + 3, r * TILE + 14, TILE - 6, 18)) {
          if (!this.untouchable) {
            w.hurtPlayer(1, this.cx - this.facing * 10, { unblockable: true, hazard: true });
            b.vy = -520;
            w.particles.burst(this.cx, this.feet, 20, 300, [0.3, 1.6, 2.0], { size: 2.5 });
          } else if (b.vy > 0) b.vy = -300;
        } else if (t === T.Vent && this.ventCd <= 0 && overlap(b.x, b.y, b.w, b.h, c * TILE, r * TILE + 10, TILE, 22)) {
          b.vy = -1150;
          this.jumpsLeft = 1;
          this.airDash = true;
          this.ventCd = 0.3;
          this.platform = null;
          w.audio.play('boing');
          w.shake(3);
          w.particles.burst(c * TILE + 16, r * TILE + 20, 30, 500, [0.4, 1.8, 0.7], { kind: PK.Glow, size: 7, life: 0.5, dir: -Math.PI / 2, spread: 0.6 });
        }
      }
  }

  private doHits(w: World) {
    const n = this.atk;
    const heavy = n === 3;
    // katana reach
    const hw = heavy ? 84 : 74;
    const hh = heavy ? 72 : 56;
    const hx = this.facing > 0 ? this.cx + 2 : this.cx - 2 - hw;
    const hy = this.cy - (heavy ? 52 : 36);
    for (const e of w.enemies) {
      if (e.dead || this.atkHit.has(e) || !e.hittable) continue;
      const hb = e.body;
      if (!overlap(hx, hy, hw, hh, hb.x, hb.y, hb.w, hb.h)) continue;
      this.atkHit.add(e);
      const px = this.facing > 0 ? Math.max(hb.x, hx) : Math.min(hb.x + hb.w, hx + hw);
      const py = Math.max(hb.y, Math.min(hb.y + hb.h, this.cy - 6));
      const res = e.hit(w, ATK_DMG[n], this.facing, ATK_KNOCK[n], heavy);
      if (res === 'deflected') {
        this.body.vx = -this.facing * 220;
        this.atkQueued = false;
        continue;
      }
      if (res === 'hit') {
        w.impact(px, py, heavy ? 'big' : 'small', this.facing);
        this.addFocus(w, heavy ? 10 : 6);
      }
      if (heavy) this.body.vx = -this.facing * 80;
    }
    // the blade cuts bullets out of the air
    for (const p of w.projectiles) {
      if (!p.hostile || p.dead || p.kind === 'shock') continue;
      if (overlap(hx, hy, hw, hh, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2)) {
        p.dead = true;
        w.particles.burst(p.x, p.y, 24, 380, [2, 1.6, 0.5], { size: 2.5 });
        w.popup('ДЗЫНЬ!', p.x, p.y - 20, 0.7);
        w.audio.play('zap');
        this.score += 50;
        this.addFocus(w, 4);
      }
    }
  }

  private slashHits(w: World) {
    const b = this.body;
    for (const e of w.enemies) {
      if (e.dead || this.slashHit.has(e) || !e.hittable) continue;
      const hb = e.body;
      if (!overlap(b.x - 20, b.y - 16, b.w + 40, b.h + 20, hb.x, hb.y, hb.w, hb.h)) continue;
      this.slashHit.add(e);
      const res = e.hit(w, 3, this.facing, 300, true);
      if (res === 'hit') w.impact(e.cx, e.cy, 'big', this.facing);
    }
  }

  frameName(): string {
    const b = this.body;
    if (this.dead || this.hurtT > 0 || this.brokenT > 0) return 'cat_hurt';
    if (this.slashT > 0 || this.slashEnd > 0) return 'cat_dash';
    if (this.dashT > 0) return 'cat_dash';
    if (this.parryPoseT > 0) return 'cat_parry';
    if (this.atk > 0) return `cat_atk${this.atk}${this.atkT < ATK_WIND[this.atk] ? 'a' : 'b'}`;
    if (this.blocking) return 'cat_block';
    if (this.throwT > 0) return 'cat_throw';
    if (!b.onGround) return b.vy < 0 ? 'cat_jump' : 'cat_fall';
    if (Math.abs(b.vx) > 30) return `cat_run_${Math.floor(this.runT * 15) % 8}`;
    return `cat_idle_${Math.floor(this.t * 3.5) % 4}`;
  }

  draw(w: World) {
    const d = w.gfx;
    if (this.invuln > 0 && !this.dead && Math.floor(this.t * 14) % 2 === 0) return;
    const name = this.frameName();
    const x = this.cx;
    const feet = this.feet;
    const rot = this.dead ? Math.min(this.deadT * 6, Math.PI / 2) * -this.facing : 0;
    d.b.draw(d.R(name), x + this.facing * 12, feet - 40, 112, 88, { flip: this.facing < 0, rot, flash: this.hurtT > 0.25 ? 0.6 : 0 });
    // cyber-eye glow
    if (!this.dead && name !== 'cat_hurt') {
      const pulse = 0.8 + 0.2 * Math.sin(this.t * 6);
      d.b.draw(d.R('glow'), x + this.facing * 23, feet - 42, 16, 16, { additive: true, color: [2.0 * pulse, 0.2 * pulse, 0.3 * pulse, 1] });
    }
    // guard aura: bright while the parry window is open
    if (this.blocking) {
      const k = this.parryWindow > 0 ? 1.8 : 0.6 * (this.guard / GUARD_MAX) + 0.2;
      d.b.draw(d.R('glow'), x + this.facing * 24, this.cy - 8, 40, 64, { additive: true, color: [0.5 * k, 0.9 * k, 1.6 * k, 1] });
    }
    // dizzy stars when the guard is broken
    if (this.brokenT > 0) {
      for (let i = 0; i < 3; i++) {
        const a = this.t * 6 + (i * Math.PI * 2) / 3;
        d.font.draw(d.b, '★', x + Math.cos(a) * 16, this.body.y - 10 + Math.sin(a) * 5, 14, { align: 0.5, color: [1, 0.9, 0.2, 1] });
      }
    }
  }
}
