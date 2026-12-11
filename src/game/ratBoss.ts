// ДОН ШМЫГ — head of the Hvostini rat family, boss of level 1.
//
// Phase 1: rides a golden throne-walker — claw strike (parry it!), ram (red, dodge),
//          cheese-bomb cannon (parry the bombs back), calls his boys for help.
// Phase 2: the walker blows up, the Don fights on foot — switchblade lunges
//          (parryable), cheese bombs, and he dives into pipes to pop out elsewhere.
// At 0 HP he doesn't die: he begs, and the interrogation scene starts.

import { PK } from '../gpu/particles';
import { type HitResult, Enemy, Rat } from './enemies';
import { key } from './input';
import { moveBody, overlap } from './physics';
import type { World } from './world';

const GRAV = 1900;
const BOMB_G = 900;
const PHASE2_HP = 18;

type St =
  | 'wait'
  | 'intro'
  | 'talk'
  | 'idle'
  | 'walk'
  | 'clawPrep'
  | 'claw'
  | 'ramPrep'
  | 'ram'
  | 'cannonPrep'
  | 'cannon'
  | 'summon'
  | 'stun'
  | 'eject'
  | 'ridle'
  | 'run'
  | 'stabPrep'
  | 'stab'
  | 'throwPrep'
  | 'throw'
  | 'hide'
  | 'pop'
  | 'beg'
  | 'flee';

export class RatBoss extends Enemy {
  readonly name = 'ДОН ШМЫГ';
  score = 6000;
  state: St = 'wait';
  stateT = 0;
  /** on foot (the walker is destroyed) */
  phase2 = false;
  spawnX: number;
  private last = '';
  private hitDone = false;
  private walkPh = 0;
  private summonCd = 4;
  private wreckX = 0;
  private pipeIdx = -1;
  private talkStep = 0;

  constructor(cx: number, feetY: number) {
    super(cx - 55, feetY - 150, 110, 150, 40);
    this.spawnX = cx;
    this.hittable = false;
    this.contactDmg = 0;
  }

  get active() {
    return !['wait', 'intro', 'talk', 'eject', 'beg', 'flee', 'hide'].includes(this.state);
  }

  begin() {
    this.set('intro');
    this.body.y = -260;
    this.body.vy = 0;
  }

  private set(s: St) {
    this.state = s;
    this.stateT = 0;
    this.hitDone = false;
  }

  stagger(w: World, t: number) {
    if (!this.active) return;
    super.stagger(w, t);
    this.set('stun');
  }

  hit(w: World, dmg: number, _dir: number, _knock: number, _heavy = false): HitResult {
    if (!this.active) return 'ignored';
    let d = this.state === 'stun' ? dmg * 2 : dmg;
    let executed = false;
    if (this.staggerT > 0) {
      d = 6;
      executed = true;
      this.staggerT = 0;
      w.execute(this);
      this.set(this.phase2 ? 'ridle' : 'idle');
    }
    this.hp -= d;
    this.flash = 1;
    w.audio.play(this.phase2 ? 'hurt' : 'hit');
    if (!this.phase2 && this.hp <= PHASE2_HP) {
      this.hp = Math.max(this.hp, 1);
      this.startEject(w);
    } else if (this.phase2 && this.hp <= 0) {
      this.hp = 0;
      this.set('beg');
      this.hittable = false;
      this.contactDmg = 0;
      this.body.vx = 0;
      w.player.score += this.score;
      w.onBossDefeated();
    }
    return executed ? 'executed' : 'hit';
  }

  /** Called by the interrogation scene: dive into the nearest pipe and vanish. */
  flee(w: World) {
    this.set('flee');
    w.popup('ШМЫГ!', this.cx, this.body.y - 20, 1.2);
    w.particles.burst(this.cx, this.feet - 10, 30, 260, [0.8, 0.8, 0.9], { kind: PK.Glow, size: 12, life: 0.7 });
    w.audio.play('dash');
  }

