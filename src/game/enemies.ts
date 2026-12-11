import { key } from './input';
import { PK } from '../gpu/particles';
import { TILE } from './level';
import { type Body, groundBelow, makeBody, moveBody, overlap, wallAt } from './physics';
import type { World } from './world';

const GRAV = 1900;

export type HitResult = 'hit' | 'deflected' | 'executed' | 'ignored';

export abstract class Enemy {
  body: Body;
  hp: number;
  maxHp: number;
  facing = -1;
  flash = 0;
  dead = false;
  remove = false;
  hittable = true;
  t = Math.random() * 10;
  stun = 0; // short hit-stun
  staggerT = 0; // long stagger after a parry / guard break → open for an execution
  /** called in by a boss (removed when the fight resets) */
  summoned = false;
  abstract score: number;
  contactDmg = 1;

  constructor(x: number, y: number, w: number, h: number, hp: number) {
    this.body = makeBody(x, y, w, h);
    this.hp = hp;
    this.maxHp = hp;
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

  stagger(w: World, t: number) {
    this.staggerT = t;
    this.flash = 1;
    w.hint('stagger', `Враг оглушён! Бей катаной (${key('attack')}) — КАЗНЬ одним ударом`);
  }

  hit(w: World, dmg: number, dir: number, knock: number, _heavy = false): HitResult {
    if (this.staggerT > 0) {
      w.execute(this);
      this.die(w, true);
      return 'executed';
    }
    this.hp -= dmg;
    this.flash = 1;
    this.stun = 0.3;
    this.body.vx = dir * knock;
    this.body.vy = Math.min(this.body.vy, -knock * 0.6);
    if (this.hp <= 0) this.die(w);
    return 'hit';
  }

  die(w: World, executed = false) {
    if (this.dead) return;
    this.dead = true;
    this.remove = true;
    const pts = executed ? this.score * 2 : this.score;
    w.player.score += pts;
    w.explode(this.cx, this.cy, 1);
    w.floatText(executed ? `КАЗНЬ +${pts}` : `+${pts}`, this.cx, this.body.y - 10, [1, 0.9, 0.3]);
    const r = Math.random();
    if (r < (executed ? 0.5 : 0.3)) w.spawnPickup('yarn', this.cx, this.cy);
    else if (r < (executed ? 0.8 : 0.45)) w.spawnPickup('fish', this.cx, this.cy);
  }

  baseUpdate(w: World, dt: number) {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt * 5);
    this.stun = Math.max(0, this.stun - dt);
    this.staggerT = Math.max(0, this.staggerT - dt);
    // contact damage (blockable, never parryable)
    const p = w.player;
    if (this.contactDmg > 0 && !p.dead && this.staggerT <= 0) {
      const a = this.body;
      const b = p.body;
      if (overlap(a.x + 4, a.y + 4, a.w - 8, a.h - 8, b.x, b.y, b.w, b.h)) w.hurtPlayer(this.contactDmg, this.cx, { contact: true });
    }
  }

  /** Stars + pulsing outline while staggered. */
  drawStagger(w: World, topY: number) {
    if (this.staggerT <= 0) return;
    const d = w.gfx;
    for (let i = 0; i < 3; i++) {
      const a = this.t * 6 + (i * Math.PI * 2) / 3;
      d.font.draw(d.b, '★', this.cx + Math.cos(a) * 18, topY - 8 + Math.sin(a) * 6, 16, { align: 0.5, color: [1, 0.9, 0.2, 1] });
    }
    const k = 0.8 + 0.4 * Math.sin(this.t * 20);
    d.b.draw(d.R('glow'), this.cx, this.cy, this.body.w * 2.4, this.body.h * 2, { additive: true, color: [1.2 * k, 0.9 * k, 0.2 * k, 1] });
  }

  abstract update(w: World, dt: number): void;
  abstract draw(w: World): void;
}

// ------------------------------------------------------------------ Крысопанк

export class Rat extends Enemy {
  score = 200;
  state: 'patrol' | 'chase' | 'wind' | 'swing' | 'rest' | 'guard' = 'patrol';
  stateT = 0;
  swingDone = false;
  guardCd = 0;
  lastAttackSeen = -1;

  constructor(x: number, feetY: number) {
    super(x - 14, feetY - 40, 28, 40, 3);
  }

