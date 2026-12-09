// Instanced sprite renderer: every sprite of a layer is one instance,
// the whole layer is drawn with a single draw call (triangle strip, 4 verts).

struct Globals {
  viewSize : vec2f,
  cam      : vec2f,
  shake    : vec2f,
  time     : f32,
  _pad     : f32,
};

@group(0) @binding(0) var<uniform> g : Globals;
@group(0) @binding(1) var samp : sampler;
@group(0) @binding(2) var atlas : texture_2d<f32>;

struct VIn {
  @builtin(vertex_index) vi : u32,
  @location(0) pos   : vec2f,  // center, world (or screen) px
  @location(1) size  : vec2f,
  @location(2) uv    : vec4f,  // u0 v0 u1 v1
  @location(3) color : vec4f,  // tint (rgb may be > 1 for HDR glow)
  @location(4) extra : vec4f,  // rotation, screenSpace, flipX, flash
};

struct VOut {
  @builtin(position) p : vec4f,
  @location(0) uv    : vec2f,
  @location(1) color : vec4f,
  @location(2) flash : f32,
};

@vertex
fn vs(in : VIn) -> VOut {
  let cx = f32(in.vi & 1u);
  let cy = f32((in.vi >> 1u) & 1u);
  let c = vec2f(cx - 0.5, cy - 0.5);
  let local = c * in.size;
  let s = sin(in.extra.x);
  let co = cos(in.extra.x);
  let rotated = vec2f(local.x * co - local.y * s, local.x * s + local.y * co);
  var p = in.pos + rotated;
  if (in.extra.y < 0.5) {
    p = p - g.cam + g.shake;
  }
  var out : VOut;
  out.p = vec4f(p.x / g.viewSize.x * 2.0 - 1.0, 1.0 - p.y / g.viewSize.y * 2.0, 0.0, 1.0);
  var u = cx;
  if (in.extra.z > 0.5) { u = 1.0 - cx; }
  out.uv = vec2f(mix(in.uv.x, in.uv.z, u), mix(in.uv.y, in.uv.w, cy));
  out.color = in.color;
  out.flash = in.extra.w;
  return out;
}

@fragment
fn fs(in : VOut) -> @location(0) vec4f {
  let t = textureSample(atlas, samp, in.uv); // premultiplied
  var rgb = t.rgb * in.color.rgb;
  rgb = mix(rgb, vec3f(t.a) * vec3f(1.0, 0.95, 0.9) * 1.6, in.flash);
  let a = t.a * in.color.a;
  return vec4f(rgb * in.color.a, a);
}
