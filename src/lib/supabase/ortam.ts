/** Supabase bağlantı bilgileri. Eksikse null döner; sayfa kurulum uyarısı gösterir. */
export function supabaseOrtam(): { url: string; anahtar: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anahtar =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && anahtar ? { url, anahtar } : null;
}
