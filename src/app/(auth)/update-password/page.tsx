"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import AppShell from "@/components/AppShell";
import { Btn, Field, Icon } from "@/components/DashboardUi";

export default function UpdatePassword() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState<"idle"|"loading"|"success"|"error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  async function handleUpdate() {
    if (!password || !confirm) { setErrorMsg("Bitte beide Felder ausfüllen."); return; }
    if (password.length < 8) { setErrorMsg("Passwort muss mindestens 8 Zeichen lang sein."); return; }
    if (password !== confirm) { setErrorMsg("Passwörter stimmen nicht überein."); return; }

    setStatus("loading");
    setErrorMsg("");

    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });

    if (error) { setStatus("error"); setErrorMsg(error.message); return; }

    setStatus("success");
    setTimeout(() => router.push("/dashboard"), 2000);
  }

  if (status === "success") {
    return (
      <AppShell width="sm">
        <div className="app-card center" role="status">
          <span className="ok-mark"><Icon name="check" size={24} /></span>
          <h1 className="app-title">Passwort gespeichert</h1>
          <p className="app-sub">Du wirst gleich zum Dashboard weitergeleitet.</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell width="sm">
      <div className="app-card">
        <div className="app-head">
          <h1 className="app-title">Neues Passwort</h1>
          <p className="app-sub">Wähle ein neues Passwort für dein Butlery-Konto.</p>
        </div>
        <form className="form" onSubmit={e => { e.preventDefault(); handleUpdate(); }} noValidate>
          <Field label="Neues Passwort" htmlFor="up-pass" hint="Mindestens 8 Zeichen.">
            <input id="up-pass" className="inp inp-lg" type="password" value={password} onChange={e => setPassword(e.target.value)} disabled={status === "loading"} autoComplete="new-password" />
          </Field>
          <Field label="Passwort wiederholen" htmlFor="up-confirm">
            <input id="up-confirm" className="inp inp-lg" type="password" value={confirm} onChange={e => setConfirm(e.target.value)} disabled={status === "loading"} autoComplete="new-password" />
          </Field>
          {errorMsg && <div className="note error" role="alert">{errorMsg}</div>}
          <Btn variant="primary" size="lg" block type="submit" busy={status === "loading"} busyLabel="Wird gespeichert">Passwort speichern</Btn>
        </form>
      </div>
    </AppShell>
  );
}
