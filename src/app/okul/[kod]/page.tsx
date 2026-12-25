/** Ekran 3: okul sayfası. LGS geçmişi, üniversite dereceleri, okul bilgileri, uzaklık, yorumlar. */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import BilgiBildir from "@/components/okul/BilgiBildir";
import Durumum from "@/components/okul/Durumum";
import Uzaklik from "@/components/okul/Uzaklik";
import Yorumlar from "@/components/okul/Yorumlar";
import { PROGRAMLAR, SOSYAL_ADLARI, YOK_ACIKLAMASI, ayYil, guncellik, kisiYazi, ogretmenBasina, sosyalHesaplar } from "@/lib/olanak";
import { okulTuru, programYazi, sayi, yetenekSinavli, yildizlar } from "@/lib/tercih";
import type { OkulDetay, OkulSitesi, Proje, UniversiteYerlesmesi } from "@/lib/tipler";
import { ilceMerkezleri, okulDetay } from "@/lib/veri";

export const revalidate = 600;
// Okul sayfaları ilk ziyarette üretilir, sonra 10 dakika önbellekte kalır.
export function generateStaticParams() {
  return [];
}

const okulGetir = cache(async (kod: string) => okulDetay(decodeURIComponent(kod)));

type Parametre = { params: Promise<{ kod: string }> };

export async function generateMetadata({ params }: Parametre): Promise<Metadata> {
  const s = await okulGetir((await params).kod);
  if (s.durum !== "tamam" || !s.veri) return { title: "Okul bulunamadı" };
  const o = s.veri;
  return {
    title: `${o.ad}${o.alan ? ` – ${o.alan}` : ""} (${o.ilce}, ${o.il})`,
    description:
      `${o.ad}: ${o.tur}, ${o.ilce}/${o.il}.` +
      (o.taban_puan != null ? ` ${o.yil} LGS taban puanı ${sayi(o.taban_puan, 4)}, yüzdelik %${sayi(o.taban_yuzdelik ?? 0)}.` : "") +
      " Üniversite dereceleri, evine uzaklık ve öğrenci yorumları.",
  };
}

const KONUM_KAYNAGI: Record<string, React.ReactNode> = {
  meb_sitesi: "okulun kendi sitesindeki haritadan",
  osm: <>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap katkıcıları</a></>,
  google: "Google Haritalar",
  ilce_merkezi: "yaklaşık: okulun tam yeri bilinmiyor, ilçe merkezi gösteriliyor",
};
const CINSIYET: Record<string, string> = { karma: "Kız/Erkek (karma)", kiz: "Kız", erkek: "Erkek" };

