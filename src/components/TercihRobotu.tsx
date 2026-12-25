"use client";
/** Ekran 2: puan girişi, filtreler, sıralama, okul tablosu ve en fazla 10 okul işaretleme. */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import CokluSecim from "@/components/CokluSecim";
import { DEPO, hesapIziVar, useDepo } from "@/lib/depo";
import { ilceTahmin, tarayiciKonumuIste, useKonum, type Yer } from "@/lib/konum";
import {
  ALIMLAR, EN_FAZLA_TERCIH, SIRALAMALAR, alanAdi, alimYollari, durum, kmYazi, kucukHarf, okulTuru, programYazi, sayi, sirala, tahminiYol,
  turkceSirala, varsayilanAzalan, yetenekSinavli, yildizlar, type Alim, type Konum, type SiralamaTuru,
} from "@/lib/tercih";
import type { IlceMerkezi, OkulOzet } from "@/lib/tipler";

const BOS_GIRDI = {};
const BOS_LISTE: string[] = [];
const okulKimligi = (o: OkulOzet) => `${o.ilce_id}|${o.ad}`;
const farkliOkul = (l: OkulOzet[]) => new Set(l.map(okulKimligi)).size;
/** Seçenek -> kaç farklı okulda var; Türkçe alfabeye göre sıralı. */
function say(okullar: OkulOzet[], sec: (o: OkulOzet) => string | string[] | null): [string, number][] {
  const m = new Map<string, Set<string>>();
  for (const o of okullar) {
    for (const k of [sec(o) ?? []].flat()) m.set(k, (m.get(k) ?? new Set()).add(okulKimligi(o)));
  }
  return [...m].map(([k, v]): [string, number] => [k, v.size]).sort((a, b) => a[0].localeCompare(b[0], "tr"));
}
const SANSLAR = ["Güvenli", "Uygun", "Riskli", "Zor"] as const;
type Sans = "" | (typeof SANSLAR)[number];
const UZAKLIKLAR = [5, 10, 20, 50, 100];
const SAYFA = 30;

type Filtre = {
  /** Boş liste "hepsi" demek. ilce: "Ankara/Çankaya" (aynı adlı ilçeler karışmasın diye ille birlikte). */
  bolge: string[]; il: string[]; ilce: string[]; km: number;
  tur: string[]; alan: string[]; alim: Alim[]; q: string;
  sans: Sans; yildiz: number; pansiyon: boolean;
  sirala: SiralamaTuru; azalan: boolean;
};
const BOS_FILTRE: Filtre = {
  bolge: [], il: [], ilce: [], km: 0, tur: [], alan: [], alim: [], q: "",
  sans: "", yildiz: 0, pansiyon: false, sirala: "puan", azalan: true,
};
const COKLULAR = ["bolge", "il", "ilce", "tur", "alan"] as const;
const ilceKimligi = (o: { il: string; ilce: string }) => `${o.il}/${o.ilce}`;
const uyar = (secili: string[], x: string | null) => !secili.length || (x != null && secili.includes(x));

/** Filtreler adres çubuğunda durur; link paylaşılınca aynı liste açılır. */
function adrestenOku(): Partial<Filtre> {
  const p = new URLSearchParams(location.search);
  const f: Partial<Filtre> = {};
  for (const k of COKLULAR) {
    const v = p.getAll(k).filter(Boolean);
    if (v.length) f[k] = v;
  }
  // Eski linklerde ilçe tek başına yazıyordu.
  if (f.ilce) f.ilce = f.ilce.flatMap((x) => (x.includes("/") ? [x] : f.il?.length === 1 ? [`${f.il[0]}/${x}`] : []));
  const alim = p.getAll("alim").filter((x): x is Alim => x in ALIMLAR);
  if (alim.length) f.alim = alim;
  const q = p.get("q");
  if (q) f.q = q;
  const sans = p.get("sans");
  if ((SANSLAR as readonly string[]).includes(sans ?? "")) f.sans = sans as Sans;
  const y = Number(p.get("yildiz"));
  if (y >= 1 && y <= 5) f.yildiz = Math.round(y);
  if (p.get("pansiyon") === "var") f.pansiyon = true;
  const s = p.get("sirala") as SiralamaTuru | null;
  if (s && (SIRALAMALAR.some((x) => x.deger === s) || s === "yuzdelik" || s === "tur")) {
    f.sirala = s;
    f.azalan = varsayilanAzalan(s);
  }
  if (p.get("yon") === "artan") f.azalan = false;
  if (p.get("yon") === "azalan") f.azalan = true;
  return f;
}
function adreseYaz(f: Filtre) {
  const p = new URLSearchParams();
  for (const k of [...COKLULAR, "alim"] as const) for (const v of f[k]) p.append(k, v);
  if (f.q) p.set("q", f.q);
  if (f.sans) p.set("sans", f.sans);
  if (f.yildiz) p.set("yildiz", String(f.yildiz));
  if (f.pansiyon) p.set("pansiyon", "var");
  if (f.sirala !== BOS_FILTRE.sirala) p.set("sirala", f.sirala);
  if (f.azalan !== varsayilanAzalan(f.sirala)) p.set("yon", f.azalan ? "azalan" : "artan");
  const q = p.toString();
  history.replaceState(history.state, "", q ? `?${q}` : location.pathname);
}

