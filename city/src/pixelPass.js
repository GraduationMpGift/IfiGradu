// The pixel look. The scene is drawn into a small render target (colour and depth), then one pass
// draws it to the screen with hard pixels: 1 px dark outlines from depth jumps and folds, ordered
// (Bayer) dithering, and every pixel snapped to the nearest colour of a small palette. Past the
// edge of the map the town sinks into a sea of drifting pixel clouds (two layers that slide past
// each other when the map is dragged, rims lit from the sun or moon, shadows of the high clouds on
// the low ones), with stars twinkling in the gaps at night and a few birds gliding by day. The
// clouds roll in over the land first, so the map has no edge to see at any zoom or turn.
import * as THREE from 'three';
import { CONFIG } from './config.js';

const MAX = 40;                                       // palette colours at most

const fragment = /* glsl */`
uniform sampler2D tColor, tDepth;
uniform vec2 uLow;              // size of the small picture
uniform float uScale;           // screen pixels per picture pixel
uniform float uRange;           // far - near, so depth reads in metres (orthographic depth is linear)
uniform float uSil, uCrease, uOutlineAmt, uDither, uExposure, uMpp;   // uMpp: metres per picture pixel
uniform vec3 uOutline;
uniform mat4 uInvVP;            // picture position and depth back to the world
uniform vec4 uBox;              // the map: x0, z0, x1, z1 in metres
uniform vec3 uFade;             // fog thickens from this far inside the edge, covers all this far outside, raggedness
uniform vec3 uPalette[${MAX}];
uniform int uCount;
// the clouds
uniform float uTime, uSize, uStars, uBirds;
uniform vec2 uWind, uLight, uOrigin;  // uLight: towards the sun, in cloud units; uOrigin: the world's middle in picture pixels
uniform vec3 uParallax;               // low layer, high layer, stars
uniform vec3 uGap, uMist, uLowC, uHighC, uLit, uShade, uStar, uStarWarm, uBird;

vec3 toSRGB(vec3 c) {
  c = max(c, 0.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
float depthAt(vec2 p) { return texture2D(tDepth, (p + 0.5) / uLow).x * uRange; }
float bayer(vec2 p) {
  int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0)), i = x + y * 4;
  int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(m[i]) + 0.5) / 16.0 - 0.5;
}

vec3 nearest(vec3 c) {
  vec3 best = uPalette[0];
  float bestD = 1e9;
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= uCount) break;
    vec3 d = c - uPalette[i];
    float dist = dot(d * d, vec3(0.30, 0.59, 0.11));
    if (dist < bestD) { bestD = dist; best = uPalette[i]; }
  }
  return best;
}

// smooth noise for the clouds (no sin: the same on every phone)
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { return vnoise(p) * 0.57 + vnoise(p * 2.07 + 13.1) * 0.29 + vnoise(p * 4.13 + 41.7) * 0.14; }

// where this picture pixel's line of sight meets sea level (orthographic: near and far share w = 1)
vec2 seaLevel(vec2 p) {
  vec2 ndc = (p + 0.5) / uLow * 2.0 - 1.0;
  vec4 a = uInvVP * vec4(ndc, -1.0, 1.0), b = uInvVP * vec4(ndc, 1.0, 1.0);
  return mix(a.xz, b.xz, -a.y / (b.y - a.y));
}

// the sea of cloud at this pixel; low: the low layer's cloud there, hi: the high layer's position
vec3 sky(vec2 p, float low, vec2 hi) {
  // dithered thresholds: a few pixels of soft edge at every zoom (the noise changes slowly up close)
  float th = bayer(p) * clamp(2.5 * uMpp / uSize, 0.0015, 0.08);
  vec3 c = uGap;

  // stars in the gaps, far below: single pixels, a few with a twinkling cross
  if (uStars > 0.0) {
    vec2 q = floor(p - uOrigin * (1.0 - uParallax.z)), cell = floor(q / 7.0);
    float h = hash(cell + 3.1);
    if (h < 0.12 * uStars) {
      vec2 d = q - (cell * 7.0 + floor(vec2(hash(cell + 9.2), hash(cell + 5.7)) * 6.0));
      float tw = sin(uTime * (0.8 + h * 20.0) + h * 300.0);
      if (d == vec2(0.0) && tw > -0.5) c = hash(cell + 1.7) > 0.7 ? uStarWarm : uStar;
      else if (h < 0.015 * uStars && abs(d.x) + abs(d.y) == 1.0 && tw > 0.4) c = uLit;
    }
  }

  // the low layer: thin mist, then cloud
  if (low + th > 0.50) c = uMist;
  if (low + th > 0.57) c = uLowC;

  // the high layer, and its shadow on the low one (away from the light)
  float b = fbm(hi), towards = fbm(hi + uLight), shadow = fbm(hi - uLight * 3.0);
  if (b + th <= 0.61 && shadow + th > 0.61 && low + th > 0.50) c = uShade;
  if (b + th > 0.61) c = b - towards > 0.03 ? uLit : (towards - b > 0.045 ? uShade : uHighC);

  // birds gliding by, flapping now and then
  if (uBirds > 0.0) {
    vec2 q = floor(p - uOrigin * (1.0 + uParallax.y * 2.0) - vec2(uTime * 6.0, uTime * 1.5)), cell = floor(q / 40.0);
    float h = hash(cell + 11.3);
    if (h < 0.06 * uBirds) {
      vec2 d = q - (cell * 40.0 + 4.0 + floor(vec2(hash(cell + 2.3), hash(cell + 8.1)) * 32.0));
      bool up = fract(uTime * 1.3 + h * 40.0) < 0.5;
      float ax = abs(d.x);
      if (d == vec2(0.0) || (ax == 1.0 && d.y == (up ? 1.0 : 0.0)) || (ax == 2.0 && d.y == (up ? 2.0 : -1.0))) c = uBird;
    }
  }
  return c;
}

void main() {
  vec2 p = floor(gl_FragCoord.xy / uScale);
  if (p.x >= uLow.x || p.y >= uLow.y) { gl_FragColor = vec4(uOutline, 1.0); return; }

  // the clouds over this pixel: two layers, drifting with the wind, the low one moving slower
  // than the map when it is dragged (far below), the high one faster (near)
  vec2 sea = seaLevel(p), mid = seaLevel(uLow * 0.5 - 0.5);
  vec2 drift = uWind * uTime;
  vec2 loPos = (sea - mid * uParallax.x - drift) / uSize;
  vec2 hiPos = (sea + mid * uParallax.y - drift * 1.6) / (uSize * 0.75) + 31.7;
  float low = fbm(loPos);

  float raw = texture2D(tDepth, (p + 0.5) / uLow).x;
  if (raw >= 0.9999) { gl_FragColor = vec4(sky(p, low, hiPos), 1.0); return; }   // nothing drawn here: all sky

  // past the map's edge the fog rolls in over the land, the cloudy parts first
  vec4 w = uInvVP * vec4((p + 0.5) / uLow * 2.0 - 1.0, raw * 2.0 - 1.0, 1.0);
  vec3 pos = w.xyz / w.w;
  float ox = max(max(uBox.x - pos.x, pos.x - uBox.z), 0.0), oz = max(max(uBox.y - pos.z, pos.z - uBox.w), 0.0);
  float inside = min(min(pos.x - uBox.x, uBox.z - pos.x), min(pos.z - uBox.y, uBox.w - pos.z));
  float s = (ox > 0.0 || oz > 0.0) ? length(vec2(ox, oz)) : -inside;
  float cover = smoothstep(-uFade.x, uFade.y, s) + (low - 0.5) * uFade.z * 1.4 + bayer(p) * clamp(2.0 * uMpp / uSize, 0.001, 0.06);
  if (cover > 0.5) { gl_FragColor = vec4(sky(p, low, hiPos), 1.0); return; }

  vec3 c = toSRGB(texture2D(tColor, (p + 0.5) / uLow).rgb * uExposure);

  // outline. On any flat surface the depth changes evenly from pixel to pixel, so the second
  // difference along x and along y is zero. A big positive one: this pixel is the near side of a
  // jump (silhouette) and gets the line. A small negative one: a fold such as wall meeting ground.
  float d0 = raw * uRange;
  float sx = depthAt(p - vec2(1.0, 0.0)) + depthAt(p + vec2(1.0, 0.0)) - 2.0 * d0;
  float sy = depthAt(p - vec2(0.0, 1.0)) + depthAt(p + vec2(0.0, 1.0)) - 2.0 * d0;
  float sm = max(sx, sy), v = min(sx, sy);
  float near = uSil * uMpp + 0.05, fold = uCrease * uMpp + 0.05;
  if (sm > near || (v < -fold && v > -near * 4.0)) c = mix(c, uOutline, uOutlineAmt * clamp(2.5 / uMpp, 0.35, 1.0));

  // the land just before the fog: a thin dithered veil of mist
  vec3 best = nearest(c + bayer(p) * uDither);
  if (cover > 0.5 - clamp(2.0 * uMpp / uSize, 0.002, 0.05) && bayer(p) > 0.1) best = uMist;
  gl_FragColor = vec4(best, 1.0);
}`;

