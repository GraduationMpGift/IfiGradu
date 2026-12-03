// The pixel look. The scene is drawn into a small render target (colour and depth), then one pass
// draws it to the screen with hard pixels: 1 px dark outlines from depth jumps and folds, ordered
// (Bayer) dithering, and every pixel snapped to the nearest colour of a small palette. Past the
// edge of the map the picture fades into the background, so the map has no hard cut.
import * as THREE from 'three';
import { CONFIG } from './config.js';

const MAX = 40;                                       // palette colours at most

const fragment = /* glsl */`
uniform sampler2D tColor, tDepth;
uniform vec2 uLow;              // size of the small picture
uniform float uScale;           // screen pixels per picture pixel
uniform float uRange;           // far - near, so depth reads in metres (orthographic depth is linear)
uniform float uSil, uCrease, uOutlineAmt, uDither, uExposure, uMpp;   // uMpp: metres per picture pixel
uniform vec3 uOutline, uBg;
uniform mat4 uInvVP;            // picture position and depth back to the world
uniform vec4 uBox;              // the map: x0, z0, x1, z1 in metres
uniform vec3 uFade;             // starts this far inside the edge, full this far outside, how strong
uniform vec3 uPalette[${MAX}];
uniform int uCount;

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

void main() {
  vec2 p = floor(gl_FragCoord.xy / uScale);
  if (p.x >= uLow.x || p.y >= uLow.y) { gl_FragColor = vec4(uOutline, 1.0); return; }
  vec3 c = toSRGB(texture2D(tColor, (p + 0.5) / uLow).rgb * uExposure);

  // outline. On any flat surface the depth changes evenly from pixel to pixel, so the second
  // difference along x and along y is zero. A big positive one: this pixel is the near side of a
  // jump (silhouette) and gets the line. A small negative one: a fold such as wall meeting ground.
  float d0 = depthAt(p);
  if (d0 < uRange * 0.999) {
    float sx = depthAt(p - vec2(1.0, 0.0)) + depthAt(p + vec2(1.0, 0.0)) - 2.0 * d0;
    float sy = depthAt(p - vec2(0.0, 1.0)) + depthAt(p + vec2(0.0, 1.0)) - 2.0 * d0;
    float s = max(sx, sy), v = min(sx, sy);
    float near = uSil * uMpp + 0.05, fold = uCrease * uMpp + 0.05;
    if (s > near || (v < -fold && v > -near * 4.0)) c = mix(c, uOutline, uOutlineAmt * clamp(2.5 / uMpp, 0.35, 1.0));
  }

  // fade past the map's edge: find where this pixel is on the ground
  float fade = 0.0;
  float raw = texture2D(tDepth, (p + 0.5) / uLow).x;
  if (raw < 0.9999) {
    vec4 w = uInvVP * vec4((p + 0.5) / uLow * 2.0 - 1.0, raw * 2.0 - 1.0, 1.0);
    vec3 pos = w.xyz / w.w;
    float ox = max(max(uBox.x - pos.x, pos.x - uBox.z), 0.0), oz = max(max(uBox.y - pos.z, pos.z - uBox.w), 0.0);
    float inside = min(min(pos.x - uBox.x, uBox.z - pos.x), min(pos.z - uBox.y, uBox.w - pos.z));
    float s = (ox > 0.0 || oz > 0.0) ? length(vec2(ox, oz)) : -inside;
    fade = smoothstep(-uFade.x, uFade.y, s) * uFade.z;
  }

  // snap to the palette; past the edge, a growing share of pixels (in the Bayer pattern) become the
  // background colour. Only two colours meet, so the fade never shows stripes of in-between colours.
  vec3 best = nearest(c + bayer(p) * uDither);
  if (bayer(p) + 0.5 < fade) best = nearest(uBg);
  gl_FragColor = vec4(best, 1.0);
}`;

export function createPixelPass(renderer) {
  const P = CONFIG.pixel;
  const target = new THREE.WebGLRenderTarget(16, 16, {
    type: THREE.HalfFloatType,                     // no banding in the dark night colours
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, stencilBuffer: true   // stencil: the lake fill (ground.js)
  });
  target.depthTexture = new THREE.DepthTexture(16, 16, THREE.UnsignedInt248Type);
  target.depthTexture.format = THREE.DepthStencilFormat;

  const palette = Array.from({ length: MAX }, () => new THREE.Vector3());
  const uniforms = {
    tColor: { value: target.texture }, tDepth: { value: target.depthTexture },
    uLow: { value: new THREE.Vector2(16, 16) }, uScale: { value: 2 }, uRange: { value: 1 },
    uSil: { value: P.silhouette }, uCrease: { value: P.crease }, uOutlineAmt: { value: P.outline },
    uDither: { value: P.dither ? P.ditherAmount : 0 }, uOutline: { value: new THREE.Vector3() },
    uPalette: { value: palette }, uCount: { value: 0 }, uExposure: { value: 1 }, uMpp: { value: 1 },
    uBg: { value: new THREE.Vector3() }, uInvVP: { value: new THREE.Matrix4() },
    uBox: { value: new THREE.Vector4(-1e6, -1e6, 1e6, 1e6) },
    uFade: { value: new THREE.Vector3(P.edgeFade.inside, P.edgeFade.outside, P.edgeFade.strength) }
  };
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ uniforms, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: fragment, depthTest: false, depthWrite: false })
  );
  quad.frustumCulled = false;
  const screenScene = new THREE.Scene(), screenCamera = new THREE.Camera();
  screenScene.add(quad);
  let dither = P.dither;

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
      srgb(mood.background, uniforms.uBg.value);
      uniforms.uExposure.value = mood.exposure ?? 1;
    },
    setMap(b) { uniforms.uBox.value.set(b.x0, b.z0, b.x1, b.z1); },
    toggleDither() { dither = !dither; uniforms.uDither.value = dither ? P.ditherAmount : 0; return dither; },
    render(scene, camera) {
      uniforms.uRange.value = camera.far - camera.near;
      uniforms.uMpp.value = (camera.top - camera.bottom) / uniforms.uLow.value.y;
      uniforms.uInvVP.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(screenScene, screenCamera);
    }
  };
}
