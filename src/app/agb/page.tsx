import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  path: "/agb",
  title: "Allgemeine Geschäftsbedingungen | Butlery",
  description: "AGB von Butlery, betrieben von Michael Kleinlercher e.U.",
  index: false,
});

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="s-prose-sec">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export default function AGB() {
  return (
    <PageShell>
      <div className="s-wrap text">
        <header className="s-hero">
          <h1 className="s-h1">Allgemeine Geschäftsbedingungen</h1>
          <p className="s-lead">Stand: März 2026. Michael Kleinlercher e.U., Butlery</p>
        </header>

        <div className="s-prose" style={{ paddingBottom: "clamp(64px, 8vw, 110px)" }}>
          <Section title="1. Geltungsbereich">
            <p>Diese Allgemeinen Geschäftsbedingungen (AGB) gelten für alle Leistungen der Michael Kleinlercher e.U. (nachfolgend „Anbieter“) im Rahmen des Dienstes Butlery (tablely.at) gegenüber Unternehmern im Sinne des § 1 UGB (nachfolgend „Kunde“). Abweichende Bedingungen des Kunden werden nicht anerkannt, es sei denn, der Anbieter stimmt ihrer Geltung ausdrücklich schriftlich zu.</p>
          </Section>

          <Section title="2. Leistungsbeschreibung">
            <p>Butlery ist eine webbasierte SaaS-Lösung (Software as a Service) zur automatisierten Verwaltung von Tischreservierungen für Gastronomiebetriebe. Der Funktionsumfang umfasst insbesondere:</p>
            <ul>
              <li>Automatische Entgegennahme von Reservierungen per WhatsApp mittels KI</li>
              <li>KI-gestützter Telefonassistent zur Reservierungsaufnahme</li>
              <li>Online-Buchungsformular für Endkunden</li>
              <li>Echtzeit-Dashboard zur Verwaltung aller Reservierungen</li>
              <li>Automatische Erinnerungen an Gäste per WhatsApp oder E-Mail</li>
            </ul>
            <p>Der genaue Leistungsumfang ergibt sich aus dem jeweils gewählten Tarif. Der Anbieter behält sich das Recht vor, den Funktionsumfang des Dienstes weiterzuentwickeln und anzupassen.</p>
          </Section>

          <Section title="3. Vertragsschluss und Warteliste">
            <p>Die Eintragung in die Warteliste auf tablely.at stellt kein verbindliches Angebot dar und begründet keinen Anspruch auf Zugang zum Dienst. Ein Vertragsverhältnis kommt erst durch ausdrückliche schriftliche Bestätigung des Anbieters zustande.</p>
          </Section>

          <Section title="4. Vergütung und Zahlungsbedingungen">
            <p>Die Preise für die Nutzung von Butlery richten sich nach dem jeweils gültigen Preisblatt. Alle Preise verstehen sich in Euro exklusive der gesetzlichen Umsatzsteuer (soweit anwendbar). Die Vergütung ist monatlich im Voraus fällig. Bei Zahlungsverzug ist der Anbieter berechtigt, den Zugang zum Dienst zu sperren.</p>
          </Section>

          <Section title="5. Laufzeit und Kündigung">
            <p>Der Vertrag wird auf unbestimmte Zeit geschlossen und kann von beiden Seiten mit einer Frist von 30 Tagen zum Ende des jeweiligen Abrechnungsmonats gekündigt werden. Das Recht zur außerordentlichen Kündigung aus wichtigem Grund bleibt unberührt.</p>
          </Section>

          <Section title="6. Verfügbarkeit und Wartung">
            <p>Der Anbieter strebt eine Verfügbarkeit des Dienstes von 99 % im Jahresmittel an. Ausgenommen sind Wartungsarbeiten, die nach Möglichkeit außerhalb der Hauptnutzungszeiten durchgeführt werden, sowie Ausfälle, die auf höhere Gewalt oder Umstände zurückzuführen sind, die außerhalb des Einflussbereichs des Anbieters liegen.</p>
          </Section>

          <Section title="7. Pflichten des Kunden">
            <p>Der Kunde ist verpflichtet, die für die Nutzung des Dienstes erforderlichen Zugangsdaten vertraulich zu behandeln und den Anbieter unverzüglich zu informieren, wenn Anhaltspunkte für einen Missbrauch bestehen. Der Kunde ist für die Einhaltung der datenschutzrechtlichen Vorschriften gegenüber seinen eigenen Kunden (Restaurantgästen) selbst verantwortlich.</p>
          </Section>

          <Section title="8. Haftungsbeschränkung">
            <p>Der Anbieter haftet nur für Schäden, die auf vorsätzlichem oder grob fahrlässigem Verhalten beruhen. Die Haftung für leichte Fahrlässigkeit, entgangenen Gewinn sowie mittelbare Schäden ist, soweit gesetzlich zulässig, ausgeschlossen. Die Gesamthaftung des Anbieters ist auf die vom Kunden in den letzten 12 Monaten geleisteten Zahlungen begrenzt.</p>
          </Section>

          <Section title="9. Datenschutz">
            <p>Der Anbieter verarbeitet personenbezogene Daten des Kunden und seiner Endkunden gemäß der gültigen <a href="/datenschutz">Datenschutzerklärung</a> sowie den anwendbaren datenschutzrechtlichen Bestimmungen, insbesondere der DSGVO.</p>
          </Section>

          <Section title="10. Änderungen der AGB">
            <p>Der Anbieter behält sich vor, diese AGB jederzeit zu ändern. Änderungen werden dem Kunden mindestens 30 Tage vor Inkrafttreten per E-Mail mitgeteilt. Widerspricht der Kunde nicht innerhalb von 14 Tagen nach Erhalt der Mitteilung, gelten die geänderten AGB als akzeptiert.</p>
          </Section>

          <Section title="11. Anwendbares Recht und Gerichtsstand">
            <p>Es gilt ausschließlich österreichisches Recht unter Ausschluss des UN-Kaufrechts (CISG). Gerichtsstand für alle Streitigkeiten aus oder im Zusammenhang mit diesem Vertrag ist, soweit gesetzlich zulässig, Innsbruck, Österreich.</p>
          </Section>

          <Section title="12. Salvatorische Klausel">
            <p>Sollten einzelne Bestimmungen dieser AGB unwirksam oder undurchführbar sein oder werden, so berührt dies die Wirksamkeit der übrigen Bestimmungen nicht. Die unwirksame Bestimmung ist durch eine wirksame zu ersetzen, die dem wirtschaftlichen Zweck der unwirksamen Bestimmung möglichst nahekommt.</p>
          </Section>
        </div>
      </div>
    </PageShell>
  );
}
