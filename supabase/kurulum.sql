-- OTOMATİK ÜRETİLDİ (npm run sql:birlestir). Elle düzenlemeyin; supabase/migrations'ı düzenleyin.
-- Yeni ve BOŞ bir Supabase projesinde SQL Editor'a yapıştırıp bir kez çalıştırın.
begin;

-- ===== supabase/migrations/20261204000000_ilk_sema.sql =====
-- LGS Tercih Robotu: ilk şema
-- Okuma herkese açık; yazma yalnızca içe aktarma betiklerinde (service_role).
-- Yorumlar: her kullanıcı her okula bir yorum, 1-5 yıldız.

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------
-- Ortak: updated_at
-- ---------------------------------------------------------------
create or replace function public.guncellendi_ayarla()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------
-- İller ve ilçeler
-- ---------------------------------------------------------------
create table public.iller (
  plaka  smallint primary key check (plaka between 1 and 81),
  ad     text not null unique,
  bolge  text not null check (bolge in (
           'Marmara','Ege','Akdeniz','İç Anadolu','Karadeniz',
           'Doğu Anadolu','Güneydoğu Anadolu')),
  lat    double precision check (lat between 35 and 43),
  lng    double precision check (lng between 25 and 45)
);

create table public.ilceler (
  id        integer generated always as identity primary key,
  il_plaka  smallint not null references public.iller(plaka),
  ad        text not null,
  -- İlçe merkezi: konum izni verilmeyince uzaklık buna göre hesaplanır.
  lat       double precision check (lat between 35 and 43),
  lng       double precision check (lng between 25 and 45),
  unique (il_plaka, ad)
);

