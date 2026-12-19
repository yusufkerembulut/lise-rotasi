-- Konum OpenStreetMap'ten de gelebilir (scripts/osm_konum.py -> scripts/osm-aktar.mjs).
-- Geri almak için: npm run osm:aktar -- --geri-al  (yalnızca 'osm' konumlarını siler).
alter table public.okullar drop constraint if exists okullar_konum_kaynagi_check;
alter table public.okullar add constraint okullar_konum_kaynagi_check
  check (konum_kaynagi in ('google', 'elle', 'ilce_merkezi', 'meb_sitesi', 'osm'));
