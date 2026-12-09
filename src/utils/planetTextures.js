import * as THREE from 'three';

const textureCache = new Map();

// Fast deterministic 3D value noise + FBM so equirectangular sphere maps have zero seams or pole distortion
function hash3(x, y, z, seed) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1597334677) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

function clamp(v, min = 0, max = 1) {
  return v < min ? min : v > max ? max : v;
}

function noise3D(x, y, z, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const fz = smooth(z - iz);

  const c000 = hash3(ix, iy, iz, seed);
  const c100 = hash3(ix + 1, iy, iz, seed);
  const c010 = hash3(ix, iy + 1, iz, seed);
  const c110 = hash3(ix + 1, iy + 1, iz, seed);
  const c001 = hash3(ix, iy, iz + 1, seed);
  const c101 = hash3(ix + 1, iy, iz + 1, seed);
  const c011 = hash3(ix, iy + 1, iz + 1, seed);
  const c111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const x00 = lerp(c000, c100, fx);
  const x10 = lerp(c010, c110, fx);
  const x01 = lerp(c001, c101, fx);
  const x11 = lerp(c011, c111, fx);

  return lerp(lerp(x00, x10, fy), lerp(x01, x11, fy), fz);
}

function fbm3D(x, y, z, seed, octaves = 4) {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * noise3D(x * freq, y * freq, z * freq, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2.05;
  }
  return value / norm;
}

function mixRgb(c1, c2, t) {
  const k = clamp(t);
  return [
    Math.round(c1[0] + (c2[0] - c1[0]) * k),
    Math.round(c1[1] + (c2[1] - c1[1]) * k),
    Math.round(c1[2] + (c2[2] - c1[2]) * k),
  ];
}

