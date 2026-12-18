"use client";
/** Tarayıcıda (localStorage) saklanan küçük veriler. Sunucuya gönderilmez. */

export const DEPO = {
  girdi: "lgs_girdi",          // { puan, yuzdelik }
  tercihler: "lgs_tercihler",  // kurum kodları, en fazla 10
  olcutler: "lgs_olcutler",    // karşılaştırma ölçütleri, önem sırasıyla
} as const;

export function depoOku<T>(anahtar: string, varsayilan: T): T {
  try {
    const v = localStorage.getItem(anahtar);
    return v ? (JSON.parse(v) as T) : varsayilan;
  } catch {
    return varsayilan;
  }
}

export function depoYaz(anahtar: string, deger: unknown) {
  try {
    localStorage.setItem(anahtar, JSON.stringify(deger));
  } catch {}
}
