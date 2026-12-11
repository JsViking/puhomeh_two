export type Action = 'left' | 'right' | 'up' | 'down' | 'jump' | 'attack' | 'block' | 'throw' | 'dash' | 'pause' | 'start' | 'mute' | 'fps' | 'hints';

// Layout: right hand on the arrows (movement), left hand on Z X C / A (actions).
// Uses KeyboardEvent.code, so it works the same on the Russian layout (Я Ч С / Ф).
const KEYMAP: Record<string, Action[]> = {
  ArrowLeft: ['left'],
  ArrowRight: ['right'],
  ArrowUp: ['up', 'jump'],
  ArrowDown: ['down'],
  KeyZ: ['jump'],
  Space: ['jump'],
  KeyX: ['attack'],
  KeyS: ['block'],
  KeyC: ['throw'],
  KeyA: ['dash'],
  ShiftLeft: ['dash'],
  ShiftRight: ['dash'],
  // alternative right-hand cluster for those who move with the left hand
  KeyJ: ['attack'],
  KeyK: ['throw'],
  KeyL: ['dash'],
  KeyU: ['block'],
  Escape: ['pause'],
  KeyP: ['pause'],
  Enter: ['start'],
  NumpadEnter: ['start'],
  KeyM: ['mute'],
  KeyF: ['fps'],
  KeyH: ['hints'],
};

// gamepad (standard mapping)
const PAD: [number, Action][] = [
  [0, 'jump'],
  [2, 'attack'],
  [3, 'throw'],
  [1, 'dash'],
  [5, 'dash'],
  [4, 'block'],
  [6, 'block'],
  [9, 'pause'],
  [9, 'start'],
  [0, 'start'],
  [14, 'left'],
  [15, 'right'],
  [12, 'up'],
  [13, 'down'],
];

/** Anything that can drive the cat: real input or a cutscene script. */
export interface Controls {
  down(a: Action): boolean;
  pressed(a: Action): boolean;
  consume(a: Action): void;
}

/** true while the player is using the on-screen touch controls */
export const touchMode = { on: false };

const KEY_LABEL: Partial<Record<Action, [string, string]>> = {
  attack: ['X', 'УДАР'],
  block: ['S', 'БЛОК'],
  dash: ['A', 'РЫВОК'],
  throw: ['C', 'КЛУБОК'],
  jump: ['Z', 'ПРЫЖОК'],
};
/** Player settings that survive a reload. */
const HINTS_KEY = 'kotiki.hints';
export const settings = {
  hints: (() => {
    try {
      return localStorage.getItem(HINTS_KEY) !== 'off';
    } catch {
      return true;
    }
  })(),
  setHints(on: boolean) {
    this.hints = on;
    try {
      localStorage.setItem(HINTS_KEY, on ? 'on' : 'off');
    } catch {
      /* private mode */
    }
  },
};

/** Name of the control for an action, for hints: "S" on keyboard, "БЛОК" on touch. */
export function key(a: Action): string {
  const l = KEY_LABEL[a];
  return l ? l[touchMode.on ? 1 : 0] : a;
}

export class Input implements Controls {
  private virtual = new Set<Action>();
  private keys = new Set<Action>();
  private queued = new Set<Action>();
  private just = new Set<Action>();
  private pad = new Set<Action>();
  private padPrev = new Set<Action>();
  onFirstInput: (() => void) | null = null;

  constructor(target: Window) {
    target.addEventListener('keydown', (e) => {
      const acts = KEYMAP[e.code];
      if (!acts) return;
      e.preventDefault();
      touchMode.on = false;
      this.onFirstInput?.();
      if (e.repeat) return;
      for (const a of acts) {
        this.keys.add(a);
        this.queued.add(a);
      }
    });
    target.addEventListener('keyup', (e) => {
      const acts = KEYMAP[e.code];
      if (!acts) return;
      for (const a of acts) this.keys.delete(a);
    });
    target.addEventListener('blur', () => this.keys.clear());
    target.addEventListener('pointerdown', () => this.onFirstInput?.());
  }

  /** Call once per fixed update: moves queued presses into "just pressed". */
  poll() {
    this.just = this.queued;
    this.queued = new Set();
    // gamepad
    this.padPrev = this.pad;
    this.pad = new Set();
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp) continue;
      for (const [btn, act] of PAD) if (gp.buttons[btn]?.pressed) this.pad.add(act);
      const ax = gp.axes[0] ?? 0;
      const ay = gp.axes[1] ?? 0;
      if (ax < -0.4) this.pad.add('left');
      if (ax > 0.4) this.pad.add('right');
      if (ay < -0.6) this.pad.add('up');
      if (ay > 0.6) this.pad.add('down');
    }
    for (const a of this.pad) {
      if (!this.padPrev.has(a)) {
        this.just.add(a);
        this.onFirstInput?.();
      }
    }
  }

  down(a: Action) {
    return this.keys.has(a) || this.pad.has(a) || this.virtual.has(a);
  }
  /** On-screen controls: the full set of actions currently held. */
  setVirtual(held: Set<Action>) {
    for (const a of held) if (!this.virtual.has(a)) this.queued.add(a);
    this.virtual = new Set(held);
    this.onFirstInput?.();
  }
  /** A one-shot press (tap) without holding. */
  tap(a: Action) {
    this.queued.add(a);
    this.onFirstInput?.();
  }
  pressed(a: Action) {
    return this.just.has(a);
  }
  /** consume a press so it doesn't fire twice in one tick */
  consume(a: Action) {
    this.just.delete(a);
  }
}