export default async function OkulSayfasi({ params }: Parametre) {
  const { kod } = await params;
  const [s, ilceler] = await Promise.all([okulGetir(kod), ilceMerkezleri()]);
  if (s.durum === "hata") throw new Error(s.mesaj);
  if (s.durum !== "tamam" || !s.veri) notFound();
  const o = s.veri;

  return (
    <>
      <div className="band dh">
        <div className="wrap">
          <Link className="back" href="/">← Listeye dön</Link>
          <h1>{o.ad}</h1>
          {programYazi(o) && <div className="prg-ust">{programYazi(o)}</div>}
          <div className="loc">{o.ilce}, {o.il} · {o.bolge} · {okulTuru(o)}</div>
          <span className="st">
            {yildizlar(o.yorum_sayisi ? o.yildiz : 0)}
            <span> {o.yorum_sayisi ? `${sayi(o.yildiz, 1)} / 5 · ${o.yorum_sayisi} yorum` : "Henüz değerlendirme yok"}</span>
          </span>
          <div className="kf">
            {yetenekSinavli(o) ? (
              <div><b>Yetenek sınavı</b><span>LGS puanı aranmaz, OBP&apos;nin %30&apos;u katılır</span></div>
            ) : (
              <>
                <div><b>{o.taban_puan != null ? sayi(o.taban_puan, 4) : "–"}</b><span>LGS taban puanı{o.yil ? ` (${o.yil})` : ""}</span></div>
                <div><b>{o.taban_yuzdelik != null ? `%${sayi(o.taban_yuzdelik)}` : "–"}</b><span>Başarı yüzdesi</span></div>
              </>
            )}
            <div><b>{o.kontenjan ?? "–"}</b><span>Kontenjan</span></div>
            <div><b>{o.pansiyon == null ? "?" : o.pansiyon ? "Var" : "Yok"}</b><span>Pansiyon</span></div>
            <div><b>{o.yabanci_dil ?? "–"}</b><span>Yabancı dil</span></div>
          </div>
          {o.ornek && (
            <p className="ornek-not">
              Bu okulun bilgileri örnek veridir; gerçek MEB verisi yüklenince güncellenecek.
            </p>
          )}
          {!o.ornek && o.yil && (
            <p className="kaynak-not">
              Puan ve yüzdelikler MEB yerleştirme sonuçlarından, basarisiralamalari.com derlemesi aracılığıyla.
            </p>
          )}
        </div>
      </div>

      <div className="band">
        <div className="wrap dg">
          <section className="box" aria-labelledby="b-uzaklik">
            <h2 id="b-uzaklik">Evine uzaklık</h2>
            <Uzaklik lat={o.lat} lng={o.lng} yaklasik={o.konum_kaynagi === "ilce_merkezi"} ilceler={ilceler} />
          </section>

          <section className="box" aria-labelledby="b-durum">
            <h2 id="b-durum">Senin durumun</h2>
            <Durumum kurumKodu={o.kurum_kodu} tabanYuzdelik={o.taban_yuzdelik} yetenek={yetenekSinavli(o)} />
          </section>

          <section className="box" aria-labelledby="b-gecmis">
            <h2 id="b-gecmis">LGS geçmişi</h2>
            <LgsGecmisi o={o} />
          </section>

          <section className="box" aria-labelledby="b-uni">
            <h2 id="b-uni">Üniversite dereceleri</h2>
            <UniversiteDereceleri liste={o.universite} />
          </section>

          <section className="box" aria-labelledby="b-hakkinda">
            <h2 id="b-hakkinda">Okul hakkında</h2>
            <OkulHakkinda o={o} />
          </section>

          <section className="box ol-kutu" aria-labelledby="b-olanak">
            <h2 id="b-olanak">Olanaklar ve programlar</h2>
            <Olanaklar site={o.site} />
          </section>

          <section className="box" aria-labelledby="b-yorum">
            <h2 id="b-yorum">Yorumlar ve yıldızlar</h2>
            <Yorumlar okulId={o.yorumOkulId} kurumKodu={o.kurum_kodu} yorumlar={o.yorumlar} />
          </section>

          <section className="box ol-kutu" aria-label="Eksik ya da yanlış bilgi bildir">
            <BilgiBildir okulId={o.yorumOkulId} />
          </section>

        </div>
      </div>
    </>
  );
}

function LgsGecmisi({ o }: { o: OkulDetay }) {
  const satirlar = o.sonuclar.filter((r) => r.taban_yuzdelik != null);
  if (!satirlar.length) return (
      <p style={{ color: "var(--mut)" }}>
        {yetenekSinavli(o) ? "Bu okul öğrencilerini LGS puanıyla değil yetenek sınavıyla alıyor." : "Bu okul için henüz LGS sonucu yok."}
      </p>
    );
  const ust = Math.max(...satirlar.map((r) => r.taban_yuzdelik!)) * 1.1;
  return (
    <>
      <p style={{ color: "var(--mut)", fontSize: 14 }}>Yüzdelik ne kadar küçükse okula girmek o kadar zor.</p>
      {satirlar.map((r) => (
        <div className="hb" key={r.yil}>
          <span>{r.yil}</span>
          <div className="tr"><i style={{ width: `${(r.taban_yuzdelik! / ust) * 100}%` }} /></div>
          <b>%{sayi(r.taban_yuzdelik!)}</b>
          <small>
            {r.taban_puan != null ? `Taban puan ${sayi(r.taban_puan, 4)}` : "Taban puan yok"}
            {r.kontenjan != null ? ` · ${r.kontenjan} kontenjan` : ""}
          </small>
        </div>
      ))}
    </>
  );
}

