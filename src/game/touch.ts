// On-screen controls for phones and tablets: a floating stick on the left half,
// action buttons on the right. Uses pointer events, so multi-touch works
// (hold БЛОК + tap УДАР = Неоновый разрез).

import { type Action, type Input, touchMode } from './input';

interface Btn {
  el: HTMLElement;
  act: Action;
}

const STICK_R = 56; // px, max knob travel
const DEAD = 0.3;

export class TouchControls {
  private root: HTMLDivElement;
  private base: HTMLDivElement;
  private knob: HTMLDivElement;
  private btns: Btn[] = [];
  /** pointerId → what it controls */
  private ptrs = new Map<number, { kind: 'stick'; x0: number; y0: number; x: number; y: number } | { kind: 'btn'; act: Action | null }>();
  private playing = false;
  private triedFullscreen = false;

  constructor(private input: Input) {
    const root = document.createElement('div');
    root.id = 'touch';
    root.innerHTML = `
      <div class="stick-base"><div class="stick-knob"></div></div>
      <div class="tbtn big" data-act="attack" style="--x:128px;--y:18px">УДАР</div>
      <div class="tbtn big" data-act="jump" style="--x:24px;--y:52px">ПРЫЖОК</div>
      <div class="tbtn" data-act="block" style="--x:150px;--y:110px">БЛОК</div>
      <div class="tbtn" data-act="dash" style="--x:44px;--y:148px">РЫВОК</div>
      <div class="tbtn small" data-act="throw" style="--x:218px;--y:30px">КЛУБОК</div>
      <div class="tbtn pause" data-act="pause">II</div>
      <div class="tbtn mute" data-act="mute">♪</div>
      <div class="tbtn hints" data-act="hints">?</div>`;
    document.body.appendChild(root);
    this.root = root;
    this.base = root.querySelector('.stick-base')!;
    this.knob = root.querySelector('.stick-knob')!;
    for (const el of root.querySelectorAll<HTMLElement>('.tbtn')) this.btns.push({ el, act: el.dataset.act as Action });

    root.addEventListener('pointerdown', (e) => this.down(e));
    root.addEventListener('pointermove', (e) => this.move(e));
    root.addEventListener('pointerup', (e) => this.up(e));
    root.addEventListener('pointercancel', (e) => this.up(e));
    root.addEventListener('contextmenu', (e) => e.preventDefault());

    // switch to touch mode the moment a finger touches the screen
    window.addEventListener('touchstart', () => this.enable(), { passive: true, capture: true });
    if (matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches) this.enable();
  }

  private enable() {
    if (!touchMode.on) {
      touchMode.on = true;
      document.body.classList.add('touch');
    }
  }

  /** Movement/action buttons only show during play; menus are tap-anywhere. */
  setPlaying(p: boolean) {
    // keyboard took over (or a finger came back) → show/hide the overlay
    if (document.body.classList.contains('touch') !== touchMode.on) document.body.classList.toggle('touch', touchMode.on);
    if (p === this.playing) return;
    this.playing = p;
    this.root.classList.toggle('playing', p);
    if (!p) {
      this.ptrs.clear();
      this.sync();
    }
  }

  private btnAt(x: number, y: number): Btn | null {
    for (const b of this.btns) {
      if (!this.playing && b.act !== 'pause' && b.act !== 'mute' && b.act !== 'hints') continue;
      const r = b.el.getBoundingClientRect();
      // generous hit box (thumbs are fat)
      const pad = 10;
      if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) return b;
    }
    return null;
  }

  private down(e: PointerEvent) {
    e.preventDefault();
    this.enable();
    this.goFullscreen();
    try {
      this.root.setPointerCapture(e.pointerId);
    } catch {
      /* pointer already gone (or synthetic) — events still reach the overlay */
    }
    const b = this.btnAt(e.clientX, e.clientY);
    if (b) {
      if (b.act === 'pause' || b.act === 'mute' || b.act === 'hints') {
        this.input.tap(b.act);
        this.ptrs.set(e.pointerId, { kind: 'btn', act: null });
      } else this.ptrs.set(e.pointerId, { kind: 'btn', act: b.act });
    } else if (!this.playing) {
      // menus: tap anywhere = start / continue
      this.input.tap('start');
      this.ptrs.set(e.pointerId, { kind: 'btn', act: null });
    } else if (e.clientX < window.innerWidth * 0.5) {
      this.ptrs.set(e.pointerId, { kind: 'stick', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY });
    } else {
      this.ptrs.set(e.pointerId, { kind: 'btn', act: null });
    }
    this.sync();
  }

  private move(e: PointerEvent) {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    if (p.kind === 'stick') {
      p.x = e.clientX;
      p.y = e.clientY;
      // drag the base along if the thumb runs away
      const dx = p.x - p.x0;
      const dy = p.y - p.y0;
      const d = Math.hypot(dx, dy);
      if (d > STICK_R * 1.4) {
        const k = (d - STICK_R * 1.4) / d;
        p.x0 += dx * k;
        p.y0 += dy * k;
      }
    } else if (p.act) {
      // slide between action buttons
      const b = this.btnAt(e.clientX, e.clientY);
      if (b && b.act !== 'pause' && b.act !== 'mute' && b.act !== 'hints') p.act = b.act;
    }
    this.sync();
  }

  private up(e: PointerEvent) {
    if (!this.ptrs.delete(e.pointerId)) return;
    this.sync();
  }

  private sync() {
    const held = new Set<Action>();
    let stick: { x0: number; y0: number; x: number; y: number } | null = null;
    for (const p of this.ptrs.values()) {
      if (p.kind === 'stick') stick = p;
      else if (p.act) held.add(p.act);
    }
    if (stick) {
      const dx = (stick.x - stick.x0) / STICK_R;
      const dy = (stick.y - stick.y0) / STICK_R;
      if (dx < -DEAD) held.add('left');
      if (dx > DEAD) held.add('right');
      if (dy > 0.65 && Math.abs(dx) < 0.9) held.add('down');
      if (dy < -0.65 && Math.abs(dx) < 0.9) held.add('up');
      const d = Math.hypot(dx, dy);
      const k = d > 1 ? 1 / d : 1;
      this.base.style.display = 'block';
      this.base.style.transform = `translate(${stick.x0}px, ${stick.y0}px)`;
      this.knob.style.transform = `translate(${dx * k * STICK_R}px, ${dy * k * STICK_R}px)`;
    } else {
      this.base.style.display = 'none';
    }
    for (const b of this.btns) b.el.classList.toggle('on', held.has(b.act));
    this.input.setVirtual(held);
  }

  private goFullscreen() {
    if (this.triedFullscreen) return;
    this.triedFullscreen = true;
    const el = document.documentElement;
    if (!el.requestFullscreen || document.fullscreenElement) return;
    el.requestFullscreen({ navigationUI: 'hide' })
      .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
      .catch(() => {});
  }
}
