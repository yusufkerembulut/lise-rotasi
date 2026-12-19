"use client";
/**
 * Okul sayfasındaki yorumlar: liste (sunucudan, önbellekli) + yazma/düzenleme formu (tarayıcıdan).
 * Kurallar veritabanında (RLS): yalnızca giriş yapan yazar, herkes okula tek yorum, 1–5 yıldız,
 * 10–2000 karakter. Yorum okulun en küçük id'li programına yazılır; tüm programlar paylaşır.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { yorumDegisti } from "@/app/okul/[kod]/eylemler";
import { useOturum } from "@/lib/hesap";
import { tarayiciIstemcisi } from "@/lib/supabase/tarayici";
import { yildizlar } from "@/lib/tercih";
import type { Yorum } from "@/lib/tipler";

const ILISKI: [string, string][] = [["ogrenci", "Öğrencisiyim"], ["mezun", "Mezunuyum"], ["veli", "Velisiyim"], ["diger", "Diğer"]];
const ILISKI_ETIKET: Record<string, string> = { ogrenci: "Öğrenci", mezun: "Mezun", veli: "Veli", diger: "" };
const YILDIZ_AD = ["", "Hiç memnun değilim", "Memnun değilim", "Fena değil", "Memnunum", "Çok memnunum"];

type Benim = { id: number; yildiz: number; metin: string; iliski: string | null; gizli: boolean };

function tarih(iso: string) {
  return new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
}

export default function Yorumlar({ okulId, kurumKodu, yorumlar }: { okulId: number; kurumKodu: string; yorumlar: Yorum[] }) {
  const [oturum] = useOturum();
  const yol = usePathname();
  const [benim, setBenim] = useState<Benim | null | undefined>(undefined);
  const [benimIdler, setBenimIdler] = useState<Set<number>>(new Set());
  const [duzenle, setDuzenle] = useState(false);
  const [yildiz, setYildiz] = useState(0);
  const [metin, setMetin] = useState("");
  const [iliski, setIliski] = useState("");
  const [mesgul, setMesgul] = useState(false);
  const [mesaj, setMesaj] = useState<{ tur: "ok" | "hata"; yazi: string } | null>(null);
  const [bildirilen, setBildirilen] = useState<Set<number>>(new Set());
  const [silinen, setSilinen] = useState<number | null>(null);

  const kullaniciId = oturum.durum === "var" ? oturum.kullanici.id : null;

  // Kendi yorumunu (gizlenmiş olsa bile) veritabanından oku.
  useEffect(() => {
    if (!kullaniciId) return void setBenim(null);
    const db = tarayiciIstemcisi();
    db.from("yorumlar").select("id, yildiz, metin, iliski, gizli").eq("okul_id", okulId).eq("user_id", kullaniciId)
      .maybeSingle<Benim>()
      .then(({ data }) => {
        setBenim(data ?? null);
        if (data) {
          setYildiz(data.yildiz);
          setMetin(data.metin);
          setIliski(data.iliski ?? "");
        }
      });
    // Aynı okulun başka programına eski bir yorumu varsa listede onu da "senin" diye işaretle.
    db.from("yorumlar").select("id").eq("user_id", kullaniciId)
      .then(({ data }) => setBenimIdler(new Set((data ?? []).map((x) => x.id as number))));
  }, [kullaniciId, okulId]);

  async function gonder(e: React.FormEvent) {
    e.preventDefault();
    if (!kullaniciId) return;
    const temiz = metin.trim();
    if (!yildiz) return setMesaj({ tur: "hata", yazi: "Önce 1–5 arası yıldız seç." });
    if (temiz.length < 10) return setMesaj({ tur: "hata", yazi: "Yorum en az 10 karakter olmalı." });
    setMesgul(true);
    setMesaj(null);
    const db = tarayiciIstemcisi();
    const alanlar = { yildiz, metin: temiz, iliski: iliski || null };
    const sonuc = benim
      ? await db.from("yorumlar").update(alanlar).eq("id", benim.id).select("id, yildiz, metin, iliski, gizli").single<Benim>()
      : await db.from("yorumlar").insert({ ...alanlar, okul_id: okulId }).select("id, yildiz, metin, iliski, gizli").single<Benim>();
    setMesgul(false);
    if (sonuc.error) {
      const m = sonuc.error.message;
      return setMesaj({
        tur: "hata",
        yazi: /duplicate|unique/i.test(m) ? "Bu okula zaten bir yorumun var; sayfayı yenileyip onu düzenleyebilirsin."
          : /foreign key|profil/i.test(m) ? "Önce görünen adını seçmelisin."
          : "Yorum kaydedilemedi, lütfen tekrar dene.",
      });
    }
    setBenim(sonuc.data);
    setBenimIdler((s) => new Set(s).add(sonuc.data.id));
    setDuzenle(false);
    setMesaj({ tur: "ok", yazi: benim ? "Yorumun güncellendi." : "Teşekkürler! Yorumun eklendi." });
    yorumDegisti(kurumKodu).catch(() => {});
  }

  async function sil() {
    if (!benim || !confirm("Yorumunu silmek istediğine emin misin?")) return;
    setMesgul(true);
    const { error } = await tarayiciIstemcisi().from("yorumlar").delete().eq("id", benim.id);
    setMesgul(false);
    if (error) return setMesaj({ tur: "hata", yazi: "Yorum silinemedi, lütfen tekrar dene." });
    setSilinen(benim.id);
    setBenim(null);
    setYildiz(0);
    setMetin("");
    setIliski("");
    setMesaj({ tur: "ok", yazi: "Yorumun silindi." });
    yorumDegisti(kurumKodu).catch(() => {});
  }

  async function bildir(id: number) {
    const neden = prompt("Bu yorumda ne sorun var? (hakaret, kişisel bilgi, reklam…)");
    if (neden == null) return;
    const { error } = await tarayiciIstemcisi().from("yorum_bildirimleri").insert({ yorum_id: id, neden: neden.slice(0, 500) || null });
    if (!error || /duplicate|unique/i.test(error.message)) setBildirilen((s) => new Set(s).add(id));
  }

  // Sunucudaki liste birkaç dakika önbellekte kalır; kendi yeni yorumun hemen görünsün diye üste eklenir.
  const liste = yorumlar.filter((y) => y.id !== benim?.id && y.id !== silinen);

  const form = (
    <form className="cf" onSubmit={gonder}>
      <div className="rate" role="radiogroup" aria-label="Yıldız">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={yildiz === n} aria-label={`${n} yıldız: ${YILDIZ_AD[n]}`}
            className={n <= yildiz ? "on" : undefined} onClick={() => setYildiz(n)}>★</button>
        ))}
        {yildiz > 0 && <span className="yr-yad">{YILDIZ_AD[yildiz]}</span>}
      </div>
      <label className="yr-etiket" htmlFor="yr-iliski">Bu okulla bağın</label>
      <select id="yr-iliski" className="yr-sec" value={iliski} onChange={(e) => setIliski(e.target.value)}>
        <option value="">Söylemek istemiyorum</option>
        {ILISKI.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <textarea aria-label="Yorumun" value={metin} onChange={(e) => setMetin(e.target.value)} maxLength={2000}
        placeholder="Öğretmenler, ortam, etkinlikler, ulaşım… Bu okulun öğrencisi, mezunu ya da velisiysen deneyimini yaz." />
      <div className="yr-say">{metin.trim().length} / 2000</div>
      <div className="lb">
        <button className="btn" disabled={mesgul}>{benim ? "Yorumu güncelle" : "Yorumu gönder"}</button>
        {benim && <button type="button" className="btn gh" onClick={() => setDuzenle(false)}>Vazgeç</button>}
      </div>
      <p className="lmsg">Hakaret, kişisel bilgi (ad-soyad, telefon) ve reklam içeren yorumlar gizlenir.</p>
    </form>
  );

  return (
    <>
      {oturum.durum === "yukleniyor" || (kullaniciId && benim === undefined) ? (
        <p className="lmsg">Yükleniyor…</p>
      ) : oturum.durum === "yok" ? (
        <div className="yr-giris">
          <p>Bu okulun öğrencisi, mezunu ya da velisi misin? Deneyimini yaz, yıldız ver.</p>
          <Link className="btn" href={`/giris?sonra=${encodeURIComponent(yol)}`}>Giriş yap ve yorum yaz</Link>
        </div>
      ) : !oturum.ad ? (
        <div className="yr-giris">
          <p>Yorum yazmadan önce görünen adını seçmelisin.</p>
          <Link className="btn" href={`/giris?sonra=${encodeURIComponent(yol)}`}>Adını seç</Link>
        </div>
      ) : benim && !duzenle ? (
        <div className="cm yr-benim">
          <div>
            <span className="st" aria-label={`${benim.yildiz} yıldız`}>{yildizlar(benim.yildiz)}</span>
            <p style={{ margin: "4px 0 0", whiteSpace: "pre-line" }}>{benim.metin}</p>
            <small style={{ color: "var(--mut)" }}>
              Senin yorumun · {oturum.ad}
              {benim.gizli && <b className="yr-gizli"> · Kurallara uymadığı için gizlendi; yalnızca sen görüyorsun</b>}
            </small>
            <div className="yr-dugme">
              <button type="button" onClick={() => setDuzenle(true)}>Düzenle</button>
              <button type="button" onClick={sil} disabled={mesgul}>Sil</button>
            </div>
          </div>
        </div>
      ) : (
        form
      )}
      {mesaj && <p className={mesaj.tur === "ok" ? "yr-ok" : "gr-hata"} role="status">{mesaj.yazi}</p>}

      <div className="cm">
        {liste.length === 0 && !benim ? (
          <p style={{ color: "var(--mut)", margin: 0 }}>Bu okul için henüz yorum yok. İlk yorumu sen yaz.</p>
        ) : (
          liste.map((y) => (
            <div key={y.id}>
              <span className="st" aria-label={`${y.yildiz} yıldız`}>{yildizlar(y.yildiz)}</span>
              <p style={{ margin: "4px 0 0", whiteSpace: "pre-line" }}>{y.metin}</p>
              <small style={{ color: "var(--mut)" }}>
                {y.profiller?.gorunen_ad ?? "Kullanıcı"}
                {y.iliski && ILISKI_ETIKET[y.iliski] ? ` · ${ILISKI_ETIKET[y.iliski]}` : ""} · {tarih(y.created_at)}
                {y.updated_at.slice(0, 10) !== y.created_at.slice(0, 10) ? " (düzenlendi)" : ""}
              </small>
              {kullaniciId && !benimIdler.has(y.id) && (
                <div className="yr-dugme">
                  {bildirilen.has(y.id)
                    ? <span>Bildirdin, teşekkürler.</span>
                    : <button type="button" onClick={() => bildir(y.id)}>Bildir</button>}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </>
  );
}
