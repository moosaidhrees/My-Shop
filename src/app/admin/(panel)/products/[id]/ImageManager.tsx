'use client';
import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserSupabase } from '@/lib/supabase/client';
import { compressProductImage, MAX_PRODUCT_UPLOAD_BYTES } from '@/lib/image';
import { deleteImageAction, moveImageAction, recordImagesAction, updateImageAction } from '@/actions/admin-products';
import { publicUrl, type ProductImage } from '@/lib/types';

interface Props {
  productId: string;
  images: ProductImage[];
  variants: { id: string; label: string }[];
  canManage: boolean;
}

export function ImageManager({ productId, images, variants, canManage }: Props) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  async function upload(files: FileList) {
    setBusy(true);
    setMessage(null);
    try {
      if (images.length + files.length > 8) throw new Error('A product can have at most 8 images.');
      const supabase = createBrowserSupabase();
      const uploaded: { id: string; path400: string; path800: string; path1600: string }[] = [];

      for (const file of Array.from(files)) {
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error(`${file.name}: use a JPEG, PNG or WebP image.`);
        if (file.size > MAX_PRODUCT_UPLOAD_BYTES) throw new Error(`${file.name}: larger than 15 MB.`);

        // High-quality (≈0.9) WebP at 400/800/1600 px, never upscaled. EXIF/GPS is dropped by re-encoding.
        const { r400, r800, r1600 } = await compressProductImage(file);
        const id = crypto.randomUUID();
        const base = `products/${productId}/${id}-`;
        const paths = { path400: `${base}400.webp`, path800: `${base}800.webp`, path1600: `${base}1600.webp` };
        for (const [path, blob] of [[paths.path400, r400.blob], [paths.path800, r800.blob], [paths.path1600, r1600.blob]] as const) {
          const { error } = await supabase.storage.from('product-images').upload(path, blob, {
            contentType: blob.type || 'image/webp',
            cacheControl: '31536000',
            upsert: false,
          });
          if (error) throw new Error(`Upload failed: ${error.message}`);
        }
        uploaded.push({ id, ...paths });
      }

      const res = await recordImagesAction({ productId, images: uploaded });
      if (!res.ok) throw new Error(res.error ?? 'Could not save images.');
      setMessage({ ok: true, text: `${uploaded.length} image(s) added. Add alt text in both languages before publishing.` });
      router.refresh();
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'Upload failed.' });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <section className="card space-y-4 p-5">
      <h2 className="font-semibold">Images</h2>
      <p className="text-xs text-gray-500">
        Images are compressed in your browser to three sizes (400, 800, 1600 px) at high quality, so photos stay sharp. The first image is the cover.
      </p>

      <ul className="grid gap-4 sm:grid-cols-2">
        {images.map((img, idx) => (
          <li key={img.id} className="space-y-2 rounded-lg border p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={publicUrl(img.path_400) ?? ''} alt={img.alt_en || 'Product image'} className="h-40 w-full rounded object-cover" />
            {canManage && (
              <form
                className="space-y-2"
                action={(fd) =>
                  start(async () => {
                    const res = await updateImageAction({
                      imageId: img.id,
                      productId,
                      alt_en: String(fd.get('alt_en') ?? ''),
                      alt_dv: String(fd.get('alt_dv') ?? ''),
                      variant_id: fd.get('variant_id') ? String(fd.get('variant_id')) : null,
                    });
                    setMessage({ ok: res.ok, text: res.ok ? 'Image saved.' : res.error ?? 'Failed.' });
                    router.refresh();
                  })
                }
              >
                <input name="alt_en" defaultValue={img.alt_en} placeholder="Alt text (English)" maxLength={200} className="input" />
                <input name="alt_dv" defaultValue={img.alt_dv} placeholder="Alt text (Dhivehi)" dir="rtl" maxLength={200} className="input" />
                <select name="variant_id" defaultValue={img.variant_id ?? ''} className="input">
                  <option value="">Shown for every variant</option>
                  {variants.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
                </select>
                <div className="flex flex-wrap gap-2">
                  <button className="btn-primary px-3 py-1 text-sm" disabled={pending}>Save</button>
                  <button type="button" className="btn-secondary px-3 py-1 text-sm" disabled={pending || idx === 0} onClick={() => start(async () => { await moveImageAction({ imageId: img.id, productId, direction: 'up' }); router.refresh(); })}>↑</button>
                  <button type="button" className="btn-secondary px-3 py-1 text-sm" disabled={pending || idx === images.length - 1} onClick={() => start(async () => { await moveImageAction({ imageId: img.id, productId, direction: 'down' }); router.refresh(); })}>↓</button>
                  <button
                    type="button"
                    className="rounded-lg border border-red-300 px-3 py-1 text-sm text-red-700 hover:bg-red-50"
                    disabled={pending}
                    onClick={() => {
                      if (!window.confirm('Delete this image?')) return;
                      start(async () => { await deleteImageAction({ imageId: img.id, productId }); router.refresh(); });
                    }}
                  >
                    Delete
                  </button>
                </div>
              </form>
            )}
          </li>
        ))}
      </ul>

      {canManage && images.length < 8 && (
        <div>
          <label className="label" htmlFor="images">Add images</label>
          <input
            id="images"
            ref={input}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            className="block w-full text-sm file:me-3 file:rounded-lg file:border-0 file:bg-brand-600 file:px-4 file:py-2 file:text-white"
            onChange={(e) => e.target.files && e.target.files.length > 0 && void upload(e.target.files)}
          />
          {busy && <p className="mt-2 text-sm text-gray-600">Compressing and uploading…</p>}
        </div>
      )}
      {message && <p role={message.ok ? 'status' : 'alert'} className={message.ok ? 'text-sm text-brand-700' : 'text-sm text-red-600'}>{message.text}</p>}
    </section>
  );
}
