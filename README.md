# LGS Tercih Robotu

Liseleri il, ilçe, okul türü ve başarı yüzdesine göre filtreleyen; taban puanları,
üniversite derecelerini, evine uzaklığı ve öğrenci yorumlarını gösteren, 10 tercihini
listelemeni sağlayan site. Tasarım: `prototip/index.html`.

**Siteyi internete koymak için: [YAYINLAMA.md](YAYINLAMA.md)**

Teknik yapı: Next.js 16 (App Router) + Supabase (PostgreSQL, e-posta ile giriş).

## Kurulum

1. Node.js 20.9+ kurun, sonra bağımlılıkları yükleyin:
   ```bash
   npm install
   ```
2. [supabase.com](https://supabase.com) üzerinde bir proje açın.
3. Supabase'te **SQL Editor**'ı açın ve sırasıyla çalıştırın:
   - `supabase/migrations/20261204000000_ilk_sema.sql` (tablolar ve 81 il)
   - `supabase/seed.sql` (deneme verisi; isteğe bağlı, okullar "örnek veri" diye işaretlenir)
4. `.env.example` dosyasını `.env.local` adıyla kopyalayıp doldurun.
5. Çalıştırın ve http://localhost:3000 adresini açın:
   ```bash
   npm run dev
   ```

## Bilgisayarda Supabase olmadan denemek (yerel)

Docker kuruluysa Supabase'in yerel kopyası tablolarla ve örnek veriyle birlikte açılır:

```bash
npx supabase start
```

Komutun yazdığı `API_URL` ve `PUBLISHABLE_KEY` değerlerini `.env.local` dosyasına yazın
(`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`), sonra `npm run dev`.

## Tarayıcıda saklananlar

Puan, yüzdelik, işaretlenen 10 okul ve ev konumu yalnızca kullanıcının tarayıcısında
(localStorage) tutulur; sunucuya gönderilmez. Filtreler adres çubuğunda durur, link
paylaşılınca aynı liste açılır.

## Klasörler

| Klasör | İçerik |
|---|---|
| `src/app` | Sayfalar |
| `src/components` | Ekran bileşenleri (giriş, liste, konum seçici) |
| `src/lib` | Hesaplar (durum, sıralama, uzaklık), veri okuma, konum |
| `src/lib/supabase` | Sunucu ve tarayıcı için Supabase istemcileri |
| `supabase/migrations` | Veritabanı şeması (sırayla çalıştırılır) |
| `supabase/seed.sql` | Deneme verisi |
| `supabase/test` | Yerel güvenlik testleri |
| `veri/` | MEB kaynak dosyaları (bkz. `veri/KAYNAKLAR.md`) |
| `prototip/` | İlk tasarım |

## Veritabanı

| Tablo | Ne tutar |
|---|---|
| `iller`, `ilceler` | 81 il ve bölgesi; ilçeler ve ilçe merkezi koordinatı |
| `okullar` | MEB kurum kodu, ad, tür, pansiyon, dil, iletişim, konum |
| `lgs_sonuclari` | Okul + yıl başına taban puan, taban yüzdelik, kontenjan |
| `universite_yerlestirmeleri` | Okulun yayımladığı üniversite yerleşmeleri |
| `profiller` | Kullanıcının görünen adı (e-posta hiçbir yerde gösterilmez) |
| `yorumlar` | 1–5 yıldız + metin; kullanıcı başına okul başına **bir** yorum |
| `yorum_bildirimleri` | "Uygunsuz içerik" bildirimleri |
| `okul_ozet` (görünüm) | Liste ekranı için: son yılın sonucu + yıldız ortalaması |

Güvenlik (RLS): okul verisini herkes okur, yalnızca içe aktarma betikleri yazar.
Yorumu yalnızca sahibi ekler, düzenler, siler; moderasyon (`gizli`) alanına kullanıcı dokunamaz.

Şemayı yerelde test etmek için (PostgreSQL 15+ gerekir):
```bash
npm run db:test
```
