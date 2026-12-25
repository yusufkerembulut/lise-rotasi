#!/usr/bin/env node
/**
 * Okul sitelerinden toplanan proje haberlerini ve sosyal medya hesaplarını (scripts/okul_projeleri.py)
 * Supabase'e aktarır. Tekrar çalıştırılabilir. scripts/olanak-aktar.mjs'den SONRA çalıştırın (o, programlar
 * alanını baştan yazar).
 *
 *   node scripts/proje-aktar.mjs [--deneme] veri/okul-projeleri*.json
 *
 * Yazılan yerler: okul_siteleri.programlar[program].projeler, okul_siteleri.belgeler (Instagram, YouTube, X,
 * Facebook) ve boşsa okullar.instagram.
 *
 * Haberlerde öğrenci adları geçebilir: metinler ve derece cümleleri AKTARILMAZ; yalnızca başlık, tarih,
 * bağlantı, kişi sayısı ve "Türkiye birinciliği", "Avrupa Kalite Etiketi" gibi hazır etiketler yazılır.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const arg = process.argv.slice(2);
const DENEME = arg.includes("--deneme");
const dosyalar = arg.filter((a) => !a.startsWith("--"));
const dur = (m) => { console.error(`\n✗ ${m}`); process.exit(1); };
if (!dosyalar.length) dur("JSON dosyası verilmedi.");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anahtar = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !anahtar) dur("NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SECRET_KEY gerekli.");
const db = createClient(url, anahtar, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (g, a = {}) => {
    const h = new Headers(a.headers);
    if (anahtar.startsWith("sb_")) h.delete("Authorization");
    return fetch(g, { ...a, headers: h });
  } },
});
const kontrol = (s, ne) => (s.error ? dur(`${ne}: ${s.error.message}`) : s.data);
const kucuk = (s) => s.toLocaleLowerCase("tr");

const EN_FAZLA = 10;
// Bölüm adı, izin belgesi, duyuru gibi proje olmayan başlıklar.
const COP = /^(haberler|duyurular|menü|projeler(imiz)?|okul projeleri|e-?\s?twinning( projeleri(miz)?| nedir\??)?|erasmus\+?( projeleri(miz)?)?|t[uü]bitak( projeleri(miz)?)?|teknofest|tümü|devamı.*|haber \d+|[\d\s.\-–]+|https?:.*)$|kalite etiketi nedir|misyonu|veli izin|izin belgesi|dilekçe|logo(muz|su)?$|kılavuz|ihale|tutana|başvuru form/i;
const RAKAM = { 1: "birinciliği", 2: "ikinciliği", 3: "üçüncülüğü" };
const SIRA = [[/\b1\.|\b1['’]?(inci|nci|lik)|birinci/, 1], [/\b2\.|ikinci/, 2], [/\b3\.|üçüncü/, 3]];
const KAZANDI = /kazan|hak ?kazan|layık|\bald[ıi]|almış|almaya|ödül|tescil|gurur|başar/;
const YARISMA = ["TÜBİTAK projeleri", "TEKNOFEST"];
/** Yanlış ödül yazmaktansa boş bırakılır: metinde geçen dereceler ancak açıkça kazanıldığı yazıyorsa alınır. */
function derece(p) {
  const bul = [];
  const baslik = kucuk(p.ad);
  if (/nedir|seminer|bilgilendirme|çalıştay|toplantı|başvuru|duyuru/.test(baslik)) return undefined;
  [baslik, ...(p.derece ?? []).map(kucuk)].forEach((c, i) => {
    const baslikta = i === 0;
    if (/nedir|amacı|başvuru/.test(c)) return;
    if (p.tur === "eTwinning" && (baslikta || KAZANDI.test(c))) {
      if (/avrupa(?:'da)?(?: \S+){0,2} kalite (?:etiket|ödül)|european quality label/.test(c)) bul.push("Avrupa Kalite Etiketi");
      if (/ulusal(?: ve avrupa)?(?: \S+)? kalite (?:etiket|ödül)|national quality label/.test(c)) bul.push("Ulusal Kalite Etiketi");
    }
    if (!YARISMA.includes(p.tur)) return;
    const m = c.match(/(türkiye|dünya|bölge|il|ilçe)\s+(1\.|2\.|3\.|birinci|ikinci|üçüncü)(\p{L}*)/u);
    const n = m && SIRA.find(([r]) => r.test(m[2]))?.[1];
    if (n && !(/\d/.test(m[2]) && !/^(liğ|lik|lüğ|si|sü)/.test(m[3])) && (baslikta || (!/^il/.test(m[1]) && (/^(liğ|lik|lüğ|lük|si|sü)/.test(m[3]) || /oldu|olmuş|kazan/.test(c))))
      && !/dönem|toplantı|aşama|gün/.test(c.slice(m.index, m.index + 50))) {
      const k = m[1] === "il" ? "İl" : m[1] === "ilçe" ? "İlçe" : m[1][0].toLocaleUpperCase("tr") + m[1].slice(1);
      bul.push(`${k} ${RAKAM[n]}`);
    }
    if (!/yarı ?final/.test(c) && /finalist|final(?:e|lere|lerine|ine)\b[^.]{0,40}(kal|hak|çık|seçil|yüksel|katılmaya)/.test(c)) bul.push("Finalist");
  });
  return [...new Set(bul)].slice(0, 3).join(" · ") || undefined;
}
// TÜBİTAK 2204'ün proje alanları ve TEKNOFEST'in sık yarışmaları; başlıkta ya da haber metninde aranır.
const ALANLAR = [
  ["Biyoloji", /\bbiyoloji\b/], ["Kimya", /\bkimya\b/], ["Fizik", /\bfizik\b/], ["Matematik", /\bmatematik\b/],
  ["Tarih", /\btarih (alanı|proje|dalı)/], ["Coğrafya", /\bcoğrafya\b/], ["Sosyoloji", /\bsosyoloji\b/],
  ["Psikoloji", /\bpsikoloji\b/], ["Türk Dili ve Edebiyatı", /türk dili ve edebiyatı (alanı|proje|dalı)/],
  ["Yazılım", /\byazılım\b/], ["Teknolojik tasarım", /teknolojik tasarım/], ["Değerler eğitimi", /değerler eğitimi/],
  ["İnsansız hava aracı", /insansız hava|\biha\b/], ["Roket", /\broket/], ["Yapay zekâ", /yapay zek[aâ]/],
  ["Robotik", /\brobot/], ["Çevre ve enerji", /çevre ve enerji/], ["Tarım teknolojileri", /tarım teknoloji/],
  ["Sağlık ve ilk yardım", /sağlık ve ilk ?yardım/], ["İnsanlık yararına teknoloji", /insanlık yararına/],
];
const alan = (p) => {
  if (p.tur !== "TÜBİTAK projeleri" && p.tur !== "TEKNOFEST") return undefined;
  const t = kucuk(`${p.ad} ${p.ozet ?? ""}`);
  const a = ALANLAR.filter(([, r]) => r.test(t)).map(([ad]) => ad);
  return a.length && a.length <= 4 ? a : undefined; // daha fazlası genelde yarışmanın alan listesidir
};
/** Hareketliliğe katılan sayısı. Duyurulardaki başvuru sayıları ve okul mevcudu gibi büyük sayılar alınmaz. */
function kisiler(p) {
  if (/duyuru|başvuru|başlıyoruz|seçim/.test(kucuk(p.ad))) return undefined;
  const k = Object.entries(p.kisi ?? {}).filter(([ad, n]) => ["öğrenci", "öğretmen"].includes(ad) && n >= 1 && n <= 60);
  return k.length ? Object.fromEntries(k) : undefined;
}
/** Başlıkta proje adı yoksa metnin başında tırnak içinde geçen adı ekle: “AI and Us …” */
function projeAdi(p) {
  let ad = p.ad.replace(/\s+/g, " ").replace(/\s*(\.\.\.|…)$/, "…").trim();
  // Bağlantı yazısına haberin girişi de karışmışsa yalnızca ilk cümle kalsın (giriş cümlelerinde kişi adı geçer).
  const ilk = ad.match(/^.{12,}?[^\d\s.][.!…]+(?=\s+["“]?[\p{Lu}\d])/u)?.[0];
  if (ilk) ad = ilk;
  ad = ad.replace(/\s+((?:\p{L}+\s+)?(?:[Öö]ğretmen(?:i|imiz)|[Öö]ğrencimiz|[Mm]üdür(?:ü|ümüz)))\s+(?:\p{Lu}\p{Ll}+\s+){1,3}\p{Lu}[\p{L}]+.*$/u, "…");
  if (/["“”'‘’]/.test(ad) || !["eTwinning", "Erasmus+"].includes(p.tur)) return ad;
  const m = (p.ozet ?? "").slice(0, 500).match(/[“"]([^“”"]{5,80})[”"](?=[^.]{0,60}(proje|project))/i);
  return m && !kucuk(ad).includes(kucuk(m[1]).slice(0, 12)) ? `${ad}: “${m[1].trim()}”` : ad;
}

const okunan = dosyalar.flatMap((d) => JSON.parse(readFileSync(d, "utf8"))).filter((r) => !r.hata);
const siteler = new Map();
for (let b = 0; ; b += 1000) {
  const s = kontrol(await db.from("okul_siteleri").select("*").order("host").range(b, b + 999), "okul_siteleri");
  s.forEach((x) => siteler.set(x.host, x));
  if (s.length < 1000) break;
}
const yaz = [], insta = [], say = {};
let toplam = 0, okullu = 0;
for (const r of okunan) {
  const x = siteler.get(r.host);
  if (!x) continue;
  const programlar = Object.fromEntries(Object.entries(x.programlar ?? {}).map(([k, { projeler, ...v }]) => [k, v]));
  let n = 0;
  for (const tur of ["eTwinning", "Erasmus+", "TÜBİTAK projeleri", "TEKNOFEST"]) {
    const gorulen = new Set();
    const l = [];
    for (const p of r.projeler.filter((p) => p.tur === tur && p.ad.length > 5 && !COP.test(p.ad.trim()))) {
      const ad = projeAdi(p).slice(0, 140);
      const k = kucuk(ad).replace(/[^\p{L}\d]/gu, "").slice(0, 60);
      if (gorulen.has(k)) continue;
      gorulen.add(k);
      // Başlıktaki yıl(lar) 2023'ten eskiyse haber yeni yüklenmiş ama proje eskidir.
      const yillar = [...ad.matchAll(/\b(20[012]\d)\b/g)].map((m) => Number(m[1]));
      if (yillar.length && Math.max(...yillar) < 2023) continue;
      const kisi = kisiler(p);
      l.push({ ad, tarih: p.tarih, url: p.url, derece: derece(p), alan: alan(p), kisi });
    }
    if (!l.length) continue;
    programlar[tur] = { ...(programlar[tur] ?? { sayfa: "okul haberleri", kanit: l[0].ad }), projeler: l.slice(0, EN_FAZLA) };
    say[tur] = (say[tur] ?? 0) + 1;
    n += Math.min(l.length, EN_FAZLA);
  }
  toplam += n;
  if (n) okullu++;
  const belgeler = { ...x.belgeler };
  for (const k of ["Instagram", "YouTube", "X", "Facebook"]) {
    delete belgeler[k];
    if (r.sosyal?.[k]) { belgeler[k] = r.sosyal[k]; say[k] = (say[k] ?? 0) + 1; }
  }
  if (r.sosyal?.Instagram) insta.push([r.host, r.sosyal.Instagram]);
  yaz.push({ ...x, programlar, belgeler, updated_at: undefined });
}
console.log(`${okunan.length} okul okundu, ${okullu} okulda ${toplam} haber.`, say);
if (DENEME) {
  const h = yaz.flatMap((y) => Object.entries(y.programlar).flatMap(([t, v]) => (v.projeler ?? []).map((p) => ({ h: y.host, t, ...p }))));
  const adim = Math.max(1, Math.floor(h.length / 25));
  const d = {};
  for (const p of h) if (p.derece) for (const x of p.derece.split(" · ")) d[x] = (d[x] ?? 0) + 1;
  console.log(d, `kişi sayısı olan: ${h.filter((p) => p.kisi).length}`);
  h.filter((p) => p.kisi).slice(0, 12).forEach((p) => console.log("  kişi:", p.t, "|", p.ad.slice(0, 90), JSON.stringify(p.kisi)));
  for (const p of h.filter((p, i) => i % adim === 0 || /birinci|ikinci|üçüncü|Finalist/.test(p.derece ?? "")).slice(0, 110))
    console.log(`  ${p.h.slice(0, 20)} | ${p.t} | ${p.ad} | ${p.tarih.slice(0, 7)} | ${p.derece ?? ""} | ${p.alan ?? ""} | ${p.kisi ? JSON.stringify(p.kisi) : ""}`);
  console.log("--deneme: veritabanına yazılmadı.");
  process.exit(0);
}
for (let i = 0; i < yaz.length; i += 100)
  kontrol(await db.from("okul_siteleri").upsert(yaz.slice(i, i + 100).map(({ updated_at, ...y }) => y), { onConflict: "host" }), "yazılamadı");
for (const [host, u] of insta) kontrol(await db.from("okullar").update({ instagram: u }).eq("meb_site", host).is("instagram", null), "instagram");
console.log(`✓ ${yaz.length} site güncellendi, ${insta.length} Instagram hesabı.`);