  hit(w: World, dmg: number, dir: number, knock: number, heavy = false): HitResult {
    // a guarding rat deflects light hits from the front
    if (this.state === 'guard' && this.staggerT <= 0 && dir === -this.facing) {
      if (heavy) {
        w.audio.play('guardbreak');
        w.popup('ПРОБИЛ!', this.cx, this.body.y - 20, 0.9);
        w.particles.burst(this.cx - this.facing * -10, this.cy - 6, 30, 380, [1.6, 1.6, 2.0], { size: 2.4 });
        this.set('rest');
        this.stagger(w, 1.4);
        return 'hit';
      }
      w.deflect(this.cx + this.facing * 14, this.cy - 8);
      return 'deflected';
    }
    const r = super.hit(w, dmg, dir, knock, heavy);
    if (r === 'hit' && this.state !== 'rest') this.set('rest');
    return r;
  }

  update(w: World, dt: number) {
    this.baseUpdate(w, dt);
    this.guardCd = Math.max(0, this.guardCd - dt);
    const b = this.body;
    const p = w.player;
    this.stateT += dt;
    const dx = p.cx - this.cx;
    const dy = Math.abs(p.cy - this.cy);
    const sees = !p.dead && Math.abs(dx) < 240 && dy < 70;

    if (this.staggerT > 0 || this.stun > 0) {
      b.vx *= Math.pow(0.03, dt);
    } else {
      // react to the cat's swing by raising the pipe
      if (p.atk > 0 && p.attackId !== this.lastAttackSeen && (this.state === 'patrol' || this.state === 'chase' || this.state === 'rest')) {
        this.lastAttackSeen = p.attackId;
        const inFront = Math.abs(dx) < 110 && dy < 50;
        if (inFront && this.guardCd <= 0 && Math.random() < 0.4) {
          this.facing = dx > 0 ? 1 : -1;
          this.set('guard');
          this.guardCd = 2.6;
          w.hint('ratguard', 'Крыса в блоке — пробей тяжёлым 3-м ударом комбо или Неоновым разрезом');
        }
      }
      switch (this.state) {
        case 'patrol':
          b.vx = this.facing * 60;
          if (sees) this.set('chase');
          break;
        case 'chase':
          this.facing = dx > 0 ? 1 : -1;
          b.vx = this.facing * 150;
          if (Math.abs(dx) < 54 && dy < 50) this.startWind(w);
          else if (!sees && this.stateT > 1) this.set('patrol');
          break;
        case 'guard':
          b.vx = 0;
          this.facing = dx > 0 ? 1 : -1;
          // counter-attack right after guarding
          if (this.stateT > 0.9) {
            if (Math.abs(dx) < 70) this.startWind(w);
            else this.set('chase');
          }
          break;
        case 'wind':
          b.vx = 0;
          if (this.stateT > 0.45) {
            this.set('swing');
            this.swingDone = false;
            w.audio.play('swipe');
          }
          break;
        case 'swing': {
          b.vx = this.facing * 60;
          const hx = this.facing > 0 ? this.cx : this.cx - 46;
          if (!this.swingDone && this.stateT < 0.15 && overlap(hx, b.y, 46, b.h, p.body.x, p.body.y, p.body.w, p.body.h)) {
            const res = w.hurtPlayer(1, this.cx, { source: this, guardDmg: 34 });
            if (res !== 'none') this.swingDone = true;
            if (res === 'block') b.vx = -this.facing * 120;
          }
          if (this.stateT > 0.25) this.set('rest');
          break;
        }
        case 'rest':
          b.vx = 0;
          if (this.stateT > 0.6) this.set(sees ? 'chase' : 'patrol');
          break;
      }
      // turn at ledges / walls
      if (this.state === 'patrol' || this.state === 'chase') {
        const aheadX = this.facing > 0 ? b.x + b.w + 2 : b.x - 2;
        if (b.onGround && (!groundBelow(w.level, aheadX, b.y + b.h) || wallAt(w.level, aheadX, b.y + b.h - 8))) {
          if (this.state === 'patrol') this.facing *= -1;
          b.vx = 0;
        }
      }
    }
    b.vy = Math.min(b.vy + GRAV * dt, 900);
    moveBody(w.level, b, dt);
    if (b.y > w.level.rows * TILE) {
      this.dead = true;
      this.remove = true;
    }
  }

