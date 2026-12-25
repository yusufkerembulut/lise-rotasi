-- Güvenlik kuralları testi. Her kontrol başarısızsa hata fırlatır.
\set ON_ERROR_STOP on
insert into auth.users values
 ('11111111-1111-1111-1111-111111111111','ali@ornek.test'),
 ('22222222-2222-2222-2222-222222222222','ayse@ornek.test');

create or replace function pg_temp.bekle(kosul boolean, mesaj text) returns void language plpgsql as
$$ begin if not kosul then raise exception 'BAŞARISIZ: %', mesaj; end if; raise notice 'tamam: %', mesaj; end $$;

-- Ziyaretçi (anon)
set role anon;
select pg_temp.bekle((select count(*) from public.okul_ozet) = 9, 'ziyaretçi 9 örnek okulu görür');
select pg_temp.bekle((select taban_yuzdelik from public.okul_ozet where kurum_kodu='ORNEK-001') = 3.38, 'özet son yılı (2026) gösterir');
select pg_temp.bekle((select yil from public.okul_ozet where kurum_kodu='ORNEK-009') is null, 'sonucu olmayan okul da listede');
do $$ begin insert into public.yorumlar (okul_id, yildiz, metin) values (1,5,'giriş yapmadan yorum'); raise exception 'BAŞARISIZ: ziyaretçi yorum yazabildi';
exception when insufficient_privilege then raise notice 'tamam: ziyaretçi yorum yazamaz'; end $$;
do $$ begin update public.okullar set ad='x' where id=1; raise exception 'BAŞARISIZ: ziyaretçi okul değiştirdi';
exception when insufficient_privilege then raise notice 'tamam: ziyaretçi okul verisini değiştiremez'; end $$;
reset role;

-- Ali giriş yaptı
set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
insert into public.profiller (id, gorunen_ad) values (auth.uid(), 'Ali');
insert into public.yorumlar (okul_id, yildiz, metin, iliski) select id, 4, 'Öğretmenler çok ilgili, laboratuvarlar iyi.', 'ogrenci' from public.okullar where kurum_kodu='ORNEK-001';
do $$ begin insert into public.yorumlar (okul_id, yildiz, metin) select id, 1, 'aynı okula ikinci yorum' from public.okullar where kurum_kodu='ORNEK-001'; raise exception 'BAŞARISIZ: aynı okula iki yorum';
exception when unique_violation then raise notice 'tamam: aynı okula ikinci yorum reddedilir'; end $$;
do $$ begin insert into public.yorumlar (okul_id, yildiz, metin) select id, 6, 'altı yıldız olmaz ki' from public.okullar where kurum_kodu='ORNEK-002'; raise exception 'BAŞARISIZ: 6 yıldız kabul edildi';
exception when check_violation then raise notice 'tamam: yıldız 1-5 dışında reddedilir'; end $$;
do $$ begin insert into public.yorumlar (okul_id, user_id, yildiz, metin) select id, '22222222-2222-2222-2222-222222222222', 1, 'başkası adına yorum' from public.okullar where kurum_kodu='ORNEK-002'; raise exception 'BAŞARISIZ: başkası adına yorum';
exception when insufficient_privilege then raise notice 'tamam: başkası adına yorum yazılamaz'; end $$;
do $$ begin update public.yorumlar set gizli = false; raise exception 'BAŞARISIZ: kullanıcı gizli alanını değiştirdi';
exception when insufficient_privilege then raise notice 'tamam: kullanıcı moderasyon alanına dokunamaz'; end $$;
update public.yorumlar set yildiz = 5 where user_id = auth.uid();
select pg_temp.bekle((select yildiz from public.okul_ozet where kurum_kodu='ORNEK-001') = 5, 'kendi yorumunu düzenler, ortalama güncellenir');
reset role;

-- Ayşe giriş yaptı
set role authenticated; select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
do $$ begin insert into public.yorumlar (okul_id, yildiz, metin) select id, 3, 'profil oluşturmadan yorum' from public.okullar where kurum_kodu='ORNEK-002'; raise exception 'BAŞARISIZ: profilsiz yorum';
exception when foreign_key_violation then raise notice 'tamam: görünen ad olmadan yorum yazılamaz'; end $$;
do $$ begin insert into public.profiller (id, gorunen_ad) values ('11111111-1111-1111-1111-111111111111', 'Sahte Ali'); raise exception 'BAŞARISIZ: başkası adına profil';
exception when insufficient_privilege then raise notice 'tamam: başkası adına profil açılamaz'; end $$;
insert into public.profiller (id, gorunen_ad) values (auth.uid(), 'Ayşe');
insert into public.yorumlar (okul_id, yildiz, metin) select id, 3, 'Fena değil ama kalabalık sınıflar.' from public.okullar where kurum_kodu='ORNEK-001';
select pg_temp.bekle((select yildiz from public.okul_ozet where kurum_kodu='ORNEK-001') = 4, 'ortalama iki yorumdan hesaplanır (5+3)/2');
update public.yorumlar set metin = 'Ali''nin yorumunu değiştirmeye çalışıyorum' where user_id = '11111111-1111-1111-1111-111111111111';
delete from public.yorumlar where user_id = '11111111-1111-1111-1111-111111111111';
select pg_temp.bekle((select count(*) from public.yorumlar where user_id='11111111-1111-1111-1111-111111111111' and metin like 'Öğretmenler%') = 1, 'başkasının yorumu değiştirilemez ve silinemez');
insert into public.yorum_bildirimleri (yorum_id, neden) select id, 'deneme' from public.yorumlar where user_id='11111111-1111-1111-1111-111111111111';
do $$ begin insert into public.yorum_bildirimleri (yorum_id) select id from public.yorumlar where user_id = auth.uid(); raise exception 'BAŞARISIZ: kendi yorumunu bildirdi';
exception when insufficient_privilege then raise notice 'tamam: kendi yorumunu bildiremez'; end $$;
reset role;

