// Procedural texture atlas: everything is drawn with Canvas2D at startup and
// uploaded once to a single GPU texture (so all sprites go through one draw call).

export interface Region {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  /** size in world pixels */
  w: number;
  h: number;
}

/** Art is drawn at ART_SCALE× the world size so it stays crisp on HiDPI panels. */
export const ART_SCALE = 2;
const PAD = 3;

export class AtlasBuilder {
  readonly size: number;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly regions = new Map<string, Region>();
  private x = PAD;
  private y = PAD;
  private rowH = 0;

  constructor(size = 4096) {
    this.size = size;
    this.canvas = document.createElement('canvas');
    this.canvas.width = size;
    this.canvas.height = size;
    const ctx = this.canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) throw new Error('2D canvas unavailable');
    this.ctx = ctx;
  }

  /**
   * Reserve a cell of worldW×worldH world pixels and draw into it.
   * The draw callback receives a context already scaled by ART_SCALE with the
   * origin at the cell's top-left corner, so it can draw in world units.
   */
  add(name: string, worldW: number, worldH: number, draw: (ctx: CanvasRenderingContext2D) => void, scale = ART_SCALE): Region {
    const pw = Math.ceil(worldW * scale);
    const ph = Math.ceil(worldH * scale);
    if (this.x + pw + PAD > this.size) {
      this.x = PAD;
      this.y += this.rowH + PAD;
      this.rowH = 0;
    }
    if (this.y + ph + PAD > this.size) throw new Error(`Atlas overflow at ${name}`);
    const px = this.x;
    const py = this.y;
    this.x += pw + PAD;
    this.rowH = Math.max(this.rowH, ph);

    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, pw, ph);
    ctx.clip();
    ctx.translate(px, py);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    draw(ctx);
    ctx.restore();

    // inset UVs by half a texel to avoid bleeding with linear filtering
    const r: Region = {
      u0: (px + 0.5) / this.size,
      v0: (py + 0.5) / this.size,
      u1: (px + pw - 0.5) / this.size,
      v1: (py + ph - 0.5) / this.size,
      w: worldW,
      h: worldH,
    };
    this.regions.set(name, r);
    return r;
  }

  get(name: string): Region {
    const r = this.regions.get(name);
    if (!r) throw new Error(`Missing atlas region "${name}"`);
    return r;
  }

  upload(device: GPUDevice): GPUTexture {
    const tex = device.createTexture({
      label: 'atlas',
      size: [this.size, this.size],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    });
    device.queue.copyExternalImageToTexture(
      { source: this.canvas },
      { texture: tex, premultipliedAlpha: true },
      [this.size, this.size],
    );
    return tex;
  }
}
