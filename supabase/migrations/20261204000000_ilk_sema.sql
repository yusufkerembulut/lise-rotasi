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
