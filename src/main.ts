import { Font } from './art/font';
import { buildDonSprites } from './art/don';
import { buildSprites } from './art/sprites';
import { buildStory } from './art/story';
import { AtlasBuilder } from './gpu/atlas';
import { Background } from './gpu/background';
import { computeLayout, type Gpu, initGpu, NoWebGPUError, VIEW_H, VIEW_W } from './gpu/device';
import { Particles } from './gpu/particles';
import { PostFx, SCENE_FORMAT } from './gpu/postfx';
import { SpriteBatch, SpritePipelines } from './gpu/spriteBatch';
import { Audio } from './game/audio';
import { drawHud } from './game/hud';
import { Input, settings, touchMode } from './game/input';
import { drawEnding, Intro, type IntroGfx } from './game/intro';
import { TouchControls } from './game/touch';
import { type Gfx, World } from './game/world';

type State = 'title' | 'intro' | 'play' | 'paused' | 'gameover' | 'victory';
const STEP = 1 / 60;

function showNoGpu(reason: string) {
  const el = document.getElementById('nogpu')!;
  el.style.display = 'flex';
  document.getElementById('nogpu-reason')!.textContent = reason;
  (document.getElementById('game') as HTMLCanvasElement).style.display = 'none';
}

function buildAtlas(): { atlas: AtlasBuilder; font: Font } {
  for (const size of [2048, 4096]) {
    try {
      const atlas = new AtlasBuilder(size);
      const font = new Font(atlas);
      buildSprites(atlas);
      buildDonSprites(atlas);
      return { atlas, font };
    } catch (e) {
      if (size === 4096) throw e;
    }
  }
  throw new Error('unreachable');
}

