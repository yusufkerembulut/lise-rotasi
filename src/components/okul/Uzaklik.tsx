"use client";
/** "Evine uzaklık" kutusu. Konum yalnızca tarayıcıda; harita linki yalnızca tıklanınca açılır. */
import KonumSecici from "@/components/KonumSecici";
import { useKonum } from "@/lib/konum";
import { kmYazi, kusUcusu } from "@/lib/tercih";
import type { IlceMerkezi } from "@/lib/tipler";

export default function Uzaklik({ lat, lng, yaklasik = false, ilceler }: {
  lat: number | null; lng: number | null; yaklasik?: boolean; ilceler: IlceMerkezi[];
}) {
  const [konum] = useKonum();

  let ust: React.ReactNode;
  if (lat == null || lng == null) {
    ust = <p style={{ color: "var(--mut)" }}>Bu okulun konum bilgisi henüz yok.</p>;
  } else if (!konum) {
    ust = <p>Okulun evine ne kadar uzak olduğunu görmek için konumunu belirle.</p>;
  } else {
    const kus = kusUcusu(konum, { lat, lng });
    const yol = kus * 1.3;
    const araba = Math.max(3, Math.round((yol / 28) * 60));
    const yuruyus = Math.round((yol / 4.5) * 60);
    const harita = `https://www.google.com/maps/dir/?api=1&origin=${konum.lat},${konum.lng}&destination=${lat},${lng}`;
    ust = (
      <>
        <div className="dist">{yaklasik && "≈ "}{kmYazi(yol)} <small>tahmini yol</small></div>
        {yaklasik && (
          <p className="konum-kay">Okulun tam yeri bilinmiyor; uzaklık ilçe merkezine göre, birkaç km sapabilir.</p>
        )}
        <div className="route">
          <i style={{ background: "var(--g)" }} /><span>{konum.ad}</span><hr /><span>Okul</span>
          <i style={{ background: "var(--coral)" }} />
        </div>
        <div className="drow">
          <span>Kuş uçuşu <b>{kmYazi(kus)}</b></span>
          <span>Arabayla <b>~{araba} dk</b></span>
          {yuruyus <= 90 && <span>Yürüyerek <b>~{yuruyus} dk</b></span>}
        </div>
        <a className="btn gh" href={harita} target="_blank" rel="noopener noreferrer">Haritada yol tarifi aç</a>
      </>
    );
  }
  return (
    <>
      <div aria-live="polite">{ust}</div>
      {lat != null && lng != null && <KonumSecici ilceler={ilceler} />}
    </>
  );
}
