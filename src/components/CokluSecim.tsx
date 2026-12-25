"use client";
/**
 * Birden fazla seçilebilen açılır kutu. Kapalıyken seçilenleri alt alta dizmez: tek seçimde adını,
 * birden fazlasında "3 il seçili" yazar. Açıkken seçilenler renkli görünür. Telefonda alttan açılır.
 */
import { useEffect, useRef, useState } from "react";
import { kucukHarf } from "@/lib/tercih";

export type Secenek = { deger: string; ad: string; sayi?: number };

export default function CokluSecim({ id, etiket, hepsi, birim, secenekler, secili, degistir, kapali, not }: {
  id: string; etiket: string;
  /** Hiçbir şey seçili değilken görünen yazı: "Tüm iller" */
  hepsi: string;
  /** "3 il seçili" yazısındaki "il" */
  birim: string;
  secenekler: Secenek[]; secili: string[]; degistir: (x: string[]) => void;
  kapali?: boolean; not?: string;
}) {
  const [acik, setAcik] = useState(false);
  const [ara, setAra] = useState("");
  const kutu = useRef<HTMLDivElement>(null);
  const dugme = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!acik) return;
    const disari = (e: PointerEvent) => !kutu.current?.contains(e.target as Node) && setAcik(false);
    const tus = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAcik(false);
      dugme.current?.focus();
    };
    document.addEventListener("pointerdown", disari);
    document.addEventListener("keydown", tus);
    return () => {
      document.removeEventListener("pointerdown", disari);
      document.removeEventListener("keydown", tus);
    };
  }, [acik]);

  const q = kucukHarf(ara.trim());
  const gorunen = q ? secenekler.filter((s) => kucukHarf(s.ad).includes(q)) : secenekler;
  const ozet = !secili.length ? hepsi
    : secili.length === 1 ? (secenekler.find((s) => s.deger === secili[0])?.ad ?? secili[0])
    : `${secili.length} ${birim} seçili`;

  return (
    <div className="f cs" ref={kutu}
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setAcik(false); }}>
      <span className="fl" id={`${id}-et`}>{etiket}</span>
      <button ref={dugme} type="button" id={id} className="cs-dugme" data-dolu={secili.length > 0 || undefined} disabled={kapali}
        aria-expanded={acik} aria-labelledby={`${id}-et ${id}`} onClick={() => { setAcik(!acik); setAra(""); }}>
        <span>{ozet}</span>
      </button>
      {acik && (
        <>
          <div className="cs-perde" onClick={() => setAcik(false)} />
          <div className="cs-panel" role="group" aria-labelledby={`${id}-et`}>
            <div className="cs-bas">{etiket}</div>
            {secenekler.length > 10 && (
              <input type="search" placeholder="Ara" aria-label={`${etiket} ara`} value={ara} onChange={(e) => setAra(e.target.value)} />
            )}
            <div className="cs-liste">
              {gorunen.map((s) => (
                <label key={s.deger} className="cs-satir">
                  <input type="checkbox" checked={secili.includes(s.deger)}
                    onChange={(e) => degistir(e.target.checked ? [...secili, s.deger] : secili.filter((x) => x !== s.deger))} />
                  <span>{s.ad}</span>
                  {s.sayi != null && <small>{s.sayi}</small>}
                </label>
              ))}
              {!gorunen.length && <p className="cs-yok">Sonuç yok.</p>}
            </div>
            {not && <p className="cs-not">{not}</p>}
            <div className="cs-alt">
              <button type="button" className="chip" disabled={!secili.length} onClick={() => degistir([])}>Temizle</button>
              <button type="button" className="chip" aria-pressed="true" onClick={() => { setAcik(false); dugme.current?.focus(); }}>Tamam</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
