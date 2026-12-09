// Fully procedural cyberpunk skyline: synthwave sun, three parallax layers of
// buildings with lit windows and flickering neon, searchlights, flying cars, haze.

struct Bg {
  viewSize   : vec2f,
  targetSize : vec2f,
  cam        : vec2f,
  time       : f32,
  tint       : f32,  // per-panel mood 0..1
};

@group(0) @binding(0) var<uniform> u : Bg;

@vertex
fn vs(@builtin(vertex_index) vi : u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((vi << 1u) & 2u), f32(vi & 2u));
  return vec4f(p * 2.0 - 1.0, 0.0, 1.0);
}

fn h11(n : f32) -> f32 { return fract(sin(n * 127.1) * 43758.5453); }
fn h21(p : vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }

fn neon(f : f32) -> vec3f {
  var pal = array<vec3f, 5>(
    vec3f(1.0, 0.15, 0.6),
    vec3f(0.1, 0.95, 1.0),
    vec3f(1.0, 0.85, 0.1),
    vec3f(0.6, 0.3, 1.0),
    vec3f(0.2, 1.0, 0.45),
  );
  return pal[min(u32(f * 5.0), 4u)];
}

struct Layer { col : vec3f, hit : bool, };

// One layer of buildings. par = parallax factor, base = ground line (px from top)
fn buildings(vp : vec2f, par : f32, base : f32, minH : f32, varH : f32, cellW : f32,
             body : vec3f, seed : f32, winAmt : f32, neonAmt : f32) -> Layer {
  var out : Layer;
  out.hit = false;
  out.col = vec3f(0.0);
  let x = vp.x + u.cam.x * par + seed * 1000.0;
  let cell = floor(x / cellW);
  let r = h11(cell + seed);
  let r2 = h11(cell * 1.7 + seed * 3.1);
  let top = base - (minH + r * varH);
  // building width inside the cell (gaps between buildings)
  let lx = x - cell * cellW;
  let bw = cellW * (0.72 + 0.28 * r2);
  if (lx > bw) { return out; }
  // antenna / spire
  let ax = bw * (0.3 + 0.4 * h11(cell + 9.0));
  if (vp.y < top) {
    if (r2 > 0.55 && abs(lx - ax) < 1.5 && vp.y > top - 30.0 * r2) {
      out.hit = true;
      out.col = body;
      // blinking red beacon on top
      if (vp.y < top - 30.0 * r2 + 4.0 && fract(u.time * 0.7 + r) < 0.5) {
        out.col = vec3f(2.0, 0.2, 0.2);
      }
    }
    return out;
  }
  out.hit = true;
  var c = body;
  // windows
  let wx = floor(lx / 9.0);
  let wy = floor((vp.y - top) / 12.0);
  let inWin = fract(lx / 9.0) < 0.55 && fract((vp.y - top) / 12.0) < 0.5 && lx > 4.0 && lx < bw - 4.0 && vp.y > top + 6.0;
  if (inWin) {
    let wr = h21(vec2f(wx + cell * 31.0, wy + seed));
    if (wr > 1.0 - winAmt) {
      let warm = h11(wr * 91.0) > 0.5;
      var wc = select(vec3f(0.2, 0.8, 1.0), vec3f(1.0, 0.7, 0.35), warm);
      // a few windows flicker
      if (h11(wr * 13.0) > 0.93) { wc *= 0.4 + 0.6 * step(0.5, fract(u.time * 3.0 + wr * 10.0)); }
      c = mix(c, wc, 0.75);
    }
  }
  // vertical neon sign strip on some buildings
  let nr = h11(cell * 3.3 + seed * 7.0);
  if (nr < neonAmt) {
    let sx = bw * (0.15 + 0.5 * h11(cell * 5.1));
    let sy = top + 20.0 + 30.0 * h11(cell * 2.2);
    let sh = 50.0 + 60.0 * h11(cell * 8.8);
    if (lx > sx && lx < sx + 12.0 && vp.y > sy && vp.y < sy + sh) {
      let nc = neon(h11(cell * 4.4 + seed));
      var flick = 1.0;
      if (h11(cell * 6.6) > 0.7) { flick = 0.3 + 0.7 * step(0.15, fract(u.time * 1.3 + nr * 7.0)); }
      let edge = min(min(lx - sx, sx + 12.0 - lx), min(vp.y - sy, sy + sh - vp.y));
      // glyph-ish blocks inside the sign
      let gy = fract((vp.y - sy) / 14.0);
      let glyph = select(0.55, 1.0, gy < 0.7 && h21(vec2f(floor((vp.y - sy) / 14.0), cell)) > 0.3);
      c = nc * (select(glyph, 2.2, edge < 1.6)) * flick;
    }
    // soft glow halo around the sign
    let dx = max(max(sx - lx, lx - (sx + 12.0)), 0.0);
    let dy = max(max(sy - vp.y, vp.y - (sy + sh)), 0.0);
    let d = length(vec2f(dx, dy));
    if (d > 0.0) {
      let nc = neon(h11(cell * 4.4 + seed));
      c += nc * 0.35 * exp(-d * 0.12);
    }
  }
  out.col = c;
  return out;
}

