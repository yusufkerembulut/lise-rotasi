"use server";
/** Yorum yazılınca/silinince okul sayfası ve listeler önbellekten hemen yenilenir. */
import { revalidatePath } from "next/cache";
import { sunucuIstemcisi } from "@/lib/supabase/sunucu";

export async function yorumDegisti(kurumKodu: string): Promise<void> {
  // Yalnızca giriş yapmış kullanıcılar tetikleyebilir (herkes sayfaları sürekli yeniletmesin).
  const db = await sunucuIstemcisi();
  const { data } = (await db?.auth.getUser()) ?? { data: { user: null } };
  if (!data.user || !/^[A-Za-z0-9-]{1,40}$/.test(kurumKodu)) return;
  // Aynı okulun diğer programlarının sayfaları da aynı yorumları gösterir: hepsi yenilenir.
  revalidatePath("/okul/[kod]", "page");
  revalidatePath("/");
  revalidatePath("/karsilastir");
}
