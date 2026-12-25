"use client";
/**
 * Kullanıcının girdikleri: puan, yüzdelik, listesi, karşılaştırma ölçütleri, konumu.
 *
 * Hesabı olmayan: yalnızca bu sekmenin belleğinde durur; sayfadan sayfaya geçince kalır,
 *   sayfa yenilenince sıfırlanır.
 * Hesabı olan: bu cihazda (localStorage) ve hesabında (kullanici_kayitlari tablosu) saklanır;
 *   başka cihazda giriş yapınca da gelir. Konum hesaba GÖNDERİLMEZ, yalnızca cihazda kalır.
 */
import { useCallback, useSyncExternalStore } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

export const DEPO = {
  girdi: "lgs_girdi",          // { puan, yuzdelik }
  tercihler: "lgs_tercihler",  // kurum kodları, en fazla 10
  olcutler: "lgs_olcutler",    // karşılaştırma ölçütleri, önem sırasıyla
  konum: "lgs_konum",          // { lat, lng, ad }
} as const;
const HESAPTA = [DEPO.girdi, DEPO.tercihler, DEPO.olcutler] as const;
const EN_FAZLA = 10;

/** Bu cihazda giriş yapılmış mı? Sayfa açılırken oturum sorgusunu beklemeden bilmek için. */
const HESAP_IZI = "lgs_hesap";
const OLAY = "lgs-depo";

let bellek: Map<string, string> | null = null; // anahtar -> JSON
let hesapli = false;
let hesapYaz: (() => void) | null = null;
/** Hesaptaki kayıt gelmeden önce bir şey değiştirildi mi? Öyleyse yeni olan bu cihazdaki. */
let erkenDegisti = false;

function ac(): Map<string, string> {
  if (bellek) return bellek;
  bellek = new Map();
  try {
    hesapli = localStorage.getItem(HESAP_IZI) === "1";
    for (const k of Object.values(DEPO)) {
      const v = localStorage.getItem(k);
      if (v == null) continue;
      if (hesapli) bellek.set(k, v);
      else localStorage.removeItem(k); // hesapsız ziyaretçide yenileyince sıfırlanır
    }
  } catch {}
  return bellek;
}

/** Bu cihazda giriş yapılmış görünüyor mu? (Oturum sorgusunu beklemeden) */
export function hesapIziVar() {
  ac();
  return hesapli;
}

const haberVer = () => window.dispatchEvent(new Event(OLAY));

function koy(anahtar: string, json: string | null) {
  const b = ac();
  if (json == null) b.delete(anahtar);
  else b.set(anahtar, json);
  if (!hesapli) return;
  try {
    if (json == null) localStorage.removeItem(anahtar);
    else localStorage.setItem(anahtar, json);
  } catch {}
}

export function depoOku<T>(anahtar: string, varsayilan: T): T {
  try {
    const v = ac().get(anahtar);
    return v ? (JSON.parse(v) as T) : varsayilan;
  } catch {
    return varsayilan;
  }
}

export function depoYaz(anahtar: string, deger: unknown) {
  const json = deger == null ? null : JSON.stringify(deger);
  if ((ac().get(anahtar) ?? null) === json) return;
  koy(anahtar, json);
  haberVer();
  if ((HESAPTA as readonly string[]).includes(anahtar)) {
    if (hesapYaz) hesapYaz();
    else erkenDegisti = true;
  }
}

function abone(geri: () => void) {
  window.addEventListener(OLAY, geri);
  return () => window.removeEventListener(OLAY, geri);
}

/** Depodaki değeri okur; başka bir bileşen değiştirince kendiliğinden güncellenir. */
export function useDepo<T>(anahtar: string, varsayilan: T): [T, (v: T | ((eski: T) => T)) => void] {
  const ham = useSyncExternalStore(abone, () => ac().get(anahtar) ?? null, () => null);
  let deger = varsayilan;
  if (ham) {
    try {
      deger = JSON.parse(ham) as T;
    } catch {}
  }
  const yaz = useCallback(
    (v: T | ((eski: T) => T)) =>
      depoYaz(anahtar, typeof v === "function" ? (v as (eski: T) => T)(depoOku(anahtar, varsayilan)) : v),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [anahtar],
  );
  return [deger, yaz];
}

// ------------------------------------------------------------------ hesap

type Kayit = { girdi?: { puan?: string; yuzdelik?: string }; tercihler?: string[]; olcutler?: string[] };
let bagliKullanici: string | null = null;

const topla = (): Kayit => ({
  girdi: depoOku(DEPO.girdi, {}),
  tercihler: depoOku(DEPO.tercihler, []),
  olcutler: depoOku<string[] | undefined>(DEPO.olcutler, undefined),
});

/** Giriş yapılınca: hesaptaki kayıtla bu sekmedekini birleştirir ve sonraki değişiklikleri hesaba yazar. */
export async function hesabaBagla(db: SupabaseClient, kullaniciId: string) {
  if (bagliKullanici === kullaniciId) return;
  bagliKullanici = kullaniciId;
  ac();
  const yeniGiris = !hesapli;
  hesapli = true;
  try {
    localStorage.setItem(HESAP_IZI, "1");
  } catch {}
  const { data, error } = await db.from("kullanici_kayitlari").select("veri").eq("user_id", kullaniciId).maybeSingle();
  if (bagliKullanici !== kullaniciId) return; // bu arada çıkış yapıldı
  const uzak = (data?.veri ?? null) as Kayit | null;
  const yerel = topla();
  const yerelYeni = !yeniGiris && erkenDegisti;
  if (uzak && !yerelYeni) {
    // Yeni girişte ziyaretçiyken seçtikleri hesabındaki listenin sonuna eklenir.
    const liste = yeniGiris
      ? [...new Set([...(uzak.tercihler ?? []), ...(yerel.tercihler ?? [])])].slice(0, EN_FAZLA)
      : (uzak.tercihler ?? []);
    const g = yeniGiris && (yerel.girdi?.puan || yerel.girdi?.yuzdelik) ? yerel.girdi : uzak.girdi;
    koy(DEPO.tercihler, JSON.stringify(liste));
    koy(DEPO.girdi, JSON.stringify(g ?? {}));
    if (uzak.olcutler) koy(DEPO.olcutler, JSON.stringify(uzak.olcutler));
  }
  for (const [k, v] of ac()) koy(k, v); // bellektekini cihaza da yaz
  haberVer();
  if (error) return; // hesap kaydı okunamadı: cihazdaki kopyayla devam, uzaktakinin üstüne yazma

  let bekleyen: ReturnType<typeof setTimeout> | undefined;
  hesapYaz = () => {
    clearTimeout(bekleyen);
    bekleyen = setTimeout(() => {
      if (bagliKullanici !== kullaniciId) return;
      void db.from("kullanici_kayitlari").upsert({ user_id: kullaniciId, veri: topla() }).then(() => {});
    }, 600);
  };
  if (!uzak || yeniGiris || yerelYeni) hesapYaz();
}

/** Çıkış yapılınca ya da oturum bitince cihazda iz bırakma. */
export function hesaptanAyril(temizle: boolean) {
  const b = ac();
  bagliKullanici = null;
  hesapYaz = null;
  hesapli = false;
  erkenDegisti = false;
  try {
    localStorage.removeItem(HESAP_IZI);
    for (const k of Object.values(DEPO)) localStorage.removeItem(k);
  } catch {}
  if (temizle) {
    b.clear();
    haberVer();
  }
}
