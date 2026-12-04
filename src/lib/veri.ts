import "server-only";
import { genelIstemci } from "./supabase/genel";
import type { IlceMerkezi, OkulOzet } from "./tipler";

export type VeriSonucu<T> = { durum: "tamam"; veri: T } | { durum: "ayar-yok" } | { durum: "hata"; mesaj: string };

const OKUL_ALANLARI =
  "id, kurum_kodu, ad, tur, pansiyon, yabanci_dil, lat, lng, ornek, il_plaka, il, bolge, ilce_id, ilce, yil, taban_puan, taban_yuzdelik, kontenjan, yildiz, yorum_sayisi";

/** Tüm okulların özeti. Supabase tek istekte en fazla 1000 satır verir; sayfa sayfa çekilir. */
export async function tumOkullar(): Promise<VeriSonucu<OkulOzet[]>> {
  const db = genelIstemci();
  if (!db) return { durum: "ayar-yok" };
  const SAYFA = 1000;
  const hepsi: OkulOzet[] = [];
  for (let bas = 0; ; bas += SAYFA) {
    const { data, error } = await db
      .from("okul_ozet")
      .select(OKUL_ALANLARI)
      .order("id")
      .range(bas, bas + SAYFA - 1)
      .returns<OkulOzet[]>();
    if (error) return { durum: "hata", mesaj: error.message };
    hepsi.push(...data);
    if (data.length < SAYFA) break;
  }
  return { durum: "tamam", veri: hepsi };
}

/** Konumu bilinen ilçe merkezleri: konum izni verilmeyince uzaklık bunlara göre hesaplanır. */
export async function ilceMerkezleri(): Promise<IlceMerkezi[]> {
  const db = genelIstemci();
  if (!db) return [];
  const { data, error } = await db
    .from("ilceler")
    .select("id, ad, lat, lng, iller(ad)")
    .not("lat", "is", null)
    .not("lng", "is", null)
    .limit(5000);
  if (error || !data) return [];
  return data.map((r) => ({
    id: r.id as number,
    il: (r.iller as unknown as { ad: string }).ad,
    ilce: r.ad as string,
    lat: r.lat as number,
    lng: r.lng as number,
  }));
}
