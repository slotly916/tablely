import { Inter } from "next/font/google";

/* UI-Schrift fuer Dashboard und alle App-Seiten (Login, Onboarding,
   Buchungsseite, Upgrade, Feedback, Admin). Inter mit optischer Groesse,
   selbst gehostet ueber next/font. Die Variable --font-inter wird nur auf
   den Wrappern dieser Seiten gesetzt; Landing und Unterseiten bleiben beim
   System-Stack und Playfair. */
export const inter = Inter({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-inter",
  display: "swap",
});
