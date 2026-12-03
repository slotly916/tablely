import { Resend } from "resend";

// EMPFAENGER interner Mails, an EINER Stelle. Vorher stand in jeder Route
// eine eigene @tablely.at-Adresse, und nach dem Umzug auf butlery.at kam das
// Kontaktformular nicht mehr an. Per Env in Vercel ueberschreibbar.
// (Der ABSENDER bleibt noreply@send.tablely.at: das ist die bei Resend
// verifizierte Domain, siehe CLAUDE.md.)
export const CONTACT_INBOX = process.env.CONTACT_EMAIL || "info@butlery.at";
export const ADMIN_INBOX = process.env.ADMIN_NOTIFY_EMAIL || "michael@butlery.at";

// Nutzereingaben NIE ungefiltert in HTML-Mails setzen — sonst kann jeder
// Links/Formulare in Mails einschleusen, die von unserer Domain kommen.
export function escapeHtml(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Betreffzeilen: keine Zeilenumbrueche, Laenge begrenzt. */
export function cleanSubject(v: unknown, max = 120): string {
  return String(v ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
}

export type AdminNotice = {
  restaurantName: string;
  email: string;
  phone?: string;
  address?: string;
  event?: string;
};

/** Benachrichtigung an den Admin. Wirft nie — eine fehlgeschlagene Info-Mail darf keine Registrierung kosten. */
export async function sendAdminNotification(n: AdminNotice): Promise<void> {
  if (!process.env.RESEND_API_KEY) return;
  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const rows: [string, string][] = [
      ["Restaurant", n.restaurantName],
      ["E-Mail", n.email],
      ["Telefon", n.phone || "-"],
      ["Adresse", n.address || "-"],
    ];
    await resend.emails.send({
      from: "Butlery <noreply@send.tablely.at>",
      to: ADMIN_INBOX,
      subject: cleanSubject(`${n.event || "Neue Registrierung"}: ${n.restaurantName}`),
      html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#F5F6F8;font-family:Arial,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:40px 20px;">
    <div style="text-align:center;margin-bottom:24px;">
      <span style="font-size:24px;font-weight:700;color:#1A1A2E;font-family:Georgia,serif;">Butlery</span>
    </div>
    <div style="background:#fff;border-radius:20px;padding:32px;border:1px solid #E6E8EC;">
      <div style="font-size:12px;color:#5F5F73;margin-bottom:8px;">${escapeHtml(n.event || "Neue Registrierung")}</div>
      <h1 style="font-family:Georgia,serif;font-size:22px;font-weight:700;color:#1A1A2E;margin:0 0 20px;">${escapeHtml(n.restaurantName)}</h1>
      <div style="background:#F5F6F8;border-radius:12px;padding:16px 20px;margin-bottom:20px;">
        ${rows.map(([l, v]) => `
        <div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid #E6E8EC;font-size:14px;">
          <span style="color:#5F5F73;">${escapeHtml(l)}</span>
          <span style="font-weight:500;color:#1A1A2E;">${escapeHtml(v)}</span>
        </div>`).join("")}
      </div>
      <a href="https://www.butlery.at/admin" style="display:block;background:#FF5C35;color:#fff;text-align:center;padding:12px;border-radius:10px;font-size:14px;font-weight:500;text-decoration:none;">Im Admin Panel ansehen</a>
    </div>
  </div>
</body></html>`,
    });
  } catch (e) {
    console.error("Admin-Benachrichtigung fehlgeschlagen:", e);
  }
}
