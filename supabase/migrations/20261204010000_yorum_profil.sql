-- Yorum yazmak için önce görünen ad (profil) gerekir.
-- Bu bağ sayesinde yorumlar yazarın görünen adıyla birlikte okunabilir (e-posta asla).
alter table public.yorumlar
  add constraint yorumlar_profil_fk foreign key (user_id)
  references public.profiller(id) on delete cascade;