function UniversiteDereceleri({ liste }: { liste: UniversiteYerlesmesi[] }) {
  if (!liste.length)
    return <p style={{ color: "var(--mut)" }}>Bu okul için henüz üniversite yerleştirme bilgisi eklenmedi.</p>;
  const yillar = [...new Set(liste.map((x) => x.yil))];
  const kaynak = liste.find((x) => x.kaynak_url)?.kaynak_url;
  return (
    <>
      <p style={{ color: "var(--mut)", fontSize: 14 }}>Okulun kendi sitesinde yayımladığı yerleştirme listelerinden öne çıkanlar.</p>
      <div className="uy">
        {yillar.map((yil) => (
          <div key={yil}>
            <h3>{yil} mezunları</h3>
            <ul>
              {liste.filter((x) => x.yil === yil).map((x) => (
                <li key={`${x.universite}-${x.program}`}>
                  {x.universite} – {x.program}
                  {x.ogrenci_sayisi > 1 && <span className="c">{x.ogrenci_sayisi} öğrenci</span>}
                  {x.basari_sirasi && <span className="c">başarı sırası {x.basari_sirasi.toLocaleString("tr-TR")}</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {kaynak && (
        <p style={{ marginTop: 14 }}>
          <a href={kaynak} target="_blank" rel="noopener noreferrer">Okulun tam yerleştirme listesi →</a>
        </p>
      )}
    </>
  );
}

function OkulHakkinda({ o }: { o: OkulDetay }) {
  const ogrenim = [
    o.ogrenim_suresi ? `${o.ogrenim_suresi} yıl` : null,
    o.cinsiyet ? CINSIYET[o.cinsiyet] : null,
    o.pansiyon == null ? null : o.pansiyon ? "Pansiyonlu" : "Pansiyon yok",
  ].filter(Boolean).join(" · ");
  const harita = o.lat != null && o.lng != null
    ? `https://www.google.com/maps/search/?api=1&query=${o.lat},${o.lng}${o.google_place_id ? `&query_place_id=${o.google_place_id}` : ""}`
    : null;
  const satirlar: [string, React.ReactNode][] = [
    ["Adres", o.adres],
    ["Konum", o.lat != null && o.lng != null ? (
      <>
        <span className="sayi">{o.lat.toFixed(5)}° K, {o.lng.toFixed(5)}° D</span>
        {KONUM_KAYNAGI[o.konum_kaynagi ?? ""] && <small className="konum-kay"> · {KONUM_KAYNAGI[o.konum_kaynagi!]}</small>}
      </>
    ) : null],
    ["Telefon", o.telefon ? <a href={`tel:${o.telefon.replace(/[^\d+]/g, "")}`}>{o.telefon}</a> : null],
    ["Öğrenim", ogrenim || null],
    ["Yabancı dil", o.yabanci_dil],
  ];
  const dolu = satirlar.filter(([, v]) => v);
  return (
    <>
      {dolu.length ? (
        <div className="ab">
          {dolu.map(([k, v]) => <div key={k}><span>{k}</span><span className="d">{v}</span></div>)}
        </div>
      ) : (
        <p style={{ color: "var(--mut)" }}>Okul bilgileri henüz eklenmedi.</p>
      )}
      {o.ozellikler.length > 0 && (
        <div className="pills">{o.ozellikler.map((x) => <span key={x}>{x}</span>)}</div>
      )}
      <div className="lb">
        {sosyalHesaplar(o.site, o.instagram).map(([ad, u]) => (
          <a key={ad} className="btn" href={u} target="_blank" rel="noopener noreferrer">{ad}</a>
        ))}
        {harita && <a className="btn gh" href={harita} target="_blank" rel="noopener noreferrer">Google Haritalar&apos;da aç</a>}
        {o.web && <a className="btn gh" href={o.web} target="_blank" rel="noopener noreferrer">Okul sitesi</a>}
      </div>
    </>
  );
}

/** Son üç öğretim yılının haberleri: ilk 4'ü açık, kalanı "tümünü göster" altında. */
function Projeler({ liste }: { liste: Proje[] }) {
  const satir = (p: Proje) => (
    <li key={p.url}>
      <a href={p.url} target="_blank" rel="noopener noreferrer">{p.ad}</a> <small>{ayYil(p.tarih)}</small>
      {kisiYazi(p.kisi) && <small className="pj-k">{kisiYazi(p.kisi)}</small>}
      {p.alan && <small className="pj-k">Alan: {p.alan.join(", ")}</small>}
      {p.derece && <small className="pj-d">🏅 {p.derece}</small>}
    </li>
  );
  return (
    <>
      <small className="ol-bil">Son 3 yılda okulun sitesinde {liste.length} haber:</small>
      <ul className="pj">{liste.slice(0, 4).map(satir)}</ul>
      {liste.length > 4 && (
        <details><summary>Tümünü göster ({liste.length})</summary><ul className="pj">{liste.slice(4).map(satir)}</ul></details>
      )}
    </>
  );
}

function Olanaklar({ site }: { site: OkulSitesi | null }) {
  if (!site)
    return (
      <p style={{ color: "var(--mut)" }}>
        Bu okulun sitesinden henüz bilgi alınamadı. Spor, Erasmus, eTwinning gibi olanakları okulun kendisine sormanı öneririz.
      </p>
    );
  const g = guncellik(site);
  const oran = ogretmenBasina(site);
  const d = site.durum;
  const sayilar: [string, number | string | undefined][] = [
    ["Öğrenci", d["Öğrenci"]],
    ["Öğretmen", d["Öğretmen"]],
    ["Öğretmen başına öğrenci", oran != null ? sayi(oran, 1) : undefined],
    ["Derslik", d["Derslik"]],
    ["Kütüphanede kitap", d["Kütüphane Kitap Sayısı"]],
  ];
  const sporlar = Object.keys(site.sporlar);
  const fiziki = Object.entries(site.fiziki);
  const bilgiler = Object.entries(site.bilgiler).filter(([k]) => k !== "Yabancı Dil");
  const belgeler = Object.entries(site.belgeler).filter(([k]) => !(SOSYAL_ADLARI as readonly string[]).includes(k));
  const adres = `https://${site.host}.meb.k12.tr`;
  return (
    <>
      <div className="ol-say">
        {sayilar.filter(([, v]) => v != null).map(([k, v]) => (
          <div key={k}><b>{typeof v === "number" ? v.toLocaleString("tr-TR") : v}</b><span>{k}</span></div>
        ))}
      </div>

      <h3 className="ol-h">Programlar ve etkinlikler</h3>
      <ul className="ol-prg">
        {PROGRAMLAR.map((p) => {
          const k = site.programlar[p.ad];
          return (
            <li key={p.ad} className={k ? "var" : "yok"}>
              <span className="ol-i" aria-hidden>{k ? "✓" : "–"}</span>
              <span>
                <b>{p.ad}{!k && ": Yok*"}</b> <small>{p.aciklama}</small>
                {k?.projeler?.length ? (
                  <Projeler liste={k.projeler} />
                ) : k ? (
                  <details><summary>Okulun sitesinde nerede geçiyor?</summary><q>{k.kanit}</q> <small>({k.sayfa})</small></details>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>

      <h3 className="ol-h">Spor takımları ve etkinlikleri</h3>
      {sporlar.length ? (
        <div className="pills">{sporlar.map((x) => <span key={x}>{x}</span>)}</div>
      ) : (
        <p className="ol-bil">Yok*</p>
      )}

      {fiziki.length > 0 && (
        <>
          <h3 className="ol-h">Okulda neler var?</h3>
          <div className="pills">
            {fiziki.map(([k, v]) => <span key={k}>{k}{v > 1 ? ` ×${v}` : ""}</span>)}
          </div>
        </>
      )}

      {bilgiler.length > 0 && (
        <details className="ol-detay">
          <summary>Okulun kendi yazdıkları ({bilgiler.length})</summary>
          <div className="ab">
            {bilgiler.map(([k, v]) => <div key={k}><span>{k}</span><span className="d">{v}</span></div>)}
          </div>
        </details>
      )}

      <p className="ol-kaynak">
        {YOK_ACIKLAMASI}
        <br />
        Bu bilgiler okulun kendi sitesinden (<a href={adres} target="_blank" rel="noopener noreferrer">{site.host}.meb.k12.tr</a>){" "}
        {new Date(site.okundu).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })} tarihinde
        otomatik okundu.
        {g && (
          <span className={g.eski ? "ol-eski" : undefined}>
            {" "}Site en son {g.yazi} ayında güncellenmiş{g.eski ? "; bilgiler eski olabilir." : "."}
          </span>
        )}
        {belgeler.length > 0 && (
          <span className="ol-belge">
            {belgeler.map(([k, u]) => <a key={k} href={u} target="_blank" rel="noopener noreferrer">{k} →</a>)}
          </span>
        )}
      </p>
    </>
  );
}
