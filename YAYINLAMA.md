# Siteyi internete koymak

İki ücretsiz hesap gerekiyor. Toplam 15 dakika kadar sürer.

| Hesap | Ne işe yarar |
|---|---|
| **Supabase** | Veritabanı: okullar, sonuçlar, yorumlar, üyelik |
| **Vercel** | Siteyi bir internet adresinde yayınlar |

İkisine de **GitHub hesabınla** giriş yapabilirsin; yeni şifre gerekmez.

> Site resmen açılana kadar Google'da çıkmaz. Adresi kimseyle paylaşmazsan kimse görmez.

---

## A. Supabase: veritabanı (yaklaşık 7 dakika)

1. https://supabase.com adresine git, **Start your project** düğmesine bas ve **Continue with GitHub** ile giriş yap.
2. **New project** düğmesine bas ve şöyle doldur:
   - **Name:** `lise-rotasi`
   - **Database Password:** **Generate a password** düğmesine bas ve şifreyi güvenli bir yere kaydet (şifre yöneticisi gibi). Bana gönderme.
   - **Region:** `Central EU (Frankfurt)`. Türkiye'ye en yakın bölge bu.
   - **Plan:** Free
3. **Create new project** düğmesine bas. Proje 1–2 dakikada hazırlanır.
4. Soldaki menüden **SQL Editor** sayfasını aç ve **New query** de.
5. Şu dosyayı aç: https://github.com/yusufkerembulut/lise-rotasi/blob/main/supabase/kurulum.sql
   Sağ üstteki **kopyala** simgesine (iki kare) bas, sonra SQL Editor'a yapıştır.
6. Sağ alttaki **Run** düğmesine bas. Altta **"Success. No rows returned"** yazmalı.
7. Kontrol: Soldan **Table Editor** sayfasını aç ve `okullar` tablosuna tıkla. 9 örnek okul görünmeli.
8. Soldan **Project Settings** (dişli simgesi), sonra **API Keys** sayfasını aç. Şu iki değeri bir kenara not et:
   - **Project URL**: `https://....supabase.co` (bazen **Data API** sayfasında durur)
   - **Publishable key**: `sb_publishable_...` ile başlar

   ⚠️ **Secret key**'i (`sb_secret_...`) hiçbir yere yazma, kimseyle paylaşma.

## B. Vercel: siteyi yayınlamak (yaklaşık 5 dakika)

1. https://vercel.com/signup adresine git, **Hobby** planını seç ve **Continue with GitHub** ile giriş yap.
2. **Add New…** menüsünden **Project** seç.
3. Listede `lise-rotasi` deposunu bul ve **Import** de.
   Depo listede yoksa **Adjust GitHub App Permissions** linkine tıklayıp `lise-rotasi` deposuna izin ver.
4. **Environment Variables** bölümünü aç ve iki satır ekle:

   | Key | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | A8'deki Project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | A8'deki Publishable key |

5. **Deploy** düğmesine bas. 1–2 dakika sürer. Sonunda **Congratulations!** yazar.
6. **Continue to Dashboard** de. **Domains** altındaki adres senin sitendir, örneğin `lise-rotasi.vercel.app`.
   Bu adresi telefonundan aç. 🎉

Bundan sonra GitHub'a gönderdiğim her değişiklik sitede 1–2 dakika içinde kendiliğinden güncellenir.

## C. Bana söyle

Bitince bana **sitenin adresini** yaz. Anahtarları ve şifreleri **yazma**; onlara ihtiyacım yok.

---

### Sorun çıkarsa

| Ne görüyorsun | Ne yapmalı |
|---|---|
| Sitede **"Supabase bağlantısı yok"** yazıyor | Vercel'de B4'teki iki değişkenin adını kontrol et. Düzelttikten sonra **Deployments** sayfasında en üstteki satırın **⋯** menüsünden **Redeploy** de. |
| Sitede **"Okul listesi yüklenemedi"** yazıyor | A5–A6 adımları atlanmış olabilir. SQL'i çalıştırdıktan sonra Vercel'de **Redeploy** de. |
| SQL Editor'da **"already exists"** hatası çıkıyor | Kurulum daha önce çalıştırılmış demektir. Sorun yok, A7'ye geç. |

### Notlar

- **Ücretsiz planların sınırları:** Supabase'in ücretsiz projesi bir hafta hiç kullanılmazsa duraklatılır. Panelden tek tıkla yeniden açılır; yayına çıkınca ücretli plana geçmek gerekebilir. Vercel Hobby planı kişisel ve ticari olmayan kullanım içindir; sitede reklam ya da ücretli bir şey olacaksa Pro plan gerekir.
- **Siteyi Google'a açmak:** Site resmen açılınca Vercel'de `SITE_YAYINDA` değişkenini `evet` yapıp **Redeploy** de. O zamana kadar arama motorları siteyi listelemez.
