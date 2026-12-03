// Einfaches In-Memory-Rate-Limit pro Schluessel (z.B. IP).
// Auf Vercel lebt der Speicher nur pro warmer Instanz — das ist kein harter
// Schutz, bremst aber Skripte, die eine Route in Schleife aufrufen. Der harte
// Schutz fuer Registrierungen liegt zusaetzlich bei Supabase (Auth Rate Limits).

const buckets = new Map<string, number[]>();

export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (buckets.get(key) || []).filter(t => now - t < windowMs);
  if (hits.length >= max) {
    buckets.set(key, hits);
    return false;
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (!v.some(t => now - t < windowMs)) buckets.delete(k);
  }
  return true;
}

export function clientIp(req: Request): string {
  const h = req.headers;
  return (
    h.get("cf-connecting-ip") ||
    h.get("x-real-ip") ||
    h.get("x-forwarded-for")?.split(",")[0].trim() ||
    "unknown"
  );
}
