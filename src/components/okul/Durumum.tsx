"use client";
/** "Senin durumun": öğrencinin yüzdeliği ile okulun tabanı + listeye ekle/çıkar. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { DEPO, useDepo } from "@/lib/depo";
import { EN_FAZLA_TERCIH, durum, sayi } from "@/lib/tercih";

const BOS_GIRDI = {};
const BOS_LISTE: string[] = [];
const MESAJLAR = [
  "Rahat yerleşebilirsin: yüzdelik dilimin okulun tabanının oldukça içinde.",
  "Yerleşme şansın var: yüzdelik dilimin okulun tabanının içinde.",
  "Riskli: yüzdelik dilimin tabana yakın ama biraz dışında. Listende yedek okul bulundur.",
  "Zor: yüzdelik dilimin bu okulun tabanının epey dışında.",
];

export default function Durumum({ kurumKodu, tabanYuzdelik, yetenek = false }: {
  kurumKodu: string; tabanYuzdelik: number | null; yetenek?: boolean;
}) {
  const [girdi] = useDepo<{ yuzdelik?: string }>(DEPO.girdi, BOS_GIRDI);
  const [liste, setListe] = useDepo<string[]>(DEPO.tercihler, BOS_LISTE);
  const [hazir, setHazir] = useState(false);
  useEffect(() => setHazir(true), []);
  const v = girdi.yuzdelik?.trim() ? Number(girdi.yuzdelik.replace(",", ".")) : NaN;
  const yd = Number.isNaN(v) ? null : v;

  const d = durum({ taban_yuzdelik: tabanYuzdelik }, yd);
  const listede = liste.includes(kurumKodu);
  const dolu = liste.length >= EN_FAZLA_TERCIH;

  function degistir() {
    setListe(listede ? liste.filter((k) => k !== kurumKodu) : dolu ? liste : [...liste, kurumKodu]);
  }

  let aciklama: React.ReactNode;
  if (tabanYuzdelik == null) aciklama = <p>{yetenek ? "Bu okul yetenek sınavıyla öğrenci alıyor; LGS yüzdeliğiyle karşılaştırılamaz." : "Bu okulun henüz taban yüzdeliği yok; karşılaştırma yapılamıyor."}</p>;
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
