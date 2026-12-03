import type { NextConfig } from "next";

// Sicherheits-Header. Bewusst ohne volles script-src-CSP: GA, Stripe und
// Inline-JSON-LD wuerden sonst brechen. Was hier steht, bricht nichts.
const baseHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

// Gegen Clickjacking (Dashboard/Admin in fremdem iframe). /book/* bleibt
// einbettbar: die Demo-Seite zeigt sie im iframe, Restaurants koennen sie auf
// ihrer eigenen Website einbinden.
const noFraming = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: baseHeaders },
      { source: "/((?!book/).*)", headers: noFraming },
      { source: "/book/:path*", headers: [{ key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'self'" }] },
    ];
  },
};

export default nextConfig;