-- ---------------------------------------------------------------
-- Okullar
-- ---------------------------------------------------------------
create table public.okullar (
  id                 bigint generated always as identity primary key,
  kurum_kodu         text not null unique,          -- MEB kurum kodu
  ad                 text not null,
  il_plaka           smallint not null references public.iller(plaka),
  ilce_id            integer  not null references public.ilceler(id),
  tur                text not null,                 -- Fen Lisesi, Anadolu Lisesi, ...
  pansiyon           boolean,                       -- null = bilinmiyor
  yabanci_dil        text,
  ogrenim_suresi     smallint check (ogrenim_suresi between 4 and 5),
  cinsiyet           text check (cinsiyet in ('karma','kiz','erkek')),
  adres              text,
  telefon            text,
  web                text,
  instagram          text,
  ozellikler         text[] not null default '{}',  -- "Fizik laboratuvarı", "AP programı" ...
  -- Konum (scripts/konum-bul). Google koşulları: place_id kalıcı,
  -- lat/lng en fazla 30 gün önbellek -> konum_guncellendi ile takip edilir.
  lat                double precision check (lat between 35 and 43),
  lng                double precision check (lng between 25 and 45),
  google_place_id    text,
  konum_kaynagi      text check (konum_kaynagi in ('google','elle','ilce_merkezi')),
  konum_supheli      boolean not null default false,
  konum_guncellendi  timestamptz,
  ornek              boolean not null default false, -- deneme verisi; sitede işaretlenir
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index okullar_il_idx   on public.okullar (il_plaka);
create index okullar_ilce_idx on public.okullar (ilce_id);
create index okullar_tur_idx  on public.okullar (tur);
create index okullar_ad_trgm  on public.okullar using gin (lower(ad) extensions.gin_trgm_ops);
create trigger okullar_guncellendi before update on public.okullar
  for each row execute function public.guncellendi_ayarla();

-- ---------------------------------------------------------------
-- Yıllara göre LGS sonuçları
-- ---------------------------------------------------------------
create table public.lgs_sonuclari (
  okul_id         bigint   not null references public.okullar(id) on delete cascade,
  yil             smallint not null check (yil between 2018 and 2100),
  taban_puan      numeric(8,4) check (taban_puan between 0 and 500),
  taban_yuzdelik  numeric(6,2) check (taban_yuzdelik between 0 and 100),
  kontenjan       integer check (kontenjan >= 0),
  kaynak          text,       -- dosya adı ya da link
  primary key (okul_id, yil)
);
create index lgs_yil_yuzdelik_idx on public.lgs_sonuclari (yil, taban_yuzdelik);

-- ---------------------------------------------------------------
-- Üniversite yerleştirmeleri (okulun yayımladığı listeler)
-- ---------------------------------------------------------------
create table public.universite_yerlestirmeleri (
  id              bigint generated always as identity primary key,
  okul_id         bigint   not null references public.okullar(id) on delete cascade,
  yil             smallint not null check (yil between 2000 and 2100),
  universite      text not null,
  program         text not null,
  ogrenci_sayisi  smallint not null default 1 check (ogrenci_sayisi > 0),
  basari_sirasi   integer check (basari_sirasi > 0),
  kaynak_url      text,
  unique (okul_id, yil, universite, program)
);
create index uni_okul_idx on public.universite_yerlestirmeleri (okul_id, yil desc);

-- ---------------------------------------------------------------
-- Profiller ve yorumlar
-- ---------------------------------------------------------------
create table public.profiller (
  id           uuid primary key references auth.users(id) on delete cascade,
  gorunen_ad   text not null check (char_length(gorunen_ad) between 2 and 40),
  created_at   timestamptz not null default now()
);

create table public.yorumlar (
  id          bigint generated always as identity primary key,
  okul_id     bigint not null references public.okullar(id) on delete cascade,
  user_id     uuid   not null default auth.uid() references auth.users(id) on delete cascade,
  yildiz      smallint not null check (yildiz between 1 and 5),
  metin       text not null check (char_length(btrim(metin)) between 10 and 2000),
  iliski      text check (iliski in ('ogrenci','mezun','veli','diger')),
  gizli       boolean not null default false,   -- moderasyon
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (okul_id, user_id)                     -- her kullanıcı her okula bir yorum
);
create index yorumlar_okul_idx on public.yorumlar (okul_id, created_at desc);
create trigger yorumlar_guncellendi before update on public.yorumlar
  for each row execute function public.guncellendi_ayarla();

create table public.yorum_bildirimleri (
  yorum_id    bigint not null references public.yorumlar(id) on delete cascade,
  user_id     uuid   not null default auth.uid() references auth.users(id) on delete cascade,
  neden       text check (char_length(neden) <= 500),
  created_at  timestamptz not null default now(),
  primary key (yorum_id, user_id)
);

-- ---------------------------------------------------------------
-- İçe aktarma günlüğü (yalnızca betikler)
-- ---------------------------------------------------------------
create table public.ice_aktarim_kayitlari (
  id         bigint generated always as identity primary key,
  betik      text not null,
  yil        smallint,
  basladi    timestamptz not null default now(),
  bitti      timestamptz,
  ozet       jsonb
);

-- ---------------------------------------------------------------
-- Liste ekranının okuduğu görünüm: son yılın sonucu + yıldız ortalaması
-- ---------------------------------------------------------------
create view public.okul_ozet with (security_invoker = true) as
select
  o.id, o.kurum_kodu, o.ad, o.tur, o.pansiyon, o.yabanci_dil,
  o.lat, o.lng, o.ornek,
  i.plaka as il_plaka, i.ad as il, i.bolge,
  ic.id as ilce_id, ic.ad as ilce,
  son.yil, son.taban_puan, son.taban_yuzdelik, son.kontenjan,
  coalesce(y.ortalama, 0)::numeric(3,2) as yildiz,
  coalesce(y.sayi, 0)::integer        as yorum_sayisi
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

-- ---------------------------------------------------------------
-- Yetkiler ve satır düzeyinde güvenlik
-- ---------------------------------------------------------------
alter table public.iller                      enable row level security;
alter table public.ilceler                    enable row level security;
alter table public.okullar                    enable row level security;
alter table public.lgs_sonuclari              enable row level security;
alter table public.universite_yerlestirmeleri enable row level security;
alter table public.profiller                  enable row level security;
alter table public.yorumlar                   enable row level security;
alter table public.yorum_bildirimleri         enable row level security;
alter table public.ice_aktarim_kayitlari      enable row level security;

-- Herkese açık okuma
grant select on public.iller, public.ilceler, public.okullar, public.lgs_sonuclari,
  public.universite_yerlestirmeleri, public.profiller, public.yorumlar, public.okul_ozet
  to anon, authenticated;

create policy "herkes okur" on public.iller                      for select using (true);
create policy "herkes okur" on public.ilceler                    for select using (true);
create policy "herkes okur" on public.okullar                    for select using (true);
create policy "herkes okur" on public.lgs_sonuclari              for select using (true);
create policy "herkes okur" on public.universite_yerlestirmeleri for select using (true);
create policy "herkes okur" on public.profiller                  for select using (true);

-- Profil: yalnızca kendi
grant insert (id, gorunen_ad), update (gorunen_ad) on public.profiller to authenticated;
create policy "kendi profilini ekler" on public.profiller for insert to authenticated
  with check (id = (select auth.uid()));
create policy "kendi profilini gunceller" on public.profiller for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Yorumlar: gizlenenleri yalnızca sahibi görür; kullanıcı 'gizli' alanına dokunamaz
create policy "gorunur yorumlari okur" on public.yorumlar for select
  using (not gizli or user_id = (select auth.uid()));
grant insert (okul_id, yildiz, metin, iliski),
      update (yildiz, metin, iliski),
      delete
  on public.yorumlar to authenticated;
create policy "kendi yorumunu ekler" on public.yorumlar for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "kendi yorumunu gunceller" on public.yorumlar for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "kendi yorumunu siler" on public.yorumlar for delete to authenticated
  using (user_id = (select auth.uid()));

-- Bildirim: herkes kendi bildirimini ekler/görür; kendi yorumunu bildiremez
grant select, insert (yorum_id, neden) on public.yorum_bildirimleri to authenticated;
create policy "kendi bildirimini okur" on public.yorum_bildirimleri for select to authenticated
  using (user_id = (select auth.uid()));
create policy "baskasinin yorumunu bildirir" on public.yorum_bildirimleri for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and not exists (select 1 from public.yorumlar r
                    where r.id = yorum_id and r.user_id = (select auth.uid()))
  );

