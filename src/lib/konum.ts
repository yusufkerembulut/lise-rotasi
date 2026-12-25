"use client";
/**
 * Kullanıcının ev konumu. Yalnızca tarayıcıda durur (bkz. depo.ts), sunucuya gönderilmez.
 * Önce tarayıcının gerçek konum izni denenir; izin yoksa il/ilçe merkezi seçilir.
 */
import { DEPO, depoYaz, useDepo } from "./depo";
import { kusUcusu, type Konum } from "./tercih";

export const konumKaydet = (k: Konum | null) => depoYaz(DEPO.konum, k);

export type Yer = { lat: number; lng: number; il: string; ilce: string };

/**
 * Konumun hangi ilçede olduğunu tahmin eder: en yakın 5 noktanın (okul ya da ilçe merkezi)
 * uzaklıkla ağırlıklı oyu. İlçe sınırında yanılabilir; kullanıcı elle değiştirebilir.
 */
export function ilceTahmin(k: { lat: number; lng: number }, yerler: Yer[]): { il: string; ilce: string } | null {
  const yakin = yerler.map((y) => ({ y, d: kusUcusu(k, y) })).sort((a, b) => a.d - b.d).slice(0, 5);
  if (!yakin.length || yakin[0].d > 60) return null; // Türkiye dışında ya da çok uzak
  const oy = new Map<string, { y: Yer; p: number }>();
  for (const { y, d } of yakin) {
    const a = `${y.il}|${y.ilce}`;
    const e = oy.get(a) ?? { y, p: 0 };
    e.p += 1 / (d + 0.3);
    oy.set(a, e);
  }
  const { y } = [...oy.values()].sort((a, b) => b.p - a.p)[0];
  return { il: y.il, ilce: y.ilce };
}

export type KonumSonucu = { tamam: true; konum: Konum } | { tamam: false; mesaj: string };

/** Tarayıcıdan gerçek konumu ister. HTTPS (ya da localhost) gerekir. */
export function tarayiciKonumuIste(): Promise<KonumSonucu> {
  return new Promise((coz) => {
    if (!("geolocation" in navigator)) {
      coz({ tamam: false, mesaj: "Tarayıcın konum özelliğini desteklemiyor." });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const konum = { lat: p.coords.latitude, lng: p.coords.longitude, ad: "Konumun" };
        konumKaydet(konum);
        coz({ tamam: true, konum });
      },
      (h) =>
        coz({
          tamam: false,
          mesaj:
            h.code === h.PERMISSION_DENIED
              ? "Konum izni kapalı. Adres çubuğunun solundaki simgeye (kilit ya da ayar) tıkla, Konum'u \"İzin ver\" yap ve sayfayı yenile."
              : h.code === h.TIMEOUT
                ? "Bilgisayarın konumunu bulamadı. Windows'ta Ayarlar → Gizlilik ve güvenlik → Konum → Açık olmalı; bilgisayar kabloyla bağlıysa (Wi-Fi yoksa) konum çoğu zaman bulunamaz."
                : "Bilgisayarının konum hizmeti kapalı olabilir. Windows: Ayarlar → Gizlilik ve güvenlik → Konum → Açık. Mac: Sistem Ayarları → Gizlilik ve Güvenlik → Konum Servisleri → tarayıcını aç.",
        }),
      { timeout: 20000, maximumAge: 10 * 60 * 1000 },
    );
  });
}

export const useKonum = () => useDepo<Konum | null>(DEPO.konum, null);
