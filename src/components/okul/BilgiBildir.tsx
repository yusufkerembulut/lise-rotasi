"use client";
/**
 * "Eksik ya da yanlış bilgi bildir": okul sayfasının altında açılır kutu.
 * Giriş gerekmez. Bildirim herkese görünmez ve siteye kendiliğinden eklenmez; site sahibi
 * Supabase panelinde (bilgi_bildirimleri tablosu) görüp kontrol ettikten sonra elle ekler.
 */
import { useState } from "react";
import { tarayiciIstemcisi } from "@/lib/supabase/tarayici";

const KONULAR: [string, string, string][] = [
  ["program", "Program / etkinlik (IB, AP, Erasmus, spor takımı…)", "Örn: Okulumuzda 2026'dan beri IB Diploma programı var."],
  ["konum", "Okulun yeri / adresi", "Örn: Okul haritada yanlış yerde görünüyor; gerçek adresi …"],
  ["iletisim", "Telefon, site ya da iletişim", "Örn: Okulun sitesi artık … adresinde."],
  ["puan", "Puan, kontenjan ya da program", "Örn: 2026 kontenjanı 120 değil 150."],
  ["diger", "Başka bir şey", "Neyin eksik ya da yanlış olduğunu yaz."],
];
const ILISKI: [string, string][] = [
  ["", "Söylemek istemiyorum"], ["ogrenci", "Öğrencisiyim"], ["veli", "Velisiyim"],
  ["ogretmen", "Öğretmeniyim"], ["mezun", "Mezunuyum"], ["diger", "Diğer"],
];

export default function BilgiBildir({ okulId }: { okulId: number }) {
  const [konu, setKonu] = useState("program");
  const [aciklama, setAciklama] = useState("");
  const [kaynak, setKaynak] = useState("");
  const [iliski, setIliski] = useState("");
  const [durum, setDurum] = useState<"bos" | "gonderiliyor" | "tamam">("bos");
  const [hata, setHata] = useState<string | null>(null);

  async function gonder(e: React.FormEvent) {
    e.preventDefault();
    setHata(null);
    const metin = aciklama.trim();
    const link = kaynak.trim();
    if (metin.length < 10) return setHata("Biraz daha ayrıntı yaz (en az 10 karakter).");
    if (link && !/^https?:\/\/\S+$/.test(link)) return setHata("Kaynak bir bağlantı olmalı (https:// ile başlar) ya da boş kalmalı.");
    setDurum("gonderiliyor");
    const { error } = await tarayiciIstemcisi().from("bilgi_bildirimleri").insert({
      okul_id: okulId, konu, aciklama: metin, kaynak: link || null, iliski: iliski || null,
    });
    if (error) {
      setDurum("bos");
      setHata("Gönderilemedi, birazdan tekrar dene.");
      return;
    }
    setDurum("tamam");
  }

  if (durum === "tamam") {
    return (
      <p className="yr-ok" role="status">
        Teşekkürler! Bildirimin bize ulaştı. Kontrol ettikten sonra siteye ekleyeceğiz.
      </p>
    );
  }

  const ornek = KONULAR.find(([k]) => k === konu)?.[2];
  return (
    <details className="bb">
      <summary>Eksik ya da yanlış bir bilgi mi var? <b>Bildir</b></summary>
      <form className="cf" onSubmit={gonder}>
        <p className="bb-ip">
          Bildirimin herkese görünmez. Kontrol edildikten sonra siteye eklenir. Adını ya da iletişim bilgini yazmana gerek yok.
        </p>
        <label className="yr-etiket" htmlFor="bb-konu">Konu</label>
        <select id="bb-konu" className="yr-sec" value={konu} onChange={(e) => setKonu(e.target.value)}>
          {KONULAR.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <label className="yr-etiket" htmlFor="bb-aciklama">Ne eksik ya da yanlış?</label>
        <textarea id="bb-aciklama" value={aciklama} onChange={(e) => setAciklama(e.target.value)} maxLength={1000} placeholder={ornek} />
        <div className="yr-say">{aciklama.trim().length} / 1000</div>
        <label className="yr-etiket" htmlFor="bb-kaynak">Kaynak bağlantısı (isteğe bağlı)</label>
        <input id="bb-kaynak" className="gr-girdi" type="url" inputMode="url" value={kaynak} maxLength={300}
          onChange={(e) => setKaynak(e.target.value)} placeholder="https://… (okulun duyurusu, haber vb.)" />
        <label className="yr-etiket" htmlFor="bb-iliski">Bu okulla bağın (isteğe bağlı)</label>
        <select id="bb-iliski" className="yr-sec" value={iliski} onChange={(e) => setIliski(e.target.value)}>
          {ILISKI.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {hata && <p className="gr-hata" role="alert">{hata}</p>}
        <button className="btn" type="submit" disabled={durum === "gonderiliyor"}>
          {durum === "gonderiliyor" ? "Gönderiliyor…" : "Bildirimi gönder"}
        </button>
      </form>
    </details>
  );
}
