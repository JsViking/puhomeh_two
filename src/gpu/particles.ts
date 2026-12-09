import simCode from '../shaders/particles_sim.wgsl?raw';
import drawCode from '../shaders/particles_draw.wgsl?raw';

const FLOATS = 16;
const STRIDE = FLOATS * 4;

export const enum PK {
  Spark = 0,
  Glow = 1,
  Rain = 2,
  Debris = 3,
  Trail = 4,
}

/** Compute-shader particle system (rain is fully GPU-side; bursts come from the CPU). */
export class Particles {
  readonly total: number;
  readonly rainCount: number;
  private device: GPUDevice;
  private buffer: GPUBuffer;
  private simUniform: GPUBuffer;
  private simData: Float32Array<ArrayBuffer> = new Float32Array(12);
  private simPipeline: GPUComputePipeline;
  private simBind: GPUBindGroup;
  private drawPipeline: GPURenderPipeline;
  private drawBind: GPUBindGroup;
  private pending: Float32Array<ArrayBuffer>;
  private pendingCount = 0;
  private ring: number;
  rainOn = true;
  wind = -120;

  constructor(device: GPUDevice, format: GPUTextureFormat, globals: GPUBuffer, total = 49152, rainCount = 3000) {
    this.device = device;
    this.total = total;
    this.rainCount = rainCount;
    this.ring = rainCount;
    this.pending = new Float32Array(8192 * FLOATS);
    this.buffer = device.createBuffer({
      label: 'particles',
      size: total * STRIDE,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    this.simUniform = device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });

    const simModule = device.createShaderModule({ label: 'particles-sim', code: simCode });
    this.simPipeline = device.createComputePipeline({
      label: 'particles-sim',
      layout: 'auto',
      compute: { module: simModule, entryPoint: 'simulate' },
    });
    this.simBind = device.createBindGroup({
      layout: this.simPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.simUniform } },
        { binding: 1, resource: { buffer: this.buffer } },
      ],
    });

    const drawModule = device.createShaderModule({ label: 'particles-draw', code: drawCode });
    this.drawPipeline = device.createRenderPipeline({
      label: 'particles-draw',
      layout: 'auto',
      vertex: { module: drawModule, entryPoint: 'vs' },
      fragment: {
        module: drawModule,
        entryPoint: 'fs',
        targets: [
          {
            format,
            blend: {
              color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
              alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' },
            },
          },
        ],
      },
      primitive: { topology: 'triangle-strip' },
    });
    this.drawBind = device.createBindGroup({
      layout: this.drawPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: globals } },
        { binding: 1, resource: { buffer: this.buffer } },
      ],
    });
  }

  emit(
    x: number,
    y: number,
    vx: number,
    vy: number,
    r: number,
    g: number,
    b: number,
    a: number,
    life: number,
    size: number,
    kind: PK,
  ) {
    if (this.pendingCount * FLOATS >= this.pending.length) return;
    const p = this.pending;
    let i = this.pendingCount * FLOATS;
    p[i++] = x;
    p[i++] = y;
    p[i++] = vx;
    p[i++] = vy;
    p[i++] = r;
    p[i++] = g;
    p[i++] = b;
    p[i++] = a;
    p[i++] = life;
    p[i++] = life;
    p[i++] = size;
    p[i++] = kind;
    p[i++] = 0;
    p[i++] = 0;
    p[i++] = 0;
    p[i++] = 0;
    this.pendingCount++;
  }

  /** Radial burst helper. */
  burst(x: number, y: number, n: number, speed: number, color: [number, number, number], opts: { life?: number; size?: number; kind?: PK; spread?: number; dir?: number; alpha?: number } = {}) {
    const life = opts.life ?? 0.6;
    const size = opts.size ?? 3;
    const kind = opts.kind ?? PK.Spark;
    const spread = opts.spread ?? Math.PI * 2;
    const dir = opts.dir ?? 0;
    const alpha = opts.alpha ?? 1;
    for (let i = 0; i < n; i++) {
      const a = dir + (Math.random() - 0.5) * spread;
      const s = speed * (0.3 + Math.random() * 0.9);
      this.emit(x, y, Math.cos(a) * s, Math.sin(a) * s, color[0], color[1], color[2], alpha, life * (0.5 + Math.random() * 0.7), size * (0.6 + Math.random() * 0.8), kind);
    }
  }

  /** Upload pending bursts and dispatch the compute shader. */
  update(encoder: GPUCommandEncoder, dt: number, time: number, camX: number, camY: number, viewW: number, viewH: number, floorY: number) {
    const q = this.device.queue;
    // copy pending into ring (split at wrap)
    let remaining = this.pendingCount;
    let src = 0;
    const ringSize = this.total - this.rainCount;
    while (remaining > 0) {
      const room = this.total - this.ring;
      const n = Math.min(remaining, room, ringSize);
      q.writeBuffer(this.buffer, this.ring * STRIDE, this.pending, src * FLOATS, n * FLOATS);
      this.ring += n;
      if (this.ring >= this.total) this.ring = this.rainCount;
      src += n;
      remaining -= n;
    }
    this.pendingCount = 0;

    const d = this.simData;
    d[0] = Math.min(dt, 1 / 20);
    d[1] = time;
    d[2] = this.rainCount;
    d[3] = this.rainOn ? 1 : 0;
    d[4] = camX;
    d[5] = camY;
    d[6] = viewW;
    d[7] = viewH;
    d[8] = this.wind;
    d[9] = floorY;
    q.writeBuffer(this.simUniform, 0, d);

    const pass = encoder.beginComputePass({ label: 'particles-sim' });
    pass.setPipeline(this.simPipeline);
    pass.setBindGroup(0, this.simBind);
    pass.dispatchWorkgroups(Math.ceil(this.total / 64));
    pass.end();
  }

  draw(pass: GPURenderPassEncoder) {
    pass.setPipeline(this.drawPipeline);
    pass.setBindGroup(0, this.drawBind);
    pass.draw(4, this.total);
  }
}
