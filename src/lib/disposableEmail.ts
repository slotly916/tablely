// Wegwerf-/Trash-Mail-Erkennung fuer die Registrierung.
//
// Zwei Stufen:
//   1. Bekannte Wegwerf-Domains (Liste unten). Dieselbe Liste steht als
//      Tabelle in migrations/registrierung-schutz.sql und wird dort vom
//      Supabase-Hook "Before User Created" geprueft — damit greift die Sperre
//      auch, wenn jemand Supabase direkt mit dem oeffentlichen Anon-Key
//      anspricht. Wer hier Domains ergaenzt, ergaenzt sie auch dort.
//   2. MX-Pruefung (nur serverseitig): Domains ohne Mailserver koennen den
//      Bestaetigungscode nie empfangen und sind fast immer ausgedacht.

export const DISPOSABLE_DOMAINS: readonly string[] = [
  "10minutemail.com", "10minutemail.net", "10minutemail.de", "10minemail.com", "20minutemail.com",
  "33mail.com", "anonbox.net", "anonymbox.com", "armyspy.com", "binkmail.com", "bobmail.info",
  "burnermail.io", "byom.de", "cuvox.de", "dayrep.com", "deadaddress.com", "discard.email",
  "discardmail.com", "discardmail.de", "dispostable.com", "dropmail.me", "einrot.com", "email-temp.com",
  "emailondeck.com", "emailfake.com", "emailtemporanea.com", "emltmp.com", "fakeinbox.com", "fakemail.net",
  "fakemailgenerator.com", "filzmail.com", "fleckens.hu", "getairmail.com",
  "getnada.com", "gishpuppy.com", "guerrillamail.biz", "guerrillamail.com", "guerrillamail.de",
  "guerrillamail.info", "guerrillamail.net", "guerrillamail.org", "guerrillamailblock.com", "gustr.com",
  "harakirimail.com", "hidemail.de", "incognitomail.org", "inboxbear.com", "inboxkitten.com",
  "jetable.org", "jourrapide.com", "kasmail.com", "kurzepost.de", "linshiyouxiang.net", "luxusmail.org",
  "mail-temp.com", "mail.tm", "mail7.io", "mailcatch.com", "maildrop.cc", "mailforspam.com", "mailinator.com",
  "mailinator.net", "mailinator2.com", "mailnesia.com", "mailnull.com", "mailpoof.com", "mailsac.com",
  "mailtemp.net", "mailtothis.com", "mintemail.com", "mohmal.com", "moakt.com", "mt2015.com",
  "mvrht.com", "my10minutemail.com", "mytemp.email", "mytrashmail.com", "nada.email", "nwytg.net",
  "objectmail.com", "one-time.email", "oneoffemail.com", "owlymail.com", "pokemail.net", "proxymail.eu",
  "rcpt.at", "rhyta.com", "sharklasers.com", "shitmail.me", "sogetthis.com", "spam4.me", "spambog.com",
  "spambog.de", "spambox.us", "spamgourmet.com", "spamex.com", "spaml.de", "spammotel.com", "spamfree24.org",
  "superrito.com", "teleworm.us", "temp-mail.io", "temp-mail.org", "temp-mail.ru", "tempail.com",
  "tempinbox.com", "tempm.com", "tempmail.com", "tempmail.de", "tempmail.net", "tempmail.plus",
  "tempmailo.com", "tempmail.dev", "tempmailaddress.com", "tempr.email", "temporary-mail.net",
  "temporarymail.com", "throwawaymail.com", "throwam.com", "tmail.ws", "tmailor.com", "tmpmail.net",
  "tmpmail.org", "trash-mail.com", "trash-mail.de", "trashmail.at", "trashmail.com", "trashmail.de",
  "trashmail.io", "trashmail.me", "trashmail.net", "trashmail.org", "trashmail.ws", "trashmailer.com",
  "trbvm.com", "wegwerfadresse.de", "wegwerfemail.de", "wegwerfmail.de", "wegwerfmail.info",
  "wegwerfmail.net", "wegwerfmail.org", "yopmail.com", "yopmail.fr", "yopmail.net", "cool.fr.nf",
  "jetable.fr.nf", "nospam.ze.tc", "nomail.xl.cx", "mega.zik.dj", "speed.1s.fr", "courriel.fr.nf",
  "moncourrier.fr.nf", "monemail.fr.nf", "monmail.fr.nf", "zetmail.com", "emailnax.com", "vomoto.com",
  "fexpost.com", "fextemp.com", "dcctb.com", "rfcdrive.com", "1secmail.com", "1secmail.net", "1secmail.org",
  "esiix.com", "wwjmp.com", "xojxe.com", "yoggm.com", "kzccv.com", "qiott.com", "wuuvo.com", "icznn.com",
  "ezztt.com", "vjuum.com", "laafd.com", "txcct.com", "smykwb.com", "cyclelove.cc", "inboxmail.life",
  "mailto.plus", "fexbox.org", "fexbox.ru", "merepost.com", "rover.info", "chitthi.in", "any.pink",
  "spymail.one", "minimail.gq", "freeml.net", "emlhub.com", "emlpro.com", "tempmailbox.net", "crazymail.guru",
  "hi2.in", "gufum.com", "zslsz.com", "bltiwd.com", "qacmjeq.com", "lnovic.com", "nqmo.com", "ruutukf.com",
  "cumbeeclan.com", "dmxs8.com", "fanzhenhao.com", "ptct.net", "tmpbox.net", "guerrillamail.ws",
  "letterguard.net",
];

const DISPOSABLE_SET = new Set(DISPOSABLE_DOMAINS);

// Bewusst streng, aber ohne Exotik: lokaler Teil, @, Domain mit mind. einem Punkt.
const EMAIL_RE = /^[^\s@"<>()[\],;:]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function emailDomain(email: string): string {
  return email.slice(email.lastIndexOf("@") + 1).toLowerCase();
}

export function isValidEmailFormat(email: string): boolean {
  return email.length <= 254 && EMAIL_RE.test(email);
}

/** true, wenn die Domain (oder eine Eltern-Domain, z.B. x.mailinator.com) gelistet ist. */
export function isDisposableDomain(domain: string): boolean {
  const parts = domain.toLowerCase().split(".");
  for (let i = 0; i < parts.length - 1; i++) {
    if (DISPOSABLE_SET.has(parts.slice(i).join("."))) return true;
  }
  return false;
}
