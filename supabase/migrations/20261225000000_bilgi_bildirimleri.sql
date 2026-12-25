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
