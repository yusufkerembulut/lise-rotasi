#!/usr/bin/env node
/**
 * 1) Yetenek sınavıyla (OBP katılarak) öğrenci alan okulları ekler: veri/yetenek-liseleri.csv
 *    (güzel sanatlar, spor, gastronomi liseleri ve imam hatiplerin musiki/spor/görsel sanatlar programları).
 * 2) Pansiyon bilgisini yazar. Kaynaklar, güven sırasıyla:
 *      a) MEB yetenek sınavı kılavuzundaki "pansiyon durumu" sütunu
 *      b) okulun sitesindeki "Pansiyon Bilgisi" alanı (veri/okul-siteleri-*.json)
 *      c) okulun formundaki "Yatakhane Koğuşu" sayısı
 *      d) okulun sitesindeki "Pansiyonumuz ..." başlıkları (veri/okul-projeleri*.json)
 *    Hiçbiri yoksa boş (bilinmiyor) kalır.
 *
 *   node scripts/yetenek-aktar.mjs --deneme     yazmadan özet gösterir
 *   node scripts/yetenek-aktar.mjs --geri-al    eklenen okulları siler (pansiyon bilgisi kalır)
 *
 * Gerekenler: NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SECRET_KEY. Tekrar çalıştırılabilir.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const DENEME = process.argv.includes("--deneme");
const dur = (m) => { console.error(`\n✗ ${m}`); process.exit(1); };
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anahtar = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !anahtar) dur("NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SECRET_KEY gerekli.");
const db = createClient(url, anahtar, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: {
    fetch: (g, a = {}) => {
      const h = new Headers(a.headers);
      if (anahtar.startsWith("sb_")) h.delete("Authorization");
      return fetch(g, { ...a, headers: h });
    },
  },
});
const kontrol = (s, ne) => (s.error ? dur(`${ne}: ${s.error.message}`) : s.data);
async function hepsi(tablo, alanlar) {
  const r = [];
  for (let b = 0; ; b += 1000) {
    const d = kontrol(await db.from(tablo).select(alanlar).order("id").range(b, b + 999), tablo);
    r.push(...d);
    if (d.length < 1000) return r;
  }
}

if (process.argv.includes("--geri-al")) {
  const d = kontrol(await db.from("okullar").delete().like("kurum_kodu", "Y-%").select("id"), "silinemedi");
  console.log(`✓ ${d.length} yetenek programı silindi.`);
  process.exit(0);
}

const satirlar = readFileSync("veri/yetenek-liseleri.csv", "utf8").replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
const sutun = satirlar[0].split(";");
const liste = satirlar.slice(1).map((s) => Object.fromEntries(s.split(";").map((v, i) => [sutun[i], v])));

const iller = new Map(kontrol(await db.from("iller").select("plaka, ad"), "iller").map((i) => [i.ad, i.plaka]));
const ilAdi = new Map([...iller].map(([a, p]) => [p, a]));
let ilceler = await hepsi("ilceler", "id, il_plaka, ad");
const ilceBul = (il, ilce) => ilceler.find((x) => x.il_plaka === iller.get(il) && x.ad === ilce);
const eksikIl = liste.filter((r) => !iller.has(r.il));
if (eksikIl.length) dur(`Tanınmayan il: ${eksikIl.map((r) => r.il)}`);
const yeniIlceler = [...new Set(liste.filter((r) => !ilceBul(r.il, r.ilce)).map((r) => `${r.il}|${r.ilce}`))];
console.log(`${liste.length} yetenek programı, ${new Set(liste.map((r) => `${r.il}|${r.ilce}|${r.okul}`)).size} okul.`);
console.log(`Veritabanında olmayan ilçe (${yeniIlceler.length}): ${yeniIlceler.join(", ") || "-"}`);
if (!DENEME && yeniIlceler.length) {
  kontrol(await db.from("ilceler").upsert(
    yeniIlceler.map((x) => ({ il_plaka: iller.get(x.split("|")[0]), ad: x.split("|")[1] })),
    { onConflict: "il_plaka,ad", ignoreDuplicates: true }), "ilçe eklenemedi");
  ilceler = await hepsi("ilceler", "id, il_plaka, ad");
}

const alanlar = "id, kurum_kodu, ad, il_plaka, ilce_id, pansiyon, lat, lng, konum_kaynagi, meb_site, web, telefon, adres";
let okullar = await hepsi("okullar", alanlar);
const ilceAdi = new Map(ilceler.map((i) => [i.id, i.ad]));
const kimlik = (o) => `${ilAdi.get(o.il_plaka)}|${ilceAdi.get(o.ilce_id)}|${o.ad}`;
const CINS = { Kız: "kiz", Erkek: "erkek" };
const yeni = liste.map((r) => {
  const kardes = okullar.find((o) => kimlik(o) === `${r.il}|${r.ilce}|${r.okul}` && !o.kurum_kodu.startsWith("Y-"));
  return {
    kurum_kodu: "Y-" + createHash("sha1").update([r.il, r.ilce, r.okul, r.alan].join("|")).digest("hex").slice(0, 12),
    ad: r.okul, il_plaka: iller.get(r.il), ilce_id: ilceBul(r.il, r.ilce)?.id, tur: r.tur, alan: r.alan,
    program: "Yetenek sınavı + OBP", ogrenim_suresi: Number(r.sure), ornek: false,
    cinsiyet: CINS[r.cinsiyet] ?? null,
    pansiyon: r.pansiyon ? r.pansiyon === "var" : null,
    // Aynı okulun başka programı zaten varsa konumu ve sitesi ondan gelsin.
    lat: kardes?.lat ?? null, lng: kardes?.lng ?? null, konum_kaynagi: kardes?.konum_kaynagi ?? null,
    meb_site: kardes?.meb_site ?? null, web: kardes?.web ?? null, telefon: kardes?.telefon ?? null, adres: kardes?.adres ?? null,
    _kardes: !!kardes,
  };
});
console.log(`Bunların ${yeni.filter((y) => y._kardes).length} tanesi listede zaten olan bir okulun yeni programı.`);
if (!DENEME) {
  // Daha önce eklenmiş satırın sonradan bulunan konumu ve sitesi silinmesin.
  const var_ = new Map(okullar.map((o) => [o.kurum_kodu, o]));
  const yaz = yeni.map(({ _kardes, ...y }) => {
    const e = var_.get(y.kurum_kodu);
    if (e) for (const k of ["lat", "lng", "konum_kaynagi", "meb_site", "web", "telefon", "adres"]) y[k] ??= e[k];
    return y;
  });
  for (let i = 0; i < yaz.length; i += 200)
    kontrol(await db.from("okullar").upsert(yaz.slice(i, i + 200), { onConflict: "kurum_kodu" }), "okullar yazılamadı");
  okullar = await hepsi("okullar", alanlar);
  console.log(`✓ ${yaz.length} program yazıldı.`);
}

// ------------------------------------------------------------------ pansiyon
const oku = (d) => JSON.parse(readFileSync(`veri/${d}`, "utf8"));
const dosyalar = existsSync("veri") ? readdirSync("veri") : [];
const siteler = dosyalar.filter((d) => /^okul-siteleri.*\.json$/.test(d)).flatMap(oku);
const basliklar = new Map(dosyalar.filter((d) => /^okul-projeleri.*\.json$/.test(d)).flatMap(oku).map((r) => [r.host, r.pansiyon ?? []]));
const YOK = /\byok(tur)?\b|bulunmamakta|bulunmuyor|geçmiştir|kapal[ıi]|hizmet vermemekte/i;
const VAR = /\d+\s*(öğrenci|kişi|yatak|kız|erkek|kapasite|kontenjan)|kapasite|mevcut|vard[ıi]r|\bvar\b|bulunmakta|k[ıi]z|erkek|pansiyonumuz|yat[ıi]l[ıi]/i;
const HABER = /^pansiyon(umuz|da|dan)?\b(?!.*(yönetmeli|başvuru|e-?pansiyon))|pansiyonumuz/i;
function sitedenPansiyon(k) {
  const t = (k.bilgiler?.["Pansiyon Bilgisi"] || k.bilgiler?.["Pansiyon Bilgileri"] || "").trim();
  if (YOK.test(t)) return [false, `form: ${t}`];
  if (VAR.test(t)) return [true, `form: ${t}`];
  const y = Object.entries(k.fiziki ?? {}).find(([a, n]) => /yatakhane|koğuş/i.test(a) && n > 0);
  if (y) return [true, `yatakhane ${y[1]}`];
  const h = (basliklar.get(k.host) ?? []).find((b) => HABER.test(b));
  if (h) return [true, `başlık: ${h}`];
  return null;
}
const bilgi = new Map();
for (const k of siteler) {
  const s = sitedenPansiyon(k);
  if (s) bilgi.set(`${k.il}|${k.ilce}|${k.okul}`, s);
}
for (const r of liste) if (r.pansiyon) bilgi.set(`${r.il}|${r.ilce}|${r.okul}`, [r.pansiyon === "var", "MEB kılavuzu"]);
const degisen = { true: [], false: [] };
for (const o of okullar) {
  const b = bilgi.get(kimlik(o));
  if (b && o.pansiyon !== b[0]) degisen[b[0]].push(o.id);
}
const v = [...bilgi.values()];
console.log(`Pansiyon bilgisi: ${v.filter((x) => x[0]).length} okulda var, ${v.filter((x) => !x[0]).length} okulda yok.`);
if (DENEME) {
  const kume = (o) => o.split(":")[0].split(" ")[0];
  const s = {};
  for (const x of v) s[`${x[0] ? "var" : "yok"} (${kume(x[1])})`] = (s[`${x[0] ? "var" : "yok"} (${kume(x[1])})`] ?? 0) + 1;
  console.log(s);
  for (const [k, x] of [...bilgi].filter(([, x]) => !/kılavuz/.test(x[1])).filter((_, i) => i % 9 === 0).slice(0, 28)) console.log(`  ${x[0] ? "VAR" : "YOK"} ${k} ← ${x[1].slice(0, 110)}`);
  console.log("--deneme: veritabanına yazılmadı.");
  process.exit(0);
}
for (const d of [true, false])
  for (let i = 0; i < degisen[d].length; i += 150)
    kontrol(await db.from("okullar").update({ pansiyon: d }).in("id", degisen[d].slice(i, i + 150)), "pansiyon yazılamadı");
console.log(`✓ Pansiyon: ${degisen.true.length + degisen.false.length} program satırı güncellendi.`);
