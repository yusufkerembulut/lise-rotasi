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
};

export type IlceMerkezi = { id: number; il: string; ilce: string; lat: number; lng: number };
