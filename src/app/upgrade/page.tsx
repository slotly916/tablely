"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useStripe, useElements } from "@stripe/react-stripe-js";
import AppShell from "@/components/AppShell";
import { Btn } from "@/components/DashboardUi";

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!);

const PLANS = [
  // ACHTUNG: Diese Preise sind nur Anzeige. Abgebucht wird, was im Stripe-Price
  // hinter STRIPE_PRICE_STANDARD/_PLUS/_PREMIUM steht — die Zahlen hier muessen
  // bei jeder Preisaenderung mit Stripe UND mit pricing/page.tsx abgeglichen
  // werden. Standard stand hier auf 99, auf der Preisseite auf 79.
  { id: "standard", name: "Standard", price: 90, tagline: "Für kleine Restaurants", features: ["Online-Buchungsseite", "Dashboard", "E-Mail-Erinnerungen", "Walk-in-Assistent"] },
  { id: "plus", name: "Plus", price: 129, tagline: "Empfohlen", popular: true, features: ["Alles aus Standard", "WhatsApp-KI", "Eigene WhatsApp-Nummer", "Automatische Erinnerungen", "Wetter-Prognose und Schlechtwetter-Puffer"] },
  { id: "premium", name: "Premium", price: 249, tagline: "Maximaler Komfort", features: ["Alles aus Plus", "KI-Telefon (in Arbeit)", "Prioritäts-Support", "Persönliches Onboarding"] },
];

const check = <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8.5l3 3 7-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>;

function CheckoutForm({ plan, onBack }: { plan: typeof PLANS[0]; onBack: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);

  async function handleSubmit() {
    if (!stripe || !elements) return;
    setProcessing(true);
    setError("");

    const { error: submitError } = await elements.submit();
    if (submitError) {
      setError(submitError.message || "Bitte prüfe deine Eingaben.");
      setProcessing(false);
      return;
    }

    const { error: confirmError } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: `${window.location.origin}/dashboard?paid=1`,
      },
    });

    if (confirmError) {
      setError(confirmError.message || "Zahlung fehlgeschlagen.");
      setProcessing(false);
    }
    // Bei Erfolg leitet Stripe automatisch zu return_url weiter
  }

  return (
    <div className="form">
      <div className="note" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
        <div>
          <div className="field-hint">Gewählter Plan</div>
          <div style={{ fontWeight: 600, fontSize: "var(--t-base)" }}>{plan.name}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="plan-price num" style={{ fontSize: 24 }}>{plan.price} €</div>
          <div className="field-hint">pro Monat</div>
        </div>
      </div>

      <PaymentElement options={{ layout: "tabs" }} />

      {error && <div className="note error" role="alert">{error}</div>}

      <Btn variant="primary" size="lg" block onClick={handleSubmit} disabled={!stripe} busy={processing} busyLabel="Wird verarbeitet">
        {`Jetzt ${plan.price} € pro Monat zahlen`}
      </Btn>
      <Btn variant="ghost" block onClick={onBack} disabled={processing}>Anderen Plan wählen</Btn>
      <p className="field-hint center">Sichere Zahlung über Stripe. Monatlich kündbar.</p>
    </div>
  );
}

export default function UpgradePage() {
  const router = useRouter();
  const [restaurant, setRestaurant] = useState<{id:string;name:string;email:string} | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<typeof PLANS[0] | null>(null);
  const [clientSecret, setClientSecret] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data: { user }, error: authErr } = await supabase.auth.getUser();
      if (authErr) {
        console.error("Auth-Fehler:", authErr);
        setError("Deine Sitzung konnte nicht geprüft werden. Bitte lade die Seite neu.");
        return;
      }
      if (!user) { router.push("/login"); return; }

      // Kein .single()-Crash bei Duplikaten: aeltesten Treffer nehmen.
      const { data: rests, error: restErr } = await supabase
        .from("restaurants")
        .select("id, name, email")
        .eq("email", user.email)
        .order("created_at", { ascending: true })
        .limit(1);
      if (restErr) {
        console.error("Restaurant laden fehlgeschlagen:", restErr);
        setError("Dein Restaurant konnte nicht geladen werden. Ohne diese Daten ist keine Zahlung möglich, bitte lade die Seite neu." + (restErr.message ? ` (${restErr.message})` : ""));
        return;
      }
      if (!rests || rests.length === 0) {
        setError("Zu deinem Konto wurde kein Restaurant gefunden. Bitte schließe zuerst die Einrichtung ab.");
        return;
      }
      setRestaurant(rests[0]);
    }
    load();
  }, [router]);

  async function choosePlan(plan: typeof PLANS[0]) {
    if (!restaurant) {
      setError("Deine Restaurant-Daten sind noch nicht geladen. Bitte lade die Seite neu und versuche es nochmal.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/stripe/create-subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restaurantId: restaurant.id, email: restaurant.email, plan: plan.id }),
      });
      const data = await res.json();
      if (data.error) { setError(data.error); setLoading(false); return; }
      setClientSecret(data.clientSecret);
      setSelectedPlan(plan);
      setLoading(false);
    } catch {
      setError("Verbindungsfehler. Bitte versuche es erneut.");
      setLoading(false);
    }
  }

  return (
    <AppShell width={selectedPlan ? "sm" : "lg"} right={restaurant ? <span>{restaurant.name}</span> : null} plain>
      <div className="center" style={{ marginBottom: 28 }}>
        {!selectedPlan ? (
          <>
            <h1 className="app-title" style={{ fontSize: "var(--t-3xl)" }}>Deine Testphase ist vorbei</h1>
            <p className="app-sub" style={{ maxWidth: 520, margin: "8px auto 0" }}>Wähle einen Plan, um Butlery weiter zu nutzen. Alle Daten und Einstellungen bleiben erhalten.</p>
          </>
        ) : (
          <h1 className="app-title">Zahlung abschließen</h1>
        )}
      </div>

      {error && <div className="note error center" role="alert" style={{ marginBottom: 20 }}>{error}</div>}

      {!selectedPlan ? (
        <div className="plans">
          {PLANS.map(plan => (
            <div key={plan.id} className={`plan${plan.popular ? " popular" : ""}`}>
              {plan.popular && <span className="plan-badge">{plan.tagline}</span>}
              <div className="plan-name">{plan.name}</div>
              <div className="plan-price num">{plan.price} €<small>pro Monat</small></div>
              {!plan.popular && <div className="field-hint">{plan.tagline}</div>}
              <ul className="plan-list">
                {plan.features.map((f, i) => <li key={i}>{check}<span>{f}</span></li>)}
              </ul>
              <Btn variant={plan.popular ? "primary" : "dark"} size="lg" block onClick={()=>choosePlan(plan)} busy={loading} busyLabel="Bitte warten">
                {plan.name} wählen
              </Btn>
            </div>
          ))}
        </div>
      ) : (
        <div className="app-card">
          {clientSecret && (
            <Elements stripe={stripePromise} options={{
              clientSecret,
              appearance: {
                theme: "flat",
                variables: { colorPrimary: "#FF5C35", colorText: "#1A1A2E", colorBackground: "#FFFFFF", fontFamily: "Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif", borderRadius: "8px" },
              },
            }}>
              <CheckoutForm plan={selectedPlan} onBack={()=>{setSelectedPlan(null);setClientSecret("");}} />
            </Elements>
          )}
        </div>
      )}
    </AppShell>
  );
}