-- ice_aktarim_kayitlari: politika yok -> yalnızca service_role erişir.

-- ---------------------------------------------------------------
-- 81 il
-- ---------------------------------------------------------------
insert into public.iller (plaka, ad, bolge) values
 (1,'Adana','Akdeniz'),(2,'Adıyaman','Güneydoğu Anadolu'),(3,'Afyonkarahisar','Ege'),
 (4,'Ağrı','Doğu Anadolu'),(5,'Amasya','Karadeniz'),(6,'Ankara','İç Anadolu'),
 (7,'Antalya','Akdeniz'),(8,'Artvin','Karadeniz'),(9,'Aydın','Ege'),
 (10,'Balıkesir','Marmara'),(11,'Bilecik','Marmara'),(12,'Bingöl','Doğu Anadolu'),
 (13,'Bitlis','Doğu Anadolu'),(14,'Bolu','Karadeniz'),(15,'Burdur','Akdeniz'),
 (16,'Bursa','Marmara'),(17,'Çanakkale','Marmara'),(18,'Çankırı','İç Anadolu'),
 (19,'Çorum','Karadeniz'),(20,'Denizli','Ege'),(21,'Diyarbakır','Güneydoğu Anadolu'),
 (22,'Edirne','Marmara'),(23,'Elazığ','Doğu Anadolu'),(24,'Erzincan','Doğu Anadolu'),
 (25,'Erzurum','Doğu Anadolu'),(26,'Eskişehir','İç Anadolu'),(27,'Gaziantep','Güneydoğu Anadolu'),
 (28,'Giresun','Karadeniz'),(29,'Gümüşhane','Karadeniz'),(30,'Hakkari','Doğu Anadolu'),
 (31,'Hatay','Akdeniz'),(32,'Isparta','Akdeniz'),(33,'Mersin','Akdeniz'),
 (34,'İstanbul','Marmara'),(35,'İzmir','Ege'),(36,'Kars','Doğu Anadolu'),
 (37,'Kastamonu','Karadeniz'),(38,'Kayseri','İç Anadolu'),(39,'Kırklareli','Marmara'),
 (40,'Kırşehir','İç Anadolu'),(41,'Kocaeli','Marmara'),(42,'Konya','İç Anadolu'),
 (43,'Kütahya','Ege'),(44,'Malatya','Doğu Anadolu'),(45,'Manisa','Ege'),
 (46,'Kahramanmaraş','Akdeniz'),(47,'Mardin','Güneydoğu Anadolu'),(48,'Muğla','Ege'),
 (49,'Muş','Doğu Anadolu'),(50,'Nevşehir','İç Anadolu'),(51,'Niğde','İç Anadolu'),
 (52,'Ordu','Karadeniz'),(53,'Rize','Karadeniz'),(54,'Sakarya','Marmara'),
 (55,'Samsun','Karadeniz'),(56,'Siirt','Güneydoğu Anadolu'),(57,'Sinop','Karadeniz'),
 (58,'Sivas','İç Anadolu'),(59,'Tekirdağ','Marmara'),(60,'Tokat','Karadeniz'),
 (61,'Trabzon','Karadeniz'),(62,'Tunceli','Doğu Anadolu'),(63,'Şanlıurfa','Güneydoğu Anadolu'),
 (64,'Uşak','Ege'),(65,'Van','Doğu Anadolu'),(66,'Yozgat','İç Anadolu'),
 (67,'Zonguldak','Karadeniz'),(68,'Aksaray','İç Anadolu'),(69,'Bayburt','Karadeniz'),
 (70,'Karaman','İç Anadolu'),(71,'Kırıkkale','İç Anadolu'),(72,'Batman','Güneydoğu Anadolu'),
 (73,'Şırnak','Güneydoğu Anadolu'),(74,'Bartın','Karadeniz'),(75,'Ardahan','Doğu Anadolu'),
 (76,'Iğdır','Doğu Anadolu'),(77,'Yalova','Marmara'),(78,'Karabük','Karadeniz'),
 (79,'Kilis','Güneydoğu Anadolu'),(80,'Osmaniye','Akdeniz'),(81,'Düzce','Karadeniz');

