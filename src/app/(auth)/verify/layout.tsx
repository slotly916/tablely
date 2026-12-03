import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  path: "/verify",
  title: "E-Mail bestätigen | Butlery",
  description: "Bestätige deine E-Mail-Adresse mit dem Code aus der Mail.",
  index: false,
});

export default function VerifyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
