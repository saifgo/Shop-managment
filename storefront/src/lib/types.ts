export type Availability = 'in_stock' | 'made_to_order' | 'sold_out';

export interface Media {
  id: string;
  url: string;
  alt: string | null;
  stored: boolean;
}

export interface Variant {
  id: string;
  sku: string;
  name: string;
  attributes: Record<string, string>;
  price: string;
  availability: Availability;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  collection: { slug: string; name: string } | null;
  price_from: string | null;
  price_to: string | null;
  options: { name: string; values: string[] }[];
  variants: Variant[];
  media: Media[];
}

export interface Collection {
  slug: string;
  name: string;
  product_count: number;
  products: Product[];
}

export interface Catalog {
  currency: string;
  tax_included: boolean;
  collections: Collection[];
}

export interface QuoteLine {
  variant_id: string;
  product_slug: string | null;
  product_name: string;
  variant_name: string;
  quantity: number;
  unit_price: string;
  line_total: string;
  availability: Availability;
  blocked: boolean;
}

export interface Quote {
  currency: string;
  lines: QuoteLine[];
  removed: string[];
  item_count: number;
  total: string;
  valid: boolean;
}

export interface TrackedOrder {
  reference: string;
  status: string;
  step: number;
  cancelled: boolean;
  created_at: string;
  confirmed_at: string | null;
  history: { status: string; at: string }[];
  customer_name: string;
  city: string | null;
  items: { product_name: string; variant_name: string; quantity: number; line_total: string }[];
  total: string;
  currency: string;
}
