'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserSupabase } from '@/lib/supabase/client';
import { compressSlipImage, MAX_SLIP_BYTES } from '@/lib/image';
import { finalizeSlipAction, startSlipUploadAction } from '@/actions/slip';

interface Props {
  orderNo: string;
  token: string | null;
  labels: { upload_slip: string; slip_hint: string; uploading: string; slip_uploaded_ok: string; err_generic: string; err_rate: string };
}

export function SlipUpload({ orderNo, token, labels }: Props) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  async function onFile(file: File) {
    setBusy(true);
    setMessage(null);
    try {
      let body: Blob = file;
      let mime = file.type;
      if (file.type.startsWith('image/')) {
        // Compress before upload (bank slips are compressed harder than product photos).
        try {
          const r = await compressSlipImage(file);
          body = r.blob;
          mime = r.blob.type || 'image/webp';
        } catch {
          // Fall back to the original if the browser can't compress it; the 5 MB limit still applies.
        }
      }
      if (body.size > MAX_SLIP_BYTES) throw new Error('size');

      const start = await startSlipUploadAction(orderNo, token, mime, body.size);
      if (!start.ok) throw new Error(start.error);

      const supabase = createBrowserSupabase();
      const { error } = await supabase.storage.from('slips').uploadToSignedUrl(start.path, start.token, body, { contentType: mime });
      if (error) throw new Error('upload');

      const done = await finalizeSlipAction(orderNo, token, start.path);
      if (!done.ok) throw new Error(done.error);

      setMessage({ kind: 'ok', text: labels.slip_uploaded_ok });
      router.refresh();
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof Error && e.message === 'rate' ? labels.err_rate : labels.err_generic });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <div className="space-y-2">
      <label className="label" htmlFor="slip">
        {labels.upload_slip}
      </label>
      <input
        id="slip"
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        disabled={busy}
        className="block w-full text-sm file:me-3 file:rounded-lg file:border-0 file:bg-brand-600 file:px-4 file:py-2 file:text-white"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onFile(f);
        }}
      />
      <p className="text-xs text-gray-500">{labels.slip_hint}</p>
      {busy && <p className="text-sm text-gray-600">{labels.uploading}</p>}
      {message && (
        <p role={message.kind === 'error' ? 'alert' : 'status'} className={message.kind === 'error' ? 'text-sm text-red-600' : 'text-sm text-brand-700'}>
          {message.text}
        </p>
      )}
    </div>
  );
}
