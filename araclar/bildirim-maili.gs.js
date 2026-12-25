/**
 * Google Apps Script: sitedeki "Eksik bilgi bildir" formundan geleni bu Gmail hesabına yollar.
 * script.google.com'a bildirimleri alacak hesapla girip yapıştırın; Dağıt > Web uygulaması > Erişim: Herkes.
 * Çıkan adres gizli kalmalı (bilen herkes size mail attırabilir): yalnızca Supabase'e yazılır.
 */
function doPost(e) {
  const b = JSON.parse(e.postData.contents);
  const kes = (x, n) => String(x || "-").slice(0, n);
  MailApp.sendEmail({
    to: Session.getEffectiveUser().getEmail(),
    subject: "Yeni bildirim: " + kes(b.okul, 120),
    body: [
      "Okul: " + kes(b.okul, 200) + " (" + kes(b.yer, 100) + ")",
      "Konu: " + kes(b.konu, 30),
      "Gönderen: " + kes(b.iliski, 30),
      "",
      kes(b.aciklama, 1000),
      "",
      "Kaynak: " + kes(b.kaynak, 300),
      "",
      "Bu bilgi kontrol edilmedi. Hepsi Supabase'de bilgi_bildirimleri tablosunda duruyor.",
    ].join("\n"),
  });
  return ContentService.createTextOutput("ok");
}

/** İzin vermek ve denemek için bir kez "Çalıştır"a basın: kendinize deneme maili gelir. */
function dene() {
  doPost({ postData: { contents: JSON.stringify({ okul: "Deneme Lisesi", yer: "Deneme", konu: "diger", aciklama: "Mail çalışıyor :3" }) } });
}
