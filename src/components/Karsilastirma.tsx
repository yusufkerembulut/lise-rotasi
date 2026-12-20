"use client";
/** İşaretlenen okulları öğrencinin seçtiği ölçütlere göre sıralar ve yan yana gösterir. */
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import KonumSecici from "./KonumSecici";
import { DEPO, depoOku, depoYaz } from "@/lib/depo";
import {
  OLCUTLER, karsilastir, olcutBul, olcutEngeli, puanDegisimi,
  type Baglam, type KarsiOkul, type OlcutKodu,
} from "@/lib/karsilastir";
import { useKonum } from "@/lib/konum";
import { tarayiciIstemcisi } from "@/lib/supabase/tarayici";
import { durum, kmYazi, programYazi, sayi, tahminiYol } from "@/lib/tercih";
import { PROGRAMLAR, SITE_ALANLARI, guncellik } from "@/lib/olanak";
import { OKUL_ALANLARI, type IlceMerkezi, type LgsSonucu, type OkulOzet, type OkulSitesi } from "@/lib/tipler";

type Yukleme =
  | { durum: "bekliyor" }
  | { durum: "az"; sayi: number }
  | { durum: "hata"; mesaj: string }
  | { durum: "tamam"; okullar: KarsiOkul[] };

async function okullariGetir(kodlar: string[]): Promise<KarsiOkul[]> {
  const db = tarayiciIstemcisi();
  const o = await db.from("okul_ozet").select(OKUL_ALANLARI).in("kurum_kodu", kodlar).returns<OkulOzet[]>();
  if (o.error) throw new Error(o.error.message);
  const ids = o.data.map((x) => x.id);
  const s = await db
    .from("lgs_sonuclari")
    .select("okul_id, yil, taban_puan, taban_yuzdelik, kontenjan")
    .in("okul_id", ids)
    .order("yil", { ascending: false })
    .returns<(LgsSonucu & { okul_id: number })[]>();
  if (s.error) throw new Error(s.error.message);
  const hostlar = [...new Set(o.data.map((x) => x.meb_site).filter((h): h is string => !!h))];
  const site = hostlar.length
    ? await db.from("okul_siteleri").select(SITE_ALANLARI).in("host", hostlar).returns<OkulSitesi[]>()
    : { data: [] as OkulSitesi[], error: null };
  if (site.error) throw new Error(site.error.message);
  const siteler = new Map(site.data.map((x) => [x.host, x]));
  const kodaGore = new Map(o.data.map((x) => [x.kurum_kodu, x]));
  // Tercih listesindeki sırayı koru.
  return kodlar
    .map((k) => kodaGore.get(k))
    .filter((x): x is OkulOzet => !!x)
    .map((x) => ({
      ...x,
      gecmis: s.data.filter((r) => r.okul_id === x.id),
      site: (x.meb_site && siteler.get(x.meb_site)) || null,
    }));
}

/** Satırdaki en iyi değerlerin sırası; hepsi eşitse ya da değer yoksa boş. */
function enIyiler(degerler: (number | null)[], buyukIyi: boolean): Set<number> {
  const var_ = degerler.filter((v): v is number => v != null);
  if (new Set(var_).size < 2) return new Set();
  const hedef = buyukIyi ? Math.max(...var_) : Math.min(...var_);
  return new Set(degerler.flatMap((v, i) => (v === hedef ? [i] : [])));
}

