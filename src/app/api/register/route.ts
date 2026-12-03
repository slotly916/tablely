import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { resolveMx } from "node:dns/promises";
import {
  emailDomain,
  isDisposableDomain,
  isValidEmailFormat,
  normalizeEmail,
} from "@/lib/disposableEmail";
import { sendAdminNotification } from "@/lib/adminMail";
import { clientIp, rateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";

// Registrierung mit E-Mail + Passwort.
// Laeuft bewusst ueber den Server statt direkt im Browser, damit Wegwerf-
// Adressen und Domains ohne Mailserver abgelehnt werden, BEVOR Supabase einen
// Code verschickt. Die harte Sperre (auch gegen direkte API-Aufrufe mit dem
// Anon-Key) sitzt zusaetzlich im Supabase-Hook aus migrations/registrierung-schutz.sql.
//
// Supabase verschickt danach die Bestaetigungsmail. Die Vorlage "Confirm signup"
// muss {{ .Token }} enthalten, sonst bekommt der Nutzer keinen Code (siehe CLAUDE.md).

async function hasMailServer(domain: string): Promise<boolean | null> {
  try {
    const mx = await Promise.race([
      resolveMx(domain),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 3000)),
    ]);
    return mx.some(r => r.exchange && r.exchange !== ".");
  } catch (e) {
    const code = (e as { code?: string }).code;
    // Domain existiert nicht bzw. hat keine MX-Eintraege: klar ablehnen.
    if (code === "ENOTFOUND" || code === "ENODATA" || code === "ENOTIMP") return false;
    // DNS-Timeout o.ae.: nicht am eigenen Problem scheitern lassen.
    return null;
  }
}

export async function POST(req: Request) {
  if (!rateLimit(`register:${clientIp(req)}`, 5, 15 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Zu viele Versuche. Bitte warte ein paar Minuten." },
      { status: 429 }
    );
  }

  let body: { name?: unknown; email?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim().slice(0, 100) : "";
  const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!name || !email || !password) {
    return NextResponse.json({ error: "Bitte alle Felder ausfüllen." }, { status: 400 });
  }
  if (!isValidEmailFormat(email)) {
    return NextResponse.json({ error: "Bitte eine gültige E-Mail-Adresse eingeben." }, { status: 400 });
  }
  if (password.length < 8 || password.length > 72) {
    return NextResponse.json({ error: "Passwort muss zwischen 8 und 72 Zeichen lang sein." }, { status: 400 });
  }

  const domain = emailDomain(email);
  if (isDisposableDomain(domain)) {
    return NextResponse.json(
      { error: "Wegwerf-Adressen sind nicht erlaubt. Bitte verwende die E-Mail deines Restaurants oder deine private Adresse." },
      { status: 400 }
    );
  }
  if ((await hasMailServer(domain)) === false) {
    return NextResponse.json(
      { error: "An diese Domain können keine E-Mails zugestellt werden. Bitte prüfe die Adresse." },
      { status: 400 }
    );
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: name } },
  });

  if (error) {
    console.error("signUp fehlgeschlagen:", error.status, error.code, error.message);
    // Meldung aus dem Hook (Wegwerf-Domain) durchreichen, sonst generisch.
    if (error.code === "weak_password") {
      return NextResponse.json({ error: "Das Passwort ist zu schwach. Bitte ein längeres oder weniger gängiges wählen." }, { status: 400 });
    }
    if (error.status === 429 || error.code === "over_email_send_rate_limit") {
      return NextResponse.json({ error: "Gerade werden zu viele Mails verschickt. Bitte in ein paar Minuten nochmal versuchen." }, { status: 429 });
    }
    if (/wegwerf/i.test(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Registrierung fehlgeschlagen. Bitte versuche es nochmal." }, { status: 400 });
  }

  // Ist die Adresse schon registriert, liefert Supabase absichtlich KEINEN
  // Fehler (Schutz gegen Konten-Ausspaehen). Wir antworten deshalb immer gleich.
  await sendAdminNotification({
    restaurantName: name,
    email,
    event: "Neue Registrierung (Code noch nicht bestätigt)",
  });

  return NextResponse.json({ ok: true });
}
