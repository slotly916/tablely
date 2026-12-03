import { NextResponse } from "next/server";
import { Resend } from "resend";
import { serviceClient } from "@/lib/serverAuth";
import { cleanSubject, escapeHtml } from "@/lib/adminMail";
import { clientIp, rateLimit } from "@/lib/rateLimit";

// Bestaetigungsmail an den Gast nach einer Online-Buchung.
// Die Buchungsseite ist oeffentlich, daher KEINE Inhalte aus dem Request
// uebernehmen: Empfaenger, Name, Notizen und Restaurantdaten kommen aus der
// gespeicherten Reservierung. Vorher konnte jeder beliebige Mails mit
// beliebigem HTML ueber unsere Domain verschicken.
export async function POST(req: Request) {
  if (!rateLimit(`booking-email:${clientIp(req)}`, 5, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Zu viele Anfragen." }, { status: 429 });
  }
  const body = await req.json().catch(() => ({}));
  const reqEmail = String(body.email || "").trim().toLowerCase();
  const restaurantId = String(body.restaurantId || "");
  if (!reqEmail || !restaurantId || !body.date || !body.time) {
    return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }

  const db = serviceClient();
  const { data: rows, error: resErr } = await db
    .from("reservations")
    .select("guest_email, guest_name, party_size, date, time, status, notes")
    .eq("restaurant_id", restaurantId)
    .ilike("guest_email", reqEmail)
    .eq("date", String(body.date))
    .eq("time", String(body.time))
    .in("status", ["confirmed", "pending"])
    .limit(1);
  const r = rows?.[0];
  if (resErr || !r) {
    if (resErr) console.error("booking-email: Reservierung laden fehlgeschlagen:", resErr);
    return NextResponse.json({ error: "Reservierung nicht gefunden." }, { status: 404 });
  }
  const { data: rests } = await db.from("restaurants").select("name, address, phone").eq("id", restaurantId).limit(1);
  const rest = rests?.[0];
  if (!rest) return NextResponse.json({ error: "Restaurant nicht gefunden." }, { status: 404 });

  const email = String(r.guest_email);
  const date = String(r.date);
  const time = escapeHtml(String(r.time).slice(0, 5));
  const partySize = Number(r.party_size) || 0;
  const isLargeGroup = r.status === "pending";
  const guestName = escapeHtml(r.guest_name);
  const notes = r.notes ? escapeHtml(r.notes) : "";
  const rawRestaurantName = String(rest.name || "").trim();
  const restaurantName = escapeHtml(rawRestaurantName);
  const restaurantAddress = rest.address ? escapeHtml(rest.address) : "";
  const restaurantPhone = rest.phone ? escapeHtml(rest.phone) : "";
  const resend = new Resend(process.env.RESEND_API_KEY);

  const formattedDate = new Date(date).toLocaleDateString("de-AT", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  });

  const subject = cleanSubject(isLargeGroup
    ? "Anfrage erhalten - " + rawRestaurantName
    : "Reservierung bestätigt - " + rawRestaurantName);

  const headerTitle = isLargeGroup ? "Anfrage erhalten" : "Reservierung bestätigt";
  const headerIcon = isLargeGroup ? "⏳" : "✓";
  const headerTextColor = isLargeGroup ? "#D97706" : "#059669";
  const headerBg = isLargeGroup ? "rgba(252,211,77,.1)" : "rgba(52,211,153,.1)";
  const introText = isLargeGroup
    ? "Vielen Dank für deine Reservierungsanfrage! Für Gruppen ab 15 Personen meldet sich das Team von " + restaurantName + " persönlich bei dir."
    : "Wir freuen uns auf deinen Besuch im " + restaurantName + "!";

  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"></head>' +
    '<body style="margin:0;padding:0;background:#F5F0EB;font-family:Arial,sans-serif;">' +
    '<div style="max-width:560px;margin:0 auto;padding:40px 20px;">' +
    '<div style="text-align:center;margin-bottom:32px;"><span style="font-size:28px;font-weight:700;color:#1A1A2E;font-family:Georgia,serif;">Butlery</span></div>' +
    '<div style="background:#fff;border-radius:20px;padding:40px;border:1px solid #F0EBE3;">' +
    '<div style="display:inline-block;background:' + headerBg + ';border-radius:20px;padding:5px 14px;margin-bottom:18px;">' +
    '<span style="font-size:12px;color:' + headerTextColor + ';font-weight:600;">' + headerIcon + ' ' + headerTitle + '</span></div>' +
    '<h1 style="font-family:Georgia,serif;font-size:28px;font-weight:700;color:#1A1A2E;margin:0 0 10px;">Hallo ' + guestName + '!</h1>' +
    '<p style="font-size:15px;color:#6B6B80;margin:0 0 28px;line-height:1.7;font-weight:300;">' + introText + '</p>' +
    '<div style="background:#FFF0EB;border-radius:14px;padding:20px;margin-bottom:24px;">' +
    '<div style="font-size:11px;font-weight:600;color:#FF5C35;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:14px;">Reservierungsdetails</div>' +
    '<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,92,53,.12);font-size:14px;"><span style="color:#6B6B80;">Restaurant</span><span style="font-weight:500;color:#1A1A2E;">' + restaurantName + '</span></div>' +
    '<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,92,53,.12);font-size:14px;"><span style="color:#6B6B80;">Datum</span><span style="font-weight:500;color:#1A1A2E;">' + formattedDate + '</span></div>' +
    '<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,92,53,.12);font-size:14px;"><span style="color:#6B6B80;">Uhrzeit</span><span style="font-weight:500;color:#1A1A2E;">' + time + ' Uhr</span></div>' +
    '<div style="display:flex;justify-content:space-between;padding:8px 0;font-size:14px;"><span style="color:#6B6B80;">Personen</span><span style="font-weight:500;color:#1A1A2E;">' + partySize + ' ' + (partySize === 1 ? "Person" : "Personen") + '</span></div>' +
    (restaurantAddress ? '<div style="display:flex;justify-content:space-between;padding:8px 0;border-top:1px solid rgba(255,92,53,.12);font-size:14px;"><span style="color:#6B6B80;">Adresse</span><span style="font-weight:500;color:#1A1A2E;text-align:right;">' + restaurantAddress + '</span></div>' : '') +
    (notes ? '<div style="padding:10px 0 0;font-size:14px;border-top:1px solid rgba(255,92,53,.12);margin-top:8px;"><div style="color:#6B6B80;margin-bottom:4px;">Sonderwünsche</div><div style="color:#1A1A2E;font-style:italic;">' + notes + '</div></div>' : '') +
    '</div>' +
    (!isLargeGroup ? '<div style="background:#F5F0EB;border-radius:12px;padding:14px 18px;margin-bottom:20px;"><div style="font-size:12px;font-weight:600;color:#1A1A2E;margin-bottom:4px;">Tipp</div><div style="font-size:13px;color:#6B6B80;line-height:1.6;">Wir erinnern dich 24 Stunden und 2 Stunden vor deiner Reservierung.</div></div>' : '') +
    (restaurantPhone ? '<p style="font-size:13px;color:#6B6B80;text-align:center;margin:0;">Bei Fragen: <strong style="color:#1A1A2E;">' + restaurantPhone + '</strong></p>' : '') +
    '</div>' +
    '<div style="text-align:center;margin-top:24px;"><p style="font-size:12px;color:#6B6B80;margin:0;">© 2026 Butlery · Michael Kleinlercher e.U.</p></div>' +
    '</div></body></html>';

  await resend.emails.send({
    from: "Butlery <noreply@send.tablely.at>",
    to: email,
    subject,
    html,
  });

  return NextResponse.json({ ok: true });
}