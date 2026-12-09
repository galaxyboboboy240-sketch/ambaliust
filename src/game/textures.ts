import * as THREE from 'three';
import { CheckoutDisplayState, ProductDef, formatRupiah } from '../types/game';

function configureColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  if (repeatX !== 1 || repeatY !== 1) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
  }
  texture.needsUpdate = true;
  return texture;
}

export function createCeramicTileTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm sandstone-taupe retail floor tile (comfortable contrast, no white glare)
  ctx.fillStyle = '#cfc4b2';
  ctx.fillRect(0, 0, size, size);

  const tiles = 4;
  const tileSize = size / tiles;

  for (let row = 0; row < tiles; row++) {
    for (let col = 0; col < tiles; col++) {
      const x = col * tileSize;
      const y = row * tileSize;
      const isAlt = (row + col) % 2 === 0;
      ctx.fillStyle = isAlt ? '#d9cfc0' : '#cabfa9';
      ctx.fillRect(x + 3, y + 3, tileSize - 6, tileSize - 6);

      // Subtle inner tile bevel
      ctx.strokeStyle = 'rgba(255,250,240,0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 5, y + 5, tileSize - 10, tileSize - 10);

      // Natural stone terrazzo flecks
      for (let i = 0; i < 14; i++) {
        const seed = (row * 17 + col * 31 + i * 13) % 97;
        const fx = x + 10 + ((seed * 19) % (tileSize - 20));
        const fy = y + 10 + ((seed * 37) % (tileSize - 20));
        ctx.fillStyle = i % 3 === 0 ? 'rgba(110, 96, 80, 0.24)' : 'rgba(245, 238, 224, 0.35)';
        ctx.fillRect(fx, fy, 3, 3);
      }
    }
  }

  // Distinct warm-slate grout lines
  ctx.strokeStyle = '#9c8f7d';
  ctx.lineWidth = 4;
  for (let i = 0; i <= tiles; i++) {
    const pos = i * tileSize;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
  }

  return configureColorTexture(canvas, anisotropy, 9, 8);
}

export function createWallTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Soft muted sage-linen upper wall (easy on eyes, zero white glare)
  const upperGrad = ctx.createLinearGradient(0, 0, 0, 314);
  upperGrad.addColorStop(0, '#c2ccb9');
  upperGrad.addColorStop(1, '#d7ded0');
  ctx.fillStyle = upperGrad;
  ctx.fillRect(0, 0, 512, 314);

  // Deep forest-green accent frieze & oak chair-rail molding
  ctx.fillStyle = '#166534';
  ctx.fillRect(0, 310, 512, 18);
  ctx.fillStyle = '#7c4a26';
  ctx.fillRect(0, 328, 512, 12);

  // Rich warm walnut wood wainscoting on lower wall
  ctx.fillStyle = '#8b5a36';
  ctx.fillRect(0, 340, 512, 172);

  // Vertical walnut paneling & wood grain variation
  for (let x = 0; x < 512; x += 64) {
    ctx.fillStyle = (x / 64) % 2 === 0 ? '#93613c' : '#835431';
    ctx.fillRect(x + 2, 344, 60, 152);

    ctx.fillStyle = 'rgba(60, 34, 14, 0.22)';
    ctx.fillRect(x + 18, 348, 4, 144);
    ctx.fillRect(x + 42, 348, 3, 144);

    ctx.fillStyle = '#5c381e';
    ctx.fillRect(x, 340, 3, 160);
  }

  // Dark espresso baseboard band
  ctx.fillStyle = '#292524';
  ctx.fillRect(0, 494, 512, 18);

  return configureColorTexture(canvas, anisotropy, 5, 1);
}

export function createCeilingTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Matte modern charcoal-slate acoustic ceiling
  ctx.fillStyle = '#3b4048';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#2c3036';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  return configureColorTexture(canvas, anisotropy, 8, 7);
}

export function createCardboardTexture(anisotropy: number, product?: ProductDef): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c89d6c';
  ctx.fillRect(0, 0, 256, 256);

  // Corrugated cardboard subtle lines
  ctx.fillStyle = 'rgba(130, 88, 44, 0.12)';
  for (let y = 0; y < 256; y += 8) {
    ctx.fillRect(0, y, 256, 2);
  }

  // Packing tape stripe
  ctx.fillStyle = '#d8b482';
  ctx.fillRect(0, 18, 256, 22);

  if (product) {
    // Shipping label sticker
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(28, 72, 200, 128);
    ctx.strokeStyle = '#27272a';
    ctx.lineWidth = 4;
    ctx.strokeRect(28, 72, 200, 128);

    // Color bar
    ctx.fillStyle = product.primaryColor;
    ctx.fillRect(28, 72, 200, 34);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(product.shortName.toUpperCase(), 128, 96);

    ctx.fillStyle = '#18181b';
    ctx.font = '700 26px "Outfit", sans-serif';
    ctx.fillText(`ISI ${product.itemsPerBox} PCS`, 128, 146);

    ctx.fillStyle = '#52525b';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText(product.unitLabel, 128, 180);
  }

  return configureColorTexture(canvas, anisotropy);
}