-- ===== supabase/migrations/20261204010000_yorum_profil.sql =====
-- Yorum yazmak için önce görünen ad (profil) gerekir.
-- Bu bağ sayesinde yorumlar yazarın görünen adıyla birlikte okunabilir (e-posta asla).
alter table public.yorumlar
  add constraint yorumlar_profil_fk foreign key (user_id)
  references public.profiller(id) on delete cascade;

-- ===== supabase/migrations/20261217000000_programlar.sql =====
-- Her satır bir "tercih edilebilir program": aynı okulun farklı alan/program/dil
-- seçeneklerinin taban puanı ayrıdır (LGS tercihi de program bazında yapılır).
alter table public.okullar
  add column if not exists alan    text,   -- ör. "Fen ve Sosyal Bilimler Programı"
  add column if not exists program text;   -- ör. "Hazırlık Sınıfı Bulunan Anadolu Lisesi"

-- Görünüme yeni alanlar eklenir (sona eklemek "create or replace" ile mümkündür).
create or replace view public.okul_ozet with (security_invoker = true) as
select
  o.id, o.kurum_kodu, o.ad, o.tur, o.pansiyon, o.yabanci_dil,
  o.lat, o.lng, o.ornek,
  i.plaka as il_plaka, i.ad as il, i.bolge,
  ic.id as ilce_id, ic.ad as ilce,
  son.yil, son.taban_puan, son.taban_yuzdelik, son.kontenjan,
  coalesce(y.ortalama, 0)::numeric(3,2) as yildiz,
  coalesce(y.sayi, 0)::integer        as yorum_sayisi,
  o.alan, o.program, o.ogrenim_suresi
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