  private startEject(w: World) {
    this.set('eject');
    this.hittable = false;
    this.contactDmg = 0;
    this.body.vx = 0;
    w.audio.play('roar');
    w.glitch = 1;
    w.shake(10);
    w.popup('ТРОН ГОРИТ!', this.cx, this.body.y - 10, 1.2);
    // his boys run for it
    for (const e of w.enemies) if (e.summoned && !e.dead) e.die(w);
  }

  private say(w: World, text: string, life = 2.4) {
    w.say(text, () => ({ x: this.cx + 10, y: this.body.y - 6 }), life);
  }

  private pipes(w: World) {
    return w.pipes;
  }

  update(w: World, dt: number) {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt * 5);
    this.staggerT = Math.max(0, this.staggerT - dt);
    this.summonCd -= dt;
    this.stateT += dt;
    const b = this.body;
    const p = w.player;
    const dx = p.cx - this.cx;
    const rage = this.phase2 ? 1.2 : this.hp < 30 ? 1.12 : 1;

    switch (this.state) {
      case 'wait':
        return;
      case 'intro':
        b.vy += GRAV * dt;
        moveBody(w.level, b, dt, true);
        if (b.onGround) {
          w.shake(18);
          w.audio.play('boom');
          w.popup('БУМ!', this.cx, this.feet - 30, 1.4);
          w.particles.burst(this.cx, this.feet, 60, 500, [1.6, 1.2, 0.5], { kind: PK.Glow, size: 10, life: 0.8, dir: -Math.PI / 2, spread: 3 });
          this.set('talk');
          this.talkStep = 0;
        }
        return;
      case 'talk': {
        this.facing = dx > 0 ? 1 : -1;
        const lines: [who: 'don' | 'cat', text: string][] = [
          ['don', 'Кто пустил кота в мою сыроварню?!'],
          ['cat', 'Где жители Усатовки, Шмыг?'],
          ['don', 'Ха! Ребята, порвите эту подушку!'],
        ];
        const at = this.talkStep * 2.3;
        if (this.talkStep < lines.length && this.stateT >= at) {
          const [who, text] = lines[this.talkStep];
          if (who === 'don') this.say(w, text, 2.3);
          else w.say(text, () => ({ x: p.cx, y: p.body.y - 10 }), 2.3);
          this.talkStep++;
        }
        if (this.stateT > lines.length * 2.3) {
          this.set('idle');
          this.hittable = true;
          w.bossActive = true;
          w.audio.music('boss');
          w.hint('boss', `Белая вспышка — удар можно парировать (${key('block')}). Красная — не блокируется: уклоняйся рывком (${key('dash')})!`);
          this.summonCd = 1.5;
        }
        return;
      }
      case 'eject':
        if (Math.floor(this.stateT * 10) !== Math.floor((this.stateT - dt) * 10) && this.stateT < 1.3) {
          w.explode(b.x + Math.random() * b.w, b.y + 20 + Math.random() * (b.h - 40), 0.8);
          w.shake(6);
        }
        if (this.stateT >= 1.3 && this.stateT - dt < 1.3) {
          // the walker blows up, the Don flies out
          w.explode(this.cx, this.cy, 2.4);
          w.shake(22);
          w.popup('КАБУМ!', this.cx, this.cy - 40, 1.7);
          w.audio.play('boom');
          this.wreckX = this.cx;
          this.phase2 = true;
          const feet = this.feet;
          b.w = 40;
          b.h = 56;
          b.x = this.wreckX - 20;
          b.y = feet - 150;
          b.vy = -700;
          b.vx = Math.sign(dx || 1) * 160;
        }
        if (this.phase2) {
          b.vy += GRAV * dt;
          moveBody(w.level, b, dt);
          if (b.onGround && this.stateT > 1.5) {
            b.vx = 0;
            if (this.stateT > 1.6 && this.stateT - dt <= 1.6) {
              w.popup('ПЛЮХ!', this.cx, this.feet - 20, 0.9);
              this.say(w, 'Мой трон! Ты знаешь, сколько он стоил?!', 2.6);
            }
            if (this.stateT > 3.3) {
              this.set('ridle');
              this.hittable = true;
              this.contactDmg = 1;
            }
          }
        }
        return;
      case 'beg':
        b.vx *= Math.pow(0.01, dt);
        b.vy = Math.min(b.vy + GRAV * dt, 1000);
        moveBody(w.level, b, dt);
        if (Math.random() < 0.04) w.particles.emit(this.cx + 12, this.body.y, 0, -40, 0.9, 0.9, 1, 0.5, 0.8, 6, PK.Glow);
        return;
      case 'flee':
        if (this.stateT > 0.1) {
          this.dead = true;
          this.remove = true;
        }
        return;
    }

