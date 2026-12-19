-- Okulların kendi MEB sitelerinden (xxx.meb.k12.tr) toplanan olanak bilgileri.
-- Kaynak: scripts/okul_siteleri.py -> scripts/olanak-aktar.mjs.
-- Bir okulun birden çok programı (okullar satırı) aynı siteyi paylaşır.
create table public.okul_siteleri (
  host            text primary key check (host ~ '^[a-z0-9-]{3,63}$'),  -- "ankarafenlisesi"
  meb_kurum_kodu  text,                                   -- sitedeki dosya yolundan
  -- Programlar ve sporlar: {"eTwinning": {"sayfa": "...", "kanit": "…metin…"}}
  -- Bir program burada yoksa "yok" değil, "sitede bulunamadı" demektir.
  programlar      jsonb not null default '{}',
  sporlar         jsonb not null default '{}',
  fiziki          jsonb not null default '{}',            -- {"Kütüphane": 1, "Fen Laboratuvarı": 2}
  durum           jsonb not null default '{}',            -- {"Öğrenci": 1054, "Öğretmen": 93, ...}
  bilgiler        jsonb not null default '{}',            -- sitedeki serbest metin alanları
  belgeler        jsonb not null default '{}',            -- {"Stratejik Plan": "https://..."}
  son_hareket     text check (son_hareket ~ '^\d{4}-\d{2}$'),  -- sitede en son yüklenen dosyanın ayı
  okundu          date not null,
  updated_at      timestamptz not null default now()
);
create trigger okul_siteleri_guncellendi before update on public.okul_siteleri
  for each row execute function public.guncellendi_ayarla();

alter table public.okullar
  add column if not exists meb_site text references public.okul_siteleri(host) on delete set null;
create index if not exists okullar_meb_site_idx on public.okullar (meb_site);

-- Konum artık okulun kendi sitesindeki haritadan da gelebilir.
alter table public.okullar drop constraint if exists okullar_konum_kaynagi_check;
alter table public.okullar add constraint okullar_konum_kaynagi_check
  check (konum_kaynagi in ('google', 'elle', 'ilce_merkezi', 'meb_sitesi'));

alter table public.okul_siteleri enable row level security;
grant select on public.okul_siteleri to anon, authenticated;
grant all on public.okul_siteleri to service_role;
create policy "herkes okur" on public.okul_siteleri for select using (true);

-- Görünümün sonuna site adı eklenir (karşılaştırma ekranı olanakları buradan bulur).
create or replace view public.okul_ozet with (security_invoker = true) as
select
  o.id, o.kurum_kodu, o.ad, o.tur, o.pansiyon, o.yabanci_dil,
  o.lat, o.lng, o.ornek,
  i.plaka as il_plaka, i.ad as il, i.bolge,
  ic.id as ilce_id, ic.ad as ilce,
  son.yil, son.taban_puan, son.taban_yuzdelik, son.kontenjan,
  coalesce(y.ortalama, 0)::numeric(3,2) as yildiz,
  coalesce(y.sayi, 0)::integer        as yorum_sayisi,
  o.alan, o.program, o.ogrenim_suresi,
  o.meb_site
from public.okullar o
join public.iller   i  on i.plaka = o.il_plaka
join public.ilceler ic on ic.id   = o.ilce_id
left join lateral (
  select s.yil, s.taban_puan, s.taban_yuzdelik, s.kontenjan
  from public.lgs_sonuclari s
  where s.okul_id = o.id
  order by s.yil desc
  limit 1
) son on true
left join lateral (
  select avg(r.yildiz) as ortalama, count(*) as sayi
  from public.yorumlar r
  where r.okul_id = o.id and not r.gizli
) y on true;