function createCanvasTexture(width, height, pixelShader, srgb = true) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(width, height);
  const data = img.data;

  for (let py = 0; py < height; py++) {
    const v = (py + 0.5) / height;
    const phi = v * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const lat = Math.abs(cosPhi); // 0 equator -> 1 pole

    for (let px = 0; px < width; px++) {
      const u = (px + 0.5) / width;
      const theta = u * Math.PI * 2;
      const sx = sinPhi * Math.cos(theta);
      const sy = cosPhi;
      const sz = sinPhi * Math.sin(theta);

      const [r, g, b, a = 255] = pixelShader(sx, sy, sz, u, v, lat);
      const idx = (py * width + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }

  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

// Generate deterministic craters for rocky bodies (Mercury, Moon, Mars)
function createCraters(count, seed) {
  const craters = [];
  for (let i = 0; i < count; i++) {
    const u = hash3(i, 1, 2, seed);
    const v = hash3(i, 3, 4, seed) * 2 - 1;
    const theta = u * Math.PI * 2;
    const r = Math.sqrt(Math.max(0, 1 - v * v));
    craters.push({
      x: r * Math.cos(theta),
      y: v,
      z: r * Math.sin(theta),
      radius: 0.04 + Math.pow(hash3(i, 5, 6, seed), 2.4) * 0.22,
      depth: 0.4 + hash3(i, 7, 8, seed) * 0.6,
    });
  }
  return craters;
}

const MERCURY_CRATERS = createCraters(72, 101);
const MOON_CRATERS = createCraters(64, 309);
const MARS_CRATERS = createCraters(32, 417);

function evaluateCraters(sx, sy, sz, craters) {
  let delta = 0;
  for (let i = 0; i < craters.length; i++) {
    const c = craters[i];
    const dx = sx - c.x;
    const dy = sy - c.y;
    const dz = sz - c.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < c.radius * 1.45) {
      const q = dist / c.radius;
      if (q < 0.85) {
        const bowl = (1 - (q / 0.85) * (q / 0.85)) * -0.45;
        delta += bowl * c.depth;
      } else {
        const rim = Math.exp(-Math.pow((q - 1.0) / 0.18, 2)) * 0.32;
        delta += rim * c.depth;
      }
    }
  }
  return delta;
}

export function getPlanetTexture(id) {
  if (textureCache.has(id)) return textureCache.get(id);

  let tex;
  switch (id) {
    case 'mercury': {
      tex = createCanvasTexture(512, 256, (sx, sy, sz) => {
        const n = fbm3D(sx * 4.5, sy * 4.5, sz * 4.5, 11, 5);
        const detail = fbm3D(sx * 14, sy * 14, sz * 14, 19, 3);
        const crater = evaluateCraters(sx, sy, sz, MERCURY_CRATERS);
        const tone = clamp(n * 0.72 + detail * 0.28 + crater * 0.35);
        const c = mixRgb([74, 72, 76], [176, 170, 162], tone);
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'venus': {
      tex = createCanvasTexture(512, 256, (sx, sy, sz, _u, _v, lat) => {
        const warp = fbm3D(sx * 2.5, sy * 2.5, sz * 2.5, 23, 4);
        const bands = fbm3D(
          sx * 1.8 + warp * 1.2,
          sy * 7.5 + warp * 0.8,
          sz * 1.8 + warp * 1.2,
          29,
          5
        );
        const swirl = Math.sin((sy * 6 + warp * 2.4) * Math.PI) * 0.5 + 0.5;
        const t = clamp(bands * 0.7 + swirl * 0.3 - lat * 0.12);
        const c = mixRgb([152, 102, 46], [242, 209, 140], t);
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'earth': {
      tex = createCanvasTexture(768, 384, (sx, sy, sz, _u, _v, lat) => {
        const cont = fbm3D(sx * 2.4, sy * 2.4, sz * 2.4, 37, 5);
        const detail = fbm3D(sx * 9.5, sy * 9.5, sz * 9.5, 43, 4);
        const elevation = cont * 0.82 + detail * 0.18;

        // Polar ice caps
        const iceThreshold = 0.82 - detail * 0.08;
        if (lat > iceThreshold) {
          const ice = mixRgb([212, 230, 245], [244, 248, 255], clamp((lat - iceThreshold) * 8));
          return [ice[0], ice[1], ice[2], 255];
        }

        if (elevation < 0.505) {
          // Ocean bathymetry
          const depth = clamp(elevation / 0.505);
          const ocean = mixRgb([7, 25, 68], [26, 98, 168], Math.pow(depth, 1.5));
          return [ocean[0], ocean[1], ocean[2], 255];
        }

        // Landmass biomes
        const landHeight = clamp((elevation - 0.505) / 0.35);
        const moisture = fbm3D(sx * 3.8 + 5, sy * 3.8, sz * 3.8, 53, 3);
        let land;
        if (landHeight > 0.72) {
          land = mixRgb([124, 114, 102], [225, 228, 232], (landHeight - 0.72) / 0.28);
        } else if (moisture < 0.44 && lat < 0.55) {
          land = mixRgb([184, 152, 98], [208, 178, 122], landHeight);
        } else {
          land = mixRgb([34, 94, 52], [92, 134, 68], clamp(landHeight * 1.1));
        }
        return [land[0], land[1], land[2], 255];
      });
      break;
    }

    case 'earth-clouds': {
      tex = createCanvasTexture(512, 256, (sx, sy, sz) => {
        const warp = fbm3D(sx * 2.2, sy * 2.2, sz * 2.2, 61, 3);
        const c = fbm3D(sx * 4.5 + warp, sy * 5.2, sz * 4.5 + warp, 67, 5);
        const alpha = clamp((c - 0.48) * 3.6);
        return [240, 247, 255, Math.round(alpha * 215)];
      });
      break;
    }

    case 'moon': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz) => {
        const mare = fbm3D(sx * 2.5, sy * 2.5, sz * 2.5, 71, 4);
        const crater = evaluateCraters(sx, sy, sz, MOON_CRATERS);
        const tone = clamp(mare * 0.75 + crater * 0.35 + 0.12);
        const c = mixRgb([84, 86, 92], [196, 198, 202], tone);
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'mars': {
      tex = createCanvasTexture(512, 256, (sx, sy, sz, _u, _v, lat) => {
        const n = fbm3D(sx * 3.1, sy * 3.1, sz * 3.1, 83, 5);
        const detail = fbm3D(sx * 10, sy * 10, sz * 10, 89, 3);
        const crater = evaluateCraters(sx, sy, sz, MARS_CRATERS);

        if (lat > 0.89 - detail * 0.05) {
          return [238, 236, 232, 255];
        }

        const tone = clamp(n * 0.74 + detail * 0.22 + crater * 0.28);
        const darkBasalt = [96, 46, 32];
        const rust = [194, 88, 48];
        const ochre = [226, 134, 84];
        const c =
          tone < 0.45
            ? mixRgb(darkBasalt, rust, tone / 0.45)
            : mixRgb(rust, ochre, (tone - 0.45) / 0.55);
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'jupiter': {
      tex = createCanvasTexture(768, 384, (sx, sy, sz, u, v) => {
        const turb = fbm3D(sx * 4.2, sy * 6.5, sz * 4.2, 97, 4);
        const fine = fbm3D(sx * 12, sy * 18, sz * 12, 103, 3);
        const yBand = v + (turb - 0.5) * 0.065;

        const bandWave =
          Math.sin(yBand * Math.PI * 13) * 0.45 +
          Math.cos(yBand * Math.PI * 25 + turb * 2.5) * 0.28 +
          (fine - 0.5) * 0.24;

        let c;
        if (bandWave > 0.2) {
          c = mixRgb([224, 198, 164], [244, 232, 212], clamp((bandWave - 0.2) * 1.4));
        } else if (bandWave > -0.15) {
          c = mixRgb([178, 118, 78], [224, 198, 164], clamp((bandWave + 0.15) / 0.35));
        } else {
          c = mixRgb([124, 72, 48], [178, 118, 78], clamp((bandWave + 0.75) / 0.6));
        }

        // Great Red Spot at southern mid-latitude
        const spotDu = ((u - 0.62 + 1.5) % 1) - 0.5;
        const spotDv = v - 0.62;
        const ellip = (spotDu * spotDu) / (0.065 * 0.065) + (spotDv * spotDv) / (0.042 * 0.042);
        if (ellip < 1.35) {
          const spotMask = clamp(1 - ellip / 1.35);
          const swirl = Math.sin(ellip * 7 + turb * 4) * 0.15 + 0.85;
          const grsColor = mixRgb([188, 72, 46], [224, 108, 68], swirl);
          c = mixRgb(c, grsColor, Math.pow(spotMask, 0.7));
        }

        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'saturn': {
      tex = createCanvasTexture(512, 256, (sx, sy, sz, _u, v, lat) => {
        const turb = fbm3D(sx * 3.5, sy * 5.0, sz * 3.5, 113, 3);
        const yBand = v + (turb - 0.5) * 0.03;
        const wave =
          Math.sin(yBand * Math.PI * 16) * 0.4 +
          Math.cos(yBand * Math.PI * 30) * 0.18 +
          0.5;
        let c = mixRgb([182, 152, 102], [238, 218, 174], clamp(wave));
        if (lat > 0.75) {
          c = mixRgb(c, [146, 144, 128], clamp((lat - 0.75) * 2.8));
        }
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'uranus': {
      tex = createCanvasTexture(512, 256, (sx, sy, sz, _u, v, lat) => {
        const haze = fbm3D(sx * 2.5, sy * 4.5, sz * 2.5, 127, 3);
        const band = Math.sin(v * Math.PI * 10 + haze * 0.8) * 0.12 + 0.5;
        let c = mixRgb([118, 212, 224], [176, 238, 242], clamp(band + haze * 0.15));
        if (lat > 0.72) {
          c = mixRgb(c, [202, 245, 248], clamp((lat - 0.72) * 2.0));
        }
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'neptune': {
      tex = createCanvasTexture(512, 256, (sx, sy, sz, u, v) => {
        const turb = fbm3D(sx * 3.6, sy * 6.0, sz * 3.6, 139, 4);
        const band = Math.sin(v * Math.PI * 12 + turb * 1.4) * 0.35 + 0.5;
        let c = mixRgb([26, 68, 168], [62, 134, 232], clamp(band));

        // Great Dark Spot
        const du = ((u - 0.38 + 1.5) % 1) - 0.5;
        const dv = v - 0.58;
        const ellip = (du * du) / (0.055 * 0.055) + (dv * dv) / (0.036 * 0.036);
        if (ellip < 1.2) {
          c = mixRgb(c, [14, 34, 98], clamp(1 - ellip / 1.2) * 0.85);
        }

        // High-altitude methane cirrus streaks
        const streak = fbm3D(sx * 2.5, sy * 16.0, sz * 2.5, 149, 3);
        if (streak > 0.68) {
          c = mixRgb(c, [205, 232, 255], clamp((streak - 0.68) * 3.2));
        }

        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    default: {
      tex = createCanvasTexture(256, 128, () => [180, 180, 190, 255]);
    }
  }

  textureCache.set(id, tex);
  return tex;
}

export function getRingTexture(type = 'saturn') {
  const key = `ring-${type}`;
  if (textureCache.has(key)) return textureCache.get(key);

  const width = 512;
  const height = 16;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(width, height);
  const data = img.data;

  for (let px = 0; px < width; px++) {
    const r = px / (width - 1); // 0 = inner edge, 1 = outer edge
    let rgb;
    let alpha;

    if (type === 'saturn') {
      const fineRipple =
        Math.sin(r * 160) * 0.14 +
        Math.sin(r * 420) * 0.08 +
        Math.cos(r * 75) * 0.1;

      if (r < 0.18) {
        // C Ring (faint dusky inner ring)
        alpha = clamp((r / 0.18) * 0.25 + fineRipple * 0.08);
        rgb = [155, 142, 122];
      } else if (r < 0.56) {
        // B Ring (brightest, densest)
        alpha = clamp(0.84 + fineRipple * 0.18);
        rgb = mixRgb([198, 178, 142], [238, 224, 194], clamp(0.5 + fineRipple * 2));
      } else if (r < 0.64) {
        // Cassini Division (dark gap)
        alpha = 0.04;
        rgb = [90, 82, 70];
      } else if (r < 0.96) {
        // A Ring with Encke Gap around 0.87
        const encke = Math.abs(r - 0.87) < 0.012 ? 0.12 : 1.0;
        alpha = clamp((0.62 + fineRipple * 0.14) * encke);
        rgb = mixRgb([184, 168, 140], [218, 204, 178], clamp(0.5 + fineRipple * 1.5));
      } else {
        // Outer fade & F ring wisp
        alpha = r > 0.985 && r < 0.994 ? 0.35 : 0.0;
        rgb = [215, 200, 172];
      }
    } else {
      // Uranus subtle narrow dusty rings
      const bands = [0.22, 0.45, 0.62, 0.78, 0.92];
      let intensity = 0;
      for (const b of bands) {
        intensity = Math.max(intensity, Math.exp(-Math.pow((r - b) / 0.025, 2)));
      }
      alpha = clamp(intensity * 0.36);
      rgb = [145, 210, 224];
    }

    for (let py = 0; py < height; py++) {
      const idx = (py * width + px) * 4;
      data[idx] = rgb[0];
      data[idx + 1] = rgb[1];
      data[idx + 2] = rgb[2];
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function getMinorBodyTexture(preset) {
  const key = `minor-${preset}`;
  if (textureCache.has(key)) return textureCache.get(key);

  let tex;
  switch (preset) {
    case 'io-sulfur': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz) => {
        const n = fbm3D(sx * 4.5, sy * 4.5, sz * 4.5, 211, 4);
        const spot = fbm3D(sx * 11, sy * 11, sz * 11, 223, 3);
        let c = mixRgb([214, 152, 42], [248, 224, 92], clamp(n * 1.2));
        if (spot > 0.68) {
          c = mixRgb(c, [175, 58, 22], clamp((spot - 0.68) * 4));
        } else if (spot < 0.28) {
          c = mixRgb(c, [58, 34, 24], clamp((0.28 - spot) * 4));
        }
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'europa-ice': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz) => {
        const base = fbm3D(sx * 3.5, sy * 3.5, sz * 3.5, 227, 4);
        const streak1 = Math.abs(Math.sin((sx * 5 + sy * 7 + base * 2.5) * Math.PI));
        const streak2 = Math.abs(Math.sin((sz * 6 - sy * 4 + base * 2.0) * Math.PI));
        const lineae = Math.max(
          streak1 < 0.08 ? 1 - streak1 / 0.08 : 0,
          streak2 < 0.07 ? 1 - streak2 / 0.07 : 0
        );
        let c = mixRgb([204, 214, 224], [240, 244, 248], base);
        c = mixRgb(c, [156, 98, 72], lineae * 0.72);
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'ganymede-grooved': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz) => {
        const n = fbm3D(sx * 3.8, sy * 3.8, sz * 3.8, 233, 4);
        const groove = Math.sin((sx * 10 + sy * 12 + n * 3) * Math.PI) * 0.5 + 0.5;
        const c =
          n > 0.5
            ? mixRgb([144, 140, 134], [202, 198, 190], groove * 0.8)
            : mixRgb([84, 78, 74], [134, 128, 120], n * 2);
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'callisto-dark': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz) => {
        const n = fbm3D(sx * 4.5, sy * 4.5, sz * 4.5, 239, 4);
        const glint = fbm3D(sx * 18, sy * 18, sz * 18, 241, 2);
        const crater = evaluateCraters(sx, sy, sz, MOON_CRATERS);
        let c = mixRgb([68, 62, 58], [132, 124, 114], clamp(n + crater * 0.3));
        if (glint > 0.74) {
          c = mixRgb(c, [226, 230, 234], clamp((glint - 0.74) * 3.5));
        }
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'enceladus-white': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz, _u, v) => {
        const n = fbm3D(sx * 4, sy * 4, sz * 4, 251, 3);
        let c = mixRgb([216, 230, 242], [248, 252, 255], n);
        if (v > 0.78) {
          const stripe = Math.abs(Math.sin((sx * 9 + sz * 7) * Math.PI));
          if (stripe < 0.16) {
            c = mixRgb(c, [112, 194, 236], 0.7);
          }
        }
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'titan-amber': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz, _u, _v, lat) => {
        const n = fbm3D(sx * 2.2, sy * 5.0, sz * 2.2, 257, 4);
        let c = mixRgb([184, 118, 42], [238, 178, 86], clamp(n));
        if (lat > 0.72) {
          c = mixRgb(c, [134, 96, 54], (lat - 0.72) * 2.4);
        }
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'iapetus-dichotomy': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz) => {
        const n = fbm3D(sx * 4, sy * 4, sz * 4, 263, 4);
        const blend = clamp((sx + (n - 0.5) * 0.45 + 0.15) * 1.9);
        const c = mixRgb([56, 48, 44], [224, 226, 230], blend);
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'miranda-chevron': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz) => {
        const n = fbm3D(sx * 5, sy * 5, sz * 5, 269, 4);
        const groove = Math.sin((sx * 11 - sy * 9 + n * 2.8) * Math.PI) * 0.5 + 0.5;
        const c = mixRgb([124, 132, 142], [212, 220, 228], clamp(n * 0.65 + groove * 0.35));
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'umbriel-dark': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz) => {
        const n = fbm3D(sx * 4.5, sy * 4.5, sz * 4.5, 271, 4);
        const crater = evaluateCraters(sx, sy, sz, MOON_CRATERS);
        const c = mixRgb([52, 54, 60], [108, 110, 116], clamp(n + crater * 0.25));
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'triton-cantaloupe': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz, _u, v) => {
        const n = fbm3D(sx * 7.5, sy * 7.5, sz * 7.5, 277, 4);
        let c = mixRgb([178, 152, 148], [226, 212, 204], n);
        if (v > 0.62) {
          c = mixRgb(c, [238, 224, 220], clamp((v - 0.62) * 2.4));
        }
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'charon-redpole': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz, _u, v) => {
        const n = fbm3D(sx * 4, sy * 4, sz * 4, 281, 4);
        let c = mixRgb([118, 120, 126], [186, 188, 192], n);
        if (v < 0.22 + (n - 0.5) * 0.08) {
          c = mixRgb(c, [144, 74, 52], 0.82);
        }
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'pluto-heart': {
      tex = createCanvasTexture(384, 192, (sx, sy, sz, u, v) => {
        const n = fbm3D(sx * 3.6, sy * 3.6, sz * 3.6, 283, 4);
        let c = mixRgb([138, 96, 72], [214, 184, 152], n);
        const du = ((u - 0.45 + 1.5) % 1) - 0.5;
        const dv = v - 0.52;
        const heartDist = (du * du) / (0.11 * 0.11) + (dv * dv) / (0.13 * 0.13);
        if (heartDist < 1.15) {
          c = mixRgb(c, [242, 232, 220], clamp(1 - heartDist / 1.15) * 0.9);
        }
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'ceres-occator': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz, u, v) => {
        const n = fbm3D(sx * 4.8, sy * 4.8, sz * 4.8, 293, 4);
        const crater = evaluateCraters(sx, sy, sz, MOON_CRATERS);
        let c = mixRgb([76, 78, 82], [148, 150, 154], clamp(n + crater * 0.3));
        const du = ((u - 0.55 + 1.5) % 1) - 0.5;
        const dv = v - 0.44;
        if (du * du + dv * dv < 0.0022) {
          c = [242, 246, 250];
        }
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'haumea-ice': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz, u, v) => {
        const n = fbm3D(sx * 4, sy * 4, sz * 4, 307, 3);
        let c = mixRgb([214, 222, 232], [248, 250, 255], n);
        const du = ((u - 0.35 + 1.5) % 1) - 0.5;
        const dv = v - 0.5;
        if (du * du + dv * dv < 0.012) {
          c = mixRgb(c, [168, 92, 76], 0.72);
        }
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'makemake-tholin': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz) => {
        const n = fbm3D(sx * 3.8, sy * 3.8, sz * 3.8, 311, 4);
        const c = mixRgb([152, 82, 54], [222, 148, 102], n);
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'eris-methane': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz) => {
        const n = fbm3D(sx * 3.5, sy * 3.5, sz * 3.5, 313, 3);
        const c = mixRgb([212, 218, 226], [248, 250, 254], n);
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'vesta-basalt': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz) => {
        const n = fbm3D(sx * 5.2, sy * 5.2, sz * 5.2, 317, 4);
        const crater = evaluateCraters(sx, sy, sz, MERCURY_CRATERS);
        const c = mixRgb([102, 96, 90], [176, 168, 158], clamp(n + crater * 0.35));
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'dark-asteroid': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz) => {
        const n = fbm3D(sx * 6, sy * 6, sz * 6, 331, 4);
        const crater = evaluateCraters(sx, sy, sz, MOON_CRATERS);
        const c = mixRgb([64, 60, 58], [134, 128, 122], clamp(n + crater * 0.35));
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'warm-regolith':
    case 'warm-icy': {
      tex = createCanvasTexture(256, 128, (sx, sy, sz) => {
        const n = fbm3D(sx * 4.6, sy * 4.6, sz * 4.6, 337, 4);
        const c = mixRgb([128, 118, 112], [198, 188, 178], n);
        return [c[0], c[1], c[2], 255];
      });
      break;
    }

    case 'icy-cratered':
    case 'cratered-gray':
    default: {
      tex = createCanvasTexture(256, 128, (sx, sy, sz) => {
        const n = fbm3D(sx * 4.2, sy * 4.2, sz * 4.2, 347, 4);
        const crater = evaluateCraters(sx, sy, sz, MOON_CRATERS);
        const c = mixRgb([112, 116, 124], [208, 212, 220], clamp(n + crater * 0.3));
        return [c[0], c[1], c[2], 255];
      });
      break;
    }
  }

  textureCache.set(key, tex);
  return tex;
}
