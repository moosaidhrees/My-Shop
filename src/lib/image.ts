'use client';

/**
 * Client-side compression before upload (section 9 of the PRD):
 *  - product photos: three renditions (400/800/1600px), high quality, never upscaled
 *  - bank slips: one rendition (1600px long edge), moderate quality, text must stay readable
 * Runs in the browser via <canvas>; EXIF/GPS is dropped because re-encoding never copies it.
 */

export interface Rendition {
  blob: Blob;
  width: number;
  height: number;
}

async function loadBitmap(file: File | Blob): Promise<ImageBitmap> {
  return createImageBitmap(file);
}

function drawToCanvas(bitmap: ImageBitmap, maxEdge: number): { canvas: OffscreenCanvas | HTMLCanvasElement; w: number; h: number } {
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas: OffscreenCanvas | HTMLCanvasElement =
    typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!ctx) throw new Error('canvas_unavailable');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);
  return { canvas, w, h };
}

async function canvasToBlob(canvas: OffscreenCanvas | HTMLCanvasElement, quality: number): Promise<Blob> {
  if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) return canvas.convertToBlob({ type: 'image/webp', quality });
  return new Promise((resolve, reject) =>
    (canvas as HTMLCanvasElement).toBlob((b) => (b ? resolve(b) : reject(new Error('encode_failed'))), 'image/webp', quality),
  );
}

async function renderAt(bitmap: ImageBitmap, maxEdge: number, quality: number): Promise<Rendition> {
  const { canvas, w, h } = drawToCanvas(bitmap, maxEdge);
  const blob = await canvasToBlob(canvas, quality);
  return { blob, width: w, height: h };
}

/** Three renditions for a product photo. Quality ~0.9 so detail is not visibly lost. */
export async function compressProductImage(file: File): Promise<{ r400: Rendition; r800: Rendition; r1600: Rendition }> {
  const bitmap = await loadBitmap(file);
  try {
    const [r1600, r800, r400] = await Promise.all([
      renderAt(bitmap, 1600, 0.9),
      renderAt(bitmap, 800, 0.9),
      renderAt(bitmap, 400, 0.9),
    ]);
    return { r400, r800, r1600 };
  } finally {
    bitmap.close();
  }
}

/** One rendition for a bank slip: smaller and more compressed, kept just readable at 100% zoom. */
export async function compressSlipImage(file: File): Promise<Rendition> {
  const bitmap = await loadBitmap(file);
  try {
    return await renderAt(bitmap, 1600, 0.7);
  } finally {
    bitmap.close();
  }
}

export const MAX_SLIP_BYTES = 5 * 1024 * 1024;
export const MAX_PRODUCT_UPLOAD_BYTES = 15 * 1024 * 1024;
