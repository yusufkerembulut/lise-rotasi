import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseOrtam } from "./ortam";

/** Herkese açık veriyi okumak için oturumsuz istemci. Çerez kullanmaz, sayfa önbelleğe alınabilir. */
export function genelIstemci() {
  const ortam = supabaseOrtam();
  if (!ortam) return null;
  return createClient(ortam.url, ortam.anahtar, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