  private startWind(w: World) {
    this.set('wind');
    w.tell(this.cx + this.facing * 10, this.body.y - 2, false);
  }

  private set(s: Rat['state']) {
    this.state = s;
    this.stateT = 0;
  }

  draw(w: World) {
    const d = w.gfx;
    let name = `rat_walk_${Math.floor(this.t * (this.state === 'chase' ? 12 : 7)) % 4}`;
    if (this.stun > 0 || this.staggerT > 0) name = 'rat_hurt';
    else if (this.state === 'guard') name = 'rat_guard';
    else if (this.state === 'wind') name = 'rat_atk_0';
    else if (this.state === 'swing') name = 'rat_atk_1';
    else if (Math.abs(this.body.vx) < 5) name = 'rat_walk_0';
    d.b.draw(d.R(name), this.cx, this.feet - 27, 56, 56, { flip: this.facing < 0, flash: this.flash });
    d.b.draw(d.R('glow'), this.cx + this.facing * 14, this.feet - 37, 12, 12, { additive: true, color: [1.6, 0.2, 0.2, 1] });
    if (this.state === 'guard' && this.staggerT <= 0) {
      d.b.draw(d.R('glow'), this.cx + this.facing * 16, this.cy - 6, 30, 56, { additive: true, color: [0.5, 0.8, 1.8, 1] });
    }
    this.drawStagger(w, this.body.y);
  }
}

// ------------------------------------------------------------------ Дрон

export class Drone extends Enemy {
  score = 250;
  baseX: number;
  baseY: number;
  fireT = 1.5 + Math.random();
  warned = false;

  constructor(cx: number, cy: number) {
    super(cx - 20, cy - 12, 40, 24, 2);
    this.baseX = cx;
    this.baseY = cy;
    this.contactDmg = 1;
  }

  update(w: World, dt: number) {
    this.baseUpdate(w, dt);
    const b = this.body;
    const p = w.player;
    if (this.staggerT > 0) {
      // sparking, sinking slowly
      b.y += 20 * dt;
      if (Math.random() < 0.3) w.particles.burst(this.cx, this.cy, 2, 120, [2, 1.6, 0.6], { size: 1.6, life: 0.3 });
      return;
    }
    if (this.stun > 0) {
      b.x += b.vx * dt;
      b.y += b.vy * dt * 0.3;
      b.vx *= Math.pow(0.02, dt);
      b.vy *= Math.pow(0.02, dt);
      this.baseX += (this.cx - this.baseX) * 0.1;
    } else {
      const tx = this.baseX + Math.sin(this.t * 0.8) * 110;
      const ty = this.baseY + Math.sin(this.t * 2.1) * 16;
      b.x += (tx - 20 - b.x) * Math.min(1, dt * 3);
      b.y += (ty - 12 - b.y) * Math.min(1, dt * 3);
    }
    const dx = p.cx - this.cx;
    this.facing = dx > 0 ? 1 : -1;
    this.fireT -= dt;
    const dist = Math.hypot(dx, p.cy - this.cy);
    const inView = dist < 460 && Math.abs(w.cam.x + 480 - this.cx) < 520 && !p.dead;
    if (this.fireT < 0.45 && !this.warned && inView) {
      this.warned = true;
      w.tell(this.cx + this.facing * 6, this.cy, false);
    }
    if (this.fireT <= 0) {
      this.fireT = 2.2;
      this.warned = false;
      if (inView) {
        const s = 250;
        w.spawnProjectile({ kind: 'plasma', x: this.cx, y: this.cy + 10, vx: (dx / dist) * s, vy: ((p.cy - this.cy - 10) / dist) * s, hostile: true, dmg: 1, life: 3, r: 8, owner: this });
        w.audio.play('zap');
      }
    }
  }

  draw(w: World) {
    const d = w.gfx;
    const tilt = Math.max(-0.3, Math.min(0.3, this.body.vx * 0.002)) + Math.sin(this.t * 2) * 0.05;
    d.b.draw(d.R(`drone_${Math.floor(this.t * 20) % 2}`), this.cx, this.cy, 52, 36, { flip: this.facing < 0, rot: this.staggerT > 0 ? 0.5 : tilt, flash: this.flash });
    const warn = this.fireT < 0.45 ? 2.5 : 1.2;
    d.b.draw(d.R('glow'), this.cx + this.facing * 5, this.cy - 1, 18, 18, { additive: true, color: [warn, 0.2, 0.3, 1] });
    this.drawStagger(w, this.body.y);
  }
}

