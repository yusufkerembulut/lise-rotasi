-- Yerel test için Supabase'in auth şemasını ve rollerini taklit eder.
-- Gerçek Supabase projesinde ÇALIŞTIRILMAZ.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema extensions;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, extensions, public to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated;
-- service_role yetkileri bilerek verilmez: göçler bunu kendisi vermeli (gerçek Supabase gibi).
