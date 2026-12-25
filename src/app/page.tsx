import Giris from "@/components/Giris";
import HesapDaveti from "@/components/HesapDaveti";
import TercihRobotu from "@/components/TercihRobotu";
import { ilceMerkezleri, tumOkullar } from "@/lib/veri";

// Okul verisi yılda birkaç kez değişir, yıldızlar daha sık: sayfa en geç 10 dakikada bir yenilenir.
export const revalidate = 600;

export default async function AnaSayfa() {
  const [okullar, ilceler] = await Promise.all([tumOkullar(), ilceMerkezleri()]);

  if (okullar.durum !== "tamam") {
    return (
      <main className="band">
        <div className="wrap uyari">
          {okullar.durum === "ayar-yok" ? (
            <>
              <h2>Supabase bağlantısı yok</h2>
              <p>
                <code>.env.example</code> dosyasını <code>.env.local</code> adıyla kopyalayıp Supabase
                adresini ve anahtarını yazın, sonra sunucuyu yeniden başlatın.
              </p>
            </>
          ) : (
            <>
              <h2>Okul listesi yüklenemedi</h2>
              <p>Lütfen biraz sonra tekrar deneyin.</p>
              <p><small>Hata: <code>{okullar.mesaj}</code></small></p>
            </>
          )}
        </div>
      </main>
    );
  }

  return (
    <>
      <Giris />
      <HesapDaveti />
      <TercihRobotu okullar={okullar.veri} ilceler={ilceler} />
    </>
  );
}
