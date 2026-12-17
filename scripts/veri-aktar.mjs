#!/usr/bin/env node
/**
 * veri/liseler.csv dosyasını Supabase'e aktarır. Her yıl yeniden çalıştırılabilir:
 * aynı program ve yıl tekrar yüklenirse kopya oluşmaz, değerler güncellenir.
 *
 * Kullanım:
 *   npm run veri:aktar                    # aktarır, örnek (deneme) okulları siler
 *   npm run veri:aktar -- --deneme        # veritabanına yazmadan ne olacağını gösterir
 *   npm run veri:aktar -- --dosya veri/baska.csv --ornekleri-koru
 *
 * Gerekenler (.env.local): NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SECRET_KEY.
 *
 * Eşleştirme: CSV'de MEB kurum kodu olmadığından her program için kalıcı bir kod üretilir:
 *   "P-" + sha1(il | ilçe | okul | alan | program | dil) ilk 12 karakter.
 * Okulun adı ya da programı değişirse yeni bir kayıt oluşur; eskisi silinmez, raporlanır.
 * Konum, adres, telefon gibi elle/betikle eklenen alanlara dokunulmaz.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const arg = process.argv.slice(2);
const secenek = (ad) => arg.includes(ad);
const deger = (ad, varsayilan) => {
  const i = arg.indexOf(ad);
  return i >= 0 && arg[i + 1] ? arg[i + 1] : varsayilan;
};
const DOSYA = deger("--dosya", "veri/liseler.csv");
const DENEME = secenek("--deneme");
const ORNEKLERI_KORU = secenek("--ornekleri-koru");
const PARCA = 500;
const KAYNAK = "basarisiralamalari.com";

// ------------------------------------------------------------------ yardımcılar
const trKucuk = (s) => s.replace(/I/g, "ı").replace(/İ/g, "i").toLocaleLowerCase("tr");
const BAGLAC = new Set(["ve", "ile", "veya"]);
/** "FEN VE SOSYAL BİLİMLER PROGRAMI" -> "Fen ve Sosyal Bilimler Programı" */
function baslik(s) {
  if (!s || s !== s.toLocaleUpperCase("tr")) return s; // zaten karışık harfliyse dokunma
  return trKucuk(s)
    .split(" ")
    .map((k, i) => (i > 0 && BAGLAC.has(k) ? k : k.replace(/^[(]?\p{L}/u, (h) => h.toLocaleUpperCase("tr"))))
    .join(" ");
}
const sayi = (s) => (s === "" || s == null ? null : Number(String(s).replace(",", ".")));
const tamSayi = (s) => (s === "" || s == null ? null : parseInt(s, 10));
function tur(program) {
  if (/Fen Lisesi/.test(program)) return "Fen Lisesi";
  if (/Sosyal Bilimler/.test(program)) return "Sosyal Bilimler Lisesi";
  if (/İmam Hatip/.test(program)) return "Anadolu İmam Hatip Lisesi";
  if (/Anadolu (Teknik|Meslek) Programı/.test(program)) return "Mesleki ve Teknik Anadolu Lisesi";
  if (/Anadolu Lisesi/.test(program)) return "Anadolu Lisesi";
  return program;
}
const kod = (r) =>
  "P-" + createHash("sha1").update([r.il, r.ilce, r.okul, r.alan, r.program, r.dil].join("|")).digest("hex").slice(0, 12);
const parcala = (a, n = PARCA) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, (i + 1) * n));
/** Supabase tek istekte en fazla 1000 satır döndürür: tablonun tamamını sayfa sayfa oku. */
async function tumunuOku(tablo, alanlar) {
  const hepsi = [];
  for (let bas = 0; ; bas += 1000) {
    const { data, error } = await db.from(tablo).select(alanlar).order("id").range(bas, bas + 999);
    if (error) dur(`${tablo} okunamadı: ${error.message}`);
    hepsi.push(...data);
    if (data.length < 1000) return hepsi;
  }
}
function dur(mesaj) {
  console.error(`\n✗ ${mesaj}`);
  process.exit(1);
}

