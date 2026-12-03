import { NextResponse } from "next/server";
import { getSessionUser, ownedRestaurantIds, serviceClient } from "@/lib/serverAuth";
import { rateLimit } from "@/lib/rateLimit";

// Nachricht an einen Gast, der per WhatsApp reserviert hat (Bestaetigung/Absage
// aus dem Dashboard). Vorher: offenes Relay, jeder konnte beliebigen Text an
// jede Nummer ueber das Business-Konto schicken. Jetzt: nur eingeloggt, nur an
// die Nummer einer Reservierung des EIGENEN Restaurants.
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 });
  if (!rateLimit(`wa-notify:${user.id}`, 60, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "Zu viele Nachrichten." }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const reservationId = String(body.reservationId || "");
  const message = String(body.message || "").slice(0, 1000);
  if (!reservationId || !message) {
    return NextResponse.json({ error: "Missing reservationId or message" }, { status: 400 });
  }

  const { data: rows, error } = await serviceClient()
    .from("reservations")
    .select("restaurant_id, guest_phone, channel")
    .eq("id", reservationId)
    .limit(1);
  const r = rows?.[0];
  if (error || !r?.guest_phone || r.channel !== "whatsapp") {
    return NextResponse.json({ error: "Reservierung nicht gefunden." }, { status: 404 });
  }
  const owned = await ownedRestaurantIds(user);
  if (!owned.includes(String(r.restaurant_id))) {
    return NextResponse.json({ error: "Kein Zugriff." }, { status: 403 });
  }

  const res = await fetch(`https://graph.facebook.com/v19.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${process.env.WHATSAPP_TOKEN}`,
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: r.guest_phone,
      type: "text",
      text: { body: message },
    }),
  });

  if (!res.ok) console.error("whatsapp-notify fehlgeschlagen:", res.status, await res.text().catch(() => ""));
  return NextResponse.json({ ok: res.ok });
}
