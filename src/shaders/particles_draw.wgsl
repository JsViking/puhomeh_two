// Particle rendering (see particles_sim.wgsl)

struct Particle {
  pos     : vec2f,
  vel     : vec2f,
  color   : vec4f,
  life    : f32,
  maxLife : f32,
  size    : f32,
  kind    : f32, // 0 spark, 1 glow/smoke, 2 rain, 3 debris, 4 trail
};

// ---------------- render ----------------

struct Globals {
  viewSize : vec2f,
  cam      : vec2f,
  shake    : vec2f,
  time     : f32,
  _pad     : f32,
};

@group(0) @binding(0) var<uniform> G : Globals;
@group(0) @binding(1) var<storage, read> rparts : array<Particle>;

struct VOut {
  @builtin(position) p : vec4f,
  @location(0) local : vec2f,
  @location(1) color : vec4f,
  @location(2) soft  : f32,
};

@vertex
fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  let p = rparts[ii];
  var out : VOut;
  if (p.life <= 0.0) {
    out.p = vec4f(2.0, 2.0, 0.0, 1.0);
    return out;
  }
  let c = vec2f(f32(vi & 1u) - 0.5, f32((vi >> 1u) & 1u) - 0.5);
  let k = u32(p.kind + 0.5);
  let speed = length(p.vel);
  var dir = vec2f(1.0, 0.0);
  if (speed > 1.0) { dir = p.vel / speed; }
  let t = clamp(p.life / p.maxLife, 0.0, 1.0);
  var len = p.size;
  var wid = p.size;
  var soft = 1.0;
  if (k == 0u) { len = p.size + speed * 0.035; wid = p.size * (0.4 + 0.6 * t); }
  else if (k == 2u) { len = speed * 0.022; wid = p.size; soft = 0.3; }
  else if (k == 3u) { len = p.size; wid = p.size; soft = 0.0; }
  let perp = vec2f(-dir.y, dir.x);
  let world = p.pos + dir * (c.x * len) + perp * (c.y * wid);
  let s = world - G.cam + G.shake;
  out.p = vec4f(s.x / G.viewSize.x * 2.0 - 1.0, 1.0 - s.y / G.viewSize.y * 2.0, 0.0, 1.0);
  out.local = c * 2.0;
  var a = p.color.a;
  if (k != 2u) { a *= t; }
  if (k == 1u) { a *= smoothstep(1.0, 0.7, t) ; }
  out.color = vec4f(p.color.rgb, a);
  out.soft = soft;
  return out;
}

@fragment
fn fs(in : VOut) -> @location(0) vec4f {
  let d = length(in.local);
  let hard = 1.0 - smoothstep(0.85, 1.0, max(abs(in.local.x), abs(in.local.y)));
  let round = 1.0 - smoothstep(0.0, 1.0, d);
  let m = mix(hard, round * round * 1.6, in.soft);
  let a = in.color.a * m;
  return vec4f(in.color.rgb * a, 0.0);
}
