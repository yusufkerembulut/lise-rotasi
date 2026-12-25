"use client";
import { useMemo, useState } from "react";
import { ilceTahmin, tarayiciKonumuIste, useKonum } from "@/lib/konum";
import { turkceSirala } from "@/lib/tercih";
import type { IlceMerkezi } from "@/lib/tipler";

/** "Konumumu kullan" düğmesi; izin verilmezse il/ilçe seçimi. */
export default function KonumSecici({ ilceler }: { ilceler: IlceMerkezi[] }) {
  const [konum, kaydet] = useKonum();
  const [mesaj, setMesaj] = useState<string | null>(null);
  const [il, setIl] = useState("");
  const [ilceId, setIlceId] = useState("");
  const iller = useMemo(() => turkceSirala(ilceler.map((x) => x.il)), [ilceler]);
  const ilinIlceleri = useMemo(
    () => ilceler.filter((x) => x.il === il).sort((a, b) => a.ilce.localeCompare(b.ilce, "tr")),
    [ilceler, il],
  );

  async function iste() {
    setMesaj("Konum alınıyor…");
    const s = await tarayiciKonumuIste();
    const y = s.tamam ? ilceTahmin(s.konum, ilceler) : null;
    if (y) {
      setIl(y.il);
      setIlceId(String(ilceler.find((x) => x.il === y.il && x.ilce === y.ilce)?.id ?? ""));
    }
    setMesaj(
      s.tamam
        ? "Konumun alındı. Yalnızca bu cihazda kalır."
        : `${s.mesaj} Evinin il ve ilçesini seçebilirsin; uzaklık ilçe merkezine göre hesaplanır.`,
    );
  }

  return (
    <div className="konum">
      <div className="lb">
        <button type="button" className="btn" onClick={iste}>
          Konumumu kullan
        </button>
        {ilceler.length > 0 && (
          <>
            <select aria-label="Evinin ili" value={il} onChange={(e) => { setIl(e.target.value); setIlceId(""); }}>
              <option value="">Evinin ili</option>
              {iller.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select
              aria-label="Evinin ilçesi"
              value={ilceId}
              disabled={!il}
              onChange={(e) => {
                setIlceId(e.target.value);
                const s = ilinIlceleri.find((x) => String(x.id) === e.target.value);
                if (s) {
                  kaydet({ lat: s.lat, lng: s.lng, ad: `Evin (${s.ilce})` });
                  setMesaj(`Uzaklıklar ${s.ilce} merkezine göre hesaplanıyor.`);
                }
              }}
            >
              <option value="">İlçe</option>
              {ilinIlceleri.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.ilce}
                </option>
              ))}
            </select>
          </>
        )}
        {konum && (
          <button type="button" className="btn gh" onClick={() => { kaydet(null); setIl(""); setIlceId(""); setMesaj("Konum silindi."); }}>
            Konumu sil
          </button>
        )}
      </div>
      <div className="lmsg" role="status">
        {mesaj ??
          (konum
            ? `Uzaklıklar şuna göre: ${konum.ad}.`
            : "Konum izni vermezsen evinin il ve ilçesini seçebilirsin; uzaklık ilçe merkezine göre hesaplanır.")}
      </div>
    </div>
  );
}