-- ===== supabase/migrations/20261217010000_betik_yetkileri.sql =====
-- Yeni Supabase projeleri tablolara varsayılan erişim vermiyor.
-- İçe aktarma ve konum betikleri (secret key = service_role) tüm tablolara yazabilmeli.
grant usage on schema public to service_role;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables    to service_role;
alter default privileges in schema public grant all on sequences to service_role;

-- ===== supabase/migrations/20261219000000_okul_siteleri.sql =====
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

-- ===== supabase/migrations/20261219010000_okul_yorumlari.sql =====
-- Yorumlar okul başınadır, program başına değil: aynı okulun farklı programları
-- (okullar satırları: aynı ad + ilçe) yorumları ve yıldız ortalamasını paylaşır.
-- Site yorumu hep okulun en küçük id'li satırına yazar; böylece "her kullanıcı her okula
-- bir yorum" kuralı (unique okul_id, user_id) okul düzeyinde de geçerli olur.
create index if not exists okullar_ilce_ad_idx on public.okullar (ilce_id, ad);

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
  join public.okullar k on k.id = r.okul_id
  where k.ilce_id = o.ilce_id and k.ad = o.ad and not r.gizli
) y on true;

-- ===== supabase/migrations/20261219020000_osm_konum.sql =====
-- Konum OpenStreetMap'ten de gelebilir (scripts/osm_konum.py -> scripts/osm-aktar.mjs).
-- Geri almak için: npm run osm:aktar -- --geri-al  (yalnızca 'osm' konumlarını siler).
alter table public.okullar drop constraint if exists okullar_konum_kaynagi_check;
alter table public.okullar add constraint okullar_konum_kaynagi_check
  check (konum_kaynagi in ('google', 'elle', 'ilce_merkezi', 'meb_sitesi', 'osm'));

-- ===== supabase/migrations/20261219030000_yaklasik_konum.sql =====
-- Konumu bilinmeyen okullara ilçe merkezi "yaklaşık konum" olarak yazılır (konum_kaynagi = 'ilce_merkezi').
-- Liste ve karşılaştırmada uzaklığın yaklaşık olduğu gösterilebilsin diye görünüme konum_kaynagi eklenir.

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
  o.meb_site,
  o.konum_kaynagi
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
  join public.okullar k on k.id = r.okul_id
  where k.ilce_id = o.ilce_id and k.ad = o.ad and not r.gizli
) y on true;

-- ===== supabase/migrations/20261225000000_bilgi_bildirimleri.sql =====
-- "Eksik ya da yanlış bilgi bildir": okul sayfasından herkes (giriş yapmadan da) bildirim gönderebilir.
-- Bildirimler herkese açık DEĞİLDİR: kimse okuyamaz; yalnızca site sahibi Supabase panelinden görür.
-- Bildirim kendiliğinden siteye eklenmez; kontrol edilip elle eklenir (durum: yeni → eklendi / reddedildi).
create table public.bilgi_bildirimleri (
  id          bigint generated always as identity primary key,
  okul_id     bigint not null references public.okullar(id) on delete cascade,
  konu        text   not null check (konu in ('program', 'konum', 'iletisim', 'puan', 'diger')),
  aciklama    text   not null check (char_length(btrim(aciklama)) between 10 and 1000),
  kaynak      text   check (kaynak is null or (char_length(kaynak) <= 300 and kaynak ~ '^https?://')),
  iliski      text   check (iliski is null or iliski in ('ogrenci', 'veli', 'ogretmen', 'mezun', 'diger')),
  user_id     uuid   default auth.uid() references auth.users(id) on delete set null,
  durum       text   not null default 'yeni' check (durum in ('yeni', 'eklendi', 'reddedildi')),
  created_at  timestamptz not null default now()
);
create index bilgi_bildirimleri_durum_idx on public.bilgi_bildirimleri (durum, created_at desc);

