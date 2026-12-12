'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { ADMIN_DV, ADMIN_DV_PREFIX, ADMIN_DV_REGEX } from './admin-dv';

const ATTRS = ['placeholder', 'aria-label', 'title', 'value'] as const;

function tr(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const cap = trimmed.charAt(0).toUpperCase() + trimmed.slice(1).replace(/_/g, ' ');
  const hit = ADMIN_DV[trimmed] ?? ADMIN_DV[cap];
  if (hit) return text.replace(trimmed, hit);
  for (const [from, to] of ADMIN_DV_PREFIX) if (trimmed.startsWith(from)) return text.replace(from, to);
  if (/MVR\s?[\d,]/.test(trimmed)) return text.replace(/MVR\s?/g, 'ރ. ');
  for (const [re, to] of ADMIN_DV_REGEX) if (re.test(trimmed)) return text.replace(trimmed, trimmed.replace(re, to));
  return null;
}

function translateNode(root: Node) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n: Node | null = root;
  while (n) {
    if (n.nodeType === Node.TEXT_NODE) {
      const parent = (n as Text).parentElement;
      if (parent && !['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE'].includes(parent.tagName) && !parent.closest('[data-notranslate]')) {
        const out = tr((n as Text).data);
        if (out !== null && out !== (n as Text).data) (n as Text).data = out;
      }
    } else if (n.nodeType === Node.ELEMENT_NODE) {
      const el = n as HTMLElement;
      for (const a of ATTRS) {
        // 'value' only for buttons/submit inputs, never for what people type.
        if (a === 'value' && !(el instanceof HTMLInputElement && (el.type === 'submit' || el.type === 'button'))) continue;
        const v = el.getAttribute(a);
        if (v) {
          const out = tr(v);
          if (out !== null && out !== v) el.setAttribute(a, out);
        }
      }
    }
    n = walker.nextNode();
  }
}

/** Shows the admin panel in Dhivehi by replacing known English phrases (exact match) after render. */
export function AdminTranslate() {
  const pathname = usePathname();

  // Re-scan whenever the page changes.
  useEffect(() => {
    const t = setTimeout(() => translateNode(document.body), 30);
    return () => clearTimeout(t);
  }, [pathname]);

  useEffect(() => {
    const body = document.body;
    const opts = { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] };
    let timer: ReturnType<typeof setTimeout> | null = null;
    const run = () => {
      timer = null;
      obs.disconnect();
      try {
        translateNode(body);
      } finally {
        obs.observe(body, opts);
      }
    };
    const obs = new MutationObserver(() => {
      if (timer === null) timer = setTimeout(run, 40);
    });
    translateNode(body);
    obs.observe(body, opts);

    const originalConfirm = window.confirm;
    window.confirm = (msg?: string) => originalConfirm.call(window, (msg && tr(msg)) || msg);
    return () => {
      if (timer) clearTimeout(timer);
      obs.disconnect();
      window.confirm = originalConfirm;
    };
  }, []);
  return null;
}
