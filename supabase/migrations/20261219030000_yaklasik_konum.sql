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
