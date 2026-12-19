#!/usr/bin/env node
/**
 * Okulların kendi MEB sitelerinden toplanan olanak bilgisini (scripts/okul_siteleri.py çıktısı)
 * Supabase'e aktarır. Tekrar çalıştırılabilir: aynı site güncellenir, kopya oluşmaz.
 *
 * Kullanım:
 *   npm run olanak:aktar -- veri/okul-siteleri-0.json veri/okul-siteleri-1.json
 *   npm run olanak:aktar -- --deneme veri/okul-siteleri-*.json   # yazmadan özet gösterir
 *
 * Gerekenler (.env.local): NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SECRET_KEY.
 *
 * Ne yazılır:
 *   okul_siteleri  : site başına bir satır (programlar, sporlar, fiziki olanaklar, sayılar ...)
 *   okullar        : okulun bütün programlarına meb_site; boşsa web, telefon, adres;
 *                    konum yoksa ya da yalnızca ilçe merkeziyse okulun kendi haritasındaki konum.
 * Elle girilmiş (konum_kaynagi = 'elle') ya da Google'dan gelen konumlara dokunulmaz.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const arg = process.argv.slice(2);
const DENEME = arg.includes("--deneme");
const DOSYALAR = arg.filter((a) => !a.startsWith("--"));
if (!DOSYALAR.length) dur("Okunacak JSON dosyası verilmedi (ör. veri/okul-siteleri-0.json).");

function dur(mesaj) {
  console.error(`\n✗ ${mesaj}`);
  process.exit(1);
}
const kirp = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

// ------------------------------------------------------------------ temizle
// Sitede serbest metin olarak yazılan alanlardan sayfada gösterilecekler.
const BILGI_ALANLARI = [
  "Yabancı Dil", "Öğretim Şekli", "Pansiyon Bilgisi", "Servis Bilgisi", "Sportif Etkinlikler",
  "Bilimsel Etkinlikler", "Proje Çalışmaları", "Yurtdışı Proje Faaliyetleri", "Başarılar",
];
const ESDEGER = { "Mesleki Uygulama Labaratuvarı": "Mesleki Uygulama Laboratuvarı" };
const BOS = /^(yok|yoktur|-+|\.+|bulunmamaktadır\.?|bulunmuyor\.?)$/i;

function belgeler(b) {
  const sec = {};
  const ayi = (url) => (url.match(/\/(\d{4})_(\d{2})\//) || []).slice(1).join("") || "0";
  for (const [ad, url] of Object.entries(b ?? {})) {
    const tur = /stratejik/i.test(ad) ? "Stratejik plan"
      : /tan[ıi]t[ıi]m/i.test(ad) ? "Tanıtım broşürü"
      : /yerle[şs]|[üu]niversite|yks/i.test(ad) ? "Yerleştirme sonuçları" : null;
    if (tur && (!sec[tur] || ayi(url) > ayi(sec[tur]))) sec[tur] = url;
  }
  return sec;
}

function siteSatiri(o) {
  const kanitli = (x) =>
    Object.fromEntries(Object.entries(x ?? {}).map(([k, v]) => [k, { sayfa: v.sayfa, kanit: kirp(v.kanit ?? "", 300) }]));
  const fiziki = {};
  for (const [k, v] of Object.entries(o.fiziki ?? {})) {
    if (/Etkinlikler$/.test(k) || !(v > 0)) continue;
    fiziki[ESDEGER[k] ?? k] = v;
  }
  const bilgiler = {};
  for (const k of BILGI_ALANLARI) {
    const v = (o.bilgiler?.[k] ?? "").trim();
    if (v && !BOS.test(v)) bilgiler[k] = kirp(v, 500);
  }
  return {
    host: o.host,
    meb_kurum_kodu: o.kurum_kodu || null,
    programlar: kanitli(o.programlar),
    sporlar: kanitli(o.sporlar),
    fiziki,
    durum: o.durum ?? {},
    bilgiler,
    belgeler: belgeler(o.belgeler),
    son_hareket: o.son_hareket || null,
    okundu: o.okundu,
  };
}

const kayitlar = DOSYALAR.flatMap((d) => JSON.parse(readFileSync(d, "utf8")));
const siteler = new Map(kayitlar.map((o) => [o.host, siteSatiri(o)]));
console.log(`${kayitlar.length} okul kaydı, ${siteler.size} farklı site.`);

// ------------------------------------------------------------------ bağlan
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anahtar = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !anahtar) dur("NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SECRET_KEY (.env.local) gerekli.");
// Yeni anahtarlar (sb_secret_...) yalnızca "apikey" başlığında gider (bkz. veri-aktar.mjs).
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

// ------------------------------------------------------------------ okulları eşleştir
const iller = new Map(kontrol(await db.from("iller").select("plaka, ad"), "iller").map((i) => [i.plaka, i.ad]));
const ilceler = new Map(kontrol(await db.from("ilceler").select("id, ad"), "ilçeler").map((i) => [i.id, i.ad]));
const okullar = [];
for (let bas = 0; ; bas += 1000) {
  const sayfa = kontrol(
    await db.from("okullar")
      .select("id, ad, il_plaka, ilce_id, lat, lng, konum_kaynagi, web, telefon, adres, meb_site")
      .order("id").range(bas, bas + 999),
    "okullar",
  );
  okullar.push(...sayfa);
  if (sayfa.length < 1000) break;
}
const anahtarOf = (il, ilce, ad) => `${il}|${ilce}|${ad}`;
const okulGrubu = new Map();
for (const o of okullar) {
  const k = anahtarOf(iller.get(o.il_plaka), ilceler.get(o.ilce_id), o.ad);
  okulGrubu.set(k, [...(okulGrubu.get(k) ?? []), o]);
}

const guncellemeler = [];
let eslesmeyen = 0, konumlu = 0;
for (const k of kayitlar) {
  const grup = okulGrubu.get(anahtarOf(k.il, k.ilce, k.okul));
  if (!grup) { eslesmeyen++; continue; }
  for (const o of grup) {
    const d = {};
    if (o.meb_site !== k.host) d.meb_site = k.host;
    if (!o.web) d.web = `https://${k.host}.meb.k12.tr`;
    const tel = k.bilgiler?.Telefon || k.bilgiler?.["Telefon / Faks"];
    if (!o.telefon && tel && /\d{7}/.test(tel.replace(/\D/g, ""))) d.telefon = kirp(tel.trim(), 40);
    if (!o.adres && k.bilgiler?.Adres) d.adres = kirp(k.bilgiler.Adres.trim(), 200);
    const konumDegisebilir = o.lat == null || o.konum_kaynagi === "ilce_merkezi" || o.konum_kaynagi === "meb_sitesi";
    if (k.konum && konumDegisebilir && (o.lat !== k.konum.lat || o.lng !== k.konum.lng)) {
      Object.assign(d, { lat: k.konum.lat, lng: k.konum.lng, konum_kaynagi: "meb_sitesi", konum_guncellendi: new Date().toISOString() });
      konumlu++;
    }
    if (Object.keys(d).length) guncellemeler.push({ id: o.id, d });
  }
}
console.log(`Eşleşmeyen okul: ${eslesmeyen}. Güncellenecek program satırı: ${guncellemeler.length} (konum: ${konumlu}).`);

if (DENEME) {
  const ornek = [...siteler.values()][0];
  console.log("Örnek site satırı:", JSON.stringify(ornek, null, 1).slice(0, 1200));
  console.log("--deneme: veritabanına yazılmadı.");
  process.exit(0);
}

// ------------------------------------------------------------------ yaz
const liste = [...siteler.values()];
for (let i = 0; i < liste.length; i += 200) {
  kontrol(await db.from("okul_siteleri").upsert(liste.slice(i, i + 200), { onConflict: "host" }), "okul_siteleri yazılamadı");
  process.stdout.write(`\rSiteler: ${Math.min(i + 200, liste.length)}/${liste.length}`);
}
console.log();
// Satırların değişen alanları farklı olduğu için tek tek güncellenir (aynı anda 8 istek).
let biten = 0;
async function isci(kuyruk) {
  for (let g; (g = kuyruk.shift()); ) {
    kontrol(await db.from("okullar").update(g.d).eq("id", g.id), `okul ${g.id} güncellenemedi`);
    if (++biten % 50 === 0 || biten === guncellemeler.length) process.stdout.write(`\rOkullar: ${biten}/${guncellemeler.length}`);
  }
}
const kuyruk = [...guncellemeler];
await Promise.all(Array.from({ length: 8 }, () => isci(kuyruk)));
console.log("\n✓ Olanak bilgisi aktarıldı.");
