"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import AppShell from "@/components/AppShell";
import { Btn, Field } from "@/components/DashboardUi";
import { VERIFY_EMAIL_KEY } from "@/lib/verifyEmail";

// Bestaetigung der E-Mail per Code (statt Link).
// Die Adresse kommt aus sessionStorage (gesetzt von Registrierung bzw. Login),
// bewusst NICHT aus der URL — sonst landet sie in Logs und Analytics.
// Supabase-Vorlage "Confirm signup" muss {{ .Token }} enthalten.

const RESEND_WAIT = 60;

export default function Verify() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [knownEmail, setKnownEmail] = useState(false);
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [msg, setMsg] = useState("");
  const [info, setInfo] = useState("");
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(VERIFY_EMAIL_KEY);
      // sessionStorage gibt es erst im Browser — Lesen nach dem Mount ist hier gewollt.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (stored) { setEmail(stored); setKnownEmail(true); setCooldown(RESEND_WAIT); }
    } catch {}
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function handleVerify() {
    const token = code.replace(/\D/g, "");
    if (!email) { setMsg("Bitte deine E-Mail-Adresse eingeben."); return; }
    if (token.length < 6) { setMsg("Bitte den Code aus der E-Mail eingeben."); return; }

    setStatus("loading"); setMsg(""); setInfo("");
    const supabase = createClient();
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token, type: "email" });

    if (error) {
      setStatus("error");
      setMsg(
        error.code === "otp_expired" || /expired|invalid/i.test(error.message)
          ? "Der Code ist falsch oder abgelaufen. Prüfe die Eingabe oder fordere einen neuen Code an."
          : "Bestätigung fehlgeschlagen. Bitte versuche es nochmal."
      );
      return;
    }

    try { sessionStorage.removeItem(VERIFY_EMAIL_KEY); } catch {}
    router.replace("/onboarding");
  }

  async function handleResend() {
    if (!email) { setMsg("Bitte deine E-Mail-Adresse eingeben."); return; }
    setMsg(""); setInfo("");
    const supabase = createClient();
    const { error } = await supabase.auth.resend({ type: "signup", email: email.trim().toLowerCase() });
    if (error) {
      setMsg(error.status === 429
        ? "Bitte warte kurz, bevor du einen neuen Code anforderst."
        : "Der Code konnte nicht gesendet werden. Bitte versuche es gleich nochmal.");
      return;
    }
    setCooldown(RESEND_WAIT);
    setInfo("Neuer Code ist unterwegs. Schau auch im Spam-Ordner nach.");
  }

  return (
    <AppShell width="sm" right={<a className="link" href="/login">Zur Anmeldung</a>}>
      <div className="app-card">
        <div className="app-head">
          <h1 className="app-title">E-Mail bestätigen</h1>
          <p className="app-sub">
            {knownEmail
              ? <>Ich habe dir einen Code an <strong>{email}</strong> geschickt. Gib ihn hier ein.</>
              : "Gib deine E-Mail-Adresse und den Code aus der Bestätigungsmail ein."}
          </p>
        </div>

        <form className="form" onSubmit={e => { e.preventDefault(); handleVerify(); }} noValidate>
          {!knownEmail && (
            <Field label="E-Mail" htmlFor="vf-email">
              <input id="vf-email" className="inp inp-lg" type="email" placeholder="du@restaurant.at" value={email} onChange={e => setEmail(e.target.value)} disabled={status === "loading"} autoComplete="email" />
            </Field>
          )}
          <Field label="Bestätigungscode" htmlFor="vf-code" hint="Der Code ist eine Stunde gültig.">
            <input
              id="vf-code"
              className="inp inp-lg"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              maxLength={10}
              value={code}
              onChange={e => setCode(e.target.value.replace(/\D/g, ""))}
              disabled={status === "loading"}
              style={{ letterSpacing: "0.3em", fontVariantNumeric: "tabular-nums" }}
              autoFocus
            />
          </Field>

          {msg && <div className="note error" role="alert">{msg}</div>}
          {info && <div className="note" role="status">{info}</div>}

          <Btn variant="primary" size="lg" block type="submit" busy={status === "loading"} busyLabel="Wird geprüft">Bestätigen</Btn>
        </form>

        <p className="field-hint center" style={{ marginTop: 16 }}>
          Keine Mail bekommen?{" "}
          {cooldown > 0
            ? <span>Neuer Code in {cooldown} s möglich.</span>
            : <button type="button" className="link" onClick={handleResend} style={{ background: "none", border: 0, padding: 0, cursor: "pointer", font: "inherit" }}>Code erneut senden</button>}
        </p>
      </div>
    </AppShell>
  );
}
