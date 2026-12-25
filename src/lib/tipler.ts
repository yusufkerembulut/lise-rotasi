/** okul_ozet görünümünden okunan alanlar; OkulOzet ile aynı sırada. */
export const OKUL_ALANLARI =
  "id, kurum_kodu, ad, tur, pansiyon, yabanci_dil, lat, lng, ornek, il_plaka, il, bolge, ilce_id, ilce, yil, taban_puan, taban_yuzdelik, kontenjan, yildiz, yorum_sayisi, alan, program, ogrenim_suresi, meb_site, konum_kaynagi";

/** okul_ozet görünümünün bir satırı. Şema değişince burası da güncellenir. */
export type OkulOzet = {
  id: number;
  kurum_kodu: string;
  ad: string;
  tur: string;
  pansiyon: boolean | null;
  yabanci_dil: string | null;
  lat: number | null;
  lng: number | null;
  ornek: boolean;
  il_plaka: number;
  il: string;
  bolge: string;
  ilce_id: number;
  ilce: string;
  yil: number | null;
  taban_puan: number | null;
  taban_yuzdelik: number | null;
  kontenjan: number | null;
  yildiz: number;
  yorum_sayisi: number;
  alan: string | null;
  program: string | null;
  ogrenim_suresi: number | null;
  /** Okulun MEB sitesi (xxx.meb.k12.tr'nin xxx kısmı); olanak bilgisi okul_siteleri tablosunda. */
  meb_site: string | null;
  /** ilce_merkezi: okulun yeri bilinmiyor, ilçe merkezi yaklaşık konum olarak kullanılıyor. */
  konum_kaynagi: KonumKaynagi;
};

export type KonumKaynagi = "google" | "elle" | "ilce_merkezi" | "meb_sitesi" | "osm" | null;

export type IlceMerkezi = { id: number; il: string; ilce: string; lat: number; lng: number };

export type LgsSonucu = { yil: number; taban_puan: number | null; taban_yuzdelik: number | null; kontenjan: number | null };

export type UniversiteYerlesmesi = {
  yil: number; universite: string; program: string; ogrenci_sayisi: number;
  basari_sirasi: number | null; kaynak_url: string | null;
};

export type Yorum = {
  id: number; yildiz: number; metin: string; iliski: string | null;
  created_at: string; updated_at: string; profiller: { gorunen_ad: string } | null;
};

export type OkulDetay = OkulOzet & {
  cinsiyet: string | null; adres: string | null;
  telefon: string | null; web: string | null; instagram: string | null;
  ozellikler: string[]; google_place_id: string | null;
  sonuclar: LgsSonucu[]; universite: UniversiteYerlesmesi[]; yorumlar: Yorum[];
  site: OkulSitesi | null;
  /** Yorumların yazıldığı satır: okulun en küçük id'li programı. */
  yorumOkulId: number;
};

/** Bir bulgunun sitede nerede geçtiği; elle kontrol edilebilsin diye saklanır. */
export type Kanit = { sayfa: string; kanit: string; projeler?: Proje[] };

/** Okulun sitesindeki, son üç öğretim yılına ait bir proje haberi (scripts/okul_projeleri.py). */
export type Proje = {
  ad: string;
  tarih: string; // YYYY-AA-GG
  url: string;
  /** "Türkiye birinciliği", "Avrupa Kalite Etiketi" gibi. */
  derece?: string;
  /** TÜBİTAK/TEKNOFEST haberinde geçen proje alanları. */
  alan?: string[];
  /** Erasmus+ haberinde geçen kişi sayıları. */
  kisi?: { "öğrenci"?: number; "öğretmen"?: number };
};

/** okul_siteleri tablosunun bir satırı: okulun kendi MEB sitesinden okunanlar. */
export type OkulSitesi = {
  host: string;
  programlar: Record<string, Kanit>;
  sporlar: Record<string, Kanit>;
  fiziki: Record<string, number>;
  durum: Record<string, number>;
  bilgiler: Record<string, string>;
  belgeler: Record<string, string>;
  son_hareket: string | null;
  okundu: string;
};
