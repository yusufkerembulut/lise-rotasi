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