// ------------------------------------------------------------------ Турель

export class Turret extends Enemy {
  score = 300;
  aim = Math.PI;
  fireT = 1.5;
  burst = 0;
  burstT = 0;

  constructor(cx: number, feetY: number) {
    super(cx - 20, feetY - 28, 40, 28, 4);
    this.contactDmg = 0;
  }

  hit(w: World, dmg: number, dir: number, knock: number, heavy = false): HitResult {
    const r = super.hit(w, dmg, dir, knock, heavy);
    this.body.vx = 0;
    this.body.vy = 0;
    return r;
  }

  update(w: World, dt: number) {
    this.baseUpdate(w, dt);
    if (this.staggerT > 0) {
      if (Math.random() < 0.2) w.particles.burst(this.cx, this.body.y, 2, 120, [2, 1.6, 0.6], { size: 1.6, life: 0.3 });
      return;
    }
    const p = w.player;
    const px = this.cx;
    const py = this.feet - 18;
    const want = Math.atan2(p.cy - py, p.cx - px);
    // clamp to upper hemisphere (+ a bit below horizon)
    let a = want;
    if (a > 0.35 && a < Math.PI / 2) a = 0.35;
    if (a >= Math.PI / 2 && a < Math.PI - 0.35) a = Math.PI - 0.35;
    let diff = a - this.aim;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.aim += diff * Math.min(1, dt * 4);
    const dist = Math.hypot(p.cx - px, p.cy - py);
    const prev = this.fireT;
    this.fireT -= dt;
    if (prev >= 0.5 && this.fireT < 0.5 && dist < 540 && !p.dead) w.tell(px + Math.cos(this.aim) * 30, py + Math.sin(this.aim) * 30, false);
    if (this.fireT <= 0 && dist < 540 && !p.dead) {
      this.fireT = 2.6;
      this.burst = 3;
      this.burstT = 0;
    }
    if (this.burst > 0) {
      this.burstT -= dt;
      if (this.burstT <= 0) {
        this.burst--;
        this.burstT = 0.15;
        const s = 330;
        w.spawnProjectile({ kind: 'plasma', x: px + Math.cos(this.aim) * 30, y: py + Math.sin(this.aim) * 30, vx: Math.cos(this.aim) * s, vy: Math.sin(this.aim) * s, hostile: true, dmg: 1, life: 2.5, r: 7, owner: this });
        w.particles.burst(px + Math.cos(this.aim) * 32, py + Math.sin(this.aim) * 32, 6, 200, [2, 0.6, 0.3], { size: 2, life: 0.2, dir: this.aim, spread: 0.8 });
        w.audio.play('zap');
      }
    }
  }

  draw(w: World) {
    const d = w.gfx;
    const px = this.cx;
    const py = this.feet - 18;
    d.b.draw(d.R('turret_gun'), px + Math.cos(this.aim) * 15, py + Math.sin(this.aim) * 15, 34, 12, { rot: this.aim, flash: this.flash });
    d.b.draw(d.R('turret_base'), px, this.feet - 15, 44, 30, { flash: this.flash });
    const warn = this.fireT < 0.5 || this.burst > 0 ? 2.5 : 1;
    d.b.draw(d.R('glow'), px, this.feet - 18, 16, 16, { additive: true, color: [warn, 0.2, 0.3, 1] });
    this.drawStagger(w, this.body.y - 6);
  }
}

// ------------------------------------------------------------------ РОБОПЁС-9000 (boss)

type BossState =
  | 'wait'
  | 'intro'
  | 'talk'
  | 'idle'
  | 'run'
  | 'chargePrep'
  | 'charge'
  | 'stun'
  | 'jumpPrep'
  | 'jump'
  | 'firePrep'
  | 'fire'
  | 'bitePrep'
  | 'bite'
  | 'dying';

export class Boss extends Enemy {
  readonly name = 'РОБОПЁС-9000';
  score = 5000;
  state: BossState = 'wait';
  stateT = 0;
  phase2 = false;
  last = '';
  spawnX: number;
  biteDone = false;

  constructor(cx: number, feetY: number) {
    super(cx - 60, feetY - 96, 120, 96, 40);
    this.spawnX = cx;
    this.hittable = false;
    this.contactDmg = 0;
  }

