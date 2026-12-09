import shaderCode from '../shaders/sprite.wgsl?raw';
import type { Region } from './atlas';

const FLOATS = 16; // pos2 size2 uv4 color4 extra4
const STRIDE = FLOATS * 4;

export interface DrawOpts {
  color?: [number, number, number, number];
  rot?: number;
  flip?: boolean;
  flash?: number;
  screen?: boolean;
  additive?: boolean;
}

const WHITE: [number, number, number, number] = [1, 1, 1, 1];

/** Pipelines (normal + additive) for one render target format. */
export class SpritePipelines {
  readonly normal: GPURenderPipeline;
  readonly additive: GPURenderPipeline;
  readonly layout: GPUBindGroupLayout;

  constructor(device: GPUDevice, format: GPUTextureFormat) {
    const module = device.createShaderModule({ label: 'sprite', code: shaderCode });
    this.layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      ],
    });
    const pl = device.createPipelineLayout({ bindGroupLayouts: [this.layout] });
    const attrs: GPUVertexAttribute[] = [
      { shaderLocation: 0, offset: 0, format: 'float32x2' },
      { shaderLocation: 1, offset: 8, format: 'float32x2' },
      { shaderLocation: 2, offset: 16, format: 'float32x4' },
      { shaderLocation: 3, offset: 32, format: 'float32x4' },
      { shaderLocation: 4, offset: 48, format: 'float32x4' },
    ];
    const make = (blend: GPUBlendState, label: string) =>
      device.createRenderPipeline({
        label,
        layout: pl,
        vertex: { module, entryPoint: 'vs', buffers: [{ arrayStride: STRIDE, stepMode: 'instance', attributes: attrs }] },
        fragment: { module, entryPoint: 'fs', targets: [{ format, blend }] },
        primitive: { topology: 'triangle-strip' },
      });
    this.normal = make(
      {
        color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
        alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
      },
      `sprite-normal-${format}`,
    );
    this.additive = make(
      {
        color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
        alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' },
      },
      `sprite-add-${format}`,
    );
  }
}

/**
 * A layer of sprites. Collects instances on the CPU every frame, uploads them
 * with one writeBuffer and draws normal sprites then additive (glow) sprites.
 */
export class SpriteBatch {
  private device: GPUDevice;
  private pipes: SpritePipelines;
  private capacity: number;
  private data: Float32Array<ArrayBuffer>;
  private addData: Float32Array<ArrayBuffer>;
  private count = 0;
  private addCount = 0;
  private buffer: GPUBuffer;
  readonly uniform: GPUBuffer;
  private uniformData: Float32Array<ArrayBuffer> = new Float32Array(8);
  private bindGroup: GPUBindGroup;

  constructor(device: GPUDevice, pipes: SpritePipelines, atlas: GPUTexture, sampler: GPUSampler, capacity = 12000) {
    this.device = device;
    this.pipes = pipes;
    this.capacity = capacity;
    this.data = new Float32Array(capacity * FLOATS);
    this.addData = new Float32Array(capacity * FLOATS);
    this.buffer = device.createBuffer({
      label: 'sprite-instances',
      size: capacity * 2 * STRIDE,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    this.uniform = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.bindGroup = device.createBindGroup({
      layout: pipes.layout,
      entries: [
        { binding: 0, resource: { buffer: this.uniform } },
        { binding: 1, resource: sampler },
        { binding: 2, resource: atlas.createView() },
      ],
    });
  }

  get spriteCount() {
    return this.count + this.addCount;
  }

  begin(viewW: number, viewH: number, camX: number, camY: number, shakeX = 0, shakeY = 0, time = 0) {
    this.count = 0;
    this.addCount = 0;
    const u = this.uniformData;
    u[0] = viewW;
    u[1] = viewH;
    u[2] = camX;
    u[3] = camY;
    u[4] = shakeX;
    u[5] = shakeY;
    u[6] = time;
    this.device.queue.writeBuffer(this.uniform, 0, u);
  }

  /** Draw region centered at (x,y) with size w×h (defaults to region size). */
  draw(r: Region, x: number, y: number, w = r.w, h = r.h, o?: DrawOpts) {
    const add = !!o?.additive;
    const arr = add ? this.addData : this.data;
    const n = add ? this.addCount : this.count;
    if (n >= this.capacity) return;
    const c = o?.color ?? WHITE;
    let i = n * FLOATS;
    arr[i++] = x;
    arr[i++] = y;
    arr[i++] = w;
    arr[i++] = h;
    arr[i++] = r.u0;
    arr[i++] = r.v0;
    arr[i++] = r.u1;
    arr[i++] = r.v1;
    arr[i++] = c[0];
    arr[i++] = c[1];
    arr[i++] = c[2];
    arr[i++] = c[3];
    arr[i++] = o?.rot ?? 0;
    arr[i++] = o?.screen ? 1 : 0;
    arr[i++] = o?.flip ? 1 : 0;
    arr[i++] = o?.flash ?? 0;
    if (add) this.addCount++;
    else this.count++;
  }

  /** Axis-aligned rect from top-left corner (uses a solid white region). */
  rect(white: Region, x: number, y: number, w: number, h: number, color: [number, number, number, number], screen = false, additive = false) {
    this.draw(white, x + w / 2, y + h / 2, w, h, { color, screen, additive });
  }

  flush(pass: GPURenderPassEncoder) {
    if (this.count + this.addCount === 0) return;
    const q = this.device.queue;
    if (this.count > 0) q.writeBuffer(this.buffer, 0, this.data, 0, this.count * FLOATS);
    if (this.addCount > 0) q.writeBuffer(this.buffer, this.capacity * STRIDE, this.addData, 0, this.addCount * FLOATS);
    pass.setBindGroup(0, this.bindGroup);
    pass.setVertexBuffer(0, this.buffer);
    if (this.count > 0) {
      pass.setPipeline(this.pipes.normal);
      pass.draw(4, this.count, 0, 0);
    }
    if (this.addCount > 0) {
      pass.setPipeline(this.pipes.additive);
      pass.draw(4, this.addCount, 0, this.capacity);
    }
  }
}
