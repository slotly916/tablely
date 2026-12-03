import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/serverAuth";
import { sendAdminNotification } from "@/lib/adminMail";
import { rateLimit } from "@/lib/rateLimit";

// Benachrichtigung an den Admin nach abgeschlossenem Onboarding.
// Nur fuer eingeloggte Nutzer; die E-Mail kommt aus der Session, nicht aus dem
// Request. Alle Werte werden in sendAdminNotification escaped.
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 });
  if (!rateLimit(`notify-admin:${user.id}`, 3, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "Zu viele Anfragen." }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  await sendAdminNotification({
    restaurantName: String(body.restaurantName || "Unbekannt").slice(0, 120),
    email: user.email,
    phone: String(body.phone || "").slice(0, 40),
    address: String(body.address || "").slice(0, 200),
    event: "Onboarding abgeschlossen",
  });
  return NextResponse.json({ ok: true });
}
