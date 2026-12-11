export type OrderStatus = 'pending' | 'slip_uploaded' | 'approved' | 'delivered' | 'rejected';
export const ORDER_STATUSES: OrderStatus[] = ['pending', 'slip_uploaded', 'approved', 'delivered', 'rejected'];

export type ProductStatus = 'draft' | 'active' | 'archived';

export interface Category {
  id: string;
  parent_id: string | null;
  slug: string;
  name_en: string;
  name_dv: string;
  sort_order: number;
  active: boolean;
}

export interface Variant {
  id: string;
  product_id: string;
  sku: string;
  options: Record<string, string>;
  price_laari: number;
  compare_at_laari: number | null;
  stock: number;
  reserved: number;
  low_stock_threshold: number;
  active: boolean;
  position: number;
}

export interface ProductImage {
  id: string;
  product_id: string;
  variant_id: string | null;
  path_400: string;
  path_800: string;
  path_1600: string;
  alt_en: string;
  alt_dv: string;
  position: number;
}

export interface Product {
  id: string;
  category_id: string | null;
  slug: string;
  name_en: string;
  name_dv: string;
  desc_en: string;
  desc_dv: string;
  status: ProductStatus;
  created_at: string;
}

export interface ListingRow {
  id: string;
  slug: string;
  name_en: string;
  name_dv: string;
  category_id: string | null;
  min_price: number;
  max_price: number;
  available: number;
  cover_800: string | null;
  cover_400: string | null;
  total_count: number;
}

export interface Order {
  id: string;
  order_no: string;
  status: OrderStatus;
  customer_user_id: string | null;
  customer_name: string;
  phone: string;
  email: string;
  lang: string;
  atoll: string;
  island: string;
  address: string;
  notes: string;
  subtotal_laari: number;
  delivery_fee_laari: number;
  gst_laari: number;
  total_laari: number;
  gst_rate_bps: number;
  prices_include_gst: boolean;
  rejection_reason: string | null;
  internal_notes: string;
  payment_due_at: string;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  name_en: string;
  name_dv: string;
  sku: string;
  options: Record<string, string>;
  unit_price_laari: number;
  qty: number;
}

export interface OrderHistory {
  id: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  actor_label: string;
  note: string;
  created_at: string;
}

export interface ShopSettings {
  shop_name: string;
  contact_phone: string;
  contact_email: string;
  bank_name: string;
  bank_account_name: string;
  bank_account_number: string;
  payment_window_hours: number;
  slip_retention_months: number;
  low_stock_default: number;
  gst_rate_bps: number;
  prices_include_gst: boolean;
  gst_number: string;
}

export interface DeliveryZone {
  id: string;
  atoll: string;
  island: string;
  fee_laari: number;
  active: boolean;
}

// Real uploads are stored as Supabase Storage paths. Demo products may use a full https:// link instead.
export const publicUrl = (path: string | null | undefined): string | null =>
  path
    ? /^https:\/\//.test(path)
      ? path
      : `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/product-images/${path}`
    : null;