export function createPixelPass(renderer) {
  const P = CONFIG.pixel, K = P.clouds;
  const target = new THREE.WebGLRenderTarget(16, 16, {
    type: THREE.HalfFloatType,                     // no banding in the dark night colours
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, stencilBuffer: true   // stencil: the lake fill (ground.js)
  });
  target.depthTexture = new THREE.DepthTexture(16, 16, THREE.UnsignedInt248Type);
  target.depthTexture.format = THREE.DepthStencilFormat;

  const palette = Array.from({ length: MAX }, () => new THREE.Vector3());
  const v3 = () => ({ value: new THREE.Vector3() });
  const uniforms = {
    tColor: { value: target.texture }, tDepth: { value: target.depthTexture },
    uLow: { value: new THREE.Vector2(16, 16) }, uScale: { value: 2 }, uRange: { value: 1 },
    uSil: { value: P.silhouette }, uCrease: { value: P.crease }, uOutlineAmt: { value: P.outline },
    uDither: { value: P.dither ? P.ditherAmount : 0 }, uOutline: v3(),
    uPalette: { value: palette }, uCount: { value: 0 }, uExposure: { value: 1 }, uMpp: { value: 1 },
    uInvVP: { value: new THREE.Matrix4() },
    uBox: { value: new THREE.Vector4(-1e6, -1e6, 1e6, 1e6) },
    uFade: { value: new THREE.Vector3(P.edgeFade.inside, P.edgeFade.outside, P.edgeFade.wobble) },
    uTime: { value: 0 }, uSize: { value: K.size }, uStars: { value: 0 }, uBirds: { value: 0 },
    uWind: { value: new THREE.Vector2(...K.wind) }, uLight: { value: new THREE.Vector2() }, uOrigin: { value: new THREE.Vector2() },
    uParallax: { value: new THREE.Vector3(K.parallax.low, K.parallax.high, K.parallax.stars) },
    uGap: v3(), uMist: v3(), uLowC: v3(), uHighC: v3(), uLit: v3(), uShade: v3(), uStar: v3(), uStarWarm: v3(), uBird: v3()
  };
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ uniforms, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: fragment, depthTest: false, depthWrite: false })
  );
  quad.frustumCulled = false;
  const screenScene = new THREE.Scene(), screenCamera = new THREE.Camera();
  screenScene.add(quad);
  let dither = P.dither;
  const origin = new THREE.Vector3();

  return {
    // Fit to the screen: returns the size of the small picture.
    resize(width, height) {
      const scale = Math.max(P.minScale, Math.round(height / P.targetHeight));
      const w = Math.ceil(width / scale), h = Math.ceil(height / scale);
      target.setSize(w, h);
      uniforms.uLow.value.set(w, h); uniforms.uScale.value = scale;
      return { w, h, scale };
    },
    setMood(mood) {
      // plain sRGB numbers, the same space the pass compares in (THREE.Color would convert to linear)
      const srgb = (hex, v) => { const n = parseInt(hex.slice(1), 16); return v.set(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
      const list = mood.palette.slice(0, MAX);
      list.forEach((hex, i) => srgb(hex, palette[i]));
      uniforms.uCount.value = list.length;
      srgb(mood.outline, uniforms.uOutline.value);
      uniforms.uExposure.value = mood.exposure ?? 1;
      const F = mood.fog;
      for (const [u, key] of [['uGap', 'gap'], ['uMist', 'mist'], ['uLowC', 'low'], ['uHighC', 'high'], ['uLit', 'light'],
        ['uShade', 'shade'], ['uStar', 'star'], ['uStarWarm', 'starWarm'], ['uBird', 'bird']]) srgb(F[key], uniforms[u].value);
      uniforms.uStars.value = F.stars; uniforms.uBirds.value = F.birds;
      // a step towards the sun or moon, in cloud units: the cloud rims on that side are lit
      uniforms.uLight.value.set(mood.sunDir[0], mood.sunDir[2]).normalize().multiplyScalar(0.09);
    },
    setMap(b) { uniforms.uBox.value.set(b.x0, b.z0, b.x1, b.z1); },
    toggleDither() { dither = !dither; uniforms.uDither.value = dither ? P.ditherAmount : 0; return dither; },
    render(scene, camera, time = 0) {
      uniforms.uTime.value = time;
      uniforms.uRange.value = camera.far - camera.near;
      uniforms.uMpp.value = (camera.top - camera.bottom) / uniforms.uLow.value.y;
      uniforms.uInvVP.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      origin.set(0, 0, 0).project(camera);           // the world's middle in picture pixels: stars and birds move with it
      uniforms.uOrigin.value.set((origin.x * 0.5 + 0.5) * uniforms.uLow.value.x, (origin.y * 0.5 + 0.5) * uniforms.uLow.value.y);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(screenScene, screenCamera);
    }
  };
}
