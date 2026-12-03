"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase";
import AppShell from "@/components/AppShell";
import { Btn, Field } from "@/components/DashboardUi";
import { GoogleIcon } from "@/components/GoogleIcon";
import { rememberVerifyEmail } from "@/lib/verifyEmail";

export default function Login() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<"idle"|"loading"|"error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const router = useRouter();

  // Fehler aus dem OAuth-Callback anzeigen (?error=...) statt den Nutzer
  // wortlos wieder auf dem Login-Formular landen zu lassen.
  const callbackError = useSearchParams().get("error");
  const shownError = errorMsg || callbackError || "";

  async function handleGoogleLogin() {
    setErrorMsg("");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/callback?next=/dashboard`,
      },
    });
    if (error) {
      console.error("Google-Login fehlgeschlagen:", error);
      setStatus("error");
      setErrorMsg("Google-Login fehlgeschlagen. Bitte nochmal versuchen oder mit E-Mail einloggen." + (error.message ? ` (${error.message})` : ""));
    }
  }

  async function handleLogin() {
    if (!email || !password) {
      setErrorMsg("Bitte alle Felder ausfüllen.");
      return;
    }

    setStatus("loading");
    setErrorMsg("");

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });

    if (error) {
      // Konto existiert, aber die Mail ist noch nicht bestaetigt: neuen Code
      // schicken und direkt zur Code-Eingabe.
      if (error.code === "email_not_confirmed") {
        await supabase.auth.resend({ type: "signup", email });
        rememberVerifyEmail(email);
        router.push("/verify");
        return;
      }
      setStatus("error");
      setErrorMsg(
        error.status === 429
          ? "Zu viele Anmeldeversuche. Bitte warte ein paar Minuten."
          : !error.status || error.name === "AuthRetryableFetchError"
            ? "Die Anmeldung ist gerade nicht erreichbar. Bitte versuche es in ein paar Minuten nochmal."
            : "E-Mail oder Passwort falsch."
      );
      return;
    }

    router.push("/dashboard");
  }

  return (
    <AppShell width="sm" right={<span>Neu hier? <a className="link" href="/register">Konto erstellen</a></span>}>
      <div className="app-card">
        <div className="app-head">
          <h1 className="app-title">Anmelden</h1>
          <p className="app-sub">Zum Dashboard deines Restaurants.</p>
        </div>

        <Btn variant="secondary" size="lg" block onClick={handleGoogleLogin}>
          <GoogleIcon /> Mit Google anmelden
        </Btn>
        <div className="divider">oder mit E-Mail</div>

        <form className="form" onSubmit={e => { e.preventDefault(); handleLogin(); }} noValidate>
          <Field label="E-Mail" htmlFor="li-email">
            <input id="li-email" className="inp inp-lg" type="email" placeholder="du@restaurant.at" value={email} onChange={e => setEmail(e.target.value)} disabled={status === "loading"} autoComplete="email" />
          </Field>
          <Field label="Passwort" htmlFor="li-pass">
            <input id="li-pass" className="inp inp-lg" type="password" placeholder="Dein Passwort" value={password} onChange={e => setPassword(e.target.value)} disabled={status === "loading"} autoComplete="current-password" />
          </Field>
          <div style={{ marginTop: -6, display: "flex", justifyContent: "flex-end" }}>
            <a href="/forgot-password" className="link" style={{ fontSize: "var(--t-md)" }}>Passwort vergessen?</a>
          </div>

          {shownError && <div className="note error" role="alert">{shownError}</div>}

          <Btn variant="primary" size="lg" block type="submit" busy={status === "loading"} busyLabel="Wird angemeldet">Anmelden</Btn>
        </form>
      </div>
    </AppShell>
  );
}