async function main() {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  let gpu: Gpu;
  try {
    gpu = await initGpu(canvas);
  } catch (e) {
    showNoGpu(e instanceof NoWebGPUError ? e.message : `Ошибка инициализации WebGPU: ${(e as Error).message}`);
    return;
  }
  const { device } = gpu;

  // fonts must be loaded before baking glyphs
  try {
    await document.fonts.load('900 32px "Arial Black"');
  } catch {
    /* fallback font is fine */
  }

  const { atlas, font } = buildAtlas();
  const atlasTex = atlas.upload(device);
  const R = (n: string) => atlas.get(n);
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });

  const scenePipes = new SpritePipelines(device, SCENE_FORMAT);
  const hudPipes = new SpritePipelines(device, gpu.format);
  const worldBatch = new SpriteBatch(device, scenePipes, atlasTex, sampler);
  const overlayBatch = new SpriteBatch(device, scenePipes, atlasTex, sampler, 4000);
  const hudBatch = new SpriteBatch(device, hudPipes, atlasTex, sampler, 2000);
  const bg = new Background(device, SCENE_FORMAT);
  const particles = new Particles(device, SCENE_FORMAT, worldBatch.uniform);
  const post = new PostFx(device, gpu.format);

  const input = new Input(window);
  const audio = new Audio();
  input.onFirstInput = () => audio.unlock();
  const touch = new TouchControls(input);

  // story paintings live in their own atlas (phones get a lighter one)
  let story: AtlasBuilder;
  try {
    story = new AtlasBuilder(touchMode.on ? 2048 : 4096);
    buildStory(story, touchMode.on ? 1 : 2);
  } catch {
    story = new AtlasBuilder(2048);
    buildStory(story, 1);
  }
  const storyTex = story.upload(device);
  const storyBatch = new SpriteBatch(device, scenePipes, storyTex, sampler, 16);
  const SR = (n: string) => (n.startsWith('st_') ? story.get(n) : atlas.get(n));
  let intro: Intro | null = null;
  const introGfx = (): IntroGfx => ({ page: worldBatch, story: storyBatch, o: overlayBatch, hud: hudBatch, R: SR, font });
  canvas.focus();

  let state: State = 'title';
  let stateT = 0;
  let world: World | null = null;
  let showFps = false;
  let fps = 60;
  let time = 0;
  const gfx: Gfx = { b: worldBatch, o: overlayBatch, R, font };

  const startIntro = () => {
    intro = new Intro(audio);
    state = 'intro';
    stateT = 0;
    audio.unlock();
    audio.music('title');
  };

  const newGame = () => {
    world = new World(input, audio, particles);
    state = 'play';
    stateT = 0;
    audio.unlock();
    audio.music('level');
    audio.play('meow');
  };

  const setState = (s: State) => {
    state = s;
    stateT = 0;
  };

  function tick(dt: number) {
    touch.setPlaying(state === 'play');
    input.poll();
    time += dt;
    stateT += dt;
    if (input.pressed('mute')) audio.toggleMute();
    if (input.pressed('fps')) showFps = !showFps;
    if (input.pressed('hints') && world) world.toggleHints();

    switch (state) {
      case 'title':
        audio.music('title');
        if (stateT > 0.3 && (input.pressed('start') || input.pressed('jump') || input.pressed('attack'))) startIntro();
        break;
      case 'intro':
        intro!.update(dt, input, particles);
        if (intro!.done) {
          intro = null;
          newGame();
        }
        break;
      case 'play':
        if (input.pressed('pause')) {
          setState('paused');
          break;
        }
        world!.update(dt);
        if (world!.gameOver) {
          setState('gameover');
          audio.music('none');
        } else if (world!.victory) setState('victory');
        break;
      case 'paused':
        if (input.pressed('pause') || input.pressed('start')) setState('play');
        break;
      case 'gameover':
      case 'victory':
        if (stateT > 1 && input.pressed('start')) newGame();
        break;
    }
  }

  // ------------------------------------------------------------------ screens

  function centerText(text: string, y: number, size: number, color: [number, number, number, number], wave = 0, batch = overlayBatch) {
    const plain = batch === hudBatch && color[0] + color[1] + color[2] < 1.2;
    font.draw(batch, text, VIEW_W / 2, y, size, { align: 0.5, screen: true, color, wave, time, plain });
  }

  function drawTitle() {
    const o = overlayBatch;
    const glow = R('glow');
    o.draw(glow, VIEW_W / 2, 150, 760, 220, { screen: true, additive: true, color: [0.6, 0.05, 0.35, 1] });
    centerText('КОТИКИ', 130, 104, [2.4, 0.55, 1.5, 1], 4);
    centerText('ВОЗВРАЩЕНИЕ ПУХОМЕХА', 215, 38, [0.5, 2.0, 2.4, 1]);
    // the hero
    const f = `cat_idle_${Math.floor(time * 3.5) % 4}`;
    o.draw(glow, VIEW_W / 2, 330, 260, 120, { screen: true, additive: true, color: [0.1, 0.5, 0.7, 1] });
    o.draw(R(f), VIEW_W / 2 + 28, 312, 260, 204, { screen: true });
    const T = touchMode.on;
    if (Math.floor(time * 2) % 2 === 0) centerText(T ? 'Коснись экрана' : 'Нажми ENTER', 428, 28, [1, 0.9, 0.3, 1]);
    if (T) {
      centerText('Левый палец — джойстик (вниз + ПРЫЖОК — спрыгнуть)    ПРЫЖОК дважды — двойной прыжок', 466, 13, [0.9, 0.9, 1, 1]);
      centerText('УДАР — катана (комбо ×3)    БЛОК — блок    БЛОК в момент удара — ПАРИРОВАНИЕ    КЛУБОК — бросок', 486, 13, [0.9, 0.9, 1, 1]);
      centerText('Оглушённого врага добей УДАРОМ — КАЗНЬ    держи БЛОК + УДАР — Неоновый разрез    РЫВОК — уклонение', 506, 13, [1, 0.75, 0.9, 1]);
    } else {
    centerText('← → — бег    ↑ / Z / ПРОБЕЛ — прыжок (двойной)    ↓ + прыжок — спрыгнуть    A / SHIFT — рывок', 466, 13, [0.9, 0.9, 1, 1]);
    centerText('X — катана (комбо ×3)    S — блок    S в момент удара — ПАРИРОВАНИЕ    C — клубок', 486, 13, [0.9, 0.9, 1, 1]);
    centerText('Оглушённого врага добей X — КАЗНЬ    S + X — Неоновый разрез (50 фокуса)    ESC — пауза    M — звук    H — подсказки', 506, 13, [1, 0.75, 0.9, 1]);
    }
    font.draw(o, 'WebGPU · WGSL · compute-частицы · bloom', 14, VIEW_H - 14, 11, { screen: true, color: [0.6, 0.6, 0.8, 1] });
  }

  function panelBox(w: number, h: number, y: number) {
    const white = R('white');
    const x = (VIEW_W - w) / 2;
    hudBatch.rect(white, x - 5, y - 5, w + 10, h + 10, [0.03, 0.02, 0.05, 1], true);
    hudBatch.rect(white, x, y, w, h, [1, 0.97, 0.88, 1], true);
  }

  function drawScreens() {
    if (state === 'paused') {
      panelBox(360, 140, 200);
      centerText('ПАУЗА', 245, 48, [0.9, 0.1, 0.45, 1], 0, hudBatch);
      centerText(touchMode.on ? 'Коснись — продолжить' : 'ESC — продолжить', 292, 16, [0.15, 0.1, 0.2, 1], 0, hudBatch);
      centerText(`Подсказки: ${settings.hints ? 'вкл' : 'выкл'} (${touchMode.on ? '?' : 'H'})`, 318, 14, [0.4, 0.2, 0.5, 1], 0, hudBatch);
    } else if (state === 'gameover') {
      panelBox(560, 190, 170);
      centerText('ВСЕ 9 ЖИЗНЕЙ ПОТРАЧЕНЫ', 215, 34, [0.9, 0.1, 0.2, 1], 0, hudBatch);
      centerText('Крысы празднуют... пока что.', 258, 18, [0.15, 0.1, 0.2, 1], 0, hudBatch);
      centerText(`Очки: ${world!.player.score}`, 292, 22, [0.15, 0.1, 0.2, 1], 0, hudBatch);
      if (stateT > 1) centerText(touchMode.on ? 'Коснись — ещё раз' : 'ENTER — ещё раз', 328, 18, [0.6, 0.1, 0.5, 1], 0, hudBatch);
    }
  }

  // ------------------------------------------------------------------ frame

  // debug handle for testing from the devtools console
  (window as unknown as { __kotiki: unknown }).__kotiki = {
    get world() {
      return world;
    },
    get state() {
      return state;
    },
    get fps() {
      return fps;
    },
    get intro() {
      return intro;
    },
  };

  let last = performance.now();
  let acc = 0;

  function frame(now: number) {
    const frameDt = Math.min((now - last) / 1000, 0.1);
    last = now;
    fps += (1 / Math.max(frameDt, 1e-4) - fps) * 0.05;
    acc += frameDt;
    while (acc >= STEP) {
      tick(STEP);
      acc -= STEP;
    }

    const layout = computeLayout(canvas, touchMode.on);
    post.resize(layout.rw, layout.rh);

    const w = world as World | null;
    const storyMode = state === 'intro' || state === 'victory';
    const playing = w && state !== 'title' && !storyMode;
    // (the ending keeps the world camera so the rain doesn't jump)
    const camX = playing || state === 'victory' ? w!.cam.x : storyMode ? 0 : time * 70;
    const camY = 0;
    const shX = playing ? w.shakeX : 0;
    const shY = playing ? w.shakeY : 0;

    const encoder = device.createCommandEncoder({ label: 'frame' });
    if (w?.wantSnapshot) {
      post.snapshot(encoder);
      w.wantSnapshot = false;
    }
    if (intro?.takeSnapshot()) post.snapshot(encoder);

    const simDt = state === 'paused' ? 0 : playing && w.transition > 0 ? 0 : frameDt;
    particles.update(encoder, simDt, time, camX, camY, VIEW_W, VIEW_H, 14 * 32);

    worldBatch.begin(VIEW_W, VIEW_H, camX, camY, shX, shY, time);
    overlayBatch.begin(VIEW_W, VIEW_H, camX, camY, shX, shY, time);
    hudBatch.begin(VIEW_W, VIEW_H, 0, 0, 0, 0, time);
    storyBatch.begin(VIEW_W, VIEW_H, 0, 0, 0, 0, time);

    if (state === 'intro' && intro) {
      intro.draw(introGfx(), time);
    } else if (state === 'victory' && w) {
      drawEnding(introGfx(), time, stateT, w.player.score, w.player.lives);
    } else if (playing) {
      w.draw(gfx);
      w.drawOverlay(gfx);
      drawScreens();
      drawHud(hudBatch, R, font, w, showFps, fps, gpu.adapterInfo);
    } else {
      drawTitle();
      if (showFps) font.draw(hudBatch, `${fps.toFixed(0)} FPS`, VIEW_W - 16, 20, 12, { align: 1, color: [0.6, 1, 0.7, 1] });
    }

    // scene pass (HDR)
    const scenePass = encoder.beginRenderPass({
      label: 'scene',
      colorAttachments: [{ view: post.sceneView, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
    });
    const tint = playing ? w.panel.tint : 0.1;
    bg.draw(scenePass, layout.rw, layout.rh, camX, camY, time, tint);
    worldBatch.flush(scenePass);
    storyBatch.flush(scenePass);
    particles.draw(scenePass);
    overlayBatch.flush(scenePass);
    scenePass.end();

    post.bloom(encoder);

    // final pass to the swapchain
    const out = gpu.context.getCurrentTexture();
    const finalPass = encoder.beginRenderPass({
      label: 'final',
      colorAttachments: [{ view: out.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }],
    });
    finalPass.setViewport(layout.x, layout.y, layout.w, layout.h, 0, 1);
    finalPass.setScissorRect(layout.x, layout.y, layout.w, layout.h);
    let glitch = playing ? w.glitch : 0;
    if (state === 'intro' && intro) glitch = intro.glitch;
    else if (!playing) {
      const g = Math.sin(time * 1.7) * Math.sin(time * 2.9);
      glitch = g > 0.93 ? 0.6 : 0;
    }
    post.composite(finalPass, layout.w, layout.h, {
      time,
      glitch,
      bloom: 1.0,
      transition: playing ? w.transition : state === 'intro' && intro ? intro.transition : 0,
      damage: playing ? w.damage : 0,
      halftone: 0.35,
      fade: 0,
      desat: state === 'paused' ? 0.6 : state === 'gameover' ? 0.85 : 0,
    });
    if (!(playing && w.transition > 0)) hudBatch.flush(finalPass);
    finalPass.end();

    device.queue.submit([encoder.finish()]);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

void main();
