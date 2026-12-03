"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import AppShell from "@/components/AppShell";
import { Btn, Field } from "@/components/DashboardUi";
import { rememberVerifyEmail } from "@/lib/verifyEmail";
import { GoogleIcon } from "@/components/GoogleIcon";

export default function Register() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<"idle"|"loading"|"error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const router = useRouter();

  async function handleGoogleLogin() {
    setErrorMsg("");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/callback?next=/onboarding`,
      },
    });
    if (error) {
      console.error("Google-Registrierung fehlgeschlagen:", error);
      setStatus("error");
      setErrorMsg("Registrierung über Google fehlgeschlagen. Bitte nochmal versuchen oder mit E-Mail registrieren." + (error.message ? ` (${error.message})` : ""));
    }
  }

  async function handleRegister() {
    if (!name || !email || !password) {
      setErrorMsg("Bitte alle Felder ausfüllen.");
      return;
    }
    if (password.length < 8) {
      setErrorMsg("Passwort muss mindestens 8 Zeichen lang sein.");
      return;
    }

    setStatus("loading");
    setErrorMsg("");

    // Server-Route prueft Wegwerf-Adressen und schickt den Bestaetigungscode.
    // Die Willkommensmail kommt erst nach dem Onboarding.
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error) {
        setStatus("error");
        setErrorMsg(data.error || "Registrierung fehlgeschlagen. Bitte versuche es nochmal.");
        return;
      }
    } catch {
      setStatus("error");
      setErrorMsg("Verbindungsfehler. Bitte prüfe deine Internetverbindung.");
      return;
    }

    rememberVerifyEmail(email);
    router.push("/verify");
  }

  return (
    <AppShell width="sm" right={<span>Schon ein Konto? <a className="link" href="/login">Anmelden</a></span>}>
      <div className="app-card">
        <div className="app-head">
          <h1 className="app-title">Konto erstellen</h1>
          <p className="app-sub">Kostenlos testen, keine Kreditkarte. Die Einrichtung dauert etwa fünf Minuten.</p>
        </div>

        <Btn variant="secondary" size="lg" block onClick={handleGoogleLogin}>
          <GoogleIcon /> Mit Google registrieren
        </Btn>
        <div className="divider">oder mit E-Mail</div>

        <form className="form" onSubmit={e => { e.preventDefault(); handleRegister(); }} noValidate>
          <Field label="Dein Name" htmlFor="rg-name">
            <input id="rg-name" className="inp inp-lg" type="text" placeholder="Vor- und Nachname" value={name} onChange={e => setName(e.target.value)} disabled={status === "loading"} autoComplete="name" />
          </Field>
          <Field label="E-Mail" htmlFor="rg-email">
            <input id="rg-email" className="inp inp-lg" type="email" placeholder="du@restaurant.at" value={email} onChange={e => setEmail(e.target.value)} disabled={status === "loading"} autoComplete="email" />
          </Field>
          <Field label="Passwort" htmlFor="rg-pass" hint="Mindestens 8 Zeichen.">
            <input id="rg-pass" className="inp inp-lg" type="password" placeholder="Mindestens 8 Zeichen" value={password} onChange={e => setPassword(e.target.value)} disabled={status === "loading"} autoComplete="new-password" />
          </Field>

          {errorMsg && <div className="note error" role="alert">{errorMsg}</div>}

          <Btn variant="primary" size="lg" block type="submit" busy={status === "loading"} busyLabel="Wird registriert">Kostenlos registrieren</Btn>
        </form>

        <p className="field-hint center" style={{ marginTop: 16 }}>
          Mit der Registrierung stimmst du den <a href="/agb" className="link">AGB</a> und der <a href="/datenschutz" className="link">Datenschutzerklärung</a> zu.
        </p>
      </div>
    </AppShell>
  );
}
