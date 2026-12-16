/**
 * Keep the Supabase refresh-token cookie across browser restarts.
 * Supabase rotates refresh tokens automatically; the browser stores the
 * current token for one year unless the user signs out or security revokes it.
 */
export const AUTH_COOKIE_OPTIONS = {
  maxAge: 60 * 60 * 24 * 365,
  path: "/",
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
};