export function createProductLabelTexture(product: ProductDef, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = product.labelBg;
  ctx.fillRect(0, 0, 256, 256);

  // Top & bottom brand bands
  ctx.fillStyle = product.primaryColor;
  ctx.fillRect(0, 0, 256, 70);
  ctx.fillRect(0, 208, 256, 48);

  // Center emblem circle
  ctx.fillStyle = product.accentColor;
  ctx.beginPath();
  ctx.arc(128, 138, 52, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = product.primaryColor;
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(product.shortName.toUpperCase(), 128, 45);

  ctx.fillStyle = '#18181b';
  ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(product.unitLabel, 128, 147);

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('KUALITAS SEGAR', 128, 238);

  return configureColorTexture(canvas, anisotropy);
}

export function drawPriceTagCanvas(
  canvas: HTMLCanvasElement,
  product: ProductDef | null,
  price: number,
  stockCount: number
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  if (!product) {
    ctx.fillStyle = '#f4f4f5';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#a1a1aa';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = '#71717a';
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SLOT KOSONG', w / 2, h / 2 + 8);
    return;
  }

  // Crisp retail price tag
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  // Colored top strip
  ctx.fillStyle = product.primaryColor;
  ctx.fillRect(0, 0, w, 38);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(product.shortName, 14, 26);

  // Stock count on top right
  ctx.textAlign = 'right';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(`${stockCount}/4`, w - 14, 26);

  // Highlight yellow price band
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(10, 46, w - 20, 62);

  ctx.fillStyle = '#18181b';
  ctx.font = '700 34px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(formatRupiah(price), w / 2, 88);

  ctx.strokeStyle = '#27272a';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);
}

export function createSignTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  textColor: string,
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 140);

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.font = '700 46px "Outfit", sans-serif';
  ctx.fillText(title, 256, 78);

  ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
  ctx.globalAlpha = 0.88;
  ctx.fillText(subtitle, 256, 122);

  return configureColorTexture(canvas, anisotropy);
}

