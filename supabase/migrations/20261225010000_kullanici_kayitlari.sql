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