  get active() {
    return this.state !== 'wait' && this.state !== 'intro' && this.state !== 'talk' && this.state !== 'dying';
  }

  begin() {
    this.state = 'intro';
    this.stateT = 0;
    this.body.y = -200;
    this.body.vy = 0;
  }

  private set(s: BossState) {
    this.state = s;
    this.stateT = 0;
  }

  stagger(w: World, t: number) {
    super.stagger(w, t);
    this.set('stun'); // stays stunned while staggerT > 0
  }

  hit(w: World, dmg: number, _dir: number, _knock: number, _heavy = false): HitResult {
    if (!this.active) return 'ignored';
    let d = this.state === 'stun' ? dmg * 2 : dmg;
    if (this.staggerT > 0) {
      // execution on the boss: a huge chunk instead of an instant kill
      d = 6;
      this.staggerT = 0;
      w.execute(this);
      this.set('idle');
    }
    this.hp -= d;
    this.flash = 1;
    if (!this.phase2 && this.hp <= this.maxHp / 2) {
      this.phase2 = true;
      w.audio.play('roar');
      w.glitch = 1;
      w.shake(12);
      w.popup('ЯРОСТЬ!', this.cx, this.body.y - 30, 1.3);
    }
    if (this.hp <= 0) {
      this.hp = 0;
      this.set('dying');
      this.hittable = false;
      this.contactDmg = 0;
      w.audio.play('roar');
      w.player.score += this.score;
    }
    return d === 6 ? 'executed' : 'hit';
  }

  update(w: World, dt: number) {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt * 5);
    this.staggerT = Math.max(0, this.staggerT - dt);
    this.stateT += dt;
    const b = this.body;
    const p = w.player;
    const dx = p.cx - this.cx;
    const fast = this.phase2 ? 1.35 : 1;

    switch (this.state) {
      case 'wait':
        return;
      case 'intro':
        b.vy += GRAV * dt;
        moveBody(w.level, b, dt, true);
        if (b.onGround) {
          w.shake(16);
          w.audio.play('boom');
          w.audio.play('roar');
          w.particles.burst(this.cx, this.feet, 60, 500, [1.2, 0.8, 1.6], { kind: PK.Glow, size: 10, life: 0.8, dir: -Math.PI / 2, spread: 3 });
          w.say('ГАВ! Котам вход воспрещён!', () => ({ x: this.cx + 30, y: this.body.y - 10 }), 2.4);
          this.set('talk');
        }
        return;
      case 'talk':
        this.facing = dx > 0 ? 1 : -1;
        if (this.stateT > 2.4 && this.stateT - dt <= 2.4) w.say('Я не просто кот. Я — Пухомех!', () => ({ x: p.cx, y: p.body.y - 10 }), 2.2);
        if (this.stateT > 4.6) {
          this.set('idle');
          this.hittable = true;
          w.bossActive = true;
          w.audio.music('boss');
          w.hint('boss', `Белая вспышка — удар можно парировать (${key('block')}). Красная — не блокируется: уклоняйся рывком (${key('dash')})!`);
        }
        return;
      case 'dying':
        b.vx = 0;
        if (Math.floor(this.stateT * 9) !== Math.floor((this.stateT - dt) * 9)) {
          w.explode(b.x + Math.random() * b.w, b.y + Math.random() * b.h, 0.8);
          w.shake(6);
        }
        if (this.stateT > 2.6) {
          w.explode(this.cx, this.cy, 2.5);
          w.shake(24);
          w.popup('КАБУМ!!!', this.cx, this.cy - 30, 1.8);
          this.dead = true;
          this.remove = true;
          w.onBossDefeated();
        }
        return;
    }

    this.contactDmg = this.state === 'stun' ? 0 : 1;

