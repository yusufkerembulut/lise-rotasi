-- Yeni bildirim gelince Google Apps Script adresine haber verir (araclar/bildirim-maili.gs.js).
-- Aşağıdaki BURAYA_ADRES yazısını silip yerine Google'ın verdiği adresi yapıştırın (tırnaklar kalsın).
create extension if not exists pg_net;

create or replace function public.bildirim_maili() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  adres text := 'BURAYA_ADRES';
begin
  perform net.http_post(
    url := adres,
    body := (select jsonb_build_object(
      'okul', o.ad, 'yer', i.ad || ' / ' || l.ad, 'konu', new.konu, 'iliski', new.iliski,
      'aciklama', new.aciklama, 'kaynak', new.kaynak)
      from public.okullar o
      left join public.ilceler i on i.id = o.ilce_id
      left join public.iller l on l.plaka = o.il_plaka
      where o.id = new.okul_id),
    timeout_milliseconds := 20000
  );
  return new;
exception when others then
  return new;  -- mail gitmese de bildirim kaydedilsin
end $$;
revoke execute on function public.bildirim_maili() from public, anon, authenticated;

drop trigger if exists bildirim_maili on public.bilgi_bildirimleri;
create trigger bildirim_maili after insert on public.bilgi_bildirimleri
  for each row execute function public.bildirim_maili();
