'use client';
import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setProductArchivedAction } from '@/actions/admin-products';

export function ArchiveButton({ productId, archived }: { productId: string; archived: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      className="btn-secondary px-3 py-1 text-sm"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(archived ? 'Restore this product as a draft?' : 'Archive this product? It disappears from the shop; order history is kept.')) return;
        start(async () => {
          await setProductArchivedAction({ productId, archived: !archived });
          router.refresh();
        });
      }}
    >
      {archived ? 'Restore' : 'Archive'}
    </button>
  );
}
