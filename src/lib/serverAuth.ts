import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

// Serverseitige Pruefungen fuer API-Routen.
// Vorher hat KEINE Route unter /api eine Session geprueft — jede war anonym
// aufrufbar. Wer eine Route baut, die im Namen eines Restaurants handelt,
// holt sich hier den eingeloggten Nutzer und prueft die Zugehoerigkeit.

export function serviceClient(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

/** Eingeloggter Nutzer aus dem Session-Cookie, sonst null. */
export async function getSessionUser(): Promise<{ id: string; email: string } | null> {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll() { /* API-Routen erneuern keine Cookies */ },
      },
    }
  );
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user?.email) return null;
  return { id: data.user.id, email: data.user.email.toLowerCase() };
}

/**
 * IDs der Restaurants, die zum Nutzer gehoeren: owner_id, fuer Altbestand ohne
 * owner_id die Mail. Gleiche Logik wie my_restaurant_ids() in migrations/rls-1-vorbereitung.sql.
 */
export async function ownedRestaurantIds(user: { id: string; email: string }): Promise<string[]> {
  const db = serviceClient();
  const [byOwner, byEmail] = await Promise.all([
    db.from("restaurants").select("id").eq("owner_id", user.id),
    db.from("restaurants").select("id, email, owner_id").ilike("email", user.email),
  ]);
  if (byOwner.error) console.error("Restaurant-Zuordnung (owner_id) fehlgeschlagen:", byOwner.error);
  if (byEmail.error) console.error("Restaurant-Zuordnung (email) fehlgeschlagen:", byEmail.error);
  const ids = new Set<string>((byOwner.data || []).map(r => String(r.id)));
  // Fallback wie my_restaurant_ids() in der DB: nur Zeilen ohne owner_id.
  for (const r of byEmail.data || []) {
    if (!r.owner_id && String(r.email || "").trim().toLowerCase() === user.email) ids.add(String(r.id));
  }
  return [...ids];
}

/** Vergleich in konstanter Zeit fuer Secrets (Cron, interne Aufrufe). */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** true nur, wenn CRON_SECRET gesetzt ist UND der Bearer-Header passt. */
export function hasCronSecret(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return safeEqual(req.headers.get("authorization") || "", `Bearer ${secret}`);
}