/** Sayfa yenilenerek mi açıldı? Hesapsız ziyaretçide filtreler de sıfırlanır. Yalnızca ilk açılışta sorulur. */
let ilkAcilis = true;
function yenilendiMi() {
  const ilk = ilkAcilis;
  ilkAcilis = false;
  const g = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  return ilk && g?.type === "reload";
}

export default function TercihRobotu({ okullar, ilceler }: { okullar: OkulOzet[]; ilceler: IlceMerkezi[] }) {
  const [girdi, setGirdi] = useDepo<{ puan?: string; yuzdelik?: string }>(DEPO.girdi, BOS_GIRDI);
  const puan = girdi.puan ?? "";
  const yuzdelikYazi = girdi.yuzdelik ?? "";
  const [f, setF] = useState<Filtre>(BOS_FILTRE);
  const [gosterilen, setGosterilen] = useState(SAYFA);
  const [tercihKodlari, setTercihKodlari] = useDepo<string[]>(DEPO.tercihler, BOS_LISTE);
  const [listemAcik, setListemAcik] = useState(false);
  const [konumMesaji, setKonumMesaji] = useState("");
  const [kopyaMesaji, setKopyaMesaji] = useState("");
  const [konum, konumYaz] = useKonum();
  const yuklendi = useRef(false);

  useEffect(() => {
    // Adres hemen okunmalı: aşağıdaki effect aynı turda adresi yeniden yazar.
    if (!yenilendiMi() || hesapIziVar()) {
      const adrestekiler = adrestenOku();
      setF((x) => ({ ...x, ...adrestekiler }));
    }
    yuklendi.current = true;
  }, []);
  useEffect(() => {
    if (yuklendi.current) adreseYaz(f);
  }, [f]);
  // Telefonda "Listem" paneli açıkken arkadaki sayfa kaymasın; Esc ile kapansın.
  useEffect(() => {
    if (!listemAcik) return;
    document.body.style.overflow = "hidden";
    const tus = (e: KeyboardEvent) => e.key === "Escape" && setListemAcik(false);
    window.addEventListener("keydown", tus);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", tus);
    };
  }, [listemAcik]);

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
    () => turkceSirala(okullar.filter((o) => uyar(f.bolge, o.bolge)).map((o) => o.il)),
    [okullar, f.bolge],
  );
  const ilceSecenekleri = useMemo(
    () => turkceSirala(okullar.filter((o) => f.il.includes(o.il)).map(ilceKimligi)).map((x) => {
      const [il, ilce] = x.split("/");
      return { deger: x, ad: f.il.length > 1 ? `${ilce} (${il})` : ilce };
    }),
    [okullar, f.il],
  );
  // Tür ve alan seçenekleri, kaç farklı okulda olduklarıyla birlikte.
  const turler = useMemo(() => say(okullar, okulTuru), [okullar]);
  const alanlar = useMemo(
    () => say(okullar.filter((o) => uyar(f.tur, okulTuru(o))), alanAdi),
    [okullar, f.tur],
  );
  const alimSayilari = useMemo(() => new Map(say(okullar, alimYollari)), [okullar]);
  const pansiyonSayisi = useMemo(() => farkliOkul(okullar.filter((o) => o.pansiyon)), [okullar]);
  const konumlar = useMemo<Yer[]>(
    () => [
      ...okullar.filter((o) => o.lat != null && o.lng != null && o.konum_kaynagi !== "ilce_merkezi")
        .map((o) => ({ lat: o.lat!, lng: o.lng!, il: o.il, ilce: o.ilce })),
      ...ilceler,
    ],
    [okullar, ilceler],
  );
  // Konum verilmediyse ama ilçe seçildiyse uzaklıklar o ilçenin merkezine göre hesaplanır.
  const evKonumu = useMemo<Konum | null>(() => {
    if (konum) return konum;
    const m = f.ilce.length === 1 ? ilceler.find((x) => ilceKimligi(x) === f.ilce[0]) : undefined;
    return m ? { lat: m.lat, lng: m.lng, ad: `${m.ilce} merkezi` } : null;
  }, [konum, f.ilce, ilceler]);

  const liste = useMemo(() => {
    const q = kucukHarf(f.q.trim());
    // İlçe yalnızca kendi ilini daraltır: Ankara + Eskişehir + Çankaya = Çankaya ve bütün Eskişehir.
    const ilceliIller = new Set(f.ilce.map((x) => x.split("/")[0]));
    let a = okullar.filter(
      (o) =>
        uyar(f.bolge, o.bolge) &&
        uyar(f.il, o.il) &&
        (!ilceliIller.has(o.il) || f.ilce.includes(ilceKimligi(o))) &&
        uyar(f.tur, okulTuru(o)) &&
        uyar(f.alan, alanAdi(o)) &&
        (!f.alim.length || alimYollari(o).some((x) => f.alim.includes(x))) &&
        (!f.pansiyon || o.pansiyon === true) &&
        (!f.yildiz || (o.yorum_sayisi > 0 && o.yildiz >= f.yildiz)) &&
        (!f.sans || durum(o, yd).ad === f.sans) &&
        (!q || kucukHarf(o.ad).includes(q) || kucukHarf(o.alan ?? "").includes(q)),
    );
    if (f.km && evKonumu) a = a.filter((o) => (tahminiYol(evKonumu, o) ?? Infinity) <= f.km);
    return sirala(a, f.sirala, f.azalan, yd, evKonumu);
  }, [okullar, f, yd, evKonumu]);

  const okulSayisi = useMemo(() => farkliOkul(liste), [liste]);
  const uygunSayisi = useMemo(
    () => (yd == null ? null : farkliOkul(okullar.filter((o) => [0, 1].includes(durum(o, yd).kod)))),
    [okullar, yd],
  );

  const guncelle = (x: Partial<Filtre>) => {
    setF((o) => ({ ...o, ...x }));
    setGosterilen(SAYFA);
  };
  /** Üstteki seçim değişince alttakilerden artık geçerli olmayanlar düşer (bölge → il → ilçe, tür → alan). */
  function yerSec(bolge: string[], il: string[], ilce: string[]) {
    const kalanIl = il.filter((x) => okullar.some((o) => o.il === x && uyar(bolge, o.bolge)));
    guncelle({ bolge, il: kalanIl, ilce: ilce.filter((x) => kalanIl.includes(x.split("/")[0])), km: 0 });
  }
  const turSec = (tur: string[]) =>
    guncelle({ tur, alan: f.alan.filter((x) => okullar.some((o) => uyar(tur, okulTuru(o)) && alanAdi(o) === x)) });
  async function konumAl() {
    setKonumMesaji("Konum alınıyor…");
    const s = await tarayiciKonumuIste();
    if (!s.tamam) return setKonumMesaji(`${s.mesaj} İstersen il ve ilçeni aşağıdan kendin seç.`);
    const y = ilceTahmin(s.konum, konumlar);
    const m = y && okullar.find((o) => o.il === y.il);
    if (!y || !m) return setKonumMesaji("Konumun alındı ama yakınında ilçe bulunamadı. İl ve ilçeni kendin seçebilirsin.");
    const ilcedeOkulVar = okullar.some((o) => o.il === y.il && o.ilce === y.ilce);
    guncelle({ bolge: [m.bolge], il: [y.il], ilce: ilcedeOkulVar ? [ilceKimligi(y)] : [], km: 0 });
    setKonumMesaji(
      `Konumun alındı: ${y.ilce}, ${y.il}. İl ve ilçe dolduruldu; yanlışsa değiştirebilirsin.` +
      (ilcedeOkulVar ? "" : ` ${y.ilce} ilçesinde listemizde okul yok, bütün il gösteriliyor.`),
    );
  }
  /** "En fazla uzaklık" komşu ilçeleri de kapsasın diye il/ilçe seçimi kalkar; ev konumu korunur. */
  function kmSec(km: number) {
    if (!km) return guncelle({ km: 0 });
    if (!evKonumu) return setKonumMesaji("Uzaklık için önce konumunu ver ya da bir ilçe seç.");
    if (!konum) konumYaz(evKonumu);
    guncelle({ km, bolge: [], il: [], ilce: [] });
    setKonumMesaji(`${evKonumu.ad === "Konumun" ? "Konumuna" : `${evKonumu.ad} noktasına`} en fazla ${km} km uzaktaki okullar, komşu ilçeler dahil.`);
  }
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
      ? "Uyarı: Listende güvenli ya da uygun okul yok. Açıkta kalmamak için en az bir güvenli okul ekle."
      : dolu
        ? "Liste doldu. Yeni okul eklemek için birini çıkar."
        : "Listeyi güvenli ve riskli okullarla dengeli kur, en çok istediğin okulu en üste koy.";

  const sonYil = useMemo(() => Math.max(0, ...okullar.map((o) => o.yil ?? 0)) || null, [okullar]);
  const ornekVar = okullar.some((o) => o.ornek);
  const yonYazi =
    f.sirala === "okul" || f.sirala === "tur"
      ? (f.azalan ? "Z → A" : "A → Z")
      : f.azalan ? "büyükten küçüğe" : "küçükten büyüğe";

  return (
    <>
      <header className="band top">
        <div className="wrap">
          <h1>Geleceğimi Belirleyen Yardımcım</h1>
          <p>Puanını ve yüzdelik dilimini gir; liseleri filtrele, sırala ve en fazla 10 okulu ekleyerek kendi listeni oluştur.</p>
          <div className="inp">
            <div>
              <label htmlFor="puan">LGS puanın (0–500)</label>
              <input id="puan" type="number" inputMode="decimal" min={0} max={500} step="0.0001"
                placeholder="örn. 452,10" value={puan} onChange={(e) => setGirdi({ ...girdi, puan: e.target.value })} />
            </div>
            <div>
              <label htmlFor="yd">Yüzdelik dilimin (%)</label>
              <input id="yd" type="number" inputMode="decimal" min={0} max={100} step="0.01"
                placeholder="örn. 3,10" value={yuzdelikYazi} onChange={(e) => { setGirdi({ ...girdi, yuzdelik: e.target.value }); setGosterilen(SAYFA); }} />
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
            <div className="fk" role="group" aria-labelledby="flt-b">
              <div className="fk-ust">
                <div>
                  <h2 id="flt-b">Okulları filtrele</h2>
                  <p>Sana uymayanları ele; liste anında değişir.</p>
                </div>
                <button type="button" className="chip clr" onClick={() => { guncelle({ ...BOS_FILTRE, sirala: f.sirala, azalan: f.azalan }); setKonumMesaji(""); }}>
                  Filtreleri sıfırla
                </button>
              </div>

              <fieldset className="fg fg-genis">
                <legend>Konum</legend>
                <div className="flt">
                  <div className="f f-ev">
                    <span className="fl">Evin</span>
                    {konum ? (
                      <button type="button" className="btn gh tam" onClick={() => { konumYaz(null); guncelle({ km: 0 }); setKonumMesaji("Konum silindi."); }}>Konumu sil</button>
                    ) : (
                      <button type="button" className="btn tam" onClick={konumAl}>📍 Konumumu kullan</button>
                    )}
                  </div>
                  <CokluSecim id="bol" etiket="Bölge" hepsi="Tüm bölgeler" birim="bölge" secenekler={bolgeler.map((x) => ({ deger: x, ad: x }))}
                    secili={f.bolge} degistir={(x) => yerSec(x, f.il, f.ilce)} />
                  <CokluSecim id="il" etiket="İl" hepsi="Tüm iller" birim="il" secenekler={iller.map((x) => ({ deger: x, ad: x }))}
                    secili={f.il} degistir={(x) => yerSec(f.bolge, x, f.ilce)} />
                  <CokluSecim id="ilce" etiket="İlçe" hepsi={f.il.length ? "Tüm ilçeler" : "Önce il seç"} birim="ilçe" secenekler={ilceSecenekleri}
                    secili={f.ilce} degistir={(x) => yerSec(f.bolge, f.il, x)} kapali={!f.il.length} />
                  <div className="f">
                    <label htmlFor="km">Evime uzaklığı</label>
                    <select id="km" value={f.km} onChange={(e) => kmSec(Number(e.target.value))}>
                      <option value={0}>Fark etmez</option>
                      {UZAKLIKLAR.map((x) => <option key={x} value={x}>En fazla {x} km</option>)}
                    </select>
                  </div>
                </div>
                {konumMesaji && <p className="fn" role="status">{konumMesaji}</p>}
              </fieldset>

              <fieldset className="fg fg-genis">
                <legend>Okul</legend>
                <div className="flt">
                  <CokluSecim id="tur" etiket="Okul türü" hepsi="Tüm okul türleri" birim="tür" secili={f.tur} degistir={turSec}
                    secenekler={turler.map(([x, sayi]) => ({ deger: x, ad: x, sayi }))} />
                  <CokluSecim id="alan" etiket="Alan / bölüm" hepsi="Tüm alanlar" birim="alan" secili={f.alan} degistir={(alan) => guncelle({ alan })}
                    secenekler={alanlar.map(([x, sayi]) => ({ deger: x, ad: x, sayi }))} kapali={!alanlar.length} />
                  <CokluSecim id="alim" etiket="Nasıl öğrenci alıyor?" hepsi="Hepsi" birim="yol" secili={f.alim} degistir={(x) => guncelle({ alim: x as Alim[] })}
                    secenekler={(Object.keys(ALIMLAR) as Alim[]).map((x) => ({ deger: x, ad: ALIMLAR[x], sayi: alimSayilari.get(x) ?? 0 }))}
                    not="Yetenek sınavlı okullar OBP'ye de bakar, bu yüzden ikisinde de çıkar. Yalnızca OBP ile (sınavsız) alan liseler henüz listemizde yok." />
                  <div className="f">
                    <label htmlFor="q">Okul adı</label>
                    <input id="q" type="search" placeholder="Ara" value={f.q} onChange={(e) => guncelle({ q: e.target.value })} />
                  </div>
                </div>
              </fieldset>

              <fieldset className="fg fg-genis">
                <legend>Okula girme olasılığım</legend>
                <div className="chips">
                  {(["", ...SANSLAR] as const).map((c) => (
                    <button key={c} type="button" className="chip" aria-pressed={c === f.sans}
                      disabled={yd == null && c !== ""} onClick={() => guncelle({ sans: c })}>
                      {c || "Tümü"}
                    </button>
                  ))}
                </div>
                <p className="fn">
                  {yd == null
                    ? "Bunu kullanmak için sayfanın başında yüzdelik dilimini gir."
                    : "Güvenli: rahat girersin · Uygun: girebilirsin · Riskli: sınırda · Zor: puanın yetmeyebilir"}
                </p>
              </fieldset>

              <fieldset className="fg">
                <legend>Yıldız</legend>
                <div className="yk">
                  <input id="yildiz" type="range" min={0} max={5} step={1} value={f.yildiz}
                    aria-label="En az yıldız" aria-valuetext={f.yildiz ? `En az ${f.yildiz} yıldız` : "Tümü"}
                    onChange={(e) => guncelle({ yildiz: Number(e.target.value) })} />
                  <b>{f.yildiz ? <><span className="st">{yildizlar(f.yildiz)}</span> {f.yildiz === 5 ? "5 yıldız" : `en az ${f.yildiz}`}</> : "Tümü"}</b>
                </div>
                {f.yildiz > 0 && <p className="fn">Yalnızca yorum yapılmış okullar görünür.</p>}
              </fieldset>

              <fieldset className="fg">
                <legend>Pansiyon</legend>
                <div className="chips">
                  <button type="button" className="chip" aria-pressed={!f.pansiyon} onClick={() => guncelle({ pansiyon: false })}>Fark etmez</button>
                  <button type="button" className="chip" aria-pressed={f.pansiyon} onClick={() => guncelle({ pansiyon: true })}>Pansiyonlu okullar</button>
                </div>
                <p className="fn">
                  {pansiyonSayisi
                    ? `Pansiyonu olduğunu bildiğimiz ${pansiyonSayisi} okul var; bazı okulların bilgisi eksik olabilir.`
                    : "Pansiyon bilgisi henüz eklenmedi."}
                </p>
              </fieldset>
            </div>

            <div className="ls-ust">
              <h2>Okullar</h2>
              <div className="f">
                <label htmlFor="srt">Sırala</label>
                <div className="srt">
                  <select id="srt" value={SIRALAMALAR.some((s) => s.deger === f.sirala) ? f.sirala : ""}
                    onChange={(e) => { const s = e.target.value as SiralamaTuru; guncelle({ sirala: s, azalan: varsayilanAzalan(s) }); }}>
                    {!SIRALAMALAR.some((s) => s.deger === f.sirala) && <option value="" disabled>Tablo başlığına göre</option>}
                    {SIRALAMALAR.map((s) => <option key={s.deger} value={s.deger}>{s.ad}</option>)}
                  </select>
                  <button type="button" className="dir" disabled={f.sirala === "uygun"}
                    aria-label={`Sıralama yönü: ${yonYazi}`} title={yonYazi}
                    onClick={() => guncelle({ azalan: !f.azalan })}>
                    {f.sirala === "uygun" ? "•" : f.azalan ? "↓" : "↑"}
                  </button>
                </div>
              </div>
            </div>

            <div className="meta" role="status">
              {okulSayisi} okul{liste.length > okulSayisi && `, ${liste.length} program`} listeleniyor
              {f.sirala === "mesafe" && !evKonumu && " · Yakınlığa göre sıralamak için yukarıdan konumunu ver ya da ilçeni seç"}
              {yd == null && f.sans && " · Bu filtre için yüzdelik dilimini gir"}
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
                  <th style={{ textAlign: "center" }}>Listeme ekle</th>
                </tr>
              </thead>
              <tbody>
                {liste.length === 0 ? (
                  <tr><td colSpan={7} className="empty">Bu filtrelerle okul bulunamadı. Filtreleri gevşetmeyi dene.</td></tr>
                ) : (
                  liste.slice(0, gosterilen).map((o, i) => {
                    const d = durum(o, yd);
                    const secili = tercihKodlari.includes(o.kurum_kodu);
                    const km = tahminiYol(evKonumu, o);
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
                        <td className="n" data-l="LGS puanı">{o.taban_puan != null ? sayi(o.taban_puan, 4) : yetenekSinavli(o) ? "Yetenek sınavı" : "–"}</td>
                        <td className="n" data-l="Başarı yüzdesi">{o.taban_yuzdelik != null ? `%${sayi(o.taban_yuzdelik)}` : "–"}</td>
                        <td className="tp" data-l="Okul türü">{okulTuru(o)}</td>
                        <td className="ys" data-l="Yıldız">
                          <span className="st">
                            {yildizlar(o.yorum_sayisi ? o.yildiz : 0)}
                            <span>{o.yorum_sayisi ? `${sayi(o.yildiz, 1)} (${o.yorum_sayisi})` : "henüz yok"}</span>
                          </span>
                        </td>
                        <td className="mk">
                          <input type="checkbox" aria-label={`${o.ad} listeme ekle`} checked={secili}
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
                Daha fazla göster ({liste.length - gosterilen} satır daha)
              </button>
            )}
          </section>

          <aside id="listem" className={listemAcik ? "pref acik" : "pref"} aria-label="Listem">
            <button type="button" className="pref-kapat" onClick={() => setListemAcik(false)} aria-label="Listemi kapat">✕</button>
            <h2>Listem</h2>
            <div className="pc">{tercihler.length} / {EN_FAZLA_TERCIH} okul</div>
            <ol>
              {tercihler.length === 0 ? (
                <li className="bos">Listen boş. Okulların yanındaki yuvarlağa dokunarak en fazla 10 okul ekle.</li>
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
          {listemAcik && <div className="pref-perde" onClick={() => setListemAcik(false)} aria-hidden="true" />}
        </div>
      </main>
      {tercihler.length > 0 && <button type="button" className="listem-cubuk" aria-expanded={listemAcik} aria-controls="listem" onClick={() => setListemAcik(true)}>
        <span>Listem</span><b>{tercihler.length} / {EN_FAZLA_TERCIH}</b><span aria-hidden="true">▲</span>
      </button>}
    </>
  );
}
