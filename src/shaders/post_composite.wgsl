// Post-processing chain: bright-pass -> separable gaussian blur (bloom)
// -> composite with chromatic aberration, glitch, halftone, scanlines,
// vignette, damage flash and the comic "next panel" slide transition.

struct VOut {
  @builtin(position) p : vec4f,
  @location(0) uv : vec2f,
};

@vertex
fn vs(@builtin(vertex_index) vi : u32) -> VOut {
  let p = vec2f(f32((vi << 1u) & 2u), f32(vi & 2u));
  var o : VOut;
  o.p = vec4f(p * 2.0 - 1.0, 0.0, 1.0);
  o.uv = vec2f(p.x, 1.0 - p.y);
  return o;
}

// ---------------- composite ----------------

struct Comp {
  res        : vec2f,  // output size in px
  time       : f32,
  glitch     : f32,
  bloom      : f32,
  transition : f32,  // 0..1 panel slide, 0 = off
  damage     : f32,
  halftone   : f32,
  fade       : f32,  // 0 = normal, 1 = black
  desat      : f32,
  _p         : vec2f,
};

@group(0) @binding(0) var csamp : sampler;
@group(0) @binding(1) var scene : texture_2d<f32>;
@group(0) @binding(2) var bloomTex : texture_2d<f32>;
@group(0) @binding(3) var prevTex : texture_2d<f32>;
@group(0) @binding(4) var<uniform> C : Comp;

fn hash2(p : vec2f) -> f32 { return fract(sin(dot(p, vec2f(12.9898, 78.233))) * 43758.5453); }

fn shade(tex : u32, uvIn : vec2f) -> vec3f {
  var uv = uvIn;
  // glitch: horizontal block displacement
  if (C.glitch > 0.0) {
    let row = floor(uv.y * 36.0);
    let tt = floor(C.time * 24.0);
    let h = hash2(vec2f(row, tt));
    if (h < C.glitch * 0.6) {
      uv.x += (hash2(vec2f(row * 3.1, tt + 1.0)) - 0.5) * 0.12 * C.glitch;
    }
  }
  let ab = (uv - 0.5) * (0.0025 + C.glitch * 0.018 + C.damage * 0.01);
  var col : vec3f;
  if (tex == 0u) {
    col = vec3f(
      textureSampleLevel(scene, csamp, uv + ab, 0.0).r,
      textureSampleLevel(scene, csamp, uv, 0.0).g,
      textureSampleLevel(scene, csamp, uv - ab, 0.0).b);
    col += textureSampleLevel(bloomTex, csamp, uv, 0.0).rgb * C.bloom;
  } else {
    col = textureSampleLevel(prevTex, csamp, uv, 0.0).rgb;
  }
  return col;
}

@fragment
fn composite(in : VOut) -> @location(0) vec4f {
  let px = in.uv * C.res;
  var uv = in.uv;
  var col = vec3f(0.0);
  let paper = vec3f(0.95, 0.92, 0.82);
  let border = 0.007;

  if (C.transition > 0.0) {
    // comic page turn: both panels shrink a bit and slide left with a paper gutter
    let t = C.transition;
    let e = t * t * (3.0 - 2.0 * t);
    let scale = 1.0 - 0.14 * sin(3.14159 * t);
    let q = (uv - 0.5) / scale + 0.5;
    let gutter = 0.08;
    let oldUV = q + vec2f(e * (1.0 + gutter), 0.0);
    let newUV = q + vec2f(e * (1.0 + gutter) - (1.0 + gutter), 0.0);
    var which = 2u;
    var fuv = q;
    if (oldUV.x >= 0.0 && oldUV.x <= 1.0 && oldUV.y >= 0.0 && oldUV.y <= 1.0) { which = 1u; fuv = oldUV; }
    if (newUV.x >= 0.0 && newUV.x <= 1.0 && newUV.y >= 0.0 && newUV.y <= 1.0) { which = 0u; fuv = newUV; }
    if (which == 2u) {
      // paper with halftone dots
      let cell = fract(px / 10.0) - 0.5;
      let dotm = step(length(cell), 0.18);
      return vec4f(mix(paper, vec3f(0.75, 0.35, 0.6), dotm * 0.35), 1.0);
    }
    col = shade(which, fuv);
    // ink border around each panel
    let bd = min(min(fuv.x, 1.0 - fuv.x), min(fuv.y, 1.0 - fuv.y));
    if (bd < border * 1.6) { col = vec3f(0.02); }
    return vec4f(col, 1.0);
  }

  col = shade(0u, uv);

  // halftone dots in the shadows (comic print feel)
  if (C.halftone > 0.0) {
    let cs = 5.0 * (C.res.x / 1920.0) + 2.0;
    let rot = mat2x2f(0.7071, -0.7071, 0.7071, 0.7071);
    let g = rot * px / cs;
    let cell = fract(g) - 0.5;
    let lum = dot(col, vec3f(0.299, 0.587, 0.114));
    let r = sqrt(clamp(1.0 - lum * 2.2, 0.0, 1.0)) * 0.5;
    let dotm = 1.0 - smoothstep(r - 0.08, r + 0.08, length(cell));
    col *= 1.0 - dotm * C.halftone * 0.55;
  }

  // scanlines + subtle noise
  col *= 0.94 + 0.06 * sin(px.y * 3.14159 * 0.5);
  col += (hash2(px + C.time) - 0.5) * 0.025;

  // damage: red edges
  let vd = length((uv - 0.5) * vec2f(1.0, 0.75));
  col = mix(col, vec3f(1.0, 0.05, 0.15), C.damage * smoothstep(0.25, 0.7, vd) * 0.8);

  // vignette
  col *= 1.0 - smoothstep(0.45, 0.85, vd) * 0.45;

  // desaturate (game over / pause)
  let l = dot(col, vec3f(0.299, 0.587, 0.114));
  col = mix(col, vec3f(l) * vec3f(0.9, 0.85, 1.0), C.desat);

  col = mix(col, vec3f(0.0), C.fade);

  // ink frame of the comic panel
  let bpx = min(min(px.x, C.res.x - px.x), min(px.y, C.res.y - px.y));
  if (bpx < C.res.x * 0.005) { col = vec3f(0.02); }

  return vec4f(col, 1.0);
}
