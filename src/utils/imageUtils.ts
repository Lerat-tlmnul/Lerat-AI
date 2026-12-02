import type { ImageAttachment } from '../types/chat';

const MAX_DIMENSION = 1600;

export async function processImageFile(file: File): Promise<ImageAttachment> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Seules les images sont supportées.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.readAsDataURL(file);
  });

  // Skip re-encoding small images (< 900 KB) to preserve lossless clarity
  if (file.size < 900 * 1024 && file.type !== 'image/heic') {
    return {
      id: crypto.randomUUID(),
      name: file.name,
      dataUrl: rawDataUrl,
    };
  }

  // Downscale large mobile camera photos smoothly
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Format d’image non pris en charge.'));
    el.src = rawDataUrl;
  });

  let { width, height } = img;
  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      id: crypto.randomUUID(),
      name: file.name,
      dataUrl: rawDataUrl,
    };
  }

  ctx.drawImage(img, 0, 0, width, height);
  const compressed = canvas.toDataURL('image/jpeg', 0.86);

  return {
    id: crypto.randomUUID(),
    name: file.name,
    dataUrl: compressed,
  };
}
