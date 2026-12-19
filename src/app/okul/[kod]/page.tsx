/** Ekran 3: okul sayfası. LGS geçmişi, üniversite dereceleri, okul bilgileri, uzaklık, yorumlar. */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import Durumum from "@/components/okul/Durumum";
import Uzaklik from "@/components/okul/Uzaklik";
import { PROGRAMLAR, guncellik, ogretmenBasina } from "@/lib/olanak";
import { programYazi, sayi, yildizlar } from "@/lib/tercih";
import type { OkulDetay, OkulSitesi, UniversiteYerlesmesi } from "@/lib/tipler";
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

const CINSIYET: Record<string, string> = { karma: "Kız/Erkek (karma)", kiz: "Kız", erkek: "Erkek" };
const ILISKI: Record<string, string> = { ogrenci: "Öğrenci", mezun: "Mezun", veli: "Veli", diger: "" };

function tarih(iso: string) {
  return new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
}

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
          <div className="loc">{o.ilce}, {o.il} · {o.bolge} · {o.tur}</div>
          <span className="st">
            {yildizlar(o.yorum_sayisi ? o.yildiz : 0)}
            <span> {o.yorum_sayisi ? `${sayi(o.yildiz, 1)} / 5 · ${o.yorum_sayisi} yorum` : "Henüz değerlendirme yok"}</span>
          </span>
          <div className="kf">
            <div><b>{o.taban_puan != null ? sayi(o.taban_puan, 4) : "–"}</b><span>LGS taban puanı{o.yil ? ` (${o.yil})` : ""}</span></div>
            <div><b>{o.taban_yuzdelik != null ? `%${sayi(o.taban_yuzdelik)}` : "–"}</b><span>Başarı yüzdesi</span></div>
            <div><b>{o.kontenjan ?? "–"}</b><span>Kontenjan</span></div>
            <div><b>{o.pansiyon == null ? "–" : o.pansiyon ? "Var" : "Yok"}</b><span>Pansiyon</span></div>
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
            <Uzaklik lat={o.lat} lng={o.lng} ilceler={ilceler} />
          </section>

          <section className="box" aria-labelledby="b-durum">
            <h2 id="b-durum">Senin durumun</h2>
            <Durumum kurumKodu={o.kurum_kodu} tabanYuzdelik={o.taban_yuzdelik} />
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
            <p className="lmsg">Yorum yazmak için üyelik yakında geliyor.</p>
            <div className="cm">
              {o.yorumlar.length === 0 ? (
                <p style={{ color: "var(--mut)", margin: 0 }}>Bu okul için henüz yorum yok.</p>
              ) : (
                o.yorumlar.map((y) => (
                  <div key={y.id}>
                    <span className="st" aria-label={`${y.yildiz} yıldız`}>{yildizlar(y.yildiz)}</span>
                    <p style={{ margin: "4px 0 0", whiteSpace: "pre-line" }}>{y.metin}</p>
                    <small style={{ color: "var(--mut)" }}>
                      {y.profiller?.gorunen_ad ?? "Kullanıcı"}
                      {y.iliski && ILISKI[y.iliski] ? ` · ${ILISKI[y.iliski]}` : ""} · {tarih(y.created_at)}
                    </small>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function LgsGecmisi({ o }: { o: OkulDetay }) {
  const satirlar = o.sonuclar.filter((r) => r.taban_yuzdelik != null);
  if (!satirlar.length) return <p style={{ color: "var(--mut)" }}>Bu okul için henüz LGS sonucu yok.</p>;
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
    ["Konum", o.lat != null && o.lng != null ? <span className="sayi">{o.lat.toFixed(5)}° K, {o.lng.toFixed(5)}° D</span> : null],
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
        {o.instagram && <a className="btn" href={o.instagram} target="_blank" rel="noopener noreferrer">Instagram</a>}
        {harita && <a className="btn gh" href={harita} target="_blank" rel="noopener noreferrer">Google Haritalar&apos;da aç</a>}
        {o.web && <a className="btn gh" href={o.web} target="_blank" rel="noopener noreferrer">Okul sitesi</a>}
      </div>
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
  const belgeler = Object.entries(site.belgeler);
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
                <b>{p.ad}</b> <small>{p.aciklama}</small>
                {k ? (
                  <details><summary>Sitede nerede geçiyor?</summary><q>{k.kanit}</q> <small>({k.sayfa})</small></details>
                ) : (
                  <small className="ol-bil">Sitede bulunamadı</small>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      <h3 className="ol-h">Spor takımları ve etkinlikleri</h3>
      {sporlar.length ? (
        <div className="pills">{sporlar.map((x) => <span key={x}>{x}</span>)}</div>
      ) : (
        <p className="ol-bil">Sitede spor bilgisi bulunamadı.</p>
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
        Bu bilgiler okulun kendi sitesinden (<a href={adres} target="_blank" rel="noopener noreferrer">{site.host}.meb.k12.tr</a>){" "}
        {new Date(site.okundu).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })} tarihinde
        otomatik okundu. Sitede yazmayan bir olanak okulda yine de olabilir.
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
