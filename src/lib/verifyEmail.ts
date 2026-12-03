// sessionStorage-Schluessel fuer die Adresse, die auf /verify bestaetigt wird.
export const VERIFY_EMAIL_KEY = "butlery_verify_email";

export function rememberVerifyEmail(email: string) {
  try { sessionStorage.setItem(VERIFY_EMAIL_KEY, email.trim().toLowerCase()); } catch {}
}