// ------------------------------------------------------------------ CSV oku
const metin = readFileSync(DOSYA, "utf8").replace(/^\uFEFF/, "");
const [baslikSatiri, ...satirlar] = metin.split(/\r?\n/).filter(Boolean);
const sutunlar = baslikSatiri.split(";");
const BEKLENEN = "il;ilce;okul;alan;program;dil;sure;yil;kontenjan;taban_puan;taban_yuzdelik";
if (baslikSatiri !== BEKLENEN) dur(`CSV başlığı beklenenden farklı:\n  ${baslikSatiri}\n  beklenen: ${BEKLENEN}`);
const kayitlar = satirlar.map((s) => Object.fromEntries(s.split(";").map((v, i) => [sutunlar[i], v])));

const programlar = new Map(); // kod -> okul satırı
const sonuclar = [];          // { kod, yil, ... }
for (const r of kayitlar) {
  const k = kod(r);
  if (!programlar.has(k)) {
    programlar.set(k, {
      kurum_kodu: k,
      ad: r.okul,
      il: r.il,
      ilce: r.ilce,
      tur: tur(r.program),
      alan: baslik(r.alan) || null,
      program: r.program || null,
      yabanci_dil: r.dil || null,
      ogrenim_suresi: /Hazırlık/i.test(r.sure) ? 5 : 4,
      ornek: false,
    });
  }
  sonuclar.push({
    kod: k,
    yil: tamSayi(r.yil),
    kontenjan: tamSayi(r.kontenjan),
    taban_puan: sayi(r.taban_puan),
    taban_yuzdelik: sayi(r.taban_yuzdelik),
    kaynak: KAYNAK,
  });
}
const yillar = [...new Set(sonuclar.map((s) => s.yil))].sort();
console.log(`${DOSYA}: ${kayitlar.length} satır → ${programlar.size} program, yıllar ${yillar.join(", ")}`);

// ------------------------------------------------------------------ bağlan
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anahtar = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !anahtar) dur("NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SECRET_KEY (.env.local) gerekli.");
// Yeni Supabase anahtarları (sb_secret_...) "apikey" başlığında gider; Authorization başlığına
// JWT olmayan bir değer konursa reddedilir. Bu yüzden Authorization başlığı çıkarılır.
const yalnizApikey = (girdi, ayar = {}) => {
  const basliklar = new Headers(ayar.headers);
  if (anahtar.startsWith("sb_")) basliklar.delete("Authorization");
  return fetch(girdi, { ...ayar, headers: basliklar });
};
const db = createClient(url, anahtar, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: yalnizApikey },
});
const kontrol = (sonuc, ne) => {
  if (sonuc.error) dur(`${ne}: ${sonuc.error.message}`);
  return sonuc.data;
};

// İller
const iller = kontrol(await db.from("iller").select("plaka, ad"), "iller okunamadı");
if (iller.length !== 81) dur(`iller tablosunda 81 il bekleniyordu, ${iller.length} var. Önce şemayı kurun.`);
const ilPlaka = new Map(iller.map((i) => [i.ad, i.plaka]));
const bilinmeyen = [...new Set([...programlar.values()].map((p) => p.il))].filter((i) => !ilPlaka.has(i));
if (bilinmeyen.length) dur(`CSV'de tanınmayan il adları: ${bilinmeyen.join(", ")}`);

// Mevcut durum
const mevcutOkullar = await tumunuOku("okullar", "id, kurum_kodu, ornek");
const mevcutKod = new Set(mevcutOkullar.map((o) => o.kurum_kodu));
const yeniSayisi = [...programlar.keys()].filter((k) => !mevcutKod.has(k)).length;
const csvdeYok = mevcutOkullar.filter((o) => !o.ornek && !programlar.has(o.kurum_kodu));
const ornekler = mevcutOkullar.filter((o) => o.ornek);

console.log(`Veritabanında: ${mevcutOkullar.length} kayıt (${ornekler.length} örnek).`);
console.log(`→ ${yeniSayisi} yeni program eklenecek, ${programlar.size - yeniSayisi} program güncellenecek.`);
console.log(`→ ${sonuclar.length} yıl sonucu yazılacak (aynı program+yıl varsa güncellenir).`);
if (!ORNEKLERI_KORU && ornekler.length) console.log(`→ ${ornekler.length} örnek (deneme) okul silinecek.`);
if (csvdeYok.length) console.log(`! ${csvdeYok.length} kayıt bu CSV'de yok; silinmeyecek (adı değişmiş ya da kapanmış olabilir).`);

