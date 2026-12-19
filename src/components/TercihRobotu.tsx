"use client";
/** Ekran 2: puan girişi, filtreler, sıralama, okul tablosu ve en fazla 10 okul işaretleme. */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import KonumSecici from "./KonumSecici";
import { useKonum } from "@/lib/konum";
import { DEPO, depoOku, depoYaz } from "@/lib/depo";
import {
  EN_FAZLA_TERCIH, SIRALAMALAR, durum, kmYazi, programYazi, kucukHarf, sayi, sirala, tahminiYol,
  turkceSirala, varsayilanAzalan, yildizlar, type SiralamaTuru,
} from "@/lib/tercih";
import type { IlceMerkezi, OkulOzet } from "@/lib/tipler";

const ETIKETLER = ["Tümü", "Güvenli", "Uygun", "Riskli", "Pansiyonlu", "4+ yıldız"] as const;
type Etiket = (typeof ETIKETLER)[number];
const SAYFA = 30;

type Filtre = {
  bolge: string; il: string; ilce: string; tur: string; q: string;
  bas: number; sirala: SiralamaTuru; azalan: boolean; etiket: Etiket;
};
const BOS_FILTRE: Filtre = {
  bolge: "", il: "", ilce: "", tur: "", q: "", bas: 100, sirala: "puan", azalan: true, etiket: "Tümü",
};

/** Filtreler adres çubuğunda durur; link paylaşılınca aynı liste açılır. */
function adrestenOku(): Partial<Filtre> {
  const p = new URLSearchParams(location.search);
  const f: Partial<Filtre> = {};
  for (const k of ["bolge", "il", "ilce", "tur", "q"] as const) {
    const v = p.get(k);
    if (v) f[k] = v;
  }
  const bas = Number(p.get("yuzde"));
  if (bas > 0 && bas <= 100) f.bas = bas;
  const s = p.get("sirala") as SiralamaTuru | null;
  if (s && SIRALAMALAR.some((x) => x.deger === s)) {
    f.sirala = s;
    f.azalan = varsayilanAzalan(s);
  }
  if (p.get("yon") === "artan") f.azalan = false;
  if (p.get("yon") === "azalan") f.azalan = true;
  const e = p.get("etiket");
  if (e && (ETIKETLER as readonly string[]).includes(e)) f.etiket = e as Etiket;
  return f;
}
function adreseYaz(f: Filtre) {
  const p = new URLSearchParams();
  for (const k of ["bolge", "il", "ilce", "tur", "q"] as const) if (f[k]) p.set(k, f[k]);
  if (f.bas < 100) p.set("yuzde", String(f.bas));
  if (f.sirala !== BOS_FILTRE.sirala) p.set("sirala", f.sirala);
  if (f.azalan !== varsayilanAzalan(f.sirala)) p.set("yon", f.azalan ? "azalan" : "artan");
  if (f.etiket !== "Tümü") p.set("etiket", f.etiket);
  const q = p.toString();
  history.replaceState(history.state, "", q ? `?${q}` : location.pathname);
}