    switch (this.state) {
      case 'idle': {
        b.vx *= Math.pow(0.01, dt);
        this.facing = dx > 0 ? 1 : -1;
        if (this.stateT > 0.7 / fast) {
          const close = Math.abs(dx) < 180;
          const opts = close ? ['bite', 'bite', 'jump', 'charge'] : ['charge', 'jump', 'run'];
          if (this.phase2) opts.push('fire', close ? 'bite' : 'fire');
          let pick = opts[Math.floor(Math.random() * opts.length)];
          if (pick === this.last && pick !== 'bite') pick = opts[Math.floor(Math.random() * opts.length)];
          this.last = pick;
          if (pick === 'charge') {
            this.set('chargePrep');
            w.tell(this.cx + this.facing * 70, this.body.y + 10, true);
          } else if (pick === 'jump') {
            this.set('jumpPrep');
            w.tell(this.cx, this.body.y - 10, true);
          } else if (pick === 'fire') this.set('firePrep');
          else if (pick === 'bite') {
            this.set('bitePrep');
            w.tell(this.cx + this.facing * 80, this.feet - 78, false);
          } else this.set('run');
        }
        break;
      }
      case 'run':
        this.facing = dx > 0 ? 1 : -1;
        b.vx = this.facing * 150 * fast;
        if (this.stateT > 1.3) this.set('idle');
        else if (Math.abs(dx) < 150) {
          this.set('bitePrep');
          w.tell(this.cx + this.facing * 80, this.feet - 78, false);
        }
        break;
      case 'bitePrep':
        b.vx = 0;
        if (this.stateT > 0.55 / fast) {
          this.set('bite');
          this.biteDone = false;
          b.vx = this.facing * 260;
          w.audio.play('swipe');
        }
        break;
      case 'bite': {
        b.vx *= Math.pow(0.02, dt);
        const hx = this.facing > 0 ? this.cx + 30 : this.cx - 30 - 80;
        if (!this.biteDone && this.stateT < 0.2 && overlap(hx, this.feet - 100, 80, 70, p.body.x, p.body.y, p.body.w, p.body.h)) {
          const res = w.hurtPlayer(2, this.cx, { source: this, guardDmg: 55 });
          if (res !== 'none') this.biteDone = true;
        }
        if (this.stateT > 0.45 && this.state === 'bite') this.set('idle');
        break;
      }
      case 'chargePrep':
        b.vx = 0;
        this.facing = dx > 0 ? 1 : -1;
        if (Math.random() < 0.5) w.particles.burst(this.cx - this.facing * 40, this.feet, 2, 200, [1.5, 1.2, 0.8], { size: 3, dir: -Math.PI / 2 - this.facing * 0.8, spread: 0.6 });
        if (this.stateT > 0.65 / fast) {
          this.set('charge');
          w.audio.play('dash');
        }
        break;
      case 'charge':
        b.vx = this.facing * 560 * fast;
        if (Math.random() < 0.6) w.particles.burst(this.cx - this.facing * 50, this.feet - 4, 2, 120, [2, 0.7, 0.2], { size: 3, life: 0.4 });
        if (b.hitWall !== 0 || this.stateT > 2.5) {
          if (b.hitWall !== 0) {
            w.shake(14);
            w.audio.play('boom');
            w.popup('БДЫЩЬ!', this.cx + this.facing * 60, this.cy - 20, 1.2);
            w.particles.burst(this.cx + this.facing * 60, this.cy, 40, 500, [1.6, 1.4, 1.0], { kind: PK.Debris, size: 4, life: 1.2 });
            this.set('stun');
          } else this.set('idle');
        }
        break;
      case 'stun':
        b.vx = 0;
        if (this.stateT > 1.4 / fast && this.staggerT <= 0) this.set('idle');
        break;
      case 'jumpPrep':
        b.vx = 0;
        if (this.stateT > 0.45 / fast) {
          this.set('jump');
          b.vy = -950;
          b.vx = Math.max(-420, Math.min(420, dx / 1.0));
          w.audio.play('jump');
        }
        break;
      case 'jump':
        if (b.onGround && this.stateT > 0.1) {
          w.shake(16);
          w.audio.play('boom');
          w.popup('БУМ!', this.cx, this.feet - 40, 1.3);
          for (const dir of [-1, 1]) {
            w.spawnProjectile({ kind: 'shock', x: this.cx + dir * 60, y: this.feet - 15, vx: dir * 380 * fast, vy: 0, hostile: true, dmg: 1, life: 4, r: 14, owner: this, unblockable: true });
          }
          w.particles.burst(this.cx, this.feet, 50, 450, [1.2, 0.9, 1.8], { kind: PK.Glow, size: 9, life: 0.7, dir: -Math.PI / 2, spread: 2.6 });
          b.vx = 0;
          this.set('idle');
        }
        break;
      case 'firePrep':
        b.vx = 0;
        this.facing = dx > 0 ? 1 : -1;
        if (this.stateT > 0.6) {
          this.set('fire');
          const n = 5;
          for (let i = 0; i < n; i++) {
            const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.35;
            w.spawnProjectile({ kind: 'missile', x: this.cx + this.facing * 70, y: this.body.y + 10, vx: Math.cos(a) * 380 + this.facing * 60, vy: Math.sin(a) * 380, hostile: true, dmg: 1, life: 4, r: 8, owner: this });
          }
          w.audio.play('zap');
          w.audio.play('throw');
        }
        break;
      case 'fire':
        if (this.stateT > 0.9) this.set('idle');
        break;
    }

