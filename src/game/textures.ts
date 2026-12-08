import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphalt: THREE.CanvasTexture;
  asphaltNormal: THREE.DataTexture;
  asphaltRoughness: THREE.DataTexture;
  carbonFiber: THREE.CanvasTexture;
  curb: THREE.CanvasTexture;
  chevron: THREE.CanvasTexture;
  checkered: THREE.CanvasTexture;
  gantryBanner: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  underglowPool: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  cityWindows: THREE.CanvasTexture;
  distanceMarkers: THREE.CanvasTexture[]; // [300m, 200m, 100m]
  sponsorBillboards: THREE.CanvasTexture[]; // ["UWU GT", "TURBO", "APEX"]
  rankBadges: THREE.CanvasTexture[]; // index 0..4 => rank 1..5
  dispose: () => void;
}

function configureColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  wrapS: THREE.Wrapping = THREE.RepeatWrapping,
  wrapT: THREE.Wrapping = THREE.RepeatWrapping,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createAsphaltCanvas(): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#22252e';
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0.0, 'rgba(15, 17, 23, 0.28)');
  grad.addColorStop(0.22, 'rgba(42, 46, 56, 0.16)');
  grad.addColorStop(0.5, 'rgba(18, 20, 26, 0.24)');
  grad.addColorStop(0.78, 'rgba(42, 46, 56, 0.16)');
  grad.addColorStop(1.0, 'rgba(15, 17, 23, 0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 11000; i++) {
    const x = nextRand() * size;
    const y = nextRand() * size;
    const r = 0.8 + nextRand() * 1.9;
    const shade = 24 + Math.floor(nextRand() * 46);
    ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 6})`;
    ctx.fillRect(x, y, r, r);
  }

  return canvas;
}

function createAsphaltNormalAndRoughness(anisotropy: number): {
  normal: THREE.DataTexture;
  roughness: THREE.DataTexture;
} {
  const size = 256;
  const heights = new Float32Array(size * size);
  let seed = 4242;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const groove = Math.sin((x / size) * Math.PI * 8) * 0.12;
      heights[y * size + x] = nextRand() * 0.88 + groove;
    }
  }

  const normalData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const strength = 2.1;

  for (let y = 0; y < size; y++) {
    const yPrev = (y - 1 + size) % size;
    const yNext = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xPrev = (x - 1 + size) % size;
      const xNext = (x + 1) % size;

      const dX = (heights[y * size + xNext] - heights[y * size + xPrev]) * strength;
      const dY = (heights[yNext * size + x] - heights[yPrev * size + x]) * strength;

      const nx = -dX;
      const ny = -dY;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);

      const idx = (y * size + x) * 4;
      normalData[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;

      const u = x / size;
      const trackPolish =
        Math.exp(-Math.pow((u - 0.25) * 8, 2)) +
        Math.exp(-Math.pow((u - 0.75) * 8, 2));
      const rVal = Math.round(
        THREE.MathUtils.clamp(
          215 - trackPolish * 45 + (heights[y * size + x] - 0.5) * 32,
          130,
          240,
        ),
      );
      roughData[idx] = rVal;
      roughData[idx + 1] = rVal;
      roughData[idx + 2] = rVal;
      roughData[idx + 3] = 255;
    }
  }

  const normal = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat);
  normal.wrapS = THREE.RepeatWrapping;
  normal.wrapT = THREE.RepeatWrapping;
  normal.anisotropy = anisotropy;
  normal.needsUpdate = true;

  const roughness = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.anisotropy = anisotropy;
  roughness.needsUpdate = true;

  return { normal, roughness };
}

function createCarbonCanvas(): HTMLCanvasElement {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f1219';
  ctx.fillRect(0, 0, size, size);

  const cell = 8;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const diag = ((x + y) / cell) % 2 === 0;
      ctx.fillStyle = diag ? '#1d222e' : '#13161f';
      ctx.fillRect(x, y, cell - 1, cell - 1);
    }
  }
  return canvas;
}

function createCurbCanvas(): HTMLCanvasElement {
  const width = 256;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const stripes = 4;
  const stripeH = height / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#e11d48' : '#e2e8f0';
    ctx.fillRect(0, i * stripeH, width, stripeH);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(0, i * stripeH, width, 4);
  }

  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fillRect(0, 0, 14, height);
  ctx.fillRect(width - 14, 0, 14, height);

  return canvas;
}

function createChevronCanvas(): HTMLCanvasElement {
  const width = 512;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#050a07';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#0d4d29';
  ctx.fillRect(0, 0, width, 10);
  ctx.fillRect(0, height - 10, width, 10);

  const count = 4;
  const cellW = width / count;
  const midY = height / 2;

  for (let i = 0; i < count; i++) {
    const startX = i * cellW + 14;
    const tipX = startX + 64;
    const thickness = 34;

    ctx.fillStyle = '#14ff72';
    ctx.beginPath();
    ctx.moveTo(startX, 18);
    ctx.lineTo(startX + thickness, 18);
    ctx.lineTo(tipX + thickness, midY);
    ctx.lineTo(startX + thickness, height - 18);
    ctx.lineTo(startX, height - 18);
    ctx.lineTo(tipX, midY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#d1ffe3';
    ctx.beginPath();
    ctx.moveTo(startX + 8, 28);
    ctx.lineTo(startX + thickness - 8, 28);
    ctx.lineTo(tipX + thickness - 10, midY);
    ctx.lineTo(startX + thickness - 8, height - 28);
    ctx.lineTo(startX + 8, height - 28);
    ctx.lineTo(tipX + 6, midY);
    ctx.closePath();
    ctx.fill();
  }

  return canvas;
}

function createCheckeredCanvas(): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cols = 8;
  const rows = 4;
  const cw = size / cols;
  const rh = size / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#e2e8f0' : '#0f172a';
      ctx.fillRect(c * cw, r * rh, cw, rh);
    }
  }
  return canvas;
}

function createGantryBannerCanvas(): HTMLCanvasElement {
  const width = 1024;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, width, 0);
  bg.addColorStop(0, '#121521');
  bg.addColorStop(0.5, '#1d182b');
  bg.addColorStop(1, '#121521');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#ff5e2b';
  ctx.fillRect(0, 0, width, 16);
  ctx.fillRect(0, height - 16, width, 16);

  const sq = 32;
  for (let r = 1; r < 7; r++) {
    for (let c = 0; c < 4; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#e2e8f0' : '#0f172a';
      ctx.fillRect(24 + c * sq, r * sq, sq, sq);
      ctx.fillRect(width - 24 - (4 - c) * sq, r * sq, sq, sq);
    }
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 700 118px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('UWU GT', width / 2, height / 2 + 4);

  return canvas;
}

function createSponsorBillboardCanvas(
  brand: string,
  sub: string,
  accent: string,
): HTMLCanvasElement {
  const w = 512;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c101b';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 22, h);
  ctx.fillRect(w - 22, 0, 22, h);
  ctx.fillRect(0, h - 12, w, 12);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 700 84px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(brand, w / 2, h / 2 - 10);

  ctx.fillStyle = accent;
  ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(sub, w / 2, h - 38);

  return canvas;
}

function createContactShadowCanvas(): HTMLCanvasElement {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.88)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.52)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return canvas;
}

function createUnderglowCanvas(): HTMLCanvasElement {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.14,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.42)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return canvas;
}

function createSmokePuffCanvas(): HTMLCanvasElement {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.06,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(241, 245, 249, 0.72)');
  grad.addColorStop(0.45, 'rgba(203, 213, 225, 0.36)');
  grad.addColorStop(1, 'rgba(203, 213, 225, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return canvas;
}

function createCityWindowsCanvas(): HTMLCanvasElement {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#070b18';
  ctx.fillRect(0, 0, w, h);

  let seed = 7788;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const cols = 12;
  const rows = 28;
  const cw = w / cols;
  const rh = h / rows;

  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const p = rand();
      if (p < 0.34) {
        ctx.fillStyle =
          p < 0.14 ? '#22d3ee' : p < 0.25 ? '#f472b6' : '#fbbf24';
        ctx.fillRect(c * cw + 3, r * rh + 3, cw - 6, rh - 6);
      }
    }
  }

  return canvas;
}

function createDistanceMarkerCanvas(label: string): HTMLCanvasElement {
  const w = 256;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = '#ef4444';
  ctx.fillRect(14, 14, w - 28, 22);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 84px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w / 2, h / 2 + 14);

  return canvas;
}

function createRankBadgeCanvas(rank: number): HTMLCanvasElement {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  let fill = '#e2e8f0';
  let text = '#0b0e16';
  let ring = '#94a3b8';

  if (rank === 1) {
    fill = '#22c55e';
    text = '#04140a';
    ring = '#86efac';
  } else if (rank === 2) {
    fill = '#facc15';
    text = '#1c1502';
    ring = '#fef08a';
  } else if (rank === 3) {
    fill = '#ef4444';
    text = '#ffffff';
    ring = '#fca5a5';
  }

  const cx = size / 2;
  const cy = size / 2 - 4;
  const r = 44;

  ctx.beginPath();
  ctx.arc(cx, cy + 5, r + 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#090c14';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
  ctx.strokeStyle = ring;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - 12, cy + r - 1);
  ctx.lineTo(cx + 12, cy + r - 1);
  ctx.lineTo(cx, cy + r + 14);
  ctx.closePath();
  ctx.fillStyle = '#090c14';
  ctx.fill();

  ctx.fillStyle = text;
  ctx.font = '700 56px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(rank), cx, cy + 3);

  return canvas;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const asphalt = configureColorTexture(createAsphaltCanvas(), maxAnisotropy);
  const { normal: asphaltNormal, roughness: asphaltRoughness } =
    createAsphaltNormalAndRoughness(maxAnisotropy);
  const carbonFiber = configureColorTexture(createCarbonCanvas(), maxAnisotropy);
  carbonFiber.repeat.set(6, 6);

  const curb = configureColorTexture(createCurbCanvas(), maxAnisotropy);
  const chevron = configureColorTexture(
    createChevronCanvas(),
    maxAnisotropy,
    THREE.RepeatWrapping,
    THREE.ClampToEdgeWrapping,
  );
  const checkered = configureColorTexture(
    createCheckeredCanvas(),
    maxAnisotropy,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping,
  );
  const gantryBanner = configureColorTexture(
    createGantryBannerCanvas(),
    maxAnisotropy,
    THREE.ClampToEdgeWrapping,
    THREE.ClampToEdgeWrapping,
  );

  const contactShadow = new THREE.CanvasTexture(createContactShadowCanvas());
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  const underglowPool = new THREE.CanvasTexture(createUnderglowCanvas());
  underglowPool.colorSpace = THREE.SRGBColorSpace;
  underglowPool.needsUpdate = true;

  const smokePuff = new THREE.CanvasTexture(createSmokePuffCanvas());
  smokePuff.colorSpace = THREE.SRGBColorSpace;
  smokePuff.needsUpdate = true;

  const cityWindows = configureColorTexture(
    createCityWindowsCanvas(),
    maxAnisotropy,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping,
  );

  const distanceMarkers = ['300m', '200m', '100m'].map((label) =>
    configureColorTexture(
      createDistanceMarkerCanvas(label),
      maxAnisotropy,
      THREE.ClampToEdgeWrapping,
      THREE.ClampToEdgeWrapping,
    ),
  );

  const sponsorBillboards = [
    createSponsorBillboardCanvas('UWU GT', 'SUNSET CHAMPIONSHIP', '#ff6a2b'),
    createSponsorBillboardCanvas('TURBO', 'NITRO PERFORMANCE', '#06b6d4'),
    createSponsorBillboardCanvas('APEX', 'GT RACING DIVISION', '#facc15'),
  ].map((canvas) =>
    configureColorTexture(
      canvas,
      maxAnisotropy,
      THREE.ClampToEdgeWrapping,
      THREE.ClampToEdgeWrapping,
    ),
  );

  const rankBadges = [1, 2, 3, 4, 5].map((rank) => {
    const tex = new THREE.CanvasTexture(createRankBadgeCanvas(rank));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  });

  return {
    asphalt,
    asphaltNormal,
    asphaltRoughness,
    carbonFiber,
    curb,
    chevron,
    checkered,
    gantryBanner,
    contactShadow,
    underglowPool,
    smokePuff,
    cityWindows,
    distanceMarkers,
    sponsorBillboards,
    rankBadges,
    dispose: () => {
      asphalt.dispose();
      asphaltNormal.dispose();
      asphaltRoughness.dispose();
      carbonFiber.dispose();
      curb.dispose();
      chevron.dispose();
      checkered.dispose();
      gantryBanner.dispose();
      contactShadow.dispose();
      underglowPool.dispose();
      smokePuff.dispose();
      cityWindows.dispose();
      distanceMarkers.forEach((t) => t.dispose());
      sponsorBillboards.forEach((t) => t.dispose());
      rankBadges.forEach((t) => t.dispose());
    },
  };
}
