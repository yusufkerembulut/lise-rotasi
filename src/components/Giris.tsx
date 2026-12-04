"use client";
/** Ekran 1: 5 saniyelik giriş. Oturum başına bir kez gösterilir; dokununca ya da "Geç" ile kapanır. */
import { useEffect, useState } from "react";

import { GIRIS_ANAHTARI as ANAHTAR } from "@/lib/giris";

export default function Giris() {
  const [kapali, setKapali] = useState(false);

  useEffect(() => {
    if (document.documentElement.dataset.giris === "gizli") return;
    const t = setTimeout(() => kapat(), 5000);
    return () => clearTimeout(t);
  }, []);

  function kapat() {
    setKapali(true);
    try {
      sessionStorage.setItem(ANAHTAR, "1");
    } catch {}
  }

  return (
    <div id="splash" className={kapali ? "gone" : undefined} role="dialog" aria-modal="true"
      aria-label="Giriş" onClick={kapat}>
      <button type="button" className="gec" onClick={kapat}>Geç</button>
      <div className="in">
        <h1>Geleceğimi Belirleyen Yardımcım</h1>
        <p>Bu site sizlere:</p>
        <ul>
          <li>Okulun üniversite derecelerini,</li>
          <li>Okulun bulunduğu konum üzerinden evinize yakınlığını,</li>
          <li>Okulun kendi öğrencileri veyahut mezunların yorumlarını ve yıldızlarını,</li>
          <li>İstediğiniz 10 okulu işaretleyerek bunlardan liste yapma imkânı sağlar.</li>
        </ul>
        <div className="eq">Yani bu site = LGS</div>
      </div>
      <div className="pg" />
    </div>
  );
}

