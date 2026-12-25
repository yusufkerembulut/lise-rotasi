# Veri kaynakları

| Dosya | Kaynak |
|---|---|
| `2026-tercih-kilavuzu.pdf` | [MEB duyurusu (10.07.2026)](https://www.meb.gov.tr/2026ortaogretimegecistercihveyerlestirmekilavuzuyayimlandi/haber/41329/tr) |
| `2026-lgs-yerlestirme-raporu.pdf` | [MEB duyurusu (05.08.2026)](https://meb.gov.tr/lgs-kapsamindaki-ilk-yerlestirme-sonuclarinin-raporu-yayimlandi/haber/41560/tr) |
| `liseler.csv` | [basarisiralamalari.com](https://www.basarisiralamalari.com/lise-taban-puanlari-ve-yuzdelik-dilimleri-lgs-meb/) il sayfaları, `scripts/veri_cek.py` ile (17.12.2026) |
| `liseler-kontrol.txt` | `liseler.csv` için otomatik kontrol raporu |

Okul bazında kontenjan / taban puan / yüzdelik tabloları MEB tarafından dosya olarak
yayımlanmamıştır; e-Okul tercih ekranında ve Rota Maarif platformunda gösterilir.

## liseler.csv

- 81 il, 2.464 okul, 3.176 okul-program, 2023-2026 yılları; 11.982 satır.
- Sütunlar: `il;ilce;okul;alan;program;dil;sure;yil;kontenjan;taban_puan;taban_yuzdelik`
  (noktalı virgül ayraçlı, ondalıkta virgül, UTF-8 BOM'lu: Excel'de doğrudan açılır).
- 2026 kontenjan toplamı 198.553; MEB'in açıkladığı 198.905'in %99,8'i.
- Örnek kontrol: Hasan Polatkan Anadolu Lisesi (Bakırköy) 2025 → 446,9122 / %4,04 ✓
- Kaynak, MEB yerleştirme sonuçlarını derleyen üçüncü taraf bir sitedir. Sitede veriyi
  kullanırken kaynak gösterilmeli; mümkünse MEB verisiyle ya da site sahibinden izinle teyit edilmeli.
- Yenilemek için: `python3 scripts/veri_cek.py --yenile`

## Yetenek sınavıyla öğrenci alan okullar (yetenek-liseleri.csv)
- MEB "Yetenek Sınavı ile Öğrenci Alan Okullara Başvuru Kılavuzu 2025", EK-23, 24, 25 (okul, alan, pansiyon durumu).
  2026 kılavuzuna bu ortamdan erişilemedi; yeni kılavuz bulununca dosya güncellenmeli.
- Erzurum Ülker Gastronomi MTAL: MEB haberi, Ekim 2026.