alter table public.bilgi_bildirimleri enable row level security;
-- Yalnızca bu sütunlar yazılabilir; user_id ve durum kullanıcı tarafından seçilemez.
grant insert (okul_id, konu, aciklama, kaynak, iliski) on public.bilgi_bildirimleri to anon, authenticated;
grant all on public.bilgi_bildirimleri to service_role;
create policy "herkes bildirir" on public.bilgi_bildirimleri for insert to anon, authenticated
  with check (durum = 'yeni' and user_id is not distinct from (select auth.uid()));
-- select politikası yok: ziyaretçiler ve kullanıcılar bildirimleri okuyamaz.

-- ===== supabase/migrations/20261225010000_kullanici_kayitlari.sql =====
-- Hesabı olan kullanıcının puanı, yüzdeliği ve okul listesi; sayfa yenilenince ya da başka cihazda kaybolmasın.
-- Konum burada saklanmaz. Herkes yalnızca kendi satırını görür ve değiştirir; hesap silinince satır da silinir.
create table public.kullanici_kayitlari (
  user_id     uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  veri        jsonb not null default '{}' check (jsonb_typeof(veri) = 'object' and pg_column_size(veri) <= 4096),
  updated_at  timestamptz not null default now()
);
create trigger kullanici_kayitlari_guncellendi before update on public.kullanici_kayitlari
  for each row execute function public.guncellendi_ayarla();

alter table public.kullanici_kayitlari enable row level security;
revoke all on public.kullanici_kayitlari from anon, authenticated;
grant select, insert, update, delete on public.kullanici_kayitlari to authenticated;
grant all on public.kullanici_kayitlari to service_role;
create policy "kendi kaydı" on public.kullanici_kayitlari for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ===== supabase/seed.sql (örnek veri) =====
-- Deneme verisi. Gerçek veri scripts/ altındaki içe aktarma betikleriyle gelir.
-- Buradaki okulların hepsi ornek = true: sitede "örnek veri" diye işaretlenir.
-- Okul adları uydurmadır; tek istisna prototipteki Hasan Polatkan Anadolu Lisesi
-- (rakamları prototipten alındı, MEB kaynağıyla henüz doğrulanmadı).

insert into public.ilceler (il_plaka, ad, lat, lng) values
 (34,'Kadıköy',40.990,29.029),(34,'Beşiktaş',41.043,29.007),(34,'Üsküdar',41.023,29.015),
 (34,'Bakırköy',40.980,28.872),(34,'Fatih',41.019,28.940),
 (6,'Çankaya',39.900,32.860),(6,'Keçiören',39.980,32.865),
 (35,'Konak',38.418,27.128),(35,'Bornova',38.466,27.218)
on conflict (il_plaka, ad) do nothing;

with ilce as (select id, il_plaka, ad from public.ilceler)
insert into public.okullar
  (kurum_kodu, ad, il_plaka, ilce_id, tur, pansiyon, yabanci_dil, ogrenim_suresi, cinsiyet,
   adres, telefon, web, instagram, ozellikler, lat, lng, konum_kaynagi, ornek)
select v.kod, v.ad, v.il, (select id from ilce where il_plaka = v.il and ad = v.ilce),
       v.tur, v.pansiyon, v.dil, 4, v.cins, v.adres, v.tel, v.web, v.ig, v.ozl, v.lat, v.lng, 'elle', true
