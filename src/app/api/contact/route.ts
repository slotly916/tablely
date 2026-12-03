import { NextResponse } from "next/server";
import { Resend } from "resend";
import { CONTACT_INBOX } from "@/lib/adminMail";

/* Kontaktformular (Landing #kontakt). Schickt eine Mail an CONTACT_INBOX (info@butlery.at)
   mit Antwortadresse des Absenders. Honeypot-Feld "website": fuellt ein Bot
   es aus, antworten wir mit ok, ohne zu senden. */

const MAX = { name: 120, email: 200, phone: 60, restaurant: 160, message: 4000 };

function clean(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }

  const name = clean(body.name, MAX.name);
  const email = clean(body.email, MAX.email);
  const phone = clean(body.phone, MAX.phone);
  const restaurant = clean(body.restaurant, MAX.restaurant);
  const message = clean(body.message, MAX.message);
  const honeypot = clean(body.website, 200);

  if (honeypot) return NextResponse.json({ ok: true });

  if (!name || !email || !message) {
    return NextResponse.json({ error: "Name, E-Mail und Nachricht sind nötig." }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Die E-Mail-Adresse sieht nicht richtig aus." }, { status: 400 });
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("Kontaktformular: RESEND_API_KEY fehlt.");
    return NextResponse.json({ error: "Der Versand ist gerade nicht möglich." }, { status: 500 });
  }

  const rows: [string, string][] = [
    ["Name", name],
    ["E-Mail", email],
    ...(phone ? [["Telefon", phone] as [string, string]] : []),
    ...(restaurant ? [["Restaurant", restaurant] as [string, string]] : []),
  ];

  const text = `${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${message}`;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#F5F6F8;font-family:Arial,Helvetica,sans-serif;color:#1A1A2E;">
  <div style="max-width:560px;margin:0 auto;padding:32px 20px;">
    <div style="font-family:Georgia,serif;font-size:20px;font-weight:700;margin-bottom:18px;">Butlery</div>
    <div style="background:#fff;border:1px solid #E6E8EC;border-radius:12px;padding:28px;">
      <div style="font-size:12px;color:#5F5F73;margin-bottom:10px;">Neue Nachricht über das Kontaktformular</div>
      <table style="width:100%;border-collapse:collapse;margin-bottom:18px;">
        ${rows.map(([k, v]) => `<tr><td style="padding:8px 0;border-bottom:1px solid #E6E8EC;font-size:13px;color:#5F5F73;width:110px;">${esc(k)}</td><td style="padding:8px 0;border-bottom:1px solid #E6E8EC;font-size:14px;font-weight:600;">${esc(v)}</td></tr>`).join("")}
      </table>
      <div style="font-size:15px;line-height:1.65;white-space:pre-wrap;">${esc(message)}</div>
    </div>
    <div style="font-size:12px;color:#5F5F73;margin-top:14px;">Antworten geht direkt an ${esc(email)}.</div>
  </div>
</body></html>`;

  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from: "Butlery <noreply@send.tablely.at>",
      to: CONTACT_INBOX,
      replyTo: email,
      subject: `Kontaktanfrage: ${name}${restaurant ? ` · ${restaurant}` : ""}`,
      text,
      html,
    });
    if (error) {
      console.error("Kontaktformular: Versand fehlgeschlagen:", error);
      return NextResponse.json({ error: "Der Versand ist gerade nicht möglich." }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Kontaktformular: Fehler:", err);
    return NextResponse.json({ error: "Der Versand ist gerade nicht möglich." }, { status: 500 });
  }
}