    if (this.state !== 'jump') b.vy = Math.min(b.vy + GRAV * dt, 1000);
    else b.vy += GRAV * dt;
    moveBody(w.level, b, dt, true); // the boss ignores one-way platforms

    // phase 2 smoke
    if (this.phase2 && Math.random() < 0.3) {
      w.particles.emit(this.cx - 20 + Math.random() * 40, this.body.y + 10, (Math.random() - 0.5) * 30, -60, 0.25, 0.22, 0.3, 0.6, 1.2, 10, PK.Glow);
    }

    // body contact: the charge can't be blocked, the rest can
    if (this.contactDmg > 0 && !p.dead && overlap(b.x + 8, b.y + 10, b.w - 16, b.h - 10, p.body.x, p.body.y, p.body.w, p.body.h)) {
      if (this.state === 'charge') w.hurtPlayer(2, this.cx, { unblockable: true });
      else w.hurtPlayer(1, this.cx, { contact: true });
    }
  }

  frameName(): string {
    switch (this.state) {
      case 'run':
      case 'charge':
        return this.state === 'charge' ? `dog_run_${Math.floor(this.t * 16) % 4}` : `dog_run_${Math.floor(this.t * 9) % 4}`;
      case 'chargePrep':
      case 'jumpPrep':
        return 'dog_prep';
      case 'bitePrep':
        return 'dog_charge';
      case 'jump':
        return 'dog_jump';
      case 'firePrep':
      case 'fire':
      case 'bite':
        return 'dog_fire';
      case 'stun':
      case 'dying':
        return 'dog_hurt';
      case 'talk':
        return this.stateT < 2.4 ? 'dog_fire' : `dog_idle_${Math.floor(this.t * 2) % 2}`;
      default:
        return `dog_idle_${Math.floor(this.t * 2) % 2}`;
    }
  }

  draw(w: World) {
    if (this.state === 'wait') return;
    const d = w.gfx;
    const shakeX = this.state === 'dying' || this.state === 'chargePrep' ? (Math.random() - 0.5) * 6 : 0;
    const tint: [number, number, number, number] = this.phase2 ? [1.15, 0.8, 0.85, 1] : [1, 1, 1, 1];
    d.b.draw(d.R(this.frameName()), this.cx + shakeX, this.feet - 56, 170, 124, { flip: this.facing < 0, flash: this.flash, color: tint });
    if (this.state !== 'stun' && this.state !== 'dying') {
      d.b.draw(d.R('glow'), this.cx + this.facing * 63, this.feet - 100, 64, 22, { additive: true, color: [2, 0.2, 0.4, 1] });
    }
    d.b.draw(d.R('glow'), this.cx - this.facing * 14, this.feet - 58, 40, 40, { additive: true, color: [2, 0.9, 0.2, 1] });
    if (this.state === 'firePrep') {
      const k = this.stateT / 0.6;
      d.b.draw(d.R('glow'), this.cx + this.facing * 80, this.feet - 82, 30 + k * 40, 30 + k * 40, { additive: true, color: [2.5, 0.4, 0.6, 1] });
    }
    if (this.staggerT > 0) {
      this.drawStagger(w, this.body.y);
    } else if (this.state === 'stun') {
      for (let i = 0; i < 3; i++) {
        const a = this.t * 5 + (i * Math.PI * 2) / 3;
        d.font.draw(d.b, '★', this.cx + this.facing * 50 + Math.cos(a) * 26, this.body.y - 4 + Math.sin(a) * 8, 18, { align: 0.5, color: [1, 0.9, 0.2, 1] });
      }
    }
  }
}
