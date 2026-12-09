import code from '../shaders/background.wgsl?raw';
import { VIEW_H, VIEW_W } from './device';

export class Background {
  private pipeline: GPURenderPipeline;
  private uniform: GPUBuffer;
  private bind: GPUBindGroup;
  private data: Float32Array<ArrayBuffer> = new Float32Array(8);
  private device: GPUDevice;

  constructor(device: GPUDevice, format: GPUTextureFormat) {
    this.device = device;
    const module = device.createShaderModule({ label: 'background', code });
    this.pipeline = device.createRenderPipeline({
      label: 'background',
      layout: 'auto',
      vertex: { module, entryPoint: 'vs' },
      fragment: { module, entryPoint: 'fs', targets: [{ format }] },
      primitive: { topology: 'triangle-list' },
    });
    this.uniform = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.bind = device.createBindGroup({
      layout: this.pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: this.uniform } }],
    });
  }

  draw(pass: GPURenderPassEncoder, targetW: number, targetH: number, camX: number, camY: number, time: number, tint: number) {
    const d = this.data;
    d[0] = VIEW_W;
    d[1] = VIEW_H;
    d[2] = targetW;
    d[3] = targetH;
    d[4] = camX;
    d[5] = camY;
    d[6] = time;
    d[7] = tint;
    this.device.queue.writeBuffer(this.uniform, 0, d);
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.bind);
    pass.draw(3);
  }
}
