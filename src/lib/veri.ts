import "server-only";
import { genelIstemci } from "./supabase/genel";
import { SITE_ALANLARI } from "./olanak";
import { OKUL_ALANLARI, type IlceMerkezi, type OkulDetay, type OkulOzet, type OkulSitesi, type Yorum } from "./tipler";

export type VeriSonucu<T> = { durum: "tamam"; veri: T } | { durum: "ayar-yok" } | { durum: "hata"; mesaj: string };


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

/** Bir okulun sayfası için her şey. Okul yoksa null. */
export async function okulDetay(kurumKodu: string): Promise<VeriSonucu<OkulDetay | null>> {
  const db = genelIstemci();
  if (!db) return { durum: "ayar-yok" };
  const ozet = await db.from("okul_ozet").select(OKUL_ALANLARI).eq("kurum_kodu", kurumKodu).maybeSingle<OkulOzet>();
  if (ozet.error) return { durum: "hata", mesaj: ozet.error.message };
  if (!ozet.data) return { durum: "tamam", veri: null };
  const id = ozet.data.id;
  // Aynı okulun bütün programları (aynı ad + ilçe) yorumları paylaşır; yorum en küçük id'ye yazılır.
  const kardes = await db.from("okullar").select("id").eq("ilce_id", ozet.data.ilce_id).eq("ad", ozet.data.ad);
  if (kardes.error) return { durum: "hata", mesaj: kardes.error.message };
  const kardesIdler = kardes.data.map((k) => k.id as number);
  const yorumOkulId = Math.min(id, ...kardesIdler);
  const site = ozet.data.meb_site
    ? db.from("okul_siteleri").select(SITE_ALANLARI).eq("host", ozet.data.meb_site).maybeSingle<OkulSitesi>()
    : Promise.resolve({ data: null, error: null });
  const [ek, sonuclar, uni, yorumlar, olanak] = await Promise.all([
    db.from("okullar")
      .select("cinsiyet, adres, telefon, web, instagram, ozellikler, google_place_id, konum_kaynagi")
      .eq("id", id).single<Pick<OkulDetay, "cinsiyet" | "adres" | "telefon" | "web" | "instagram" | "ozellikler" | "google_place_id" | "konum_kaynagi">>(),
    db.from("lgs_sonuclari").select("yil, taban_puan, taban_yuzdelik, kontenjan")
      .eq("okul_id", id).order("yil", { ascending: false }),
    db.from("universite_yerlestirmeleri")
      .select("yil, universite, program, ogrenci_sayisi, basari_sirasi, kaynak_url")
      .eq("okul_id", id).order("yil", { ascending: false })
      .order("basari_sirasi", { ascending: true, nullsFirst: false }),
    db.from("yorumlar")
      .select("id, yildiz, metin, iliski, created_at, updated_at, profiller(gorunen_ad)")
      .in("okul_id", kardesIdler.length ? kardesIdler : [id]).order("created_at", { ascending: false }).limit(200),
    site,
  ]);
  const hata = ek.error ?? sonuclar.error ?? uni.error ?? yorumlar.error ?? olanak.error;
  if (hata) return { durum: "hata", mesaj: hata.message };
  return {
    durum: "tamam",
    veri: {
      ...ozet.data,
      ...ek.data!,
      sonuclar: sonuclar.data ?? [],
      universite: uni.data ?? [],
      yorumlar: (yorumlar.data ?? []) as unknown as Yorum[],
      site: olanak.data ?? null,
      yorumOkulId,
    },
  };
}
