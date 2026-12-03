import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const ADMIN_EMAIL = "michael@butlery.at";

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Ohne Env-Vars kann keine Session geprueft werden. Statt der kryptischen
  // Supabase-Meldung ("URL and Key are required") hier klar sagen, was fehlt.
  if (!supabaseUrl || !supabaseAnonKey) {
    const fehlend = [
      !supabaseUrl && "NEXT_PUBLIC_SUPABASE_URL",
      !supabaseAnonKey && "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    ].filter(Boolean);
    throw new Error(
      `Env-Variablen fehlen: ${fehlend.join(", ")}. ` +
        "Lokal in .env.local eintragen (Supabase Dashboard > Project Settings > API), " +
        "Datei speichern und den Dev-Server neu starten."
    );
  }

  const supabase = createServerClient(
    supabaseUrl,
    supabaseAnonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const path = request.nextUrl.pathname;

  // Session pruefen — mit Zeitlimit. Ist Supabase nicht erreichbar (Projekt
  // pausiert, Ausfall), haengt getUser() in Token-Refresh-Retries, bis Vercel
  // die Middleware abbricht: Ergebnis war ein 504 von Cloudflare beim Login.
  // Jetzt: nach 4 s abbrechen und eine klare Meldung zeigen.
  let user: { email?: string } | null = null;
  let authDown = false;
  try {
    const result = await Promise.race([
      supabase.auth.getUser(),
      new Promise<"timeout">(resolve => setTimeout(() => resolve("timeout"), 4000)),
    ]);
    if (result === "timeout") {
      authDown = true;
    } else {
      user = result.data.user;
      // Netzwerkfehler (kein HTTP-Status) = Supabase nicht erreichbar, nicht "ausgeloggt".
      if (result.error && (result.error.name === "AuthRetryableFetchError" || !result.error.status)) authDown = true;
    }
  } catch (e) {
    console.error("Session-Pruefung fehlgeschlagen:", e);
    authDown = true;
  }

  if (authDown) {
    console.error("Supabase Auth nicht erreichbar (Middleware)", path);
    if (path.startsWith("/login")) return supabaseResponse;
    const target = new URL("/login", request.url);
    target.searchParams.set("error", "Die Anmeldung ist gerade nicht erreichbar. Bitte versuche es in ein paar Minuten nochmal.");
    return NextResponse.redirect(target);
  }

  const isAuthRoute =
    path.startsWith("/login") ||
    path.startsWith("/register") ||
    path.startsWith("/forgot-password") ||
    path.startsWith("/verify");

  const isDashboardRoute =
    path.startsWith("/dashboard") ||
    path.startsWith("/onboarding");

  const isAdminRoute = path.startsWith("/admin");

  // Admin Route — nur michael@butlery.at
  if (isAdminRoute) {
    if (!user) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (user.email !== ADMIN_EMAIL) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
  }

  if (!user && isDashboardRoute) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (user && isAuthRoute) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/onboarding/:path*",
    "/admin/:path*",
    "/login",
    "/register",
    "/forgot-password",
    "/verify",
  ],
};