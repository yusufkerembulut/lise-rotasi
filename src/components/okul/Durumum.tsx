"use client";
/** "Senin durumun": öğrencinin yüzdeliği ile okulun tabanı + listeye ekle/çıkar. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { DEPO, depoOku, depoYaz } from "@/lib/depo";
import { EN_FAZLA_TERCIH, durum, sayi } from "@/lib/tercih";

const MESAJLAR = [
  "Rahat yerleşebilirsin: yüzdelik dilimin okulun tabanının oldukça içinde.",
  "Yerleşme şansın var: yüzdelik dilimin okulun tabanının içinde.",
  "Riskli: yüzdelik dilimin tabana yakın ama biraz dışında. Listende yedek okul bulundur.",
  "Zor: yüzdelik dilimin bu okulun tabanının epey dışında.",
];

export default function Durumum({ kurumKodu, tabanYuzdelik }: { kurumKodu: string; tabanYuzdelik: number | null }) {
  const [yd, setYd] = useState<number | null>(null);
  const [liste, setListe] = useState<string[]>([]);
  const [hazir, setHazir] = useState(false);

  useEffect(() => {
    const g = depoOku<{ yuzdelik?: string }>(DEPO.girdi, {});
    const v = g.yuzdelik?.trim() ? Number(g.yuzdelik.replace(",", ".")) : NaN;
    setYd(Number.isNaN(v) ? null : v);
    setListe(depoOku<string[]>(DEPO.tercihler, []));
    setHazir(true);
  }, []);

  const d = durum({ taban_yuzdelik: tabanYuzdelik }, yd);
  const listede = liste.includes(kurumKodu);
  const dolu = liste.length >= EN_FAZLA_TERCIH;

  function degistir() {
    const yeni = listede ? liste.filter((k) => k !== kurumKodu) : dolu ? liste : [...liste, kurumKodu];
    setListe(yeni);
    depoYaz(DEPO.tercihler, yeni);
  }

  let aciklama: React.ReactNode;
  if (tabanYuzdelik == null) aciklama = <p>Bu okulun henüz taban yüzdeliği yok; karşılaştırma yapılamıyor.</p>;
  else if (yd == null) aciklama = <p>Durumunu görmek için <Link href="/">ana sayfada</Link> yüzdelik dilimini gir.</p>;
  else {
    const ust = Math.max(tabanYuzdelik, yd) * 1.4 || 1;
    aciklama = (
      <>
        <p>{MESAJLAR[d.kod]}</p>
        <div className="cmp" aria-hidden="true">
          <i style={{ left: `${(tabanYuzdelik / ust) * 100}%`, background: "var(--coral)" }} />
          <i style={{ left: `${(yd / ust) * 100}%`, background: "var(--g)" }} />
        </div>
        <div className="cmpl">
          <span><b style={{ color: "var(--gt)" }}>■</b> Sen %{sayi(yd)}</span>
          <span><b style={{ color: "var(--coral)" }}>■</b> Okul tabanı %{sayi(tabanYuzdelik)}</span>
        </div>
      </>
    );
  }

  return (
    <>
      {hazir ? aciklama : <p>&nbsp;</p>}
      <div className="lb">
        <button type="button" className="btn" onClick={degistir} disabled={!hazir || (!listede && dolu)}>
          {listede ? "Listemden çıkar" : dolu ? `Liste dolu (${EN_FAZLA_TERCIH}/${EN_FAZLA_TERCIH})` : "Listeme ekle"}
        </button>
      </div>
    </>
  );
}
