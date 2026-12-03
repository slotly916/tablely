"use client";

import { useState } from "react";
import { CONTACT } from "@/components/PageShell";

/* ============================================================================
   KONTAKT: direkte Wege (E-Mail, Telefon, WhatsApp) und ein Formular, das
   ueber /api/contact an info@butlery.at (CONTACT_INBOX in src/lib/adminMail.ts) geht. Steht auf der Landing unter
   #kontakt; Styles in src/app/site.css (s-contact, s-form).
   ========================================================================== */

type Status = "idle" | "sending" | "sent" | "error";

export default function ContactSection() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [restaurant, setRestaurant] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // Honeypot, bleibt leer
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      setError("Name, E-Mail und Nachricht brauche ich, damit ich antworten kann.");
      return;
    }
    setStatus("sending");
    setError("");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, restaurant, message, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus("error");
        setError(data?.error || "Senden hat nicht geklappt.");
        return;
      }
      setStatus("sent");
    } catch {
      setStatus("error");
      setError("Senden hat nicht geklappt.");
    }
  }

  const icon = (d: React.ReactNode) => (
    <span className="s-contact-icon" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
    </span>
  );
  const arrow = <svg className="arrow" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.5 8h9M8.5 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>;

  return (
    <div className="s-contact">
      <div>
        <h2 className="s-h2">Du hast eine Frage?<br/>Schreib mir.</h2>
        <p className="s-lead" style={{ marginTop: 18 }}>
          Ich bin Michael, ich baue Butlery und richte es bei dir ein. Du landest bei mir, nicht in einer Warteschleife. Meist antworte ich noch am selben Tag.
        </p>
        <div className="s-contact-list">
          <a className="s-contact-item" href={`mailto:${CONTACT.email}`}>
            {icon(<><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/></>)}
            <div><b>{CONTACT.email}</b><span>Für alles, was Zeit hat. Antwort meist am selben Tag.</span></div>
            {arrow}
          </a>
          <a className="s-contact-item" href={CONTACT.phoneHref}>
            {icon(<path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a1.5 1.5 0 0 1-1.6 1.5A15.5 15.5 0 0 1 5 5.1 1.5 1.5 0 0 1 6.5 3.5z"/>)}
            <div><b>{CONTACT.phone}</b><span>Direkt zu mir, kein Callcenter. Im Service rufe ich zurück.</span></div>
            {arrow}
          </a>
          <a className="s-contact-item" href={CONTACT.whatsapp} target="_blank" rel="noopener noreferrer">
            {icon(<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z"/>)}
            <div><b>WhatsApp</b><span>Kurze Frage, kurze Antwort. Auch mit Foto vom Tischplan.</span></div>
            {arrow}
          </a>
        </div>
      </div>

      <div>
        {status === "sent" ? (
          <div className="s-note ok" role="status" style={{ padding: "28px 24px" }}>
            <strong className="s-strong" style={{ display: "block", fontSize: 17, marginBottom: 6 }}>Danke, deine Nachricht ist da.</strong>
            Ich melde mich bei dir, meist noch heute. Wenn es eilt, ruf einfach an: {CONTACT.phone}.
          </div>
        ) : (
          <form className="s-form" onSubmit={submit} noValidate>
            <div className="s-form-row">
              <div className="s-field">
                <label className="s-label" htmlFor="ct-name">Name <em>*</em></label>
                <input id="ct-name" className="s-input" value={name} onChange={e => setName(e.target.value)} autoComplete="name" />
              </div>
              <div className="s-field">
                <label className="s-label" htmlFor="ct-email">E-Mail <em>*</em></label>
                <input id="ct-email" className="s-input" type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" />
              </div>
            </div>
            <div className="s-form-row">
              <div className="s-field">
                <label className="s-label" htmlFor="ct-phone">Telefon</label>
                <input id="ct-phone" className="s-input" type="tel" value={phone} onChange={e => setPhone(e.target.value)} autoComplete="tel" placeholder="Falls ich zurückrufen soll" />
              </div>
              <div className="s-field">
                <label className="s-label" htmlFor="ct-rest">Restaurant</label>
                <input id="ct-rest" className="s-input" value={restaurant} onChange={e => setRestaurant(e.target.value)} autoComplete="organization" placeholder="Name und Ort" />
              </div>
            </div>
            <div className="s-field">
              <label className="s-label" htmlFor="ct-msg">Nachricht <em>*</em></label>
              <textarea id="ct-msg" className="s-input" value={message} onChange={e => setMessage(e.target.value)} placeholder="Worum geht es, wie viele Tische hast du, was nervt dich gerade am meisten?" />
            </div>
            <div className="s-honey" aria-hidden="true">
              <label htmlFor="ct-web">Website</label>
              <input id="ct-web" tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} />
            </div>
            {error && <div className="s-note error" role="alert">{error} Schreib mir sonst direkt an {CONTACT.email}.</div>}
            <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", marginTop: 4 }}>
              <button type="submit" className="s-btn s-btn-primary" disabled={status === "sending"}>
                {status === "sending" ? "Wird gesendet" : "Nachricht senden"}
              </button>
              <span className="s-small">Deine Angaben nutze ich nur, um dir zu antworten. <a href="/datenschutz" className="s-link">Datenschutz</a></span>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
