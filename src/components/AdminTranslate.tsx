'use client';
import { useEffect } from 'react';
import { ADMIN_DV, ADMIN_DV_PREFIX, ADMIN_DV_REGEX } from './admin-dv';

const ATTRS = ['placeholder', 'aria-label', 'title', 'value'] as const;

function tr(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const hit = ADMIN_DV[trimmed];
  if (hit) return text.replace(trimmed, hit);
  for (const [from, to] of ADMIN_DV_PREFIX) if (trimmed.startsWith(from)) return text.replace(from, to);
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
  useEffect(() => {
    const body = document.body;
    translateNode(body);
    const obs = new MutationObserver((muts) => {
      obs.disconnect();
      for (const m of muts) {
        if (m.type === 'characterData') translateNode(m.target);
        else if (m.type === 'attributes') translateNode(m.target);
        else m.addedNodes.forEach((a) => translateNode(a));
      }
      obs.observe(body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
    });
    obs.observe(body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });

    const originalConfirm = window.confirm;
    window.confirm = (msg?: string) => originalConfirm.call(window, (msg && tr(msg)) || msg);
    return () => {
      obs.disconnect();
      window.confirm = originalConfirm;
    };
  }, []);
  return null;
}
