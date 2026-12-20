"use client";
/**
 * Kullanıcının ev konumu. Yalnızca bu tarayıcıda (localStorage) saklanır, sunucuya gönderilmez.
 * Önce tarayıcının gerçek konum izni denenir; izin yoksa il/ilçe merkezi seçilir.
 */
import { useCallback, useSyncExternalStore } from "react";
import type { Konum } from "./tercih";

const ANAHTAR = "lgs_konum";
const OLAY = "lgs-konum-degisti";

function oku(): string | null {
  try {
    return localStorage.getItem(ANAHTAR);
  } catch {
    return null;
  }
}

function abone(geri: () => void) {
  window.addEventListener(OLAY, geri);
  window.addEventListener("storage", geri);
  return () => {
    window.removeEventListener(OLAY, geri);
    window.removeEventListener("storage", geri);
  };
}

export function konumKaydet(k: Konum | null) {
  try {
    if (k) localStorage.setItem(ANAHTAR, JSON.stringify(k));
    else localStorage.removeItem(ANAHTAR);
  } catch {}
  window.dispatchEvent(new Event(OLAY));
}

export type KonumSonucu = { tamam: true } | { tamam: false; mesaj: string };

/** Tarayıcıdan gerçek konumu ister. HTTPS (ya da localhost) gerekir. */
export function tarayiciKonumuIste(): Promise<KonumSonucu> {
  return new Promise((coz) => {
    if (!("geolocation" in navigator)) {
      coz({ tamam: false, mesaj: "Tarayıcın konum özelliğini desteklemiyor." });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        konumKaydet({ lat: p.coords.latitude, lng: p.coords.longitude, ad: "Konumun" });
        coz({ tamam: true });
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

export function useKonum(): [Konum | null, (k: Konum | null) => void] {
  const ham = useSyncExternalStore(abone, oku, () => null);
  let konum: Konum | null = null;
  if (ham) {
    try {
      konum = JSON.parse(ham) as Konum;
    } catch {}
  }
  return [konum, useCallback(konumKaydet, [])];
}
