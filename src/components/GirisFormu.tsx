"use client";
/**
 * E-postayla şifresiz giriş. Supabase e-postaya bir giriş bağlantısı gönderir; bağlantı bu
 * sayfaya oturumla döner. E-posta şablonunda {{ .Token }} varsa 6 haneli kod da gelir ve
 * buraya yazılabilir (Supabase'in kendi e-posta servisinde şablon değiştirilemiyor).
 * Girişten sonra görünen ad yoksa sorulur; yorumlarda e-posta değil bu ad görünür.
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { hesaptanAyril } from "@/lib/depo";
import { guvenliYol, useOturum } from "@/lib/hesap";
import { epostaIstemcisi, girisBilgisiniAl, tarayiciIstemcisi } from "@/lib/supabase/tarayici";

type Adim = "eposta" | "kod";

/** Supabase hata iletilerini öğrencinin anlayacağı Türkçeye çevirir. */
function hataYazi(m: string): string {
  if (/rate limit|too many|seconds/i.test(m)) return "Çok sık deneme yapıldı. Birkaç dakika bekleyip tekrar dene.";
  if (/expired|invalid|otp/i.test(m)) return "Kod hatalı ya da süresi geçmiş. Yeniden gönder.";
  if (/email/i.test(m) && /valid/i.test(m)) return "E-posta adresi geçerli görünmüyor.";
  return "Bir sorun oldu, lütfen tekrar dene.";
}

