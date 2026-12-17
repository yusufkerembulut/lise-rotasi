-- Yeni Supabase projeleri tablolara varsayılan erişim vermiyor.
-- İçe aktarma ve konum betikleri (secret key = service_role) tüm tablolara yazabilmeli.
grant usage on schema public to service_role;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables    to service_role;
alter default privileges in schema public grant all on sequences to service_role;
