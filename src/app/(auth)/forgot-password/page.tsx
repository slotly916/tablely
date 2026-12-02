"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase";
import AppShell from "@/components/AppShell";
import { Btn, Field, Icon } from "@/components/DashboardUi";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle"|"loading"|"success"|"error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  async function handleReset() {
    if (!email) { setErrorMsg("Bitte E-Mail eingeben."); return; }
    setStatus("loading");
    setErrorMsg("");

    const supabase = createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/update-password`,
    });

    if (error) { setStatus("error"); setErrorMsg(error.message); return; }
    setStatus("success");
  }

  if (status === "success") {
    return (
      <AppShell width="sm">
        <div className="app-card center">
          <span className="ok-mark"><Icon name="check" size={24} /></span>
          <h1 className="app-title">E-Mail ist unterwegs</h1>
          <p className="app-sub">Den Link zum Zurücksetzen habe ich an <strong>{email}</strong> geschickt. Schau auch im Spam-Ordner nach.</p>
          <div style={{ marginTop: 20 }}><a href="/login" className="link">Zurück zur Anmeldung</a></div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell width="sm" right={<a className="link" href="/login">Zurück zur Anmeldung</a>}>
      <div className="app-card">
        <div className="app-head">
          <h1 className="app-title">Passwort zurücksetzen</h1>
          <p className="app-sub">Gib deine E-Mail ein, du bekommst einen Link zum Zurücksetzen.</p>
        </div>
        <form className="form" onSubmit={e => { e.preventDefault(); handleReset(); }} noValidate>
          <Field label="E-Mail" htmlFor="fp-email">
            <input id="fp-email" className="inp inp-lg" type="email" placeholder="du@restaurant.at" value={email} onChange={e => setEmail(e.target.value)} disabled={status === "loading"} autoComplete="email" />
          </Field>
          {errorMsg && <div className="note error" role="alert">{errorMsg}</div>}
          <Btn variant="primary" size="lg" block type="submit" busy={status === "loading"} busyLabel="Wird gesendet">Link senden</Btn>
        </form>
      </div>
    </AppShell>
  );
}
