// Open Food Facts (open, public product database). Called from the browser only when the user scans or searches.
// Unknown barcodes are reported as unknown — never filled in with made-up values.
export interface OffProduct { barcode: string; name: string; brand?: string; per100: { kcal: number; p: number; c: number; f: number; fiber?: number }; servingG?: number; complete: boolean }
const BASE = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,product_name_nl,brands,nutriments,serving_quantity';
const num = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : typeof v === 'string' && v.trim() && isFinite(+v) ? +v : undefined);
function toProduct(p: any): OffProduct | null {
  const n = p?.nutriments ?? {}; const name = (p?.product_name_nl || p?.product_name || '').trim();
  if (!name) return null;
  const kcal = num(n['energy-kcal_100g']) ?? (num(n['energy_100g']) != null ? num(n['energy_100g'])! / 4.184 : undefined);
  const pr = num(n.proteins_100g), c = num(n.carbohydrates_100g), f = num(n.fat_100g);
  return { barcode: String(p.code ?? ''), name, brand: p.brands?.split(',')[0]?.trim() || undefined, servingG: num(p.serving_quantity),
    per100: { kcal: Math.round(kcal ?? 0), p: pr ?? 0, c: c ?? 0, f: f ?? 0, fiber: num(n.fiber_100g) }, complete: kcal != null && pr != null && c != null && f != null };
}
export const validBarcode = (code: string) => /^\d{8}$|^\d{12,14}$/.test(code.trim());
export async function offBarcode(code: string, signal?: AbortSignal): Promise<OffProduct | null> {
  const res = await fetch(`${BASE}/api/v2/product/${encodeURIComponent(code.trim())}.json?fields=${FIELDS}`, { signal });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Open Food Facts ${res.status}`);
  const j = await res.json(); return j?.status === 1 ? toProduct(j.product) : null;
}
export async function offSearch(q: string, signal?: AbortSignal): Promise<OffProduct[]> {
  const res = await fetch(`${BASE}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=12&fields=${FIELDS}`, { signal });
  if (!res.ok) throw new Error(`Open Food Facts ${res.status}`);
  const j = await res.json(); return (j?.products ?? []).map(toProduct).filter((x: OffProduct | null): x is OffProduct => !!x && x.complete);
}
