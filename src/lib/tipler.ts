/** okul_ozet görünümünden okunan alanlar; OkulOzet ile aynı sırada. */
export const OKUL_ALANLARI =
  "id, kurum_kodu, ad, tur, pansiyon, yabanci_dil, lat, lng, ornek, il_plaka, il, bolge, ilce_id, ilce, yil, taban_puan, taban_yuzdelik, kontenjan, yildiz, yorum_sayisi, alan, program, ogrenim_suresi";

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
};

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
};