export default function Karsilastirma({ ilceler }: { ilceler: IlceMerkezi[] }) {
  const [yukleme, setYukleme] = useState<Yukleme>({ durum: "bekliyor" });
  const [yuzdelik, setYuzdelik] = useState<number | null>(null);
  const [secili, setSecili] = useState<OlcutKodu[] | null>(null);
  const [konum] = useKonum();

  useEffect(() => {
    const g = depoOku<{ yuzdelik?: string }>(DEPO.girdi, {});
    const y = g.yuzdelik?.trim() ? Number(g.yuzdelik.replace(",", ".")) : NaN;
    const yd = Number.isNaN(y) ? null : y;
    setYuzdelik(yd);
    const kayitli = depoOku<OlcutKodu[] | null>(DEPO.olcutler, null);
    setSecili(
      Array.isArray(kayitli)
        ? kayitli.filter((k) => OLCUTLER.some((o) => o.kod === k))
        : yd != null ? ["sans", "puan"] : ["puan"],
    );

    const kodlar = depoOku<string[]>(DEPO.tercihler, []);
    if (kodlar.length < 2) {
      setYukleme({ durum: "az", sayi: kodlar.length });
      return;
    }
    okullariGetir(kodlar)
      .then((okullar) => setYukleme({ durum: "tamam", okullar }))
      .catch((e: Error) => setYukleme({ durum: "hata", mesaj: e.message }));
  }, []);

  useEffect(() => {
    if (secili) depoYaz(DEPO.olcutler, secili);
  }, [secili]);

  const b: Baglam = useMemo(() => ({ yuzdelik, konum }), [yuzdelik, konum]);
  const okullar = yukleme.durum === "tamam" ? yukleme.okullar : [];
  const olcutler = secili ?? [];
  const gecerli = olcutler.filter((k) => !olcutEngeli(k, okullar, b));
  const sonuclar = useMemo(() => karsilastir(okullar, olcutler, b), [okullar, olcutler, b]);
  // Seçim yoksa tercih sırası, varsa sonuç sırası.
  const sutunlar = gecerli.length ? sonuclar.map((s) => s.okul) : okullar;

  const dokun = (k: OlcutKodu) =>
    setSecili((l) => (l ?? []).includes(k) ? (l ?? []).filter((x) => x !== k) : [...(l ?? []), k]);

  return (
    <>
      <header className="band dh">
        <div className="wrap">
          <Link className="back" href="/">← Listeye dön</Link>
          <h1>Listemi karşılaştır</h1>
          <p className="loc">
            {yukleme.durum === "tamam"
              ? `İşaretlediğin ${okullar.length} okulu senin için önemli olana göre sıralayalım.`
              : "İşaretlediğin okulları senin için önemli olana göre sıralayalım."}
          </p>
        </div>
      </header>

      <main className="band">
        <div className="wrap ks">
          {yukleme.durum === "bekliyor" && <p className="lmsg" role="status">Okullar yükleniyor…</p>}
          {yukleme.durum === "hata" && (
            <div className="uyari">
              <h2>Okullar yüklenemedi</h2>
              <p>Lütfen biraz sonra tekrar dene.</p>
              <p><small>Hata: <code>{yukleme.mesaj}</code></small></p>
            </div>
          )}
          {yukleme.durum === "az" && (
            <div className="uyari">
              <h2>Karşılaştırmak için en az 2 okul işaretle</h2>
              <p>
                Şu an listende {yukleme.sayi} okul var. Ana sayfadaki tablodan okulların yanındaki
                yuvarlaklara dokunarak okul ekleyebilirsin.
              </p>
              <Link className="btn" href="/">Okul seçmeye dön</Link>
            </div>
          )}

          {yukleme.durum === "tamam" && (
            <>
              <section className="box" aria-labelledby="ks-olcut">
                <h2 id="ks-olcut">Senin için ne önemli?</h2>
                <p className="ks-ip">
                  Önem sırasına göre dokun: <b>ilk seçtiğin en önemlisi</b> sayılır. Tekrar dokunursan çıkar.
                </p>
                <div className="ks-secim">
                  {OLCUTLER.map((o) => {
                    const sira = olcutler.indexOf(o.kod);
                    const engel = olcutEngeli(o.kod, okullar, b);
                    // Yakınlık seçilince konum seçici açılır; okul konumu yoksa seçilemez.
                    const konumBekliyor = o.kod === "yakin" && okullar.some((x) => x.lat != null);
                    return (
                      <button key={o.kod} type="button" className="ks-ol" aria-pressed={sira >= 0}
                        disabled={!!engel && sira < 0 && !konumBekliyor}
                        onClick={() => dokun(o.kod)}>
                        <i aria-hidden="true">{sira >= 0 ? sira + 1 : "+"}</i>
                        <span>
                          {o.ad}
                          {engel && <small>{engel}</small>}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {olcutler.includes("yakin") && !konum && okullar.some((o) => o.lat != null) && (
                  <div className="konum-kutu"><KonumSecici ilceler={ilceler} /></div>
                )}
                {olcutler.length > 0 && (
                  <button type="button" className="chip clr" onClick={() => setSecili([])}>Seçimleri temizle</button>
                )}
              </section>

              <section className="box" aria-labelledby="ks-sonuc">
                <h2 id="ks-sonuc">Sonuç</h2>
                {gecerli.length === 0 ? (
                  <p className="lmsg">Yukarıdan en az bir ölçüt seç; okulları ona göre sıralayalım.</p>
                ) : (
                  <>
                    <p className="ks-ip">
                      Sıralama: {gecerli.map((k, i) => `${i + 1}. ${olcutBul(k).ad.toLocaleLowerCase("tr")}`).join(" · ")}
                    </p>
                    <ol className="ks-liste">
                      {sonuclar.map((s, i) => {
                        const d = durum(s.okul, yuzdelik);
                        return (
                          <li key={s.okul.id}>
                            <span className="n">{i + 1}</span>
                            <div>
                              <Link href={`/okul/${encodeURIComponent(s.okul.kurum_kodu)}`}>{s.okul.ad}</Link>
                              <small>
                                {programYazi(s.okul) ? `${programYazi(s.okul)} · ` : ""}{s.okul.ilce}, {s.okul.il}
                                {d.kod >= 0 && <> <span className={`tag t${d.kod}`}>{d.ad}</span></>}
                              </small>
                              <div className="ks-bar" aria-hidden="true"><i style={{ width: `${s.skor}%` }} /></div>
                              {s.enIyiler.length > 0 && (
                                <div className="ks-art">{s.enIyiler.map((e) => <span key={e}>✓ {e}</span>)}</div>
                              )}
                            </div>
                            <b className="ks-skor" aria-label={`Uyum puanı 100 üzerinden ${s.skor}`}>
                              {s.skor}<small>/100</small>
                            </b>
                          </li>
                        );
                      })}
                    </ol>
                    {yuzdelik != null && sonuclar[0] && durum(sonuclar[0].okul, yuzdelik).kod >= 2 && (
                      <p className="ks-uyari">
                        Dikkat: ilk sıradaki okul senin yüzdelik dilimine göre {durum(sonuclar[0].okul, yuzdelik).ad.toLocaleLowerCase("tr")}.
                        Listende güvenli okullar da olsun.
                      </p>
                    )}
                    <p className="tip">
                      Uyum puanı yalnızca bu listedeki okulların birbirine göre durumunu gösterir. Okul hakkında
                      karar vermeden önce okulu ziyaret etmeni, öğrencileri ve öğretmenleriyle konuşmanı öneririz.
                    </p>
                  </>
                )}
              </section>

              <section aria-labelledby="ks-tablo">
                <h2 id="ks-tablo" className="ks-baslik">Yan yana</h2>
                <p className="ks-ip">Her satırda listenin en iyisi <span className="ks-iyi">yeşil</span> görünür.</p>
                <YanYana okullar={sutunlar} b={b} />
              </section>
            </>
          )}
        </div>
      </main>
    </>
  );
}

function YanYana({ okullar, b }: { okullar: KarsiOkul[]; b: Baglam }) {
  const yillar = [...new Set(okullar.flatMap((o) => o.gecmis.map((s) => s.yil)))].sort((x, y) => y - x);
  const satir = (
    baslik: string,
    hucre: (o: KarsiOkul) => ReactNode,
    sayisal?: { deger: (o: KarsiOkul) => number | null; buyukIyi: boolean },
  ) => {
    const iyi = sayisal ? enIyiler(okullar.map(sayisal.deger), sayisal.buyukIyi) : new Set<number>();
    return (
      <tr key={baslik}>
        <th scope="row">{baslik}</th>
        {okullar.map((o, i) => (
          <td key={o.id} className={iyi.has(i) ? "ks-iyi" : undefined}>{hucre(o)}</td>
        ))}
      </tr>
    );
  };
  const yilPuani = (o: KarsiOkul, yil: number) => o.gecmis.find((s) => s.yil === yil)?.taban_puan ?? null;
  const uzaklikVar = okullar.some((o) => tahminiYol(b.konum, o) != null);
  const siteVar = okullar.some((o) => o.site);

  return (
    <div className="ks-kay" tabIndex={0} role="region" aria-label="Okulların yan yana karşılaştırması">
      <table className="ks-t" style={{ "--n": okullar.length } as React.CSSProperties}>
        <thead>
          <tr>
            <td />
            {okullar.map((o) => (
              <th key={o.id} scope="col">
                <Link href={`/okul/${encodeURIComponent(o.kurum_kodu)}`}>{o.ad}</Link>
                <small>{o.ilce}, {o.il}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {satir("Okul türü", (o) => o.tur)}
          {satir("Program", (o) => programYazi(o) || "–")}
          {satir("Senin durumun", (o) => {
            const d = durum(o, b.yuzdelik);
            return d.kod >= 0 ? <span className={`tag t${d.kod}`}>{d.ad}</span> : "–";
          }, { deger: (o) => olcutBul("sans").deger(o, b), buyukIyi: true })}
          {satir(`Taban puanı${okullar[0]?.yil ? ` (${okullar[0].yil})` : ""}`,
            (o) => (o.taban_puan != null ? sayi(o.taban_puan, 4) : "–"),
            { deger: (o) => o.taban_puan, buyukIyi: true })}
          {satir("Başarı yüzdesi", (o) => (o.taban_yuzdelik != null ? `%${sayi(o.taban_yuzdelik)}` : "–"),
            { deger: (o) => o.taban_yuzdelik, buyukIyi: false })}
          {satir("Kontenjan", (o) => o.kontenjan ?? "–", { deger: (o) => o.kontenjan, buyukIyi: true })}
          {yillar.slice(1).map((yil) =>
            satir(`${yil} puanı`, (o) => {
              const p = yilPuani(o, yil);
              return p != null ? sayi(p, 4) : "–";
            }, { deger: (o) => yilPuani(o, yil), buyukIyi: true }),
          )}
          {satir("Puan değişimi", (o) => olcutBul("yukselis").yaz(o, b),
            { deger: (o) => puanDegisimi(o)?.fark ?? null, buyukIyi: true })}
          {uzaklikVar && satir("Evine uzaklık", (o) => {
            const km = tahminiYol(b.konum, o);
            if (km == null) return "–";
            return o.konum_kaynagi === "ilce_merkezi" ? `≈ ${kmYazi(km)} (ilçe merkezine göre)` : kmYazi(km);
          }, { deger: (o) => tahminiYol(b.konum, o), buyukIyi: false })}
          {satir("Öğrenci yıldızı", (o) => olcutBul("yildiz").yaz(o, b),
            { deger: (o) => (o.yorum_sayisi ? o.yildiz : null), buyukIyi: true })}
          {satir("Pansiyon", (o) => (o.pansiyon == null ? "–" : o.pansiyon ? "Var" : "Yok"))}
          {siteVar && (
            <>
              {satir("Öğretmen başına öğrenci", (o) => olcutBul("ogretmen").yaz(o, b),
                { deger: (o) => olcutBul("ogretmen").deger(o, b), buyukIyi: false })}
              {satir("Proje ve etkinlikler", (o) => olcutBul("olanak").yaz(o, b),
                { deger: (o) => olcutBul("olanak").deger(o, b), buyukIyi: true })}
              {PROGRAMLAR.map((p) =>
                satir(p.ad, (o) => (!o.site ? "bilinmiyor" : o.site.programlar[p.ad] ? <span className="ks-var">✓ Var</span> : "Okulun sitesinde geçmiyor")),
              )}
              {satir("Spor takımları", (o) => {
                if (!o.site) return "bilinmiyor";
                const sp = Object.keys(o.site.sporlar);
                return sp.length ? sp.join(", ") : "Okulun sitesinde geçmiyor";
              })}
              {satir("Site en son güncellendi", (o) => {
                const g = o.site && guncellik(o.site);
                return g ? <span className={g.eski ? "ol-eski" : undefined}>{g.yazi}</span> : "–";
              })}
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}