@fragment
fn fs(@builtin(position) frag : vec4f) -> @location(0) vec4f {
  let uv = frag.xy / u.targetSize;
  let vp = uv * u.viewSize;
  let t = u.time;

  // --- sky gradient ---
  let horizon = 360.0;
  let k = clamp(vp.y / horizon, 0.0, 1.0);
  let skyTop = mix(vec3f(0.02, 0.01, 0.08), vec3f(0.05, 0.0, 0.07), u.tint);
  let skyMid = mix(vec3f(0.16, 0.03, 0.32), vec3f(0.3, 0.02, 0.18), u.tint);
  let skyLow = mix(vec3f(0.95, 0.2, 0.55), vec3f(1.0, 0.35, 0.15), u.tint);
  var col = mix(skyTop, skyMid, smoothstep(0.0, 0.6, k));
  col = mix(col, skyLow, smoothstep(0.55, 1.0, k) * 0.8);

  // stars
  let sc = floor(vp / 3.0);
  let st = h21(sc);
  if (st > 0.995 && vp.y < 220.0) {
    col += vec3f(0.8, 0.8, 1.0) * (0.5 + 0.5 * sin(t * 3.0 + st * 100.0));
  }

  // --- synthwave sun ---
  let sunC = vec2f(620.0 - u.cam.x * 0.02, 250.0);
  let sd = length(vp - sunC);
  let sunR = 120.0;
  if (sd < sunR) {
    let sy = (vp.y - (sunC.y - sunR)) / (2.0 * sunR);
    var sunCol = mix(vec3f(1.6, 1.3, 0.3), vec3f(1.6, 0.2, 0.7), sy);
    // stripes in lower half, scrolling downward
    let stripe = fract(vp.y / 14.0 - t * 0.25);
    let gap = smoothstep(0.45, 1.0, sy) * 0.5;
    if (stripe < gap) { sunCol = col; }
    col = sunCol;
  } else {
    col += vec3f(1.0, 0.3, 0.6) * 0.5 * exp(-(sd - sunR) * 0.02);
  }

  // searchlights from the ground
  for (var i = 0; i < 3; i++) {
    let fi = f32(i);
    let ox = fi * 420.0 + 150.0 - (u.cam.x * 0.25 % 1260.0);
    let origin = vec2f(((ox % 1260.0) + 1260.0) % 1260.0 - 150.0, 560.0);
    let ang = sin(t * (0.25 + fi * 0.07) + fi * 2.0) * 0.5;
    let dir = vec2f(sin(ang), -cos(ang));
    let d = vp - origin;
    let along = dot(d, dir);
    let perp = abs(d.x * dir.y - d.y * dir.x);
    if (along > 0.0) {
      let w = 6.0 + along * 0.08;
      col += vec3f(0.5, 0.7, 1.0) * 0.12 * smoothstep(w, 0.0, perp) * exp(-along * 0.002);
    }
  }

  // --- far layer ---
  let far = buildings(vp, 0.12, 470.0, 90.0, 200.0, 46.0, vec3f(0.12, 0.06, 0.25), 1.0, 0.25, 0.12);
  if (far.hit) { col = mix(far.col, skyMid * 0.8, 0.35); }

  // flying cars (light streaks) between layers
  for (var lane = 0; lane < 4; lane++) {
    let fl = f32(lane);
    let ly = 150.0 + fl * 45.0;
    let speed = (60.0 + fl * 35.0) * select(1.0, -1.0, lane % 2 == 1);
    let spacing = 300.0 + fl * 70.0;
    let x = vp.x + u.cam.x * (0.2 + fl * 0.05) - t * speed;
    let cx = ((x % spacing) + spacing) % spacing;
    let dy = abs(vp.y - ly - sin(floor(x / spacing) * 3.0) * 12.0);
    if (dy < 2.0 && cx < 26.0) {
      let tail = cx / 26.0;
      let c = select(vec3f(1.5, 0.3, 0.3), vec3f(1.6, 1.5, 1.0), lane % 2 == 1);
      col += c * select(tail, 1.0 - tail, speed < 0.0) * (1.0 - dy * 0.4);
    }
  }

  // --- mid layer ---
  let mid = buildings(vp, 0.3, 520.0, 110.0, 230.0, 70.0, vec3f(0.06, 0.03, 0.13), 2.0, 0.18, 0.35);
  if (mid.hit) { col = mix(mid.col, skyMid * 0.5, 0.15); }

  // ground haze
  col += vec3f(0.9, 0.2, 0.6) * 0.25 * smoothstep(380.0, 540.0, vp.y);

  // --- near layer (dark silhouettes) ---
  let near = buildings(vp, 0.55, 600.0, 140.0, 180.0, 110.0, vec3f(0.025, 0.012, 0.05), 3.0, 0.08, 0.5);
  if (near.hit) { col = near.col; }

  // drifting holographic scanline shimmer
  col *= 0.97 + 0.03 * sin(vp.y * 1.5 + t * 4.0);

  return vec4f(col, 1.0);
}
