#!/usr/bin/env node
/**
 * İlçe merkezlerini (scripts/ilce_merkezleri.py) yazar ve konumu bilinmeyen okullara
 * ilçe merkezini "yaklaşık konum" olarak verir (konum_kaynagi = 'ilce_merkezi').
 *
 *   npm run konum:yaklasik                  # veri/ilce-merkezleri.csv
 *   npm run konum:yaklasik -- --deneme      # yazmadan özet
 *   npm run konum:yaklasik -- --geri-al     # okullardaki yaklaşık konumları siler
 *                                           # (ilçe merkezleri kalır; konum seçicide işe yarar)
 *
 * Yalnızca konumu boş okullara yazar. Sonradan gerçek konum bulunursa (osm:aktar, olanak:aktar)
 * yaklaşık konumun üzerine yazılır.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const arg = process.argv.slice(2);
const DENEME = arg.includes("--deneme");
const GERI_AL = arg.includes("--geri-al");
const DOSYA = arg.find((a) => !a.startsWith("--")) ?? "veri/ilce-merkezleri.csv";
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
  const { count } = await db.from("okullar").select("id", { count: "exact", head: true }).eq("konum_kaynagi", "ilce_merkezi");
  console.log(`Yaklaşık (ilçe merkezi) konumu olan ${count} program satırı.`);
  if (!DENEME) {
    kontrol(await db.from("okullar").update({ lat: null, lng: null, konum_kaynagi: null, konum_guncellendi: null }).eq("konum_kaynagi", "ilce_merkezi"), "geri alınamadı");
    console.log("✓ Yaklaşık konumlar silindi.");
  }
  process.exit(0);
}

// 1) İlçe merkezleri: yalnızca boş olanlar doldurulur.
const [bas, ...satirlar] = readFileSync(DOSYA, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
const sut = bas.split(";");
const bulunan = satirlar.map((s) => Object.fromEntries(s.split(";").map((v, i) => [sut[i], v]))).filter((r) => r.durum === "bulundu");
const ilceler = kontrol(await db.from("ilceler").select("id, lat, lng"), "ilçeler");
const merkez = new Map(ilceler.filter((i) => i.lat != null).map((i) => [i.id, { lat: i.lat, lng: i.lng }]));
const yeniIlce = bulunan.filter((r) => !merkez.has(Number(r.id)));
for (const r of yeniIlce) merkez.set(Number(r.id), { lat: Number(r.lat), lng: Number(r.lng) });
console.log(`${DOSYA}: ${bulunan.length} ilçe; ${yeniIlce.length} ilçenin merkezi yazılacak. Merkezi bilinen ilçe: ${merkez.size}/${ilceler.length}.`);

// 2) Konumu boş okullar.
const bos = [];
for (let b = 0; ; b += 1000) {
  const s = kontrol(await db.from("okullar").select("id, ilce_id").is("lat", null).order("id").range(b, b + 999), "okullar");
  bos.push(...s);
  if (s.length < 1000) break;
}
const yazilacak = bos.filter((o) => merkez.has(o.ilce_id));
console.log(`Konumu boş program satırı: ${bos.length}; ilçe merkezi yazılacak: ${yazilacak.length}.`);
if (DENEME) process.exit(0);

async function sirayla(isler, f) {
  const kuyruk = [...isler];
  await Promise.all(Array.from({ length: 8 }, async () => { for (let i; (i = kuyruk.shift()); ) await f(i); }));
}
await sirayla(yeniIlce, async (r) =>
  kontrol(await db.from("ilceler").update({ lat: Number(r.lat), lng: Number(r.lng) }).eq("id", Number(r.id)).is("lat", null), `ilçe ${r.id}`));
console.log(`✓ ${yeniIlce.length} ilçe merkezi yazıldı.`);
const zaman = new Date().toISOString();
await sirayla(yazilacak, async (o) => {
  const m = merkez.get(o.ilce_id);
  kontrol(await db.from("okullar").update({ lat: m.lat, lng: m.lng, konum_kaynagi: "ilce_merkezi", konum_guncellendi: zaman })
    .eq("id", o.id).is("lat", null), `okul ${o.id}`);
});
console.log(`✓ ${yazilacak.length} program satırına yaklaşık konum yazıldı.`);
