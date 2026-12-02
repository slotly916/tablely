import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import { pageMeta } from "@/lib/seo";
import { CookieSettingsLink } from "@/components/CookieConsent";

export const metadata: Metadata = pageMeta({
  path: "/datenschutz",
  title: "Datenschutzerklärung | Butlery",
  description: "Datenschutzerklärung von Butlery gemäß DSGVO und österreichischem Datenschutzgesetz.",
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

export default function Datenschutz() {
  return (
    <PageShell>
      <div className="s-wrap text">
        <header className="s-hero">
          <h1 className="s-h1">Datenschutzerklärung</h1>
          <p className="s-lead">Gemäß DSGVO, DSG und TKG 2021. Stand: März 2026</p>
        </header>

        <div className="s-prose" style={{ paddingBottom: "clamp(64px, 8vw, 110px)" }}>
          <Section title="1. Verantwortlicher">
            <p>Verantwortlicher im Sinne der DSGVO ist:</p>
            <div className="s-box">
              <p className="s-strong">Michael Kleinlercher e.U.</p>
              <p>Bruggen 94, 9962 St. Veit in Defereggen, Österreich</p>
              <p>E-Mail: info@mkd-agentur.at</p>
              <p>Tel.: +43 660 110 9224</p>
            </div>
          </Section>

          <Section title="2. Erhebung und Verarbeitung personenbezogener Daten">
            <p>Ich erhebe personenbezogene Daten nur, soweit dies zur Bereitstellung der Dienstleistungen erforderlich ist. Beim Eintragen in die Warteliste auf tablely.at werden folgende Daten erhoben:</p>
            <ul>
              <li>Vor- und Nachname</li>
              <li>Name des Restaurants</li>
              <li>E-Mail-Adresse</li>
            </ul>
            <p>Die Verarbeitung dieser Daten erfolgt auf Grundlage von Art. 6 Abs. 1 lit. b DSGVO (Vertragsanbahnung) sowie Art. 6 Abs. 1 lit. a DSGVO (Einwilligung durch Eintragung in die Warteliste).</p>
            <p>Über das Kontaktformular auf tablely.at werden Name, E-Mail-Adresse, optional Telefonnummer und Restaurantname sowie der Nachrichtentext übermittelt. Diese Angaben nutze ich ausschließlich zur Beantwortung der Anfrage (Art. 6 Abs. 1 lit. b und lit. f DSGVO).</p>
          </Section>

          <Section title="3. Zweck der Datenverarbeitung">
            <p>Die erhobenen Daten werden ausschließlich für folgende Zwecke verwendet:</p>
            <ul>
              <li>Verwaltung der Warteliste für den Frühzugang zu Butlery</li>
              <li>Kontaktaufnahme bei Verfügbarkeit des Produkts</li>
              <li>Versand einer Bestätigungsmail nach der Anmeldung</li>
              <li>Beantwortung von Anfragen über das Kontaktformular</li>
            </ul>
          </Section>

          <Section title="4. Speicherung und Löschung">
            <p>Die Daten werden in einer gesicherten Datenbank (Supabase, gehostet in der EU) gespeichert. Sie werden gelöscht, sobald der Zweck der Speicherung entfallen ist, spätestens jedoch 24 Monate nach der Eintragung, sofern keine anderweitige gesetzliche Aufbewahrungspflicht besteht.</p>
            <p>Die Löschung der Daten kann jederzeit beantragt werden unter: <a href="mailto:info@mkd-agentur.at">info@mkd-agentur.at</a></p>
          </Section>

          <Section title="5. Weitergabe von Daten an Dritte">
            <p>Die Daten werden nicht an Dritte verkauft oder zu Werbezwecken weitergegeben. Folgende Auftragsverarbeiter sind im Einsatz, mit denen Datenverarbeitungsverträge gemäß Art. 28 DSGVO bestehen:</p>
            <ul>
              <li>Supabase Inc., Datenbankhosting (EU-Server)</li>
              <li>Resend Inc., E-Mail-Versand</li>
              <li>Vercel Inc., Webhosting</li>
            </ul>
          </Section>

          <Section title="6. Cookies und Tracking">
            <p>Technisch notwendige Cookies werden immer gesetzt, sie sind für den Betrieb der Website erforderlich (etwa für die Anmeldung und um die Cookie-Entscheidung zu speichern). Für diese Cookies ist keine Einwilligung nötig, Rechtsgrundlage ist das berechtigte Interesse am Betrieb der Website (Art. 6 Abs. 1 lit. f DSGVO).</p>
            <p>Zusätzlich kommt Google Analytics zum Einsatz, um zu verstehen, welche Seiten aufgerufen werden und wie die Website genutzt wird. Anbieter ist Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland. Google Analytics setzt Cookies und verarbeitet dabei unter anderem die gekürzte IP-Adresse, aufgerufene Seiten, Verweildauer sowie Angaben zu Browser und Gerät. Eine Übermittlung in die USA an Google LLC kann dabei nicht ausgeschlossen werden.</p>
            <p>Google Analytics wird ausschließlich nach ausdrücklicher Einwilligung geladen (Art. 6 Abs. 1 lit. a DSGVO, § 165 Abs. 3 TKG 2021). Solange keine Zustimmung vorliegt, wird kein Skript von Google geladen und es werden keine Daten an Google übertragen. Wer ablehnt, kann die Website vollständig nutzen.</p>
            <p>Die Entscheidung kann jederzeit mit Wirkung für die Zukunft geändert werden. Wird die Einwilligung widerrufen, werden die von Google Analytics gesetzten Cookies gelöscht und es findet keine weitere Messung statt.</p>
            {/* Der Widerruf gehoert direkt hierher, nicht nur in den Footer. */}
            <CookieSettingsLink style={{ fontSize: "15px", color: "var(--orange)", fontWeight: 500, textDecoration: "underline", textUnderlineOffset: "3px", background: "none", border: 0, padding: 0, cursor: "pointer", fontFamily: "inherit" }} />
          </Section>

          <Section title="7. Ihre Rechte">
            <p>Gemäß DSGVO stehen Ihnen folgende Rechte zu:</p>
            <ul>
              <li>Recht auf Auskunft (Art. 15 DSGVO)</li>
              <li>Recht auf Berichtigung (Art. 16 DSGVO)</li>
              <li>Recht auf Löschung (Art. 17 DSGVO)</li>
              <li>Recht auf Einschränkung der Verarbeitung (Art. 18 DSGVO)</li>
              <li>Recht auf Datenübertragbarkeit (Art. 20 DSGVO)</li>
              <li>Widerspruchsrecht (Art. 21 DSGVO)</li>
              <li>Recht auf Widerruf der Einwilligung (Art. 7 Abs. 3 DSGVO)</li>
            </ul>
            <p>Zur Ausübung dieser Rechte genügt eine Nachricht an: <a href="mailto:info@mkd-agentur.at">info@mkd-agentur.at</a></p>
          </Section>

          <Section title="8. Beschwerderecht">
            <p>Sie haben das Recht, sich bei der österreichischen Datenschutzbehörde zu beschweren:</p>
            <div className="s-box">
              <p className="s-strong">Österreichische Datenschutzbehörde</p>
              <p>Barichgasse 40 bis 42, 1030 Wien</p>
              <p>Tel.: +43 1 52 152-0</p>
              <p><a href="https://www.dsb.gv.at" target="_blank" rel="noopener noreferrer">www.dsb.gv.at</a></p>
            </div>
          </Section>

          <Section title="9. Aktualität dieser Datenschutzerklärung">
            <p>Diese Datenschutzerklärung ist aktuell gültig und hat den Stand März 2026. Durch die Weiterentwicklung der Website oder aufgrund geänderter gesetzlicher Vorschriften kann es notwendig werden, diese Datenschutzerklärung zu ändern.</p>
          </Section>
        </div>
      </div>
    </PageShell>
  );
}
