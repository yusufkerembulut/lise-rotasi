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
