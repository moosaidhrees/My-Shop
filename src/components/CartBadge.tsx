'use client';
import { useEffect, useState } from 'react';
import { cartCount, getCart } from '@/lib/cart';

export function CartBadge() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const update = () => setCount(cartCount(getCart()));
    update();
    window.addEventListener('fihaara:cart', update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener('fihaara:cart', update);
      window.removeEventListener('storage', update);
    };
  }, []);
  if (count === 0) return null;
  return (
    <span className="ms-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1 text-xs font-semibold text-white">
      {count}
    </span>
  );
}