export default function GirisFormu() {
  const ara = useSearchParams();
  const sonra = guvenliYol(ara.get("sonra"));
  const router = useRouter();
  const [oturum, yenile] = useOturum();
  const [adim, setAdim] = useState<Adim>("eposta");
  const [eposta, setEposta] = useState("");
  const [kod, setKod] = useState("");
  const [ad, setAd] = useState("");
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);

  // E-postadaki bağlantıdan dönüldüyse oturumu adresten al.
  useEffect(() => {
    girisBilgisiniAl().then((s) => {
      if (s === "tamam") yenile();
      if (s === "hata") setHata("Giriş bağlantısının süresi geçmiş ya da daha önce kullanılmış. Yeni bağlantı iste.");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Giriş yapılmış ve ad seçilmişse geldiği sayfaya dön.
  const hazir = oturum.durum === "var" && !!oturum.ad;
  useEffect(() => {
    if (hazir && ara.get("sonra")) router.replace(sonra);
  }, [hazir, ara, router, sonra]);

  async function kodGonder(e: React.FormEvent) {
    e.preventDefault();
    setMesgul(true);
    setHata(null);
    const { error } = await epostaIstemcisi().auth.signInWithOtp({
      email: eposta.trim(),
      options: { emailRedirectTo: `${location.origin}/giris?sonra=${encodeURIComponent(sonra)}` },
    });
    setMesgul(false);
    if (error) return setHata(hataYazi(error.message));
    setAdim("kod");
  }

  async function kodDogrula(e: React.FormEvent) {
    e.preventDefault();
    setMesgul(true);
    setHata(null);
    const { error } = await tarayiciIstemcisi().auth.verifyOtp({ email: eposta.trim(), token: kod.trim(), type: "email" });
    setMesgul(false);
    if (error) return setHata(hataYazi(error.message));
    await yenile();
  }

  async function adKaydet(e: React.FormEvent) {
    e.preventDefault();
    if (oturum.durum !== "var") return;
    const temiz = ad.trim().replace(/\s+/g, " ");
    if (temiz.length < 2 || temiz.length > 40) return setHata("Ad 2 ile 40 karakter arasında olmalı.");
    setMesgul(true);
    setHata(null);
    const db = tarayiciIstemcisi();
    const { error } = oturum.ad
      ? await db.from("profiller").update({ gorunen_ad: temiz }).eq("id", oturum.kullanici.id)
      : await db.from("profiller").insert({ id: oturum.kullanici.id, gorunen_ad: temiz });
    setMesgul(false);
    if (error) return setHata(hataYazi(error.message));
    await yenile();
    router.replace(sonra);
  }

  async function cikis() {
    await tarayiciIstemcisi().auth.signOut();
    hesaptanAyril(true);
    setAdim("eposta");
    setKod("");
    await yenile();
  }

  if (oturum.durum === "yukleniyor") return <p className="gr-kutu" style={{ color: "var(--mut)" }}>Yükleniyor…</p>;

  if (oturum.durum === "var") {
    return (
      <form className="gr-kutu" onSubmit={adKaydet}>
        <h2>{oturum.ad ? `Merhaba ${oturum.ad}` : "Son adım: adın ne olsun?"}</h2>
        <p>
          {oturum.ad
            ? "Giriş yaptın. Yorumlarında görünen adı buradan değiştirebilirsin."
            : "Yorumlarının altında bu ad görünecek. E-posta adresin hiçbir yerde görünmez. Gerçek adını yazmak zorunda değilsin."}
        </p>
        <label htmlFor="gr-ad">Görünen ad</label>
        <input id="gr-ad" className="gr-girdi" value={ad} onChange={(e) => setAd(e.target.value)}
          placeholder={oturum.ad ?? "ör. Elif K. ya da 8B öğrencisi"} minLength={2} maxLength={40} required
          autoComplete="nickname" />
        {hata && <p className="gr-hata" role="alert">{hata}</p>}
        <div className="lb">
          <button className="btn" disabled={mesgul}>{oturum.ad ? "Adı değiştir" : "Kaydet ve devam et"}</button>
          {oturum.ad && <Link className="btn gh" href={sonra}>Geri dön</Link>}
          <button type="button" className="btn gh" onClick={cikis}>Çıkış yap</button>
        </div>
      </form>
    );
  }

  if (adim === "kod") {
    return (
      <form className="gr-kutu" onSubmit={kodDogrula}>
        <h2>E-postanı kontrol et</h2>
        <p>
          <b>{eposta}</b> adresine bir e-posta gönderdik. İçindeki <b>giriş bağlantısına</b> (&quot;Sign in&quot;)
          dokun; bu sayfaya giriş yapmış olarak dönersin. Gelmediyse gereksiz (spam) klasörüne de bak.
        </p>
        <details className="gr-kod-kutu">
          <summary>E-postada 6 haneli bir kod mu var?</summary>
          <label htmlFor="gr-kod">Kod</label>
          <input id="gr-kod" className="gr-girdi gr-kod" value={kod} onChange={(e) => setKod(e.target.value.replace(/\D/g, ""))}
            inputMode="numeric" autoComplete="one-time-code" pattern="\d{6,10}" maxLength={10} required />
          <button className="btn" disabled={mesgul}>Kodla giriş yap</button>
        </details>
        {hata && <p className="gr-hata" role="alert">{hata}</p>}
        <div className="lb">
          <button type="button" className="btn gh" onClick={() => { setAdim("eposta"); setHata(null); }}>
            E-postayı değiştir / yeniden gönder
          </button>
        </div>
      </form>
    );
  }

  return (
    <form className="gr-kutu" onSubmit={kodGonder}>
      <h2>E-postayla giriş ya da hesap aç</h2>
      <p>Puanın ve listen hesabında saklanır, sayfayı yenileyince kaybolmaz. Şifre yok. E-postana bir giriş bağlantısı göndereceğiz; ilk girişte hesabın kendiliğinden açılır.</p>
      <label htmlFor="gr-eposta">E-posta adresin</label>
      <input id="gr-eposta" className="gr-girdi" type="email" value={eposta} onChange={(e) => setEposta(e.target.value)}
        autoComplete="email" required autoFocus />
      {hata && <p className="gr-hata" role="alert">{hata}</p>}
      <div className="lb">
        <button className="btn" disabled={mesgul}>{mesgul ? "Gönderiliyor…" : "Giriş bağlantısı gönder"}</button>
      </div>
      <p className="lmsg">
        E-posta adresin yalnızca giriş için kullanılır, kimseyle paylaşılmaz ve sitede görünmez.
      </p>
    </form>
  );
}