    this.contactDmg = this.state === 'stun' ? 0 : 1;
    if (this.phase2) this.updateFoot(w, dt, dx, rage);
    else this.updateWalker(w, dt, dx, rage);
  }

  // ---------------------------------------------------------------- phase 1: the walker

  private updateWalker(w: World, dt: number, dx: number, rage: number) {
    const b = this.body;
    const p = w.player;
    switch (this.state) {
      case 'idle': {
        b.vx *= Math.pow(0.01, dt);
        this.facing = dx > 0 ? 1 : -1;
        if (this.stateT > 0.75 / rage) {
          const close = Math.abs(dx) < 200;
          const opts = close ? ['claw', 'claw', 'ram', 'cannon'] : ['walk', 'cannon', 'ram', 'cannon'];
          const boys = w.enemies.filter((e) => e.summoned && !e.dead).length;
          if (this.summonCd <= 0 && boys < 2) opts.push('summon', 'summon');
          let pick = opts[Math.floor(Math.random() * opts.length)];
          if (pick === this.last && pick !== 'claw') pick = opts[Math.floor(Math.random() * opts.length)];
          this.last = pick;
          if (pick === 'claw') {
            this.set('clawPrep');
            w.tell(this.cx + this.facing * 95, this.feet - 95, false);
          } else if (pick === 'ram') {
            this.set('ramPrep');
            w.tell(this.cx + this.facing * 60, this.feet - 60, true);
          } else if (pick === 'cannon') this.set('cannonPrep');
          else if (pick === 'summon') this.set('summon');
          else this.set('walk');
        }
        break;
      }
      case 'walk':
        this.facing = dx > 0 ? 1 : -1;
        b.vx = this.facing * 115 * rage;
        this.walkPh += dt * 7;
        if (this.stateT > 1.4) this.set('idle');
        else if (Math.abs(dx) < 190) {
          this.set('clawPrep');
          w.tell(this.cx + this.facing * 95, this.feet - 95, false);
        }
        break;
      case 'clawPrep':
        b.vx = 0;
        if (this.stateT > 0.6 / rage) {
          this.set('claw');
          b.vx = this.facing * 260;
          w.audio.play('swipe');
        }
        break;
      case 'claw': {
        b.vx *= Math.pow(0.02, dt);
        this.walkPh += dt * 6;
        const hx = this.facing > 0 ? this.cx + 30 : this.cx - 30 - 100;
        if (!this.hitDone && this.stateT < 0.22 && overlap(hx, this.feet - 120, 100, 90, p.body.x, p.body.y, p.body.w, p.body.h)) {
          const res = w.hurtPlayer(2, this.cx, { source: this, guardDmg: 50 });
          if (res !== 'none') this.hitDone = true;
        }
        if (this.stateT > 0.5 && this.state === 'claw') this.set('idle');
        break;
      }
      case 'ramPrep':
        b.vx = 0;
        this.facing = dx > 0 ? 1 : -1;
        if (Math.random() < 0.6) w.particles.burst(this.cx - this.facing * 40, this.feet - 70, 2, 160, [0.9, 0.9, 1], { kind: PK.Glow, size: 8, dir: -Math.PI / 2, spread: 0.8, life: 0.5 });
        if (this.stateT > 0.7 / rage) {
          this.set('ram');
          w.audio.play('dash');
        }
        break;
      case 'ram':
        b.vx = this.facing * 520 * rage;
        this.walkPh += dt * 16;
        if (Math.random() < 0.6) w.particles.burst(this.cx - this.facing * 50, this.feet - 4, 2, 120, [2, 0.7, 0.2], { size: 3, life: 0.4 });
        if (b.hitWall !== 0 || this.stateT > 2.4) {
          if (b.hitWall !== 0) {
            w.shake(14);
            w.audio.play('boom');
            w.popup('БДЫЩЬ!', this.cx + this.facing * 60, this.cy - 20, 1.2);
            w.particles.burst(this.cx + this.facing * 60, this.cy, 40, 500, [1.6, 1.4, 1.0], { kind: PK.Debris, size: 4, life: 1.2 });
            this.set('stun');
          } else this.set('idle');
        }
        break;
      case 'cannonPrep':
        b.vx = 0;
        this.facing = dx > 0 ? 1 : -1;
        if (this.stateT > 0.55) {
          this.set('cannon');
          const n = this.hp < 30 ? 4 : 3;
          for (let i = 0; i < n; i++) this.lob(w, this.cx - this.facing * 34, this.body.y + 20, p.cx + (i - (n - 1) / 2) * 70, 0.75 + i * 0.18);
          w.audio.play('throw');
          w.audio.play('boom');
          w.popup('ПУФ!', this.cx - this.facing * 40, this.body.y, 0.8);
        }
        break;
      case 'cannon':
        if (this.stateT > 0.8) this.set('idle');
        break;
      case 'summon':
        b.vx = 0;
        if (this.stateT >= 0.05 && this.stateT - dt < 0.05) this.say(w, 'Ребята! Взять кота!', 1.8);
        if (this.stateT > 0.7) {
          const arena = w.panel;
          for (const side of [0, 1]) {
            const x = side ? arena.c1 * 32 - 90 : arena.c0 * 32 + 90;
            const r = new Rat(x, 60);
            r.summoned = true;
            r.facing = side ? -1 : 1;
            w.enemies.push(r);
          }
          w.audio.play('meow');
          this.summonCd = 11;
          this.set('idle');
        }
        break;
      case 'stun':
        b.vx = 0;
        if (this.stateT > 1.4 / rage && this.staggerT <= 0) this.set('idle');
        break;
    }
    b.vy = Math.min(b.vy + GRAV * dt, 1000);
    moveBody(w.level, b, dt, true);
    if (this.state !== 'walk' && this.state !== 'ram' && this.state !== 'claw') this.walkPh += (Math.round(this.walkPh / Math.PI) * Math.PI - this.walkPh) * Math.min(1, dt * 8);

    // body contact: the ram can't be blocked
    if (this.contactDmg > 0 && !p.dead && overlap(b.x + 10, b.y + 40, b.w - 20, b.h - 40, p.body.x, p.body.y, p.body.w, p.body.h)) {
      if (this.state === 'ram') w.hurtPlayer(2, this.cx, { unblockable: true });
      else w.hurtPlayer(1, this.cx, { contact: true });
    }
  }

  /** Throw a cheese bomb that lands at tx after `time` seconds. */
  private lob(w: World, x: number, y: number, tx: number, time: number) {
    const ty = this.feet - 10;
    const vx = (tx - x) / time;
    const vy = (ty - y - 0.5 * BOMB_G * time * time) / time;
    w.spawnProjectile({ kind: 'cheese', x, y, vx, vy, hostile: true, dmg: 1, life: 5, r: 11, owner: this });
  }

  // ---------------------------------------------------------------- phase 2: on foot

  private updateFoot(w: World, dt: number, dx: number, rage: number) {
    const b = this.body;
    const p = w.player;
    let grav = true;
    switch (this.state) {
      case 'ridle': {
        b.vx *= Math.pow(0.001, dt);
        this.facing = dx > 0 ? 1 : -1;
        if (this.stateT > 0.5 / rage) {
          const close = Math.abs(dx) < 130 && Math.abs(p.cy - this.cy) < 80;
          const opts = close ? ['stab', 'stab', 'hide', 'throw'] : ['run', 'throw', 'hide', 'run'];
          let pick = opts[Math.floor(Math.random() * opts.length)];
          if (pick === this.last && pick !== 'stab') pick = opts[Math.floor(Math.random() * opts.length)];
          this.last = pick;
          if (pick === 'stab') this.startStab(w);
          else if (pick === 'throw') this.set('throwPrep');
          else if (pick === 'hide') this.startHide(w);
          else this.set('run');
        }
        break;
      }
      case 'run':
        this.facing = dx > 0 ? 1 : -1;
        b.vx = this.facing * 230;
        if (this.stateT > 1.1) this.set('ridle');
        else if (Math.abs(dx) < 110 && Math.abs(p.cy - this.cy) < 80) this.startStab(w);
        break;
      case 'stabPrep':
        b.vx = 0;
        if (this.stateT > 0.45 / rage) {
          this.set('stab');
          b.vx = this.facing * 420;
          w.audio.play('swipe');
        }
        break;
      case 'stab': {
        b.vx *= Math.pow(0.01, dt);
        const hx = this.facing > 0 ? this.cx + 6 : this.cx - 6 - 56;
        if (!this.hitDone && this.stateT < 0.22 && overlap(hx, this.feet - 50, 56, 36, p.body.x, p.body.y, p.body.w, p.body.h)) {
          const res = w.hurtPlayer(1, this.cx, { source: this, guardDmg: 30 });
          if (res !== 'none') this.hitDone = true;
        }
        if (this.stateT > 0.4 && this.state === 'stab') this.set('ridle');
        break;
      }
      case 'throwPrep':
        b.vx = 0;
        this.facing = dx > 0 ? 1 : -1;
        if (this.stateT > 0.35) {
          this.set('throw');
          for (let i = 0; i < 2; i++) this.lob(w, this.cx + this.facing * 10, this.body.y + 4, p.cx + (i ? 50 : -30) * this.facing, 0.6 + i * 0.2);
          w.audio.play('throw');
        }
        break;
      case 'throw':
        if (this.stateT > 0.45) this.set('ridle');
        break;
      case 'hide': {
        grav = false;
        b.vx = 0;
        b.vy = 0;
        const pp = this.pipes(w)[this.pipeIdx];
        if (pp && this.stateT > 0.55 && Math.random() < 0.5) {
          w.particles.emit(pp.x + (Math.random() - 0.5) * 20, pp.y - 46, 0, -90, 0.9, 1.4, 1.0, 0.7, 0.5, 8, PK.Glow);
        }
        if (pp && this.stateT > 0.95) {
          // pop out of the pipe
          b.x = pp.x - b.w / 2;
          b.y = pp.y - 46 - b.h;
          b.vy = -640;
          b.vx = Math.sign(p.cx - pp.x || 1) * 110;
          this.facing = p.cx > pp.x ? 1 : -1;
          this.hittable = true;
          this.contactDmg = 1;
          w.audio.play('boing');
          w.popup('ОП!', pp.x, pp.y - 70, 0.8);
          this.set('pop');
        }
        break;
      }
      case 'pop':
        if (b.onGround && this.stateT > 0.15) {
          b.vx = 0;
          if (Math.random() < 0.55) this.set('throwPrep');
          else this.set('ridle');
        }
        break;
      case 'stun':
        b.vx = 0;
        if (this.stateT > 1.2 && this.staggerT <= 0) this.set('ridle');
        break;
    }
    if (grav) {
      b.vy = Math.min(b.vy + GRAV * dt, 1000);
      moveBody(w.level, b, dt);
    }
    if (this.state === 'run') this.walkPh += dt * 14;

    if (this.contactDmg > 0 && this.hittable && !p.dead && overlap(b.x + 6, b.y + 10, b.w - 12, b.h - 10, p.body.x, p.body.y, p.body.w, p.body.h)) {
      w.hurtPlayer(1, this.cx, { contact: true });
    }
  }

  private startStab(w: World) {
    this.set('stabPrep');
    w.tell(this.cx + this.facing * 34, this.feet - 34, false);
  }

  private startHide(w: World) {
    const pipes = this.pipes(w);
    if (!pipes.length) return this.set('throwPrep');
    // jump into the nearest pipe? no — he just vanishes in a puff: "ШМЫГ!"
    w.popup('ШМЫГ!', this.cx, this.body.y - 20, 1.0);
    w.particles.burst(this.cx, this.feet - 20, 24, 240, [0.8, 0.8, 0.9], { kind: PK.Glow, size: 12, life: 0.6 });
    w.audio.play('dash');
    let i = Math.floor(Math.random() * pipes.length);
    if (i === this.pipeIdx) i = (i + 1) % pipes.length;
    // prefer a pipe that isn't right next to the player
    if (Math.abs(pipes[i].x - w.player.cx) < 80) i = (i + 2) % pipes.length;
    this.pipeIdx = i;
    this.hittable = false;
    this.contactDmg = 0;
    this.set('hide');
  }

  // ---------------------------------------------------------------- drawing

  private donFrame(): string {
    switch (this.state) {
      case 'run':
        return `don_run_${Math.floor(this.walkPh / (Math.PI / 2)) % 4}`;
      case 'stabPrep':
        return 'don_stab_prep';
      case 'stab':
        return 'don_stab';
      case 'throwPrep':
      case 'throw':
        return 'don_throw';
      case 'stun':
      case 'eject':
        return 'don_hurt';
      case 'beg':
      case 'flee':
        return 'don_beg';
      case 'pop':
        return 'don_hurt';
      default:
        return this.flash > 0.5 ? 'don_hurt' : `don_idle_${Math.floor(this.t * 2.5) % 2}`;
    }
  }

  draw(w: World) {
    if (this.state === 'wait') return;
    const d = w.gfx;
    const R = d.R;
    const f = this.facing;
    const flip = f < 0;

    if (this.phase2) {
      // the wreck stays and smokes
      d.b.draw(R('mech_wreck'), this.wreckX, this.feetGround(w) - 30, 150, 60);
      if (Math.random() < 0.25) w.particles.emit(this.wreckX + (Math.random() - 0.5) * 80, this.feetGround(w) - 40, (Math.random() - 0.5) * 20, -50, 0.25, 0.22, 0.28, 0.6, 1.4, 12, PK.Glow);
      if (this.state === 'hide' || this.state === 'flee') return;
      const shake = this.state === 'stabPrep' ? (Math.random() - 0.5) * 3 : 0;
      d.b.draw(R(this.donFrame()), this.cx + shake, this.feet - 36, 76, 76, { flip, flash: this.flash });
      this.drawStagger(w, this.body.y);
      return;
    }

    // ---- phase 1: legs, hull, the Don on his throne, claw arm
    const shakeX = this.state === 'ramPrep' || this.state === 'eject' ? (Math.random() - 0.5) * 5 : 0;
    const cx = this.cx + shakeX;
    const feet = this.feet;
    const hipY = feet - 78;
    const tint: [number, number, number, number] = this.hp < 30 ? [1.12, 0.85, 0.85, 1] : [1, 1, 1, 1];
    const o = { flash: this.flash, color: tint };
    for (const leg of [1, 0]) {
      const ph = this.walkPh + leg * Math.PI;
      const hipX = cx + (leg ? -22 : 22) * f;
      const stride = Math.sin(ph) * 26;
      const lift = Math.max(0, Math.cos(ph)) * (this.state === 'walk' || this.state === 'ram' ? 14 : 0);
      const footX = hipX + stride * f;
      const footY = feet - 8 - lift;
      // two-bone IK, knee bends backwards (bird legs)
      const L1 = 42;
      const L2 = 44;
      const vx = footX - hipX;
      const vy = footY - hipY;
      const dist = Math.min(L1 + L2 - 0.5, Math.hypot(vx, vy));
      const a = Math.atan2(vy, vx);
      const k = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist))));
      const ta = a + k * f;
      const kneeX = hipX + Math.cos(ta) * L1;
      const kneeY = hipY + Math.sin(ta) * L1;
      const sa = Math.atan2(footY - kneeY, footX - kneeX);
      const dark: [number, number, number, number] = leg ? [0.7, 0.7, 0.78, 1] : tint;
      d.b.draw(R('mech_thigh'), (hipX + kneeX) / 2, (hipY + kneeY) / 2, 18, 48, { rot: ta - Math.PI / 2, flash: this.flash, color: dark });
      d.b.draw(R('mech_shin'), (kneeX + footX) / 2, (kneeY + footY) / 2, 16, 52, { rot: sa - Math.PI / 2, flash: this.flash, color: dark });
      d.b.draw(R('mech_foot'), footX + 6 * f, footY + 1, 46, 16, { flip, flash: this.flash, color: dark });
    }
    const bodyY = feet - 116;
    // the Don on the throne (behind the hull's front)
    const yell = this.state === 'summon' || this.state === 'clawPrep' || this.state === 'talk' || this.state === 'ramPrep';
    d.b.draw(R(yell ? 'don_seat_1' : 'don_seat_0'), cx - 14 * f, bodyY - 12, 76, 76, { flip, flash: this.flash });
    d.b.draw(R('mech_body'), cx, bodyY + 4, 140, 88, { flip, ...o });
    // claw arm, pivot at the front of the hull
    const armA = this.state === 'clawPrep' ? -0.9 : this.state === 'claw' ? 0.1 : this.state === 'stun' ? 1.0 : 0.6 + Math.sin(this.t * 2) * 0.05;
    const sx = cx + 52 * f;
    const sy = bodyY + 26;
    const L = 40;
    const ax = sx + Math.cos(armA) * L * f;
    const ay = sy + Math.sin(armA) * L;
    d.b.draw(R(this.state === 'clawPrep' ? 'mech_arm_1' : 'mech_arm_0'), ax, ay, 92, 34, { flip, rot: armA * f, ...o });
    // headlight + cannon glow
    d.b.draw(R('glow'), cx + 50 * f, bodyY + 22, 40, 22, { additive: true, color: [2, 0.25, 0.35, 1] });
    if (this.state === 'cannonPrep') {
      const kk = this.stateT / 0.55;
      d.b.draw(R('glow'), cx - 40 * f, bodyY - 30, 20 + kk * 40, 20 + kk * 40, { additive: true, color: [2.4, 1.6, 0.3, 1] });
    }
    if (this.staggerT > 0) this.drawStagger(w, this.body.y + 20);
    else if (this.state === 'stun') {
      for (let i = 0; i < 3; i++) {
        const a = this.t * 5 + (i * Math.PI * 2) / 3;
        d.font.draw(d.b, '★', cx + Math.cos(a) * 30, bodyY - 50 + Math.sin(a) * 8, 18, { align: 0.5, color: [1, 0.9, 0.2, 1] });
      }
    }
  }

  private feetGround(w: World) {
    return w.arenaFloor;
  }
}
