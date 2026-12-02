"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import PageShell from "@/components/PageShell";

type Feature = { text: string; included: boolean; top?: boolean; bold?: boolean };

const check = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M3 8.5l3 3 7-7" stroke="var(--success)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);
const cross = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="var(--border-strong)" strokeWidth="1.6" strokeLinecap="round"/>
  </svg>
);

export default function Pricing() {
  // Echte Wartelisten-Zahl aus der Datenbank. Vorher stand hier eine feste 27
  // neben vier erfundenen Avataren, und die "Early Access Plaetze" kamen aus
  // einem localStorage-Key, den nichts je geschrieben hat. Beides war ein
  // Beleg, den es nicht gab.
  const [waitlist, setWaitlist] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/waitlist-count")
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (active && d && typeof d.count === "number") setWaitlist(d.count); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const plans: { name: string; price: number; tagline: string; cta: string; badge: string | null; featured: boolean; features: Feature[] }[] = [
    {
      name: "Standard",
      price: 90,
      tagline: "Für kleinere Restaurants, die online sichtbar werden wollen.",
      cta: "Online sichtbar werden",
      badge: null,
      featured: false,
      features: [
        { text: "Online-Reservierungen rund um die Uhr annehmen", included: true, top: true },
        { text: "Schluss mit verlorenen Zetteln und Notizbüchern", included: true, top: true },
        { text: "Übersichtliches Dashboard für dein Team", included: true },
        { text: "Walk-in-Assistent für spontane Gäste", included: true },
        { text: "E-Mail-Bestätigungen automatisch", included: true },
        { text: "Tisch- und Kapazitätsverwaltung", included: true },
        { text: "App für Smartphone und Tablet", included: true },
        { text: "Wetter-Prognose und Schlechtwetter-Puffer", included: false },
        { text: "WhatsApp-KI und eigene WhatsApp-Nummer", included: false },
        { text: "Telefon-KI (in Arbeit)", included: false },
      ],
    },
    {
      name: "Plus",
      price: 129,
      tagline: "Für Restaurants, die endlich Ruhe im Service wollen.",
      cta: "Kein Reservierungsstress mehr",
      // Vorher: "Die meisten Restaurants waehlen Plus", eine Aussage ueber
      // Kundenverhalten, die es bei drei Pilotbetrieben noch nicht geben kann.
      badge: "Empfohlen",
      featured: true,
      features: [
        { text: "Reservierungen rund um die Uhr automatisch", included: true, top: true, bold: true },
        { text: "Kein Reservierungsstress mehr im Service", included: true, top: true, bold: true },
        { text: "Bis zu 60 % weniger No-Shows durch automatische Erinnerungen", included: true, top: true, bold: true },
        { text: "Schluss mit dem WhatsApp-Chaos, die KI antwortet selbst", included: true },
        { text: "Eigene österreichische WhatsApp-Nummer", included: true },
        { text: "Versteht natürliche Sprache (morgen, abends, Familie)", included: true },
        { text: "Automatische WhatsApp-Bestätigungen", included: true },
        { text: "Wetter-Prognose und Schlechtwetter-Puffer für den Außenbereich", included: true },
        { text: "Alles aus Standard inklusive", included: true },
        { text: "Telefon-KI (in Arbeit)", included: false },
      ],
    },
    {
      name: "Premium",
      price: 249,
      tagline: "Für Betriebe, die nichts dem Zufall überlassen.",
      cta: "Keine Reservierung mehr verlieren",
      badge: null,
      featured: false,
      features: [
        { text: "Keine Reservierung mehr verlieren, auch nachts oder im Mittagsstress", included: true, top: true, bold: true },
        { text: "Telefon klingelt im Service? Die KI nimmt ab (in Arbeit)", included: true, top: true, bold: true },
        { text: "KI spricht natürliches Deutsch und Englisch am Telefon", included: true },
        { text: "Eigene österreichische Festnetznummer", included: true },
        { text: "Priorisierter Support, Antwort innerhalb von 2 Stunden", included: true },
        { text: "Persönliches Onboarding mit dem Gründer", included: true },
        { text: "Anpassungen auf Anfrage", included: true },
        { text: "Alles aus Plus inklusive", included: true, bold: true },
      ],
    },
  ];

  return (
    <PageShell current="/pricing">
      <div className="s-wrap">
        <header className="s-hero s-center">
          <span className="s-pill"><i/>Spezialist für Restaurants im DACH-Raum</span>
          <h1 className="s-h1" style={{ marginTop: 18 }}>Schluss mit verlorenen Reservierungen.<br/>Ein Plan für jede Größe.</h1>
          <p className="s-lead">Eine einzige verpasste Reservierung für vier Personen pro Woche kostet oft mehr als Butlery. Sieh es nicht als Kosten, sondern als <span className="s-strong">Schutz vor Umsatzverlust</span>.</p>
          {/* Belege ausschliesslich nachpruefbar: die Presseberichte sind
              verlinkt, die Wartelisten-Zahl kommt aus der Datenbank und wird
              weggelassen, solange sie klein oder nicht ladbar ist. */}
          <p className="s-small" style={{ marginTop: 22 }}>
            Darüber berichtet haben{" "}
            <a className="s-link" href="https://on.orf.at/video/14326374/tirol-heute-vom-07062026" target="_blank" rel="noopener noreferrer">ORF Tirol</a>,{" "}
            <a className="s-link" href="https://www.tt.com/artikel/30935315/noch-lehrling-und-schon-sein-eigener-chef-19-jaehriger-startet-mit-app-firma-durch" target="_blank" rel="noopener noreferrer">Tiroler Tageszeitung</a> und{" "}
            <a className="s-link" href="https://top.tirol/news/reservierungen-besser-im-blick" target="_blank" rel="noopener noreferrer">top.tirol</a>.
            {waitlist !== null && waitlist >= 10 && <> · {waitlist} Restaurants auf der Warteliste</>}
          </p>
          <p className="s-small" style={{ marginTop: 6 }}>Monatlich kündbar · Keine Einrichtungsgebühr · Preise inklusive Mehrwertsteuer</p>
        </header>

        <section className="s-sec tight" style={{ paddingTop: 20 }}>
          <div className="s-plans">
            {plans.map(plan => (
              <div key={plan.name} className={`s-plan${plan.featured ? " featured" : ""}`}>
                {plan.badge && <span className="s-plan-badge">{plan.badge}</span>}
                <div className="s-plan-name">{plan.name}</div>
                <div className="s-plan-price"><b>{plan.price} €</b><span>pro Monat</span></div>
                <div className="s-plan-tag">{plan.tagline}</div>
                <a href="/register" className={`s-btn ${plan.featured ? "s-btn-primary" : "s-btn-dark"}`}>{plan.cta}</a>
                <ul className="s-plan-feats">
                  {plan.features.map((f, j) => {
                    const sep = j > 0 && plan.features[j - 1].top && !f.top;
                    return (
                      <li key={j} className={[f.included ? "" : "off", f.bold ? "lead-feat" : "", sep ? "sep" : ""].join(" ").trim()}>
                        {f.included ? check : cross}
                        <span>{f.text}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>

          <div className="s-trust" style={{ marginTop: 40 }}>
            {[
              ["Keine Einrichtungsgebühr", "Einrichtung und Umzug der Daten sind inklusive."],
              ["Kostenlos testen", "Voller Funktionsumfang, keine Kreditkarte."],
              ["Monatlich kündbar", "Keine Mindestlaufzeit, keine Kündigungsfrist über 30 Tage hinaus."],
              ["Gebaut in Österreich", "Support direkt vom Gründer aus Osttirol."],
            ].map(([t, d]) => (
              <div key={t}><b>{t}</b><span>{d}</span></div>
            ))}
          </div>
        </section>
      </div>

      <section className="s-sec alt">
        <div className="s-wrap">
          <div className="s-center" style={{ marginBottom: 40 }}>
            <h2 className="s-h2">Reservierungschaos kostet dich jeden Tag Geld.</h2>
            <p className="s-lead" style={{ margin: "16px auto 0" }}>Sechs Situationen, die du kennst, und was Butlery daraus macht.</p>
          </div>
          <div className="s-pairs">
            {[
              ["Das Telefon klingelt mitten im Service", "Die Telefon-KI nimmt ab, auch wenn niemand frei ist (in Arbeit, bis dahin WhatsApp und Buchungsseite)."],
              ["WhatsApp-Nachrichten gehen verloren", "Die KI antwortet sofort und bucht direkt im System."],
              ["Reservierungen landen auf Zetteln", "Alles digital, sofort sichtbar für das ganze Team."],
              ["Gäste kommen nicht (No-Shows)", "Automatische Erinnerungen 24 Stunden und 2 Stunden vorher."],
              ["Doppelbuchungen bei großen Gruppen", "Tischzuweisung mit Erkennung zusammenschiebbarer Tische."],
              ["Das Team ist genervt vom Telefon", "Mehr Zeit für Gäste, weniger Stress am Pass."],
            ].map(([problem, solution]) => (
              <div key={problem} className="s-pair">
                <div className="s-pair-problem">
                  <i style={{ background: "var(--error-pale)", color: "var(--error)" }}>{cross}</i>
                  <span>{problem}</span>
                </div>
                <div className="s-pair-solution">
                  <i style={{ background: "var(--success-pale)" }}>{check}</i>
                  <span>{solution}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="s-sec">
        <div className="s-wrap text">
          <h2 className="s-h2 s-center" style={{ marginBottom: 28 }}>Häufige Fragen</h2>
          <div className="s-faq">
            {[
              ["Lohnt sich Butlery wirklich für mein Restaurant?", "Schon eine einzige verpasste Reservierung für vier Personen pro Woche kostet bei einem durchschnittlichen Bonwert mehr als ein Plus-Abo. Butlery ist kein Kostenfaktor, sondern Schutz vor Umsatzverlust."],
              ["Kann ich später wechseln?", "Ja, jederzeit. Upgrade oder Downgrade einfach in den Einstellungen, die Änderung gilt ab dem nächsten Monat."],
              ["Was passiert nach der Testphase?", "Nichts automatisch. Ich frage dich rechtzeitig, ob du weitermachen willst und welcher Plan zu dir passt. Keine versteckten Abbuchungen. Wie lang deine Testphase ist, siehst du bei der Anmeldung auf der Startseite."],
              ["Wie schnell ist die WhatsApp-Nummer einsatzbereit?", "Innerhalb von 12 bis 24 Stunden nach deiner Anmeldung bekommst du eine eigene österreichische WhatsApp-Business-Nummer, komplett von mir eingerichtet."],
              ["Brauche ich technische Kenntnisse?", "Nein. Die Einrichtung dauert etwa fünf Minuten, die App funktioniert auf jedem Smartphone und Tablet. Bei Premium mache ich die Einrichtung persönlich mit dir am Telefon."],
              ["Warum Butlery und nicht eine internationale Lösung?", "Butlery ist auf Restaurants im DACH-Raum zugeschnitten. Die KI versteht Dialekt und österreichische Eigenheiten, und am anderen Ende sitzt keine Hotline, sondern ich."],
            ].map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <div>{a}</div>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="s-sec dark">
        <div className="s-wrap text s-center">
          <h2 className="s-h2">Bereit, keine Reservierung mehr zu verlieren?</h2>
          {/* Die Startseite fuehrt das Angebot, hier steht nur der Verweis. */}
          <p className="s-lead" style={{ margin: "16px auto 28px" }}>Du testest ohne Kreditkarte und kannst monatlich kündigen. Eingerichtet wird persönlich, <Link href="/#gruender" className="s-link" style={{ color: "#fff", textDecoration: "underline", textUnderlineOffset: 3 }}>von mir</Link>.</p>
          <a href="/register" className="s-btn s-btn-primary">Heute Reservierungen automatisieren</a>
        </div>
      </section>
    </PageShell>
  );
}
