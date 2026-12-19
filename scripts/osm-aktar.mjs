#!/usr/bin/env node
/**
 * scripts/osm_konum.py'nin bulduğu konumları Supabase'e yazar.
 *
 *   npm run osm:aktar                    # veri/osm-konumlari.csv
 *   npm run osm:aktar -- --deneme        # yazmadan özet
 *   npm run osm:aktar -- --geri-al       # OpenStreetMap'ten gelen bütün konumları siler
 *
 * Yalnızca konumu olmayan ya da konumu ilçe merkezi/OSM olan okullara yazar; okulun kendi
 * sitesinden, Google'dan ya da elle girilmiş konumlara dokunmaz.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const arg = process.argv.slice(2);
const DENEME = arg.includes("--deneme");
const GERI_AL = arg.includes("--geri-al");
const DOSYA = arg.find((a) => !a.startsWith("--")) ?? "veri/osm-konumlari.csv";
const dur = (m) => { console.error(`\n✗ ${m}`); process.exit(1); };

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anahtar = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !anahtar) dur("NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SECRET_KEY (.env.local) gerekli.");
const yalnizApikey = (girdi, ayar = {}) => {
  const b = new Headers(ayar.headers);
  if (anahtar.startsWith("sb_")) b.delete("Authorization");
  return fetch(girdi, { ...ayar, headers: b });
};
const db = createClient(url, anahtar, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: yalnizApikey } });
const kontrol = (s, ne) => { if (s.error) dur(`${ne}: ${s.error.message}`); return s.data; };

if (GERI_AL) {
  const { count } = await db.from("okullar").select("id", { count: "exact", head: true }).eq("konum_kaynagi", "osm");
  console.log(`OpenStreetMap konumu olan ${count} program satırı.`);
  if (!DENEME) {
    kontrol(await db.from("okullar").update({ lat: null, lng: null, konum_kaynagi: null, konum_guncellendi: null }).eq("konum_kaynagi", "osm"), "geri alınamadı");
    console.log("✓ OpenStreetMap konumları silindi.");
  }
  process.exit(0);
}

const [bas, ...satirlar] = readFileSync(DOSYA, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
const sut = bas.split(";");
const bulunan = satirlar.map((s) => Object.fromEntries(s.split(";").map((v, i) => [sut[i], v]))).filter((r) => r.durum === "bulundu");
console.log(`${DOSYA}: ${bulunan.length} okulun konumu bulunmuş.`);

const iller = new Map(kontrol(await db.from("iller").select("plaka, ad"), "iller").map((i) => [i.plaka, i.ad]));
const ilceler = new Map(kontrol(await db.from("ilceler").select("id, ad"), "ilçeler").map((i) => [i.id, i.ad]));
const okullar = [];
for (let b = 0; ; b += 1000) {
  const s = kontrol(await db.from("okullar").select("id, ad, il_plaka, ilce_id, lat, konum_kaynagi").order("id").range(b, b + 999), "okullar");
  okullar.push(...s);
  if (s.length < 1000) break;
}
const grup = new Map();
for (const o of okullar) {
  const k = `${iller.get(o.il_plaka)}|${ilceler.get(o.ilce_id)}|${o.ad}`;
  grup.set(k, [...(grup.get(k) ?? []), o]);
}
const guncelle = [];
let eslesmeyen = 0;
for (const r of bulunan) {
  const g = grup.get(`${r.il}|${r.ilce}|${r.okul}`);
  if (!g) { eslesmeyen++; continue; }
  for (const o of g)
    if (o.lat == null || o.konum_kaynagi === "ilce_merkezi" || o.konum_kaynagi === "osm")
      guncelle.push({ id: o.id, lat: Number(r.lat), lng: Number(r.lng) });
}
console.log(`Eşleşmeyen: ${eslesmeyen}. Yazılacak program satırı: ${guncelle.length}.`);
if (DENEME) process.exit(0);
const zaman = new Date().toISOString();
const kuyruk = [...guncelle];
let biten = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let g; (g = kuyruk.shift()); ) {
    kontrol(await db.from("okullar").update({ lat: g.lat, lng: g.lng, konum_kaynagi: "osm", konum_guncellendi: zaman }).eq("id", g.id), `okul ${g.id}`);
    if (++biten % 100 === 0) process.stdout.write(`\r${biten}/${guncelle.length}`);
  }
}));
console.log(`\n✓ ${biten} program satırına OpenStreetMap konumu yazıldı.`);