from (values
 ('ORNEK-001','Hasan Polatkan Anadolu Lisesi',34,'Bakırköy','Anadolu Lisesi',false,'İngilizce','karma',
  'Ataköy 7-8-9-10. Kısım Mah., Hanımeli Çiçeği Sk. No: 4, Bakırköy / İstanbul','(212) 559 57 00',
  'https://hasanpolatkananadolulisesi.meb.k12.tr','https://www.instagram.com/hasanpolatkanal',
  array['16 derslik','Konferans salonu','Biyoloji laboratuvarı','Fizik laboratuvarı','Müzik sınıfı','AP programı','eTwinning'],
  40.98950,28.84142),
 ('ORNEK-002','Örnek Kadıköy Fen Lisesi',34,'Kadıköy','Fen Lisesi',true,'İngilizce','karma',null,null,null,null,array[]::text[],40.992,29.035),
 ('ORNEK-003','Örnek Üsküdar Sosyal Bilimler Lisesi',34,'Üsküdar','Sosyal Bilimler Lisesi',true,'Almanca','karma',null,null,null,null,array[]::text[],41.026,29.020),
 ('ORNEK-004','Örnek Fatih Anadolu İmam Hatip Lisesi',34,'Fatih','Anadolu İmam Hatip Lisesi',false,'İngilizce','kiz',null,null,null,null,array[]::text[],41.015,28.945),
 ('ORNEK-005','Örnek Beşiktaş Mesleki ve Teknik Anadolu Lisesi',34,'Beşiktaş','Mesleki ve Teknik Anadolu Lisesi',false,'İngilizce','karma',null,null,null,null,array[]::text[],41.046,29.002),
 ('ORNEK-006','Örnek Çankaya Fen Lisesi',6,'Çankaya','Fen Lisesi',true,'İngilizce','karma',null,null,null,null,array[]::text[],39.905,32.855),
 ('ORNEK-007','Örnek Keçiören Anadolu Lisesi',6,'Keçiören','Anadolu Lisesi',false,'İngilizce','karma',null,null,null,null,array[]::text[],39.982,32.870),
 ('ORNEK-008','Örnek Bornova Anadolu Lisesi',35,'Bornova','Anadolu Lisesi',false,'Almanca','karma',null,null,null,null,array[]::text[],38.470,27.220),
 ('ORNEK-009','Örnek Konak Anadolu Lisesi',35,'Konak','Anadolu Lisesi',null,null,null,null,null,null,null,array[]::text[],null,null)
) as v(kod, ad, il, ilce, tur, pansiyon, dil, cins, adres, tel, web, ig, ozl, lat, lng)
on conflict (kurum_kodu) do nothing;

insert into public.lgs_sonuclari (okul_id, yil, taban_puan, taban_yuzdelik, kontenjan, kaynak)
select o.id, v.yil, v.puan, v.yuzde, v.kont, 'ornek'
from (values
 ('ORNEK-001',2026,446.8443,3.38,90),('ORNEK-001',2025,446.9122,4.04,90),
 ('ORNEK-001',2024,456.6003,3.50,90),('ORNEK-001',2023,465.4634,3.84,90),
 ('ORNEK-002',2026,481.2200,0.61,150),('ORNEK-002',2025,479.9000,0.70,150),
 ('ORNEK-003',2026,462.1000,1.95,120),
 ('ORNEK-004',2026,421.5000,7.80,180),
 ('ORNEK-005',2026,380.2500,18.40,240),
 ('ORNEK-006',2026,476.0500,0.88,150),
 ('ORNEK-007',2026,431.7000,6.10,210),
 ('ORNEK-008',2026,440.3000,4.90,210)
 -- ORNEK-009: sonucu yok (yeni açılan okul durumu)
) as v(kod, yil, puan, yuzde, kont)
join public.okullar o on o.kurum_kodu = v.kod
on conflict (okul_id, yil) do nothing;

insert into public.universite_yerlestirmeleri (okul_id, yil, universite, program, ogrenci_sayisi, basari_sirasi, kaynak_url)
select o.id, v.yil, v.uni, v.prg, v.n, v.sira,
       'https://hasanpolatkananadolulisesi.meb.k12.tr/icerikler/2023universiteyerlestirmesonuclari_14194494.html'
from (values
 (2024,'İstanbul Medeniyet Üniversitesi','Tıp',1,11277),
 (2024,'Trakya Üniversitesi','Tıp',1,18600),
 (2023,'İstanbul Üniversitesi','İstanbul Tıp',1,null),
 (2023,'Marmara Üniversitesi','Tıp (İngilizce)',1,null),
 (2023,'İstanbul Üniversitesi','Diş Hekimliği',2,null),
 (2023,'İstanbul Teknik Üniversitesi','Bilgisayar Mühendisliği (İngilizce)',1,null)
) as v(yil, uni, prg, n, sira)
join public.okullar o on o.kurum_kodu = 'ORNEK-001'
on conflict (okul_id, yil, universite, program) do nothing;

commit;