export default function TercihRobotu({ okullar, ilceler }: { okullar: OkulOzet[]; ilceler: IlceMerkezi[] }) {
  const [puan, setPuan] = useState("");
  const [yuzdelikYazi, setYuzdelikYazi] = useState("");
  const [f, setF] = useState<Filtre>(BOS_FILTRE);
  const [gosterilen, setGosterilen] = useState(SAYFA);
  const [tercihKodlari, setTercihKodlari] = useState<string[]>([]);
  const [kopyaMesaji, setKopyaMesaji] = useState("");
  const [konum] = useKonum();
  const yuklendi = useRef(false);

  // Tarayıcıda kayıtlı girdileri ve adresteki filtreleri yükle (ilk çizimden sonra).
  useEffect(() => {
    const g = depoOku<{ puan?: string; yuzdelik?: string }>(DEPO.girdi, {});
    setPuan(g.puan ?? "");
    setYuzdelikYazi(g.yuzdelik ?? "");
    setTercihKodlari(depoOku<string[]>(DEPO.tercihler, []));
    // Adres hemen okunmalı: aşağıdaki effect aynı turda adresi yeniden yazar.
    const adrestekiler = adrestenOku();
    setF((x) => ({ ...x, ...adrestekiler }));
    yuklendi.current = true;
  }, []);
  useEffect(() => {
    if (yuklendi.current) depoYaz(DEPO.girdi, { puan, yuzdelik: yuzdelikYazi });
  }, [puan, yuzdelikYazi]);
  useEffect(() => {
    if (yuklendi.current) adreseYaz(f);
  }, [f]);
  useEffect(() => {
    if (yuklendi.current) depoYaz(DEPO.tercihler, tercihKodlari);
  }, [tercihKodlari]);

  const ogrYuzdelik = yuzdelikYazi.trim() === "" ? null : Number(yuzdelikYazi.replace(",", "."));
  const yd = ogrYuzdelik != null && !Number.isNaN(ogrYuzdelik) ? ogrYuzdelik : null;

  const kodaGore = useMemo(() => new Map(okullar.map((o) => [o.kurum_kodu, o])), [okullar]);
  const tercihler = useMemo(
    () => tercihKodlari.map((k) => kodaGore.get(k)).filter((o): o is OkulOzet => !!o),
    [tercihKodlari, kodaGore],
  );

  // Seçenekler birbirine bağlı: bölge → il → ilçe.
  const bolgeler = useMemo(() => turkceSirala(okullar.map((o) => o.bolge)), [okullar]);
  const iller = useMemo(
    () => turkceSirala(okullar.filter((o) => !f.bolge || o.bolge === f.bolge).map((o) => o.il)),
    [okullar, f.bolge],
  );
  const ilceSecenekleri = useMemo(
    () =>
      turkceSirala(
        okullar.filter((o) => (!f.bolge || o.bolge === f.bolge) && (!f.il || o.il === f.il)).map((o) => o.ilce),
      ),
    [okullar, f.bolge, f.il],
  );
  const turler = useMemo(() => turkceSirala(okullar.map((o) => o.tur)), [okullar]);

  const liste = useMemo(() => {
    const q = kucukHarf(f.q.trim());
    let a = okullar.filter(
      (o) =>
        (!f.bolge || o.bolge === f.bolge) &&
        (!f.il || o.il === f.il) &&
        (!f.ilce || o.ilce === f.ilce) &&
        (!f.tur || o.tur === f.tur) &&
        (f.bas >= 100 || (o.taban_yuzdelik != null && o.taban_yuzdelik <= f.bas)) &&
        (!q || kucukHarf(o.ad).includes(q) || kucukHarf(o.alan ?? "").includes(q)),
    );
    if (f.etiket === "Pansiyonlu") a = a.filter((o) => o.pansiyon);
    else if (f.etiket === "4+ yıldız") a = a.filter((o) => o.yorum_sayisi > 0 && o.yildiz >= 4);
    else if (f.etiket !== "Tümü") a = a.filter((o) => durum(o, yd).ad === f.etiket);
    return sirala(a, f.sirala, f.azalan, yd, konum);
  }, [okullar, f, yd, konum]);

  const uygunSayisi = useMemo(
    () => (yd == null ? null : okullar.filter((o) => durum(o, yd).kod === 0 || durum(o, yd).kod === 1).length),
    [okullar, yd],
  );

  const guncelle = (x: Partial<Filtre>) => {
    setF((o) => ({ ...o, ...x }));
    setGosterilen(SAYFA);
  };
  const siralamaSec = (s: SiralamaTuru) =>
    guncelle(f.sirala === s ? { azalan: !f.azalan } : { sirala: s, azalan: varsayilanAzalan(s) });

  const dolu = tercihler.length >= EN_FAZLA_TERCIH;
  const isaretle = (kod: string, acik: boolean) =>
    setTercihKodlari((l) =>
      acik ? (l.includes(kod) || l.length >= EN_FAZLA_TERCIH ? l : [...l, kod]) : l.filter((k) => k !== kod),
    );
  const tasi = (i: number, yon: -1 | 1) =>
    setTercihKodlari((l) => {
      const j = i + yon;
      if (j < 0 || j >= l.length) return l;
      const k = [...l];
      [k[i], k[j]] = [k[j], k[i]];
      return k;
    });

  async function kopyala() {
    const metin =
      `LGS puanım: ${puan || "-"} · Yüzdelik: %${yuzdelikYazi || "-"}\n` +
      tercihler
        .map((o, i) => {
          const d = durum(o, yd).ad;
          return `${i + 1}. ${o.ad}${programYazi(o) ? ` [${programYazi(o)}]` : ""} (${o.ilce}/${o.il})` +
            (o.taban_puan != null ? ` – LGS ${sayi(o.taban_puan, 4)}` : "") +
            (o.taban_yuzdelik != null ? ` – %${sayi(o.taban_yuzdelik)}` : "") +
            (o.yorum_sayisi ? ` – ${sayi(o.yildiz, 1)}★` : "") +
            (d ? ` – ${d}` : "");
        })
        .join("\n");
    try {
      await navigator.clipboard.writeText(metin);
      setKopyaMesaji("Kopyalandı ✓");
    } catch {
      setKopyaMesaji("Kopyalanamadı");
    }
    setTimeout(() => setKopyaMesaji(""), 1800);
  }

  const tercihUyarisi =
    tercihler.length && !tercihler.some((o) => [0, 1].includes(durum(o, yd).kod)) && yd != null
      ? "Uyarı: İşaretlediğin okullar arasında güvenli ya da uygun okul yok. Açıkta kalmamak için en az bir güvenli okul ekle."
      : dolu
        ? "Liste doldu. Yeni okul eklemek için birini çıkar."
        : "Listeyi güvenli ve riskli okullarla dengeli kur, en çok istediğin okulu en üste koy.";

  const sonYil = useMemo(() => Math.max(0, ...okullar.map((o) => o.yil ?? 0)) || null, [okullar]);
  const ornekVar = okullar.some((o) => o.ornek);
  const metinSiralama = f.sirala === "okul" || f.sirala === "tur";

  return (
    <>
      <header className="band top">
        <div className="wrap">
          <h1>Geleceğimi Belirleyen Yardımcım</h1>
          <p>Puanını ve yüzdelik dilimini gir; liseleri filtrele, sırala ve en fazla 10 okulu işaretleyerek kendi listeni oluştur.</p>
          <div className="inp">
            <div>
              <label htmlFor="puan">LGS puanın (0–500)</label>
              <input id="puan" type="number" inputMode="decimal" min={0} max={500} step="0.0001"
                placeholder="örn. 452,10" value={puan} onChange={(e) => setPuan(e.target.value)} />
            </div>
            <div>
              <label htmlFor="yd">Yüzdelik dilimin (%)</label>
              <input id="yd" type="number" inputMode="decimal" min={0} max={100} step="0.01"
                placeholder="örn. 3,10" value={yuzdelikYazi} onChange={(e) => { setYuzdelikYazi(e.target.value); setGosterilen(SAYFA); }} />
            </div>
            <div className="big" aria-live="polite">
              <b>{uygunSayisi ?? "–"}</b>
              <span>{uygunSayisi == null ? "yüzdelik dilimini gir, sana uygun okulları sayalım" : "okul senin için uygun veya güvenli"}</span>
            </div>
          </div>
          <div className="note">
            Puan ve yüzdelikler MEB yerleştirme sonuçlarından{sonYil ? ` (${sonYil})` : ""}, <a href="https://www.basarisiralamalari.com/lise-taban-puanlari-ve-yuzdelik-dilimleri-lgs-meb/" target="_blank" rel="noopener noreferrer" style={{ color: "inherit" }}>basarisiralamalari.com</a> derlemesi aracılığıyla. Yıldızlar bu sitedeki kullanıcı yorumlarından hesaplanır.
            {ornekVar && <> <strong>Şu an örnek veri gösteriliyor.</strong></>}
          </div>
        </div>
      </header>

      <main className="band">
        <div className="wrap main">
          <section aria-label="Okul listesi">
            <div className="flt">
              <div className="f">
                <label htmlFor="bol">Şehir (bölge)</label>
                <select id="bol" value={f.bolge} onChange={(e) => guncelle({ bolge: e.target.value, il: "", ilce: "" })}>
                  <option value="">Tüm bölgeler</option>
                  {bolgeler.map((x) => <option key={x}>{x}</option>)}
                </select>
              </div>
              <div className="f">
                <label htmlFor="il">İl</label>
                <select id="il" value={iller.includes(f.il) ? f.il : ""} onChange={(e) => guncelle({ il: e.target.value, ilce: "" })}>
                  <option value="">Tüm iller</option>
                  {iller.map((x) => <option key={x}>{x}</option>)}
                </select>
              </div>
              <div className="f">
                <label htmlFor="ilce">İlçe</label>
                <select id="ilce" value={ilceSecenekleri.includes(f.ilce) ? f.ilce : ""} onChange={(e) => guncelle({ ilce: e.target.value })}>
                  <option value="">Tüm ilçeler</option>
                  {ilceSecenekleri.map((x) => <option key={x}>{x}</option>)}
                </select>
              </div>
              <div className="f">
                <label htmlFor="tur">Okul türü</label>
                <select id="tur" value={f.tur} onChange={(e) => guncelle({ tur: e.target.value })}>
                  <option value="">Tüm okul türleri</option>
                  {turler.map((x) => <option key={x}>{x}</option>)}
                </select>
              </div>
              <div className="f">
                <label htmlFor="srt">Sıralama türü</label>
                <div className="srt">
                  <select id="srt" value={f.sirala}
                    onChange={(e) => { const s = e.target.value as SiralamaTuru; guncelle({ sirala: s, azalan: varsayilanAzalan(s) }); }}>
                    {SIRALAMALAR.map((s) => <option key={s.deger} value={s.deger}>{s.ad}</option>)}
                  </select>
                  <button type="button" className="dir" disabled={f.sirala === "uygun"}
                    aria-label={`Sıralama yönü: ${metinSiralama ? (f.azalan ? "Z → A" : "A → Z") : f.azalan ? "büyükten küçüğe" : "küçükten büyüğe"}`}
                    title={metinSiralama ? (f.azalan ? "Z → A" : "A → Z") : f.azalan ? "Büyükten küçüğe" : "Küçükten büyüğe"}
                    onClick={() => guncelle({ azalan: !f.azalan })}>
                    {f.sirala === "uygun" ? "•" : f.azalan ? "−" : "+"}
                  </button>
                </div>
              </div>
              <div className="f">
                <label htmlFor="q">Okul adı</label>
                <input id="q" type="search" placeholder="Ara" value={f.q} onChange={(e) => guncelle({ q: e.target.value })} />
              </div>
              <div className="rng">
                <div className="rh">
                  <label htmlFor="bas">Başarı yüzdesi</label>
                  <b>{f.bas >= 100 ? "Tümü" : `%${sayi(f.bas)} ve daha iyi`}</b>
                </div>
                <input id="bas" type="range" min={0.05} max={100} step={0.05} value={f.bas}
                  onChange={(e) => guncelle({ bas: Number(e.target.value) })} />
              </div>
            </div>

            <div className="chips">
              {ETIKETLER.map((c) => (
                <button key={c} type="button" className="chip" aria-pressed={c === f.etiket} onClick={() => guncelle({ etiket: c })}>
                  {c}
                </button>
              ))}
              <button type="button" className="chip clr" onClick={() => guncelle({ ...BOS_FILTRE, sirala: f.sirala, azalan: f.azalan })}>
                Filtreleri sıfırla
              </button>
            </div>

            {f.sirala === "mesafe" && (
              <div className="konum-kutu">
                <KonumSecici ilceler={ilceler} />
              </div>
            )}

            <div className="meta" role="status">
              {liste.length} okul listeleniyor
              {f.sirala === "mesafe" && !konum && " · Yakınlığa göre sıralamak için konumunu belirle"}
              {yd == null && ["Güvenli", "Uygun", "Riskli"].includes(f.etiket) && " · Bu filtre için yüzdelik dilimini gir"}
            </div>

            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th><button type="button" onClick={() => siralamaSec("okul")}>Okul adı</button></th>
                  <th className="n"><button type="button" onClick={() => siralamaSec("puan")}>LGS puanı</button></th>
                  <th className="n"><button type="button" onClick={() => siralamaSec("yuzdelik")}>Başarı yüzdesi</button></th>
                  <th><button type="button" onClick={() => siralamaSec("tur")}>Okul türü</button></th>
                  <th><button type="button" onClick={() => siralamaSec("yildiz")}>Okul yıldız sayısı</button></th>
                  <th style={{ textAlign: "center" }}>İşaretle</th>
                </tr>
              </thead>
              <tbody>
                {liste.length === 0 ? (
                  <tr><td colSpan={7} className="empty">Bu filtrelerle okul bulunamadı. Filtreleri gevşetmeyi dene.</td></tr>
                ) : (
                  liste.slice(0, gosterilen).map((o, i) => {
                    const d = durum(o, yd);
                    const secili = tercihKodlari.includes(o.kurum_kodu);
                    const km = tahminiYol(konum, o);
                    return (
                      <tr key={o.id} className={secili ? "on" : undefined}>
                        <td className="no">{i + 1})</td>
                        <td className="nm">
                          <Link href={`/okul/${encodeURIComponent(o.kurum_kodu)}`}>{o.ad}</Link>
                          {programYazi(o) && <small className="prg">{programYazi(o)}</small>}
                          <small>
                            {o.ilce}, {o.il}
                            {o.pansiyon && " · Pansiyonlu"}
                            {km != null && <> · <span className="km" title={o.konum_kaynagi === "ilce_merkezi" ? "Yaklaşık: okulun tam yeri bilinmiyor, ilçe merkezine göre" : undefined}>{o.konum_kaynagi === "ilce_merkezi" && "≈ "}{kmYazi(km)}</span></>}
                            {d.kod >= 0 && <> <span className={`tag t${d.kod}`}>{d.ad}</span></>}
                            {o.ornek && <> <span className="tag tx">örnek</span></>}
                          </small>
                        </td>
                        <td className="n" data-l="LGS puanı">{o.taban_puan != null ? sayi(o.taban_puan, 4) : "–"}</td>
                        <td className="n" data-l="Başarı yüzdesi">{o.taban_yuzdelik != null ? `%${sayi(o.taban_yuzdelik)}` : "–"}</td>
                        <td className="tp" data-l="Okul türü">{o.tur}</td>
                        <td className="ys" data-l="Yıldız">
                          <span className="st">
                            {yildizlar(o.yorum_sayisi ? o.yildiz : 0)}
                            <span>{o.yorum_sayisi ? `${sayi(o.yildiz, 1)} (${o.yorum_sayisi})` : "henüz yok"}</span>
                          </span>
                        </td>
                        <td className="mk">
                          <input type="checkbox" aria-label={`${o.ad} işaretle`} checked={secili}
                            disabled={dolu && !secili} onChange={(e) => isaretle(o.kurum_kodu, e.target.checked)} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            {liste.length > gosterilen && (
              <button type="button" className="more" onClick={() => setGosterilen((n) => n + SAYFA)}>
                Daha fazla göster ({liste.length - gosterilen} okul daha)
              </button>
            )}
          </section>

          <aside className="pref" aria-label="İşaretlediğim okullar">
            <h2>İşaretlediğim okullar</h2>
            <div className="pc">{tercihler.length} / {EN_FAZLA_TERCIH} okul</div>
            <ol>
              {tercihler.length === 0 ? (
                <li className="bos">Henüz okul işaretlemedin. Tablodaki yuvarlaklara dokunarak en fazla 10 okul seç.</li>
              ) : (
                tercihler.map((o, i) => {
                  const d = durum(o, yd);
                  return (
                    <li key={o.kurum_kodu}>
                      <span className="n">{i + 1}</span>
                      <div>
                        <b>{o.ad}</b>
                        {programYazi(o) && <small>{programYazi(o)}</small>}
                        <small>
                          {o.taban_yuzdelik != null ? `%${sayi(o.taban_yuzdelik)}` : "sonuç yok"}
                          {o.yorum_sayisi ? ` · ${sayi(o.yildiz, 1)}★` : ""}
                          {d.ad ? ` · ${d.ad}` : ""}
                        </small>
                      </div>
                      <div className="ic">
                        <button type="button" aria-label={`${o.ad} yukarı taşı`} disabled={i === 0} onClick={() => tasi(i, -1)}>↑</button>
                        <button type="button" aria-label={`${o.ad} aşağı taşı`} disabled={i === tercihler.length - 1} onClick={() => tasi(i, 1)}>↓</button>
                        <button type="button" aria-label={`${o.ad} listeden çıkar`} onClick={() => isaretle(o.kurum_kodu, false)}>✕</button>
                      </div>
                    </li>
                  );
                })
              )}
            </ol>
            {tercihler.length >= 2 && (
              <Link className="btn ks-git" href="/karsilastir">Listemi karşılaştır →</Link>
            )}
            <div className="pact">
              <button type="button" onClick={kopyala} disabled={!tercihler.length}>{kopyaMesaji || "Listeyi kopyala"}</button>
              <button type="button" className="ghost" onClick={() => setTercihKodlari([])} disabled={!tercihler.length}>Temizle</button>
            </div>
            <div className="tip">{tercihUyarisi}</div>
          </aside>
        </div>
      </main>
    </>
  );
}
