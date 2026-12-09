// GPU particles: a compute pass integrates every particle each frame,
// a render pass draws them as additive, velocity-stretched soft quads.
// Range [0, rainCount) is self-respawning rain that lives entirely on the GPU;
// the rest is a ring buffer the CPU writes bursts (sparks, smoke, debris) into.

struct Particle {
  pos     : vec2f,
  vel     : vec2f,
  color   : vec4f,
  life    : f32,
  maxLife : f32,
  size    : f32,
  kind    : f32, // 0 spark, 1 glow/smoke, 2 rain, 3 debris, 4 trail
};

struct Sim {
  dt        : f32,
  time      : f32,
  rainCount : f32,
  rainOn    : f32,
  cam       : vec2f,
  view      : vec2f,
  wind      : f32,
  floorY    : f32,
  _p        : vec2f,
};

@group(0) @binding(0) var<uniform> S : Sim;
@group(0) @binding(1) var<storage, read_write> parts : array<Particle>;

fn hash(n : f32) -> f32 { return fract(sin(n) * 43758.5453123); }

@compute @workgroup_size(64)
fn simulate(@builtin(global_invocation_id) id : vec3u) {
  let i = id.x;
  if (i >= arrayLength(&parts)) { return; }
  var p = parts[i];
  let dt = S.dt;

  if (f32(i) < S.rainCount) {
    let fi = f32(i);
    let out = p.pos.y > S.cam.y + S.view.y + 20.0 || p.pos.x < S.cam.x - 150.0 || p.pos.x > S.cam.x + S.view.x + 150.0;
    if (p.life <= 0.0 || out) {
      if (S.rainOn < 0.5) { p.life = 0.0; parts[i] = p; return; }
      let r1 = hash(fi * 12.9898 + S.time * 78.233);
      let r2 = hash(fi * 39.3468 + S.time * 11.135);
      let r3 = hash(fi * 73.156 + S.time * 52.235);
      let fresh = p.maxLife <= 0.0;
      p.pos = vec2f(S.cam.x - 100.0 + r1 * (S.view.x + 250.0),
                    S.cam.y - 30.0 - r2 * select(60.0, S.view.y + 40.0, fresh));
      let depth = 0.4 + 0.6 * r3; // parallax-ish depth: far drops slower & dimmer
      p.vel = vec2f(S.wind * depth, (700.0 + 500.0 * r3));
      p.life = 4.0;
      p.maxLife = 4.0;
      p.size = 1.0 + depth * 0.8;
      p.color = vec4f(0.55, 0.75, 1.0, 0.18 + 0.3 * depth);
      p.kind = 2.0;
    }
    p.pos += p.vel * dt;
    p.life -= dt * 0.1;
    parts[i] = p;
    return;
  }

  if (p.life <= 0.0) { return; }
  p.life -= dt;
  let k = u32(p.kind + 0.5);
  if (k == 0u) {          // spark: gravity + drag
    p.vel.y += 900.0 * dt;
    p.vel *= pow(0.12, dt);
  } else if (k == 1u) {   // glow/smoke: rises, slows, grows
    p.vel *= pow(0.3, dt);
    p.vel.y -= 30.0 * dt;
    p.size += 14.0 * dt;
  } else if (k == 3u) {   // debris: heavy, bounces on the floor
    p.vel.y += 1500.0 * dt;
    if (p.pos.y > S.floorY && p.vel.y > 0.0) { p.vel.y *= -0.35; p.vel.x *= 0.6; }
  } else if (k == 4u) {   // trail: static, fades
    p.vel *= pow(0.05, dt);
  }
  p.pos += p.vel * dt;
  parts[i] = p;
}