export function drawPosScreenCanvas(canvas: HTMLCanvasElement, checkout: CheckoutDisplayState) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);

  // Header bar
  ctx.fillStyle = '#15803d';
  ctx.fillRect(0, 0, w, 46);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 20px "Outfit", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('KASIR TOKO SEGAR', 16, 30);

  if (!checkout.active) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Menunggu Pelanggan...', w / 2, h / 2 + 12);
    return;
  }

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Pelanggan: ${checkout.customerName}`, 16, 76);

  let y = 108;
  checkout.items.forEach((item) => {
    ctx.fillStyle = item.scanned ? '#4ade80' : '#facc15';
    ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    const prefix = item.scanned ? '[✓]' : '[ ]';
    ctx.fillText(`${prefix} ${item.name}`, 16, y);

    ctx.textAlign = 'right';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText(formatRupiah(item.price), w - 16, y);
    y += 28;
  });

  // Total divider
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, h - 84);
  ctx.lineTo(w - 16, h - 84);
  ctx.stroke();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TOTAL BELANJA', 16, h - 50);

  ctx.fillStyle = '#4ade80';
  ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(formatRupiah(checkout.scannedTotal), w - 16, h - 48);

  if (checkout.allScanned) {
    ctx.fillStyle = '#fbbf24';
    ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    const payLabel =
      checkout.paymentMethod === 'cash'
        ? `Tunai: ${formatRupiah(checkout.cashGiven)} · Buka Laci Kasir`
        : 'Kartu Debit · Klik Mesin EDC';
    ctx.fillText(payLabel, 16, h - 18);
  }
}

export function createConveyorTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#27272a';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#3f3f46';
  for (let y = 0; y < 256; y += 32) {
    ctx.fillRect(0, y, 256, 6);
  }

  return configureColorTexture(canvas, anisotropy, 1, 3);
}

export function createComputerScreenTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 320);

  ctx.fillStyle = '#15803d';
  ctx.fillRect(0, 0, 512, 54);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px "Outfit", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PORTAL GROSIR TOKO SEGAR', 24, 36);

  // Mock dashboard cards
  const cards = [
    { x: 24, y: 78, color: '#2563eb', label: 'SUSU SEGAR' },
    { x: 184, y: 78, color: '#d97706', label: 'ROTI TAWAR' },
    { x: 344, y: 78, color: '#78350f', label: 'KOPI ARABIKA' },
  ];
  cards.forEach((c) => {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(c.x, c.y, 144, 140);
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x, c.y, 144, 24);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(c.label, c.x + 72, c.y + 56);
    ctx.fillStyle = '#4ade80';
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillText('PESAN STOK', c.x + 72, c.y + 112);
  });

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Tekan [E] atau Klik Kiri untuk Buka Portal Grosir', 256, 272);

  return configureColorTexture(canvas, anisotropy);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.45)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.18)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export type ReactionTone = 'good' | 'warn' | 'bad';

export function drawReactionBubbleCanvas(
  canvas: HTMLCanvasElement,
  text: string,
  tone: ReactionTone
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const palette =
    tone === 'good'
      ? { bg: '#064e3b', border: '#34d399', text: '#ecfdf5' }
      : tone === 'warn'
        ? { bg: '#451a03', border: '#fbbf24', text: '#fffbeb' }
        : { bg: '#4c0519', border: '#fb7185', text: '#fff1f2' };

  const padX = 12;
  const boxH = h - 24;
  const radius = 18;

  // Rounded speech bubble
  ctx.fillStyle = palette.bg;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 6;

  ctx.beginPath();
  ctx.moveTo(padX + radius, 8);
  ctx.lineTo(w - padX - radius, 8);
  ctx.quadraticCurveTo(w - padX, 8, w - padX, 8 + radius);
  ctx.lineTo(w - padX, boxH - radius);
  ctx.quadraticCurveTo(w - padX, boxH, w - padX - radius, boxH);
  // Bottom pointer triangle
  ctx.lineTo(w / 2 + 14, boxH);
  ctx.lineTo(w / 2, h - 4);
  ctx.lineTo(w / 2 - 14, boxH);
  ctx.lineTo(padX + radius, boxH);
  ctx.quadraticCurveTo(padX, boxH, padX, boxH - radius);
  ctx.lineTo(padX, 8 + radius);
  ctx.quadraticCurveTo(padX, 8, padX + radius, 8);
  ctx.closePath();

  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = palette.text;
  ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, (8 + boxH) / 2 + 1);
}

export function drawOpenClosedSignCanvas(canvas: HTMLCanvasElement, isOpen: boolean) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = isOpen ? '#15803d' : '#b91c1c';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, w - 24, h - 24);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 72px "Outfit", sans-serif';
  ctx.fillText(isOpen ? 'BUKA' : 'TUTUP', w / 2, h / 2 - 14);

  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = isOpen ? '#dcfce7' : '#fee2e2';
  ctx.fillText(
    isOpen ? 'Klik untuk Tutup Toko' : 'Klik untuk Buka · [T] Tutup Buku',
    w / 2,
    h / 2 + 46
  );
}

export function createAwningTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const stripeCount = 12;
  const sw = 512 / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#fef9ec';
    ctx.fillRect(i * sw, 0, sw + 1, 256);
  }
  // Subtle fabric weave shading near bottom edge
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(0,0,0,0.08)');
  grad.addColorStop(0.75, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  return configureColorTexture(canvas, anisotropy, 3, 1);
}

export function createWelcomeMatTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#14532d';
  ctx.fillRect(14, 14, 484, 228);

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, 464, 208);

  ctx.fillStyle = '#fef3c7';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 44px "Outfit", sans-serif';
  ctx.fillText('SELAMAT DATANG', 256, 108);

  ctx.fillStyle = '#86efac';
  ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('TOKO SEGAR HARIAN', 256, 162);

  return configureColorTexture(canvas, anisotropy);
}

export function createQueueDecalTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 256, 256);

  // Circular retail floor sticker
  ctx.fillStyle = '#15803d';
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 100, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 32px "Outfit", sans-serif';
  ctx.fillText('ANTRI', 128, 104);
  ctx.fillText('KASIR', 128, 144);

  // Upward chevron
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.moveTo(128, 42);
  ctx.lineTo(154, 70);
  ctx.lineTo(102, 70);
  ctx.closePath();
  ctx.fill();

  return configureColorTexture(canvas, anisotropy);
}

export function createPromoPosterTexture(
  badge: string,
  title: string,
  subtitle: string,
  accentHex: string,
  bgHex: string,
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 384, 512);

  // Decorative diagonal header band
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 384, 150);

  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.arc(330, 42, 74, 0, Math.PI * 2);
  ctx.fill();

  // Badge pill
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(36, 36, 176, 42);
  ctx.fillStyle = '#18181b';
  ctx.font = '700 20px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge, 124, 57);

  // Main poster title
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 34px "Outfit", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, 34, 118);

  // Illustration card center
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(32, 182, 320, 210);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(32, 182, 320, 210);

  // Simple stylized emblem inside poster
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(192, 265, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 30px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('100%', 192, 267);

  ctx.fillStyle = '#1e293b';
  ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 192, 355);

  ctx.fillStyle = '#475569';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('TOKO SEGAR · HARGA BERSAHABAT', 192, 456);

  return configureColorTexture(canvas, anisotropy);
}

export function createClockFaceTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 116, 0, Math.PI * 2);
  ctx.stroke();

  // Hour tick marks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r1 = i % 3 === 0 ? 86 : 96;
    const r2 = 108;
    ctx.strokeStyle = i % 3 === 0 ? '#15803d' : '#475569';
    ctx.lineWidth = i % 3 === 0 ? 6 : 3;
    ctx.beginPath();
    ctx.moveTo(128 + Math.sin(a) * r1, 128 - Math.cos(a) * r1);
    ctx.lineTo(128 + Math.sin(a) * r2, 128 - Math.cos(a) * r2);
    ctx.stroke();
  }

  ctx.fillStyle = '#15803d';
  ctx.font = '700 16px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TOKO SEGAR', 128, 178);

  return configureColorTexture(canvas, anisotropy);
}

export function createCorkboardTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#b48352';
  ctx.fillRect(0, 0, 512, 320);

  // Subtle cork texture dots
  for (let i = 0; i < 160; i++) {
    const x = (i * 73) % 500;
    const y = (i * 47) % 310;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(90, 55, 25, 0.25)' : 'rgba(235, 195, 145, 0.22)';
    ctx.fillRect(x, y, 4, 4);
  }

  // Pinned sticky notes & schedule sheet
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(36, 36, 200, 248);
  ctx.fillStyle = '#15803d';
  ctx.fillRect(36, 36, 200, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 20px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('JADWAL TOKO', 136, 64);

  ctx.fillStyle = '#334155';
  ctx.textAlign = 'left';
  ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('• Buka: 08:00 WIB', 50, 110);
  ctx.fillText('• Cek Stok Rak Pagi', 50, 142);
  ctx.fillText('• Jaga Harga Wajar', 50, 174);
  ctx.fillText('• Tutup: 20:00 WIB', 50, 206);

  // Yellow & green sticky notes
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(268, 46, 100, 100);
  ctx.fillStyle = '#bbf7d0';
  ctx.fillRect(382, 62, 100, 100);
  ctx.fillStyle = '#fed7aa';
  ctx.fillRect(290, 170, 180, 110);

  ctx.fillStyle = '#18181b';
  ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('RESTOCK', 282, 92);
  ctx.fillText('SUSU &', 282, 114);
  ctx.fillText('ROTI!', 282, 136);

  ctx.fillText('SENYUM', 396, 108);
  ctx.fillText('RAMAH :)', 396, 130);

  ctx.font = '700 18px "Outfit", sans-serif';
  ctx.fillText('TARGET RATING 4.5★', 302, 230);

  return configureColorTexture(canvas, anisotropy);
}

export function createWindowHoursDecalTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(21, 128, 61, 0.94)';
  ctx.fillRect(0, 0, 384, 256);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 360, 232);

  ctx.fillStyle = '#fef08a';
  ctx.textAlign = 'center';
  ctx.font = '700 32px "Outfit", sans-serif';
  ctx.fillText('JAM BUKA TOKO', 192, 68);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 44px "JetBrains Mono", monospace';
  ctx.fillText('08:00 - 20:00', 192, 134);

  ctx.fillStyle = '#dcfce7';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('SETIAP HARI · SEGAR & MURAH', 192, 198);

  return configureColorTexture(canvas, anisotropy);
}

export function createQrisStandTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 320);

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 256, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('QRIS / DEBIT', 128, 37);

  // Stylized QR finder grid
  ctx.fillStyle = '#0f172a';
  const startX = 56;
  const startY = 82;
  const cell = 12;
  for (let r = 0; r < 12; r++) {
    for (let c = 0; c < 12; c++) {
      const isFinder =
        (r < 3 && c < 3) || (r < 3 && c > 8) || (r > 8 && c < 3);
      if (isFinder || ((r * 7 + c * 11) % 3 === 0)) {
        ctx.fillRect(startX + c * cell, startY + r * cell, cell - 1, cell - 1);
      }
    }
  }

  ctx.fillStyle = '#15803d';
  ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('TOKO SEGAR', 128, 276);

  return configureColorTexture(canvas, anisotropy);
}

export function createWoodGrainTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c48f5a';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(120, 68, 24, 0.16)' : 'rgba(245, 215, 175, 0.12)';
    ctx.fillRect(0, y, 256, 3);
  }
  // Plank dividers
  ctx.strokeStyle = 'rgba(82, 44, 15, 0.35)';
  ctx.lineWidth = 2;
  for (let y = 64; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  return configureColorTexture(canvas, anisotropy, 2, 2);
}



