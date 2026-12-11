import type { Order, OrderItem, ShopSettings } from '@/lib/types';
import { formatMVR } from '@/lib/money';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/**
 * Printable invoice / delivery note as a self-contained HTML page.
 * Customers and staff use the browser's "Print / Save as PDF". Every value is HTML-escaped.
 */
export function renderInvoiceHtml(order: Order, items: OrderItem[], shop: ShopSettings, kind: 'invoice' | 'delivery' = 'invoice', nonce = ''): string {
  const rows = items
    .map(
      (i) => `<tr>
        <td>${esc(i.name_en)}<br><small>${esc(Object.values(i.options).join(' / '))} · ${esc(i.sku)}</small></td>
        <td class="r">${i.qty}</td>
        ${kind === 'invoice' ? `<td class="r">${esc(formatMVR(i.unit_price_laari))}</td><td class="r">${esc(formatMVR(i.unit_price_laari * i.qty))}</td>` : ''}
      </tr>`,
    )
    .join('');

  const gstLine =
    order.gst_rate_bps > 0
      ? `<tr><td colspan="3" class="r">GST ${(order.gst_rate_bps / 100).toFixed(2)}% ${order.prices_include_gst ? '(included in total)' : ''}</td><td class="r">${esc(formatMVR(order.gst_laari))}</td></tr>`
      : '';

  const title = kind === 'invoice' ? (order.gst_rate_bps > 0 ? 'Tax invoice' : 'Invoice') : 'Delivery note';

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} ${esc(order.order_no)}</title>
<style>
  body{font-family:system-ui,sans-serif;color:#111;max-width:760px;margin:24px auto;padding:0 16px}
  h1{margin:0 0 4px;font-size:22px} table{width:100%;border-collapse:collapse;margin-top:16px}
  th,td{padding:8px;border-bottom:1px solid #ddd;text-align:left;vertical-align:top} .r{text-align:right}
  small{color:#666} .meta{display:flex;justify-content:space-between;gap:24px;margin-top:16px}
  .no-print{margin-top:24px} @media print{.no-print{display:none}}
</style></head><body>
<h1>${esc(shop.shop_name)}</h1>
<div>${esc(shop.contact_phone)} ${shop.contact_email ? '· ' + esc(shop.contact_email) : ''}</div>
${kind === 'invoice' && shop.gst_number ? `<div>GST reg. no.: ${esc(shop.gst_number)}</div>` : ''}
<h2>${esc(title)} ${esc(order.order_no)}</h2>
<div class="meta">
  <div><strong>Bill to / deliver to</strong><br>${esc(order.customer_name)}<br>${esc(order.phone)}<br>${esc(order.email)}<br>
    ${esc(order.atoll)}${order.island ? ', ' + esc(order.island) : ''}<br>${esc(order.address)}</div>
  <div><strong>Date</strong><br>${esc(new Date(order.created_at).toLocaleDateString('en-CA', { timeZone: 'Indian/Maldives' }))}<br><strong>Status</strong><br>${esc(order.status)}</div>
</div>
<table>
  <thead><tr><th>Item</th><th class="r">Qty</th>${kind === 'invoice' ? '<th class="r">Price</th><th class="r">Amount</th>' : ''}</tr></thead>
  <tbody>${rows}
  ${
    kind === 'invoice'
      ? `<tr><td colspan="3" class="r">Subtotal</td><td class="r">${esc(formatMVR(order.subtotal_laari))}</td></tr>
         <tr><td colspan="3" class="r">Delivery fee</td><td class="r">${esc(formatMVR(order.delivery_fee_laari))}</td></tr>
         ${gstLine}
         <tr><td colspan="3" class="r"><strong>Total</strong></td><td class="r"><strong>${esc(formatMVR(order.total_laari))}</strong></td></tr>`
      : ''
  }
  </tbody>
</table>
${order.notes ? `<p><strong>Customer notes:</strong> ${esc(order.notes)}</p>` : ''}
<p class="no-print"><button id="print-btn">Print / Save as PDF</button></p>
<script nonce="${esc(nonce)}">document.getElementById('print-btn').addEventListener('click',function(){window.print()});</script>
</body></html>`;
}
