// WebGPU bootstrap: adapter, device, canvas context and letterboxed layout.

export const VIEW_W = 960;
export const VIEW_H = 540;

export interface Gpu {
  device: GPUDevice;
  context: GPUCanvasContext;
  canvas: HTMLCanvasElement;
  format: GPUTextureFormat; // swapchain format
  adapterInfo: string;
}

export class NoWebGPUError extends Error {}

export async function initGpu(canvas: HTMLCanvasElement): Promise<Gpu> {
  if (!('gpu' in navigator) || !navigator.gpu) {
    throw new NoWebGPUError('navigator.gpu отсутствует — браузер не поддерживает WebGPU.');
  }
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw new NoWebGPUError('Не удалось получить GPU-адаптер (requestAdapter вернул null).');

  const device = await adapter.requestDevice({ label: 'puhomeh-device' });
  device.lost.then((info) => {
    console.error('WebGPU device lost:', info.reason, info.message);
  });
  device.addEventListener('uncapturederror', (e) => {
    console.error('WebGPU error:', (e as GPUUncapturedErrorEvent).error.message);
  });

  const context = canvas.getContext('webgpu');
  if (!context) throw new NoWebGPUError('canvas.getContext("webgpu") вернул null.');
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: 'premultiplied' });

  const info = adapter.info;
  const adapterInfo = info ? [info.vendor, info.architecture, info.description].filter(Boolean).join(' ') : '';
  return { device, context, canvas, format, adapterInfo };
}

/** Letterboxed 16:9 comic panel inside the canvas (in device pixels). */
export interface Layout {
  canvasW: number;
  canvasH: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** internal render resolution of the scene texture */
  rw: number;
  rh: number;
}

/** `mobile`: fill the screen edge to edge and render at a lower internal resolution. */
export function computeLayout(canvas: HTMLCanvasElement, mobile = false): Layout {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.max(1, Math.floor(canvas.clientWidth * dpr));
  const ch = Math.max(1, Math.floor(canvas.clientHeight * dpr));
  if (canvas.width !== cw) canvas.width = cw;
  if (canvas.height !== ch) canvas.height = ch;
  // leave a margin of "comic page" around the panel
  const margin = mobile ? 1 : 0.94;
  let w = cw * margin;
  let h = (w * VIEW_H) / VIEW_W;
  if (h > ch * margin) {
    h = ch * margin;
    w = (h * VIEW_W) / VIEW_H;
  }
  // cap internal resolution for performance
  const maxW = mobile ? 1280 : 2560;
  w = Math.floor(w);
  h = Math.floor(h);
  const x = Math.floor((cw - w) / 2);
  const y = Math.floor((ch - h) / 2);
  const rw = Math.min(w, maxW);
  const rh = Math.round((rw * VIEW_H) / VIEW_W);
  return { canvasW: cw, canvasH: ch, x, y, w, h, rw, rh };
}
