import { AUTH_COOKIE_OPTIONS } from "@/lib/supabase/cookie-options";
import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error("La connexion à Supabase n'est pas encore configurée.");
  }

  return createBrowserClient(url, key, { cookieOptions: AUTH_COOKIE_OPTIONS });
}