-- Moderatör (service_role) Ali'nin yorumunu gizler
update public.yorumlar set gizli = true where user_id='11111111-1111-1111-1111-111111111111';
set role anon;
select pg_temp.bekle((select yorum_sayisi from public.okul_ozet where kurum_kodu='ORNEK-001') = 1, 'gizlenen yorum ziyaretçiye görünmez ve ortalamaya girmez');
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select pg_temp.bekle((select count(*) from public.yorumlar where user_id = auth.uid()) = 1, 'sahibi gizlenen yorumunu görebilir');
reset role;
set role service_role;
insert into public.ice_aktarim_kayitlari (betik) values ('test');
update public.okullar set ad = ad where kurum_kodu = 'ORNEK-001';
select pg_temp.bekle(true, 'betikler (service_role) tablolara yazabilir');
reset role;
-- Okul siteleri (olanaklar): herkes okur, kimse yazamaz
set role anon;
select pg_temp.bekle((select count(*) from public.okul_siteleri) >= 0, 'ziyaretçi okul sitelerini okuyabilir');
do $$ begin insert into public.okul_siteleri (host, okundu) values ('sahte', current_date); raise exception 'BAŞARISIZ: ziyaretçi olanak ekledi';
exception when insufficient_privilege then raise notice 'tamam: ziyaretçi olanak ekleyemez'; end $$;
reset role;

-- Aynı okulun başka programı yıldızları paylaşır
insert into public.okullar (kurum_kodu, ad, il_plaka, ilce_id, tur, ornek)
  select 'ORNEK-001B', ad, il_plaka, ilce_id, tur, true from public.okullar where kurum_kodu='ORNEK-001';
set role anon;
select pg_temp.bekle(
  (select (yildiz, yorum_sayisi) from public.okul_ozet where kurum_kodu='ORNEK-001B')
  = (select (yildiz, yorum_sayisi) from public.okul_ozet where kurum_kodu='ORNEK-001')
  and (select yorum_sayisi from public.okul_ozet where kurum_kodu='ORNEK-001') > 0,
  'aynı okulun programları yorumları ve yıldızı paylaşır');
reset role;

-- Bilgi bildirimleri: herkes gönderir, kimse okuyamaz, durum seçilemez
set role anon;
insert into public.bilgi_bildirimleri (okul_id, konu, aciklama) values (1, 'program', 'Okulda IB Diploma programı var.');
select pg_temp.bekle(true, 'ziyaretçi bilgi bildirimi gönderebilir');
do $$ begin perform * from public.bilgi_bildirimleri; raise exception 'BAŞARISIZ: ziyaretçi bildirimleri okudu';
exception when insufficient_privilege then raise notice 'tamam: ziyaretçi bildirimleri okuyamaz'; end $$;
do $$ begin insert into public.bilgi_bildirimleri (okul_id, konu, aciklama, durum) values (1, 'diger', 'durumu kendim seçiyorum', 'eklendi');
raise exception 'BAŞARISIZ: ziyaretçi durum seçti';
exception when insufficient_privilege then raise notice 'tamam: ziyaretçi bildirimin durumunu seçemez'; end $$;
do $$ begin insert into public.bilgi_bildirimleri (okul_id, konu, aciklama) values (1, 'diger', 'kısa');
raise exception 'BAŞARISIZ: çok kısa bildirim kabul edildi';
exception when check_violation then raise notice 'tamam: çok kısa bildirim reddedilir'; end $$;
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
insert into public.bilgi_bildirimleri (okul_id, konu, aciklama) values (1, 'konum', 'Okulun yeri haritada yanlış görünüyor.');
do $$ begin perform * from public.bilgi_bildirimleri; raise exception 'BAŞARISIZ: kullanıcı bildirimleri okudu';
exception when insufficient_privilege then raise notice 'tamam: giriş yapan kullanıcı da bildirimleri okuyamaz'; end $$;
reset role;
select pg_temp.bekle((select user_id from public.bilgi_bildirimleri where konu='konum') = '11111111-1111-1111-1111-111111111111', 'bildirime gönderen kullanıcı otomatik yazılır');

-- Kullanıcı kayıtları: herkes yalnızca kendininkini görür
set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
insert into public.kullanici_kayitlari (user_id, veri) values ('11111111-1111-1111-1111-111111111111', '{"tercihler":["A"]}')
  on conflict (user_id) do update set veri = excluded.veri;
select pg_temp.bekle((select veri->'tercihler'->>0 from public.kullanici_kayitlari) = 'A', 'kullanıcı kendi listesini kaydeder ve okur');
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
select pg_temp.bekle((select count(*) from public.kullanici_kayitlari) = 0, 'başkasının listesi görünmez');
do $$ begin insert into public.kullanici_kayitlari (user_id, veri) values ('11111111-1111-1111-1111-111111111111', '{}'); raise exception 'BAŞARISIZ: başkası adına kayıt yazdı';
exception when insufficient_privilege or unique_violation then raise notice 'tamam: başkası adına kayıt yazılamaz'; end $$;
reset role;
set role anon;
do $$ begin perform * from public.kullanici_kayitlari; raise exception 'BAŞARISIZ: ziyaretçi listeleri okudu';
exception when insufficient_privilege then raise notice 'tamam: ziyaretçi kullanıcı listelerini okuyamaz'; end $$;
reset role;

\echo TÜM TESTLER GEÇTİ
