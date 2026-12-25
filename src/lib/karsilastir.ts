/**
 * Karşılaştırma ekranının hesapları. Yan etkisi yoktur; tarayıcıda çalışır.
 *
 * Öğrenci önem sırasına göre ölçüt seçer. Her ölçütte okullar kendi aralarında
 * 0–1 arasına yerleştirilir (listedeki en iyi 1, en kötü 0). İlk seçilen ölçüt
 * en ağır sayılır: 3 ölçüt seçilince ağırlıklar 3, 2, 1 olur.
 */
import { durum, kmYazi, sayi, tahminiYol, type Konum } from "./tercih";
import { PROGRAMLAR, ogretmenBasina } from "./olanak";
import type { LgsSonucu, OkulOzet, OkulSitesi, Yorum } from "./tipler";

/** site: okulun kendi MEB sitesinden okunanlar; sitesi bulunamayan okulda null. */
export type KarsiOkul = OkulOzet & { gecmis: LgsSonucu[]; site: OkulSitesi | null; yorumlar: Yorum[] };

/** Sitede geçen program/etkinlik sayısı (IB, Erasmus+, eTwinning, TÜBİTAK ...). */
export const programSayisi = (o: KarsiOkul) =>
  o.site ? PROGRAMLAR.filter((p) => o.site!.programlar[p.ad]).length : null;
export type Baglam = { yuzdelik: number | null; konum: Konum | null };

export type OlcutKodu = "puan" | "sans" | "yakin" | "yukselis" | "kontenjan" | "yildiz" | "olanak" | "ogretmen";

type Olcut = {
  kod: OlcutKodu;
  /** Seçim düğmesindeki ad. */
  ad: string;
  /** Okul bu ölçütte listenin en iyisiyse sonuçta görünen not. */
  enIyi: string;
  buyukIyi: boolean;
  deger: (o: KarsiOkul, b: Baglam) => number | null;
  /**
   * Varsa okulun listeden bağımsız 0–1 notu. Yerleşme şansında kullanılır: liste
   * hep zor okullardan oluşsa bile "riskli" bir okul tam not almamalı.
   */
  sabitNot?: (o: KarsiOkul, b: Baglam) => number | null;
  yaz: (o: KarsiOkul, b: Baglam) => string;
};

/** Puan değişimi: en eski yıldan en yeni yıla taban puan farkı. */
export function puanDegisimi(o: KarsiOkul): { fark: number; ilk: number; son: number } | null {
  const y = o.gecmis.filter((s) => s.taban_puan != null).sort((a, b) => a.yil - b.yil);
  if (y.length < 2) return null;
  return { fark: y.at(-1)!.taban_puan! - y[0].taban_puan!, ilk: y[0].yil, son: y.at(-1)!.yil };
}

export const OLCUTLER: Olcut[] = [
  {
    kod: "puan", ad: "Yüksek puanlı okul", enIyi: "En yüksek puan", buyukIyi: true,
    deger: (o) => o.taban_puan,
    yaz: (o) => (o.taban_puan != null ? sayi(o.taban_puan, 4) : "–"),
  },
  {
    kod: "sans", ad: "Yerleşme şansım", enIyi: "Yerleşme şansın en yüksek", buyukIyi: true,
    // Okulun taban yüzdeliği öğrencininkinden ne kadar genişse şans o kadar yüksek.
    deger: (o, b) =>
      b.yuzdelik == null || o.taban_yuzdelik == null || o.taban_yuzdelik <= 0
        ? null
        : (o.taban_yuzdelik - b.yuzdelik) / o.taban_yuzdelik,
    sabitNot: (o, b) => {
      const k = durum(o, b.yuzdelik).kod;
      return k < 0 ? null : [1, 0.7, 0.3, 0][k];
    },
    yaz: (o, b) => durum(o, b.yuzdelik).ad || "–",
  },
  {
    kod: "yakin", ad: "Evime yakınlık", enIyi: "Evine en yakın", buyukIyi: false,
    deger: (o, b) => tahminiYol(b.konum, o),
    yaz: (o, b) => {
      const km = tahminiYol(b.konum, o);
      return km == null ? "–" : kmYazi(km);
    },
  },
  {
    kod: "yukselis", ad: "Puanı yükselen okul", enIyi: "Puanı en çok yükselen", buyukIyi: true,
    deger: (o) => puanDegisimi(o)?.fark ?? null,
    yaz: (o) => {
      const d = puanDegisimi(o);
      if (!d) return "–";
      return `${d.fark > 0 ? "+" : d.fark < 0 ? "−" : ""}${sayi(Math.abs(d.fark))} (${d.ilk}→${d.son})`;
    },
  },
  {
    kod: "kontenjan", ad: "Kontenjanı büyük okul", enIyi: "En büyük kontenjan", buyukIyi: true,
    deger: (o) => o.kontenjan,
    yaz: (o) => (o.kontenjan != null ? String(o.kontenjan) : "–"),
  },
  {
    kod: "yildiz", ad: "Öğrenci yorumları", enIyi: "Yıldızı en yüksek", buyukIyi: true,
    deger: (o) => (o.yorum_sayisi ? o.yildiz : null),
    yaz: (o) => (o.yorum_sayisi ? `${sayi(o.yildiz, 1)}★ (${o.yorum_sayisi})` : "–"),
  },
  {
    kod: "olanak", ad: "Proje ve etkinlikler", enIyi: "En çok proje ve etkinlik", buyukIyi: true,
    deger: programSayisi,
    yaz: (o) => {
      const n = programSayisi(o);
      return n == null ? "?" : `${n} / ${PROGRAMLAR.length}`;
    },
  },
  {
    kod: "ogretmen", ad: "Öğretmen başına az öğrenci", enIyi: "Öğretmen başına en az öğrenci", buyukIyi: false,
    deger: (o) => ogretmenBasina(o.site),
    yaz: (o) => {
      const n = ogretmenBasina(o.site);
      return n == null ? "?" : sayi(n, 1);
    },
  },
];

