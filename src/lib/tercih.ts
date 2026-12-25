/** Liste ekranının hesapları. Tarayıcıda ve sunucuda çalışır; yan etkisi yoktur. */
import type { OkulOzet } from "./tipler";

export const EN_FAZLA_TERCIH = 10;

export type Durum = { kod: -1 | 0 | 1 | 2 | 3; ad: "" | "Güvenli" | "Uygun" | "Riskli" | "Zor" };

/** Öğrencinin yüzdelik dilimini okulun taban yüzdeliğiyle karşılaştırır (küçük = daha başarılı). */
export function durum(okul: Pick<OkulOzet, "taban_yuzdelik">, ogrenciYuzdelik: number | null): Durum {
  const t = okul.taban_yuzdelik;
  if (ogrenciYuzdelik == null || t == null) return { kod: -1, ad: "" };
  if (ogrenciYuzdelik <= t * 0.75) return { kod: 0, ad: "Güvenli" };
  if (ogrenciYuzdelik <= t) return { kod: 1, ad: "Uygun" };
  if (ogrenciYuzdelik <= t * 1.2) return { kod: 2, ad: "Riskli" };
  return { kod: 3, ad: "Zor" };
}

export type Konum = { lat: number; lng: number; ad: string };

/** Kuş uçuşu uzaklık (km). */
export function kusUcusu(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** Tahmini yol uzaklığı: kuş uçuşunun 1,3 katı (şehir içi yollar için kaba ama tutarlı bir tahmin). */
export function tahminiYol(konum: Konum | null, okul: Pick<OkulOzet, "lat" | "lng">): number | null {
  if (!konum || okul.lat == null || okul.lng == null) return null;
  return kusUcusu(konum, { lat: okul.lat, lng: okul.lng }) * 1.3;
}

export const sayi = (v: number, basamak = 2) =>
  v.toLocaleString("tr-TR", { minimumFractionDigits: basamak, maximumFractionDigits: basamak });

export const kmYazi = (km: number) =>
  km < 1 ? `${Math.round(km * 1000)} m` : `${sayi(km, km < 10 ? 1 : 0)} km`;

/**
 * Aynı okulun programlarını ayırt eden kısa açıklama:
 * "Fen ve Sosyal Bilimler Programı · Hazırlık sınıflı · Arapça"
 */
export function programYazi(o: Pick<OkulOzet, "tur" | "alan" | "program" | "ogrenim_suresi" | "yabanci_dil">): string {
  const p: string[] = [];
  if (o.alan) p.push(o.alan);
  if (o.program && o.program !== o.tur && !o.program.startsWith("Hazırlık Sınıfı")) p.push(o.program);
  if (o.ogrenim_suresi === 5) p.push("Hazırlık sınıflı");
  if (o.yabanci_dil) p.push(o.yabanci_dil);
  return p.join(" · ");
}

export const yildizlar = (v: number) => {
  const d = Math.round(v);
  return "★".repeat(d) + "☆".repeat(5 - d);
};

export const turkceSirala = (a: string[]) =>
  [...new Set(a)].sort((x, y) => x.localeCompare(y, "tr"));

export const kucukHarf = (s: string) => s.toLocaleLowerCase("tr");

export type SiralamaTuru = "puan" | "yuzdelik" | "yildiz" | "kontenjan" | "mesafe" | "okul" | "tur" | "uygun";

export const SIRALAMALAR: { deger: SiralamaTuru; ad: string }[] = [
  { deger: "puan", ad: "LGS puanı" },
  { deger: "yildiz", ad: "Yıldız sayısı" },
  { deger: "kontenjan", ad: "Kontenjan" },
  { deger: "mesafe", ad: "Evime yakınlık" },
  { deger: "okul", ad: "Okul adı" },
  { deger: "uygun", ad: "Bana en uygun" },
];

/** Yetenek sınavıyla (OBP'nin de katıldığı puanla) öğrenci alan program mı? Merkezî sınav puanı aranmaz. */
export const yetenekSinavli = (o: Pick<OkulOzet, "program">) => !!o.program?.startsWith("Yetenek sınavı");

/** Okulun öğrenci alırken baktıkları. Yetenek sınavlı okullar OBP'yi (ortaokul başarı puanı) de hesaba katar. */
export const ALIMLAR = { lgs: "LGS puanı", yetenek: "Yetenek sınavı", obp: "OBP" } as const;
export type Alim = keyof typeof ALIMLAR;
export const alimYollari = (o: Pick<OkulOzet, "program">): Alim[] => (yetenekSinavli(o) ? ["yetenek", "obp"] : ["lgs"]);

/** Filtredeki okul türü. Gastronomi liseleri resmî olarak meslek lisesidir; ayrı bulunabilsin diye ayrılır. */
export const okulTuru = (o: Pick<OkulOzet, "ad" | "tur">) => (/gastronomi/i.test(o.ad) ? "Gastronomi Lisesi" : o.tur);

/** Alanın filtrede görünen adı: "Bilişim Teknolojileri Alanı (Sınavlı)" -> "Bilişim Teknolojileri" */
export function alanAdi(o: Pick<OkulOzet, "alan">): string | null {
  if (!o.alan) return null;
  const a = o.alan
    .replace(/\s*\((Sınavlı|Fen Lis\.|Hazırlık[^)]*)\)/gi, "")
    .replace(/\s+Alanı$/i, "")
    .trim();
  if (/^hafızlık/i.test(a)) return "Hafızlık Projesi";
  if (/^türk müziği/i.test(a)) return "Türk Müziği";
  if (/^musik[iî]/i.test(a)) return "Musiki Programı";
  if (/^aihl /i.test(a)) return a.slice(5);
  return a;
}

/** Bir sıralama türünün doğal yönü: true = büyükten küçüğe. */
export const varsayilanAzalan = (s: SiralamaTuru) =>
  !(s === "okul" || s === "tur" || s === "yuzdelik" || s === "mesafe");

/**
 * Sıralar. Değeri olmayan okullar (sonucu yok, konumu yok) her zaman en sona gider.
 * "azalan": sayısal türlerde büyükten küçüğe, metinde Z→A.
 */
export function sirala(
  okullar: OkulOzet[],
  tur: SiralamaTuru,
  azalan: boolean,
  ogrenciYuzdelik: number | null,
  konum: Konum | null,
): OkulOzet[] {
  const yon = azalan ? -1 : 1;
  const deger = (o: OkulOzet): number | string | null => {
    switch (tur) {
      case "puan": return o.taban_puan;
      case "yuzdelik": return o.taban_yuzdelik;
      case "yildiz": return o.yorum_sayisi ? o.yildiz : null;
      case "kontenjan": return o.kontenjan;
      case "mesafe": return tahminiYol(konum, o);
      case "okul": return o.ad;
      case "tur": return o.tur;
      case "uygun": {
        // Girebileceği en zor okul en üstte, giremeyecekleri yakınlık sırasıyla altta.
        const t = o.taban_yuzdelik;
        if (t == null) return null;
        if (ogrenciYuzdelik == null) return t;
        return t >= ogrenciYuzdelik ? t - ogrenciYuzdelik : 1000 + ogrenciYuzdelik - t;
      }
    }
  };
  return [...okullar].sort((a, b) => {
    const x = deger(a), y = deger(b);
    if (x == null && y == null) return a.ad.localeCompare(b.ad, "tr");
    if (x == null) return 1;
    if (y == null) return -1;
    if (tur === "uygun") return (x as number) - (y as number);
    if (typeof x === "string") return yon * x.localeCompare(y as string, "tr");
    return yon * ((x as number) - (y as number));
  });
}
