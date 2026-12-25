/** Okulların kendi MEB sitelerinden okunan olanak bilgisi: sabitler ve küçük yardımcılar. */
import type { OkulSitesi, Proje } from "./tipler";

export const SITE_ALANLARI = "host, programlar, sporlar, fiziki, durum, bilgiler, belgeler, son_hareket, okundu";

/** scripts/okul_siteleri.py'nin aradığı programlar; sayfada bu sırayla gösterilir. */
export const PROGRAMLAR: { ad: string; aciklama: string }[] = [
  { ad: "IB Diploma", aciklama: "Uluslararası Bakalorya diploma programı" },
  { ad: "AP", aciklama: "Advanced Placement (ABD üniversite dersleri)" },
  { ad: "Erasmus+", aciklama: "Avrupa'da öğrenci/öğretmen değişimi" },
  { ad: "eTwinning", aciklama: "Avrupalı okullarla ortak projeler" },
  { ad: "TÜBİTAK projeleri", aciklama: "Bilim fuarı ve proje yarışmaları" },
  { ad: "TEKNOFEST", aciklama: "Teknoloji yarışmaları" },
  { ad: "Robotik", aciklama: "Robotik ve kodlama" },
  { ad: "MUN (Model BM)", aciklama: "Model Birleşmiş Milletler kulübü" },
  { ad: "Bilim olimpiyatları", aciklama: "TÜBİTAK bilim olimpiyatları" },
  { ad: "Okul gazetesi/dergisi", aciklama: "Öğrencilerin çıkardığı yayın" },
];

/** Sosyal medya hesapları okul_siteleri.belgeler içinde bu adlarla durur (Instagram ayrıca okullar.instagram). */
export const SOSYAL_ADLARI = ["Instagram", "YouTube", "X", "Facebook"] as const;

export function sosyalHesaplar(site: Pick<OkulSitesi, "belgeler"> | null | undefined, instagram?: string | null): [string, string][] {
  return SOSYAL_ADLARI.map((ad): [string, string | null | undefined] => [
    ad, ad === "Instagram" ? (instagram ?? site?.belgeler[ad]) : site?.belgeler[ad],
  ]).filter((x): x is [string, string] => !!x[1]);
}

/** Sitede geçmeyen şeyler kısaca "Yok*" yazılır; yıldızın açıklaması sayfada bir kez verilir. */
export const YOK_ACIKLAMASI = "* Okulun sitesinde bu bilgi geçmiyor. Okulda yine de olabilir, okula sorabilirsin.";

const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

/** Sitenin en son ne zaman dosya yüklediği: "Ekim 2026" ve bir yıldan eskiyse eski=true. */
export function guncellik(s: Pick<OkulSitesi, "son_hareket" | "okundu">): { yazi: string; eski: boolean } | null {
  if (!s.son_hareket) return null;
  const [y, a] = s.son_hareket.split("-").map(Number);
  const okundu = new Date(s.okundu);
  const ayFarki = (okundu.getFullYear() - y) * 12 + (okundu.getMonth() + 1 - a);
  return { yazi: `${AYLAR[a - 1]} ${y}`, eski: ayFarki > 12 };
}

/** "2026-06-18" -> "Haziran 2026" */
export const ayYil = (t: string) => `${AYLAR[Number(t.slice(5, 7)) - 1]} ${t.slice(0, 4)}`;

/** "8 öğrenci, 2 öğretmen" */
export const kisiYazi = (k: Proje["kisi"]) =>
  [k?.["öğrenci"] && `${k["öğrenci"]} öğrenci`, k?.["öğretmen"] && `${k["öğretmen"]} öğretmen`].filter(Boolean).join(", ");

/** Öğrenci başına öğretmen yerine "öğretmen başına öğrenci" (küçük olan iyi). */
export function ogretmenBasina(s: Pick<OkulSitesi, "durum"> | null | undefined): number | null {
  const ogr = s?.durum?.["Öğrenci"], ogt = s?.durum?.["Öğretmen"];
  return ogr && ogt ? ogr / ogt : null;
}
