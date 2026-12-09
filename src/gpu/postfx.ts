import blurCode from '../shaders/post_blur.wgsl?raw';
import compCode from '../shaders/post_composite.wgsl?raw';

export const SCENE_FORMAT: GPUTextureFormat = 'rgba16float';

export interface PostParams {
  time: number;
  glitch: number;
  bloom: number;
  transition: number;
  damage: number;
  halftone: number;
  fade: number;
  desat: number;
}

/** Off-screen HDR scene target + bloom + final composite to the swapchain. */
export class PostFx {
  private device: GPUDevice;
  private sampler: GPUSampler;
  private brightPipe: GPURenderPipeline;
  private blurPipe: GPURenderPipeline;
  private compPipe: GPURenderPipeline;
  private uBright: GPUBuffer;
  private uBlurH: GPUBuffer;
  private uBlurV: GPUBuffer;
  private uComp: GPUBuffer;
  private compData: Float32Array<ArrayBuffer> = new Float32Array(12);

  scene!: GPUTexture;
  sceneView!: GPUTextureView;
  private prev!: GPUTexture;
  private bloomA!: GPUTexture;
  private bloomB!: GPUTexture;
  private bindBright!: GPUBindGroup;
  private bindBlurH!: GPUBindGroup;
  private bindBlurV!: GPUBindGroup;
  private bindComp!: GPUBindGroup;
  w = 0;
  h = 0;

  constructor(device: GPUDevice, outFormat: GPUTextureFormat) {
    this.device = device;
    this.sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
    const blurModule = device.createShaderModule({ label: 'post-blur', code: blurCode });
    const compModule = device.createShaderModule({ label: 'post-composite', code: compCode });
    const mk = (module: GPUShaderModule, entry: string, format: GPUTextureFormat) =>
      device.createRenderPipeline({
        label: `post-${entry}`,
        layout: 'auto',
        vertex: { module, entryPoint: 'vs' },
        fragment: { module, entryPoint: entry, targets: [{ format }] },
        primitive: { topology: 'triangle-list' },
      });
    this.brightPipe = mk(blurModule, 'bright', SCENE_FORMAT);
    this.blurPipe = mk(blurModule, 'blur', SCENE_FORMAT);
    this.compPipe = mk(compModule, 'composite', outFormat);
    const ub = () => device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.uBright = ub();
    this.uBlurH = ub();
    this.uBlurV = ub();
    this.uComp = ub();
  }

  resize(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    const d = this.device;
    this.scene?.destroy();
    this.prev?.destroy();
    this.bloomA?.destroy();
    this.bloomB?.destroy();
    this.scene = d.createTexture({
      label: 'scene',
      size: [w, h],
      format: SCENE_FORMAT,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    this.sceneView = this.scene.createView();
    this.prev = d.createTexture({
      label: 'prev-panel',
      size: [w, h],
      format: SCENE_FORMAT,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    const bw = Math.max(1, Math.floor(w / 4));
    const bh = Math.max(1, Math.floor(h / 4));
    const mkB = (label: string) =>
      d.createTexture({ label, size: [bw, bh], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    this.bloomA = mkB('bloomA');
    this.bloomB = mkB('bloomB');

    d.queue.writeBuffer(this.uBright, 0, new Float32Array([1 / w, 1 / h, 0, 0, 0.75, 0, 0, 0]));
    d.queue.writeBuffer(this.uBlurH, 0, new Float32Array([1 / bw, 1 / bh, 1, 0, 0, 0, 0, 0]));
    d.queue.writeBuffer(this.uBlurV, 0, new Float32Array([1 / bw, 1 / bh, 0, 1, 0, 0, 0, 0]));

    const bg = (pipe: GPURenderPipeline, tex: GPUTexture, u: GPUBuffer) =>
      d.createBindGroup({
        layout: pipe.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: this.sampler },
          { binding: 1, resource: tex.createView() },
          { binding: 2, resource: { buffer: u } },
        ],
      });
    this.bindBright = bg(this.brightPipe, this.scene, this.uBright);
    this.bindBlurH = bg(this.blurPipe, this.bloomA, this.uBlurH);
    this.bindBlurV = bg(this.blurPipe, this.bloomB, this.uBlurV);
    this.bindComp = d.createBindGroup({
      layout: this.compPipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: this.sampler },
        { binding: 1, resource: this.sceneView },
        { binding: 2, resource: this.bloomA.createView() },
        { binding: 3, resource: this.prev.createView() },
        { binding: 4, resource: { buffer: this.uComp } },
      ],
    });
  }

  /** Copy the current scene into the "previous panel" texture (for page transitions). */
  snapshot(encoder: GPUCommandEncoder) {
    encoder.copyTextureToTexture({ texture: this.scene }, { texture: this.prev }, [this.w, this.h]);
  }

  private fullscreen(encoder: GPUCommandEncoder, target: GPUTexture, pipe: GPURenderPipeline, bind: GPUBindGroup) {
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view: target.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
    });
    pass.setPipeline(pipe);
    pass.setBindGroup(0, bind);
    pass.draw(3);
    pass.end();
  }

  /** Bloom passes (bright-pass + 2× separable blur). */
  bloom(encoder: GPUCommandEncoder) {
    this.fullscreen(encoder, this.bloomA, this.brightPipe, this.bindBright);
    for (let i = 0; i < 2; i++) {
      this.fullscreen(encoder, this.bloomB, this.blurPipe, this.bindBlurH);
      this.fullscreen(encoder, this.bloomA, this.blurPipe, this.bindBlurV);
    }
  }

  /** Draw the composite into an already-open pass (viewport set by caller). */
  composite(pass: GPURenderPassEncoder, outW: number, outH: number, p: PostParams) {
    const c = this.compData;
    c[0] = outW;
    c[1] = outH;
    c[2] = p.time;
    c[3] = p.glitch;
    c[4] = p.bloom;
    c[5] = p.transition;
    c[6] = p.damage;
    c[7] = p.halftone;
    c[8] = p.fade;
    c[9] = p.desat;
    this.device.queue.writeBuffer(this.uComp, 0, c);
    pass.setPipeline(this.compPipe);
    pass.setBindGroup(0, this.bindComp);
    pass.draw(3);
  }
}
