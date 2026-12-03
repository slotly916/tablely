import { NextResponse } from "next/server";
import { Resend } from "resend";
import { CONTACT_INBOX, cleanSubject, escapeHtml } from "@/lib/adminMail";
import { clientIp, rateLimit } from "@/lib/rateLimit";

export async function POST(req: Request) {
  try {
    if (!rateLimit(`request-number:${clientIp(req)}`, 5, 60 * 60 * 1000)) {
      return NextResponse.json({ error: "Zu viele Anfragen. Bitte später nochmal." }, { status: 429 });
    }
    const body = await req.json();
    // Eingaben begrenzen und fuer HTML entschaerfen (vorher ungefiltert im Mail-HTML).
    const name = escapeHtml(String(body.name || "").trim().slice(0, 120));
    const phone = escapeHtml(String(body.phone || "").trim().slice(0, 40));
    const restaurantName = escapeHtml(String(body.restaurantName || "").trim().slice(0, 160));

    if (!name || !phone) {
      return NextResponse.json({ error: "Name und Telefon erforderlich" }, { status: 400 });
    }

    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error: sendErr } = await resend.emails.send({
      from: "Butlery <noreply@send.tablely.at>",
      to: CONTACT_INBOX,
      subject: cleanSubject(`Neue Nummer-Anfrage: ${String(body.name || "")}`),
      html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#F5F0EB;font-family:Arial,sans-serif;">
  <div style="max-width:520px;margin:0 auto;padding:32px 20px;">
    <div style="background:#fff;border-radius:16px;padding:32px;border:1px solid #F0EBE3;">
      <div style="font-size:11px;font-weight:700;color:#FF5C35;text-transform:uppercase;letter-spacing:1px;margin-bottom:14px;">Neue WhatsApp-Nummer-Anfrage</div>
      <h1 style="font-size:22px;font-weight:700;color:#1A1A2E;margin:0 0 20px;">Ein Restaurant möchte eine Nummer</h1>
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:10px 0;border-bottom:1px solid #F5F0EB;font-size:13px;color:#6B6B80;width:120px;">Name</td><td style="padding:10px 0;border-bottom:1px solid #F5F0EB;font-size:14px;color:#1A1A2E;font-weight:600;">${name}</td></tr>
        <tr><td style="padding:10px 0;border-bottom:1px solid #F5F0EB;font-size:13px;color:#6B6B80;">Telefon</td><td style="padding:10px 0;border-bottom:1px solid #F5F0EB;font-size:14px;color:#1A1A2E;font-weight:600;">${phone}</td></tr>
        <tr><td style="padding:10px 0;font-size:13px;color:#6B6B80;">Restaurant</td><td style="padding:10px 0;font-size:14px;color:#1A1A2E;font-weight:600;">${restaurantName || "—"}</td></tr>
      </table>
      <p style="font-size:13px;color:#6B6B80;line-height:1.6;margin:20px 0 0;">Meld dich bei diesem Restaurant, um die WhatsApp Business Nummer einzurichten.</p>
    </div>
  </div>
</body>
</html>`,
    });

    if (sendErr) {
      console.error("Nummer-Anfrage: Versand fehlgeschlagen:", sendErr);
      return NextResponse.json({ error: "Senden fehlgeschlagen" }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Nummer-Anfrage: Fehler:", err);
    return NextResponse.json({ error: "Senden fehlgeschlagen" }, { status: 500 });
  }
}