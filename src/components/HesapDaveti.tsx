"use client";
/** İlk girişte, giriş ekranı kapanınca hesapsız ziyaretçiye bir kez: "Hesap aç, bilgilerini kaybetme". */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GIRIS_ANAHTARI } from "@/lib/giris";
import { useOturum } from "@/lib/hesap";

const ANAHTAR = "lgs_davet_goruldu";
const goruldu = (k: string) => {
  try {
    return !!sessionStorage.getItem(k);
  } catch {
    return true;
  }
};

export default function HesapDaveti() {
  const [oturum] = useOturum();
  const [acik, setAcik] = useState(false);
  const kutu = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (oturum.durum !== "yok" || goruldu(ANAHTAR)) return;
    // Giriş ekranı hâlâ açıksa kapanmasını bekle.
    const t = setInterval(() => {
      if (!goruldu(GIRIS_ANAHTARI)) return;
      clearInterval(t);
      setAcik(true);
    }, 400);
    return () => clearInterval(t);
  }, [oturum.durum]);

  useEffect(() => {
    if (acik && !kutu.current?.open) kutu.current?.showModal();
  }, [acik]);

  function kapat() {
    try {
      sessionStorage.setItem(ANAHTAR, "1");
    } catch {}
    setAcik(false);
  }

  if (!acik) return null;
  return (
    <dialog ref={kutu} className="davet" aria-labelledby="davet-b" onClose={kapat}>
      <h2 id="davet-b">Hesap aç, bilgilerini kaybetme</h2>
      <p>Hesabın yoksa puanın ve listen sayfayı yenileyince silinir. Hesabınla hep seninle kalır, yorum da yazabilirsin.</p>
      <div className="lb">
        <Link className="btn" href="/giris?sonra=%2F" onClick={kapat}>Hesap aç / giriş yap</Link>
        <button type="button" className="btn gh" onClick={() => kutu.current?.close()}>Hesapsız devam et</button>
      </div>
    </dialog>
  );
}
