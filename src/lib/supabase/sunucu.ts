import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseOrtam } from "./ortam";

/** Sunucu bileşenleri ve sunucu eylemleri için Supabase istemcisi (kullanıcının oturumuyla). */
export async function sunucuIstemcisi() {
  const ortam = supabaseOrtam();
  if (!ortam) return null;
  const cerezler = await cookies();
  return createServerClient(ortam.url, ortam.anahtar, {
    cookies: {
      getAll: () => cerezler.getAll(),
      setAll: (liste) => {
        try {
          liste.forEach(({ name, value, options }) => cerezler.set(name, value, options));
        } catch {
          // Sunucu bileşeninden çağrıldıysa çerez yazılamaz; oturum yenilemesi proxy'de yapılacak.
        }
      },
    },
  });
}
