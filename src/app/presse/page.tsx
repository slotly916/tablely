import PageShell, { CONTACT } from "@/components/PageShell";

const pressItems = [
  {
    outlet: "ORF Tirol",
    type: "Fernsehen",
    date: "7. Juni 2026",
    title: "Butlery in Tirol heute",
    excerpt: "Im Regionalmagazin Tirol heute berichtet der ORF über Butlery, die KI-Reservierungsplattform aus dem Defereggental, und ihren jungen Gründer Michael Kleinlercher.",
    url: "https://on.orf.at/video/14326374/tirol-heute-vom-07062026",
    cta: "Beitrag in der ORF-TVthek ansehen",
    video: true,
  },
  {
    outlet: "Tiroler Tageszeitung",
    type: "Print und Online",
    date: "4. Juni 2026",
    title: "Noch Lehrling und schon sein eigener Chef: 19-Jähriger startet mit App-Firma durch",
    excerpt: "An seinem 18. Geburtstag gründete Michael Kleinlercher sein eigenes Unternehmen. Heute bietet er eine selbst entwickelte App an, die ein großes Problem der Gastronomie lösen soll. Einige Testabos sind schon verkauft.",
    url: "https://www.tt.com/artikel/30935315/noch-lehrling-und-schon-sein-eigener-chef-19-jaehriger-startet-mit-app-firma-durch",
    cta: "Artikel auf tt.com lesen",
    video: false,
  },
  {
    outlet: "top.tirol",
    type: "Online",
    date: "Juni 2026",
    title: "Reservierungen besser im Blick",
    excerpt: "top.tirol berichtet über Butlery und wie die Reservierungsplattform Restaurants dabei hilft, Anrufe, WhatsApp-Anfragen und Online-Buchungen an einem Ort zu bündeln.",
    url: "https://top.tirol/news/reservierungen-besser-im-blick",
    cta: "Artikel auf top.tirol lesen",
    video: false,
  },
];

const arrow = (
  <svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden="true">
    <path d="M3.5 7.5h8M8 4l3.5 3.5L8 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

export default function PressePage() {
  return (
    <PageShell current="/presse">
      <div className="s-wrap narrow">
        <header className="s-hero">
          <span className="s-pill"><i/>Presse</span>
          <h1 className="s-h1" style={{ marginTop: 18 }}>Butlery in den Medien.</h1>
          <p className="s-lead">Was über Butlery und den Gründer Michael Kleinlercher berichtet wird, von der Tiroler Tageszeitung bis zum ORF.</p>
        </header>

        <div className="s-press">
          {pressItems.map(item => (
            <article key={item.url} className="s-press-item">
              <div>
                <div className="s-press-outlet">{item.outlet}</div>
                <div className="s-press-meta">{item.type} · {item.date}</div>
              </div>
              <div>
                <h2>{item.title}</h2>
                <p className="s-body">{item.excerpt}</p>
                <a href={item.url} target="_blank" rel="noopener noreferrer" className="s-arrow">
                  {item.video && <svg width="10" height="12" viewBox="0 0 10 12" fill="none" aria-hidden="true"><path d="M1 1l8 5-8 5z" fill="var(--orange)"/></svg>}
                  {item.cta}
                  {arrow}
                </a>
              </div>
            </article>
          ))}
        </div>

        <section className="s-sec tight" style={{ paddingBottom: "clamp(64px, 8vw, 110px)" }}>
          <div className="s-box" style={{ padding: "clamp(28px, 4vw, 44px)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 24, flexWrap: "wrap" }}>
            <div style={{ maxWidth: 520 }}>
              <h2 className="s-h3">Über Butlery berichten?</h2>
              <p className="s-body" style={{ marginTop: 8 }}>Pressematerial, Bilder und Interviews stelle ich gern zur Verfügung. Eine Mail reicht, ich antworte meist am selben Tag.</p>
            </div>
            <a href={`mailto:${CONTACT.email}?subject=Presseanfrage Butlery`} className="s-btn s-btn-primary">{CONTACT.email}</a>
          </div>
        </section>
      </div>
    </PageShell>
  );
}