if (DENEME) {
  console.log("\n--deneme: veritabanına hiçbir şey yazılmadı.");
  process.exit(0);
}

const kayit = kontrol(
  await db.from("ice_aktarim_kayitlari").insert({ betik: "veri-aktar", yil: Math.max(...yillar) }).select("id").single(),
  "günlük yazılamadı",
);

// İlçeler: yoksa ekle (koordinat sonra konum betiğiyle gelir)
const ilceListesi = [...new Map([...programlar.values()].map((p) => [`${p.il}|${p.ilce}`, p])).values()];
for (const parca of parcala(ilceListesi)) {
  kontrol(
    await db.from("ilceler").upsert(
      parca.map((p) => ({ il_plaka: ilPlaka.get(p.il), ad: p.ilce })),
      { onConflict: "il_plaka,ad", ignoreDuplicates: true },
    ),
    "ilçeler yazılamadı",
  );
}
const ilceler = await tumunuOku("ilceler", "id, il_plaka, ad");
const ilceId = new Map(ilceler.map((x) => [`${x.il_plaka}|${x.ad}`, x.id]));

// Okullar (programlar)
const okulSatirlari = [...programlar.values()].map(({ il, ilce, ...p }) => ({
  ...p,
  il_plaka: ilPlaka.get(il),
  ilce_id: ilceId.get(`${ilPlaka.get(il)}|${ilce}`),
}));
const okulId = new Map();
let n = 0;
for (const parca of parcala(okulSatirlari)) {
  const yazilan = kontrol(
    await db.from("okullar").upsert(parca, { onConflict: "kurum_kodu" }).select("id, kurum_kodu"),
    "okullar yazılamadı",
  );
  yazilan.forEach((o) => okulId.set(o.kurum_kodu, o.id));
  process.stdout.write(`\rOkullar: ${(n += parca.length)}/${okulSatirlari.length}`);
}
console.log();

// LGS sonuçları
n = 0;
for (const parca of parcala(sonuclar)) {
  kontrol(
    await db.from("lgs_sonuclari").upsert(
      parca.map(({ kod: k, ...s }) => ({ okul_id: okulId.get(k), ...s })),
      { onConflict: "okul_id,yil" },
    ),
    "LGS sonuçları yazılamadı",
  );
  process.stdout.write(`\rLGS sonuçları: ${(n += parca.length)}/${sonuclar.length}`);
}
console.log();

// Örnek okulları sil (sonuçları, üniversite bilgileri ve yorumları da silinir)
if (!ORNEKLERI_KORU && ornekler.length) {
  kontrol(await db.from("okullar").delete().eq("ornek", true), "örnek okullar silinemedi");
  console.log(`Örnek okullar silindi: ${ornekler.length}`);
}

const ozet = {
  dosya: DOSYA, program: programlar.size, yeni: yeniSayisi, sonuc: sonuclar.length,
  yillar, silinen_ornek: ORNEKLERI_KORU ? 0 : ornekler.length, csvde_olmayan: csvdeYok.length,
};
kontrol(
  await db.from("ice_aktarim_kayitlari").update({ bitti: new Date().toISOString(), ozet }).eq("id", kayit.id),
  "günlük güncellenemedi",
);

// Doğrulama
const { count } = await db.from("okullar").select("id", { count: "exact", head: true });
const sonucSayisi = (await db.from("lgs_sonuclari").select("okul_id", { count: "exact", head: true })).count;
const ornek = kontrol(
  await db.from("okul_ozet").select("ad, ilce, yil, taban_puan, taban_yuzdelik")
    .ilike("ad", "%Hasan Polatkan%").eq("il", "İstanbul"),
  "doğrulama sorgusu",
);
console.log(`\n✓ Bitti. Veritabanında ${count} okul-program ve ${sonucSayisi} yıl sonucu var.`);
for (const o of ornek) console.log(`  Kontrol: ${o.ad} (${o.ilce}) ${o.yil}: ${o.taban_puan} / %${o.taban_yuzdelik}`);
console.log("Sitedeki liste en geç 10 dakika içinde güncellenir.");
