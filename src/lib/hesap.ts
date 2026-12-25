"use client";
/** Tarayıcıdaki oturum: giriş yapılmış mı, görünen ad ne? E-posta hiçbir yerde gösterilmez. */
import type { User } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { hesabaBagla, hesaptanAyril } from "./depo";
import { tarayiciIstemcisi } from "./supabase/tarayici";

export { guvenliYol } from "./hesap-yol";

export type Oturum =
  | { durum: "yukleniyor" }
  | { durum: "yok" }
  | { durum: "var"; kullanici: User; ad: string | null };

const OLAY = "lgs-oturum";

async function oturumOku(): Promise<Oturum> {
  const db = tarayiciIstemcisi();
  const { data } = await db.auth.getSession();
  const kullanici = data.session?.user;
  if (!kullanici) {
    hesaptanAyril(false);
    return { durum: "yok" };
  }
  void hesabaBagla(db, kullanici.id).catch(() => {});
  const p = await db.from("profiller").select("gorunen_ad").eq("id", kullanici.id).maybeSingle();
  return { durum: "var", kullanici, ad: p.data?.gorunen_ad ?? null };
}

/** Oturumu okur ve değişince (giriş, çıkış, ad değişimi) günceller. */
export function useOturum(): [Oturum, () => Promise<void>] {
  const [o, setO] = useState<Oturum>({ durum: "yukleniyor" });
  // Görünen ad değişince sayfadaki bütün useOturum'lar (ör. sağ üstteki düğme) güncellensin.
  const yenile = async () => {
    window.dispatchEvent(new Event(OLAY));
  };
  useEffect(() => {
    let canli = true;
    oturumOku().then((x) => canli && setO(x)).catch(() => canli && setO({ durum: "yok" }));
    const oku = () => oturumOku().then((x) => canli && setO(x)).catch(() => {});
    window.addEventListener(OLAY, oku);
    const { data } = tarayiciIstemcisi().auth.onAuthStateChange((olay) => {
      if (olay === "SIGNED_IN" || olay === "SIGNED_OUT" || olay === "USER_UPDATED")
        oturumOku().then((x) => canli && setO(x)).catch(() => {});
    });
    return () => {
      canli = false;
      window.removeEventListener(OLAY, oku);
      data.subscription.unsubscribe();
    };
  }, []);
  return [o, yenile];
}

