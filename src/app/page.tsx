import { sunucuIstemcisi } from "@/lib/supabase/sunucu";
import type { OkulOzet } from "@/lib/tipler";

// 1. adım: kurulum kontrolü. 2. adımda prototipteki liste ekranı buraya gelecek.
export const dynamic = "force-dynamic";

export default async function AnaSayfa() {
  const supabase = await sunucuIstemcisi();

  let icerik: React.ReactNode;
  if (!supabase) {
    icerik = (
      <div className="uyari">
        <h2>Supabase bağlantısı yok</h2>
        <p>
          <code>.env.example</code> dosyasını <code>.env.local</code> adıyla kopyalayıp Supabase
          adresini ve anahtarını yazın, sonra sunucuyu yeniden başlatın.
        </p>
      </div>
    );
  } else {
    const { data, error } = await supabase
      .from("okul_ozet")
      .select("id, ad, il, ilce, tur, taban_puan, taban_yuzdelik, yil, ornek")
      .order("taban_yuzdelik", { ascending: true, nullsFirst: false })
      .returns<OkulOzet[]>();
    icerik = error ? (
      <div className="uyari">
        <h2>Veritabanına ulaşıldı ama sorgu başarısız</h2>
        <p>
          Tablolar kurulmamış olabilir: <code>supabase/migrations</code> klasöründeki dosyayı
          Supabase SQL Editor&apos;da çalıştırın. Hata: <code>{error.message}</code>
        </p>
      </div>
    ) : (
      <>
        <h2>Kurulum çalışıyor: {data.length} okul</h2>
        <ul className="kontrol">
          {data.map((o) => (
            <li key={o.id}>
              <span>
                {o.ad}
                {o.ornek && <span className="etiket">örnek veri</span>}
                <br />
                <small>
                  {o.ilce}, {o.il} · {o.tur}
                </small>
              </span>
              <small>
                {o.yil
                  ? `${o.yil}: ${Number(o.taban_puan).toLocaleString("tr-TR", { minimumFractionDigits: 4 })} · %${Number(o.taban_yuzdelik).toLocaleString("tr-TR", { minimumFractionDigits: 2 })}`
                  : "sonuç yok"}
              </small>
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <>
      <header className="band top">
        <div className="wrap">
          <h1>Geleceğimi Belirleyen Yardımcım</h1>
          <p>LGS Tercih Robotu: kurulum aşaması.</p>
        </div>
      </header>
      <main className="band">
        <div className="wrap">{icerik}</div>
      </main>
    </>
  );
}