export const olcutBul = (k: OlcutKodu) => OLCUTLER.find((o) => o.kod === k)!;

/** Ölçüt bu listede kullanılamıyorsa nedeni; kullanılabiliyorsa null. */
export function olcutEngeli(kod: OlcutKodu, okullar: KarsiOkul[], b: Baglam): string | null {
  switch (kod) {
    case "sans":
      return b.yuzdelik == null ? "Önce ana sayfada yüzdelik dilimini gir." : null;
    case "yakin":
      if (!okullar.some((o) => o.lat != null && o.lng != null)) return "Okul konumları henüz eklenmedi.";
      return b.konum ? null : "Aşağıdan evinin konumunu seç.";
    case "yildiz":
      return okullar.some((o) => o.yorum_sayisi > 0) ? null : "Bu okullara henüz yorum yapılmadı.";
    case "olanak":
    case "ogretmen":
      return okullar.some((o) => olcutBul(kod).deger(o, b) != null)
        ? null : "Bu okulların sitesinden bilgi alınamadı.";
    case "yukselis":
      return okullar.some((o) => puanDegisimi(o)) ? null : "Bu okulların geçmiş yıl verisi yok.";
    default:
      return okullar.some((o) => olcutBul(kod).deger(o, b) != null) ? null : "Bu okullarda bu bilgi yok.";
  }
}

/** Bir ölçütte her okulun 0–1 arası notu. Değeri olmayan okul 0 alır. */
export function olcutNotlari(kod: OlcutKodu, okullar: KarsiOkul[], b: Baglam): (number | null)[] {
  const o = olcutBul(kod);
  if (o.sabitNot) return okullar.map((x) => o.sabitNot!(x, b) ?? 0);
  const d = okullar.map((x) => o.deger(x, b));
  const var_ = d.filter((v): v is number => v != null);
  if (!var_.length) return d.map(() => null);
  const en = Math.min(...var_), ek = Math.max(...var_);
  return d.map((v) => {
    if (v == null) return 0;
    if (ek === en) return 1;
    return o.buyukIyi ? (v - en) / (ek - en) : (ek - v) / (ek - en);
  });
}

export type Sonuc = { okul: KarsiOkul; skor: number; enIyiler: string[] };

/** Seçilen ölçütlere göre okulları 0–100 uyum puanıyla sıralar. */
export function karsilastir(okullar: KarsiOkul[], secili: OlcutKodu[], b: Baglam): Sonuc[] {
  const gecerli = secili.filter((k) => !olcutEngeli(k, okullar, b));
  const n = gecerli.length;
  const toplamAgirlik = (n * (n + 1)) / 2;
  const notlar = gecerli.map((k) => olcutNotlari(k, okullar, b));
  const sonuclar = okullar.map((okul, i) => {
    let skor = 0;
    const enIyiler: string[] = [];
    gecerli.forEach((k, j) => {
      const not = notlar[j][i] ?? 0;
      skor += (n - j) * not;
      // "En iyi" demek için okullar arasında gerçekten fark olmalı.
      const hepsi = notlar[j].map((x) => x ?? 0);
      if (new Set(hepsi).size > 1 && not === Math.max(...hepsi)) enIyiler.push(olcutBul(k).enIyi);
    });
    return { okul, skor: n ? Math.round((100 * skor) / toplamAgirlik) : 0, enIyiler };
  });
  return sonuclar.sort((x, y) => y.skor - x.skor || x.okul.ad.localeCompare(y.okul.ad, "tr"));
}
