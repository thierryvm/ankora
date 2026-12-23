export async function verifyLegacySupabaseV1Password(
  email: string,
  password: string
): Promise<{ ok: boolean; displayName: string; emailVerified: boolean }> {
  const refused = { ok: false, displayName: "", emailVerified: false };
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnon) return refused;
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseAnon,
      },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) return refused;
    const json = (await res.json().catch(() => ({}))) as {
      user?: {
        email_confirmed_at?: string | null;
        user_metadata?: { full_name?: string; name?: string };
      };
    };
    const metaName =
      json.user?.user_metadata?.full_name ||
      json.user?.user_metadata?.name ||
      email.split("@")[0] ||
      "Utilisateur";
    return {
      ok: true,
      displayName: metaName,
      emailVerified: Boolean(json.user?.email_confirmed_at),
    };
  } catch {
    return refused;
  }
}
