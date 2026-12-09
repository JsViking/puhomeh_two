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

@group(0) @binding(0) var samp : sampler;
@group(0) @binding(1) var src : texture_2d<f32>;
@group(0) @binding(2) var<uniform> P : Params;

struct Params {
  texel     : vec2f,   // 1 / source size
  dir       : vec2f,   // blur direction
  threshold : f32,
  _a        : f32,
  _b        : vec2f,
};

@fragment
fn bright(in : VOut) -> @location(0) vec4f {
  let o = P.texel;
  var c = textureSample(src, samp, in.uv + vec2f(-o.x, -o.y)).rgb;
  c += textureSample(src, samp, in.uv + vec2f(o.x, -o.y)).rgb;
  c += textureSample(src, samp, in.uv + vec2f(-o.x, o.y)).rgb;
  c += textureSample(src, samp, in.uv + vec2f(o.x, o.y)).rgb;
  c *= 0.25;
  let l = max(c.r, max(c.g, c.b));
  let soft = clamp(l - P.threshold + 0.25, 0.0, 0.5);
  let w = max(soft * soft * 2.0, l - P.threshold) / max(l, 1e-4);
  return vec4f(c * max(w, 0.0), 1.0);
}

@fragment
fn blur(in : VOut) -> @location(0) vec4f {
  // 9-tap gaussian using linear sampling offsets
  let d = P.dir * P.texel;
  var c = textureSample(src, samp, in.uv).rgb * 0.2270270270;
  c += textureSample(src, samp, in.uv + d * 1.3846153846).rgb * 0.3162162162;
  c += textureSample(src, samp, in.uv - d * 1.3846153846).rgb * 0.3162162162;
  c += textureSample(src, samp, in.uv + d * 3.2307692308).rgb * 0.0702702703;
  c += textureSample(src, samp, in.uv - d * 3.2307692308).rgb * 0.0702702703;
  return vec4f(c, 1.0);
}

