#!/usr/bin/env python3
"""
Okulların kendi MEB sitelerinden (xxx.meb.k12.tr) olanak bilgisini okur.

Kullanım:
    python3 scripts/okul_siteleri.py ankarafenlisesi fatihfenlisesi ...   # verilen adresler
    python3 scripts/okul_siteleri.py --adresler veri/okul-adresleri-0.csv veri/okul-adresleri-1.csv
      (okul_adresleri.py'nin bulduğu okullar; daha önce okunanlar atlanır)

Her okulda en fazla 4 sayfa okunur (aralarında 2 saniye beklenir):
  1. /tema/okulumuz_hakkinda.php  MEB'in standart okul formu: öğrenci/öğretmen sayısı,
     laboratuvarlar, spor salonu, kütüphane, pansiyon, yabancı diller, etkinlikler.
     Okullar MEB'in üç farklı site şablonunu kullanıyor; üçü de okunur.
  2. /tema/harita.php              Okulun kendi girdiği harita konumu (küçük bir sayfa).
  3. /tema/siteharitasi.php        Menü başlıkları: "e-Twinning", "Erasmus", "Pansiyon" ...
  4. /                             Ana sayfa: son haberler (sitenin güncel olup olmadığı).

Her bulgu için "kanit" (hangi sayfada, hangi cümlede geçtiği) saklanır; elle kontrol edilebilsin.
Bir şeyin sitede geçmemesi "yok" demek değildir, "bilinmiyor" demektir.

Çıktı: veri/okul-siteleri.json
Yalnızca standart kütüphane kullanır.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
import time
import urllib.error
import urllib.request
import urllib.robotparser
from datetime import date
from pathlib import Path

KOK = Path(__file__).resolve().parent.parent
AJAN = "LiseRotasiVeriBetigi/1.0"
BEKLE = 2.0

SAYFALAR = {
    "hakkinda": "/tema/okulumuz_hakkinda.php",
    "konum": "/tema/harita.php",
    "harita": "/tema/siteharitasi.php",
    "ana": "/",
}

# Ad -> düzenli ifade. Büyük/küçük harf duyarsız; Türkçe harfler için iki biçim de yazıldı.
PROGRAMLAR = {
    "eTwinning": r"e[\s-]?twinning",
    "Erasmus+": r"erasmus",
    "IB Diploma": r"\bIBDP\b|\bIB\s*(diploma|program)|international\s+baccalaureate|uluslararas[ıi]\s+bakalorya",
    "AP": r"advanced\s+placement|\bAP\s+(program|ders|s[ıi]nav)",
    "TÜBİTAK projeleri": r"t[uü]b[iİı]tak",
    "TEKNOFEST": r"teknofest",
    "Robotik": r"robotik|robot\s+tak[ıi]m|\bFRC\b|\bFLL\b",
    "MUN (Model BM)": r"\bMUN\b|model\s+united\s+nations",
    "Bilim olimpiyatları": r"bilim\s+olimpiyat|(matematik|fizik|kimya|biyoloji|bilgisayar)\s+olimpiyat|olimpiyatlar[ıi]nda",
    "Okul gazetesi/dergisi": r"okul\s+gazete|okul\s+dergi|\bgazetesi\b|\bdergisi\b",
}
SPORLAR = {
    "Basketbol": r"basketbol", "Voleybol": r"voleybol", "Futbol": r"\bfutbol|futsal",
    "Hentbol": r"hentbol", "Yüzme": r"y[uü]zme", "Satranç": r"satran[cç]",
    "Atletizm": r"atletizm", "Masa tenisi": r"masa\s+tenisi", "Badminton": r"badminton",
    "Tenis": r"(?<!masa\s)\btenis", "Okçuluk": r"ok[cç]uluk", "Güreş": r"g[uü]re[sş]",
    "Judo": r"\bjudo", "Eskrim": r"eskrim", "Kürek": r"\bk[uü]rek\b", "Yelken": r"yelken",
    "Bocce": r"bocce", "Dart": r"\bdart\b", "Taekwondo": r"taekwondo",
}


def getir(url: str) -> str | None:
    for deneme in range(3):
        try:
            istek = urllib.request.Request(url, headers={"User-Agent": AJAN})
            with urllib.request.urlopen(istek, timeout=30) as y:
                return y.read().decode("utf-8", errors="replace")
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            hata = e
        except Exception as e:  # ağ hatası
            hata = e
        time.sleep(BEKLE * (deneme + 1))
    print(f"  ! alınamadı: {url} ({hata})", file=sys.stderr)
    return None


def metin(parca: str) -> str:
    parca = re.sub(r"(?s)<(script|style)[^>]*>.*?</\1>", " ", parca)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", parca))).strip()


def kanit_bul(desen: str, t: str) -> str | None:
    m = re.search(desen, t, re.I)
    if not m:
        return None
    a, b = max(0, m.start() - 70), min(len(t), m.end() + 70)
    return ("…" if a else "") + t[a:b].strip() + ("…" if b < len(t) else "")


# "Fiziki İmkânlar" bölümünde geçen yer adları. Okulların bir kısmı formu boş bırakır;
# boş alan "yok" değil "bilinmiyor" sayılır.
FIZIKI = re.compile(
    r"salon|laboratuvar|labaratuvar|atölye|işlik|BT Sınıfı|kütüphane|yatakhane|koğuş|"
    r"spor|havuz|saha|resim|müzik|bilim|yemekhane|kantin|revir|z-?kütüphane", re.I)
SAYILAR = {"Öğrenci", "Öğretmen", "Derslik", "Kütüphane Kitap Sayısı", "Kütüphane Kitabı", "Personel"}


def hakkinda_oku(s: str) -> dict:
    """MEB'in 'Okulumuz Hakkında' formu. Üç şablon: fact__label/value, dt/dd, <strong>Etiket</strong>: değer."""
    ciftler: list[tuple[str, str]] = []
    ciftler += re.findall(r'fact__label">(.*?)</span>\s*<span class="fact__value">(.*?)</span>', s, re.S)
    ciftler += re.findall(r"<dt>(.*?)</dt>\s*<dd>(.*?)</dd>", s, re.S)
    ciftler += re.findall(r"<strong>([^<]{2,60})</strong>\s*:(.*?)(?=<br|</p>|</div>|<strong>)", s, re.S)
    ciftler += re.findall(r"<span>([^<]{2,60}?)\s*:</span>([^<]*)</div>", s)
    sonuc: dict = {"bilgiler": {}, "fiziki": {}, "durum": {}}
    for e, d in ciftler:
        e, d = metin(e).rstrip(" :"), metin(d)
        if not e or not d or d in {"-", "0 -"}:
            continue
        if e in SAYILAR and re.fullmatch(r"[\d.]+", d):
            sonuc["durum"].setdefault(e, int(d.replace(".", "")))
        elif re.fullmatch(r"\d+", d) and FIZIKI.search(e) and e not in SAYILAR:
            sonuc["fiziki"][e] = int(d)
        else:
            sonuc["bilgiler"].setdefault(e, d)
    # Sayı kutuları: <strong>437</strong><span>Öğrenci</span>
    for d, e in re.findall(r"<strong>\s*([\d.]+)\s*</strong>\s*<span[^>]*>(.*?)</span>", s, re.S):
        sonuc["durum"].setdefault(metin(e), int(d.replace(".", "")))
    # Yeni şablonda etkinlikler <h3>Başlık</h3><p>metin</p>
    for e, d in re.findall(r"<h3>(?:<i[^>]*></i>)?\s*([^<]{3,60})</h3>\s*<p>(.*?)</p>", s, re.S):
        if metin(d):
            sonuc["bilgiler"].setdefault(metin(e), metin(d))
    m = re.search(r"meb_iys_dosyalar/\d+/\d+/(\d{5,7})/", s)
    if m:
        sonuc["kurum_kodu"] = m.group(1)
    return sonuc


def konum_oku(*sayfalar: str) -> dict | None:
    for s in sayfalar:
        m = re.search(r"maps/embed/v1/place\?q=(-?\d+\.\d+),(-?\d+\.\d+)", s or "")
        if m:
            lat, lng = float(m.group(1)), float(m.group(2))
            if 35.5 < lat < 42.5 and 25.5 < lng < 45:  # Türkiye sınırları içinde mi?
                return {"lat": lat, "lng": lng}
    return None


def menu_basliklari(s: str) -> list[tuple[str, str]]:
    return [
        (metin(t), h) for h, t in re.findall(r'<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', s, re.S) if metin(t)
    ]


def son_hareket(*sayfalar: str) -> str | None:
    """Sitedeki en yeni dosyanın ayı (yüklenen dosya yolları YYYY_AA içerir)."""
    aylar = [a for s in sayfalar if s for a in re.findall(r"/(?:dosyalar|resimler)/(20\d\d_\d\d)/", s)]
    return max(aylar).replace("_", "-") if aylar else None


def okul_oku(host: str) -> dict:
    kok = f"https://{host}.meb.k12.tr"
    rp = urllib.robotparser.RobotFileParser(kok + "/robots.txt")
    try:
        rp.read()
    except Exception:
        pass
    kayit: dict = {"host": host, "adres": kok, "okundu": date.today().isoformat()}
    ham: dict[str, str] = {}
    for ad, yol in SAYFALAR.items():
        if rp.last_checked and not rp.can_fetch(AJAN, kok + yol):
            print(f"  robots.txt izin vermiyor: {kok + yol}")
            continue
        s = getir(kok + yol)
        time.sleep(BEKLE)
        if s:
            ham[ad] = s
    if not ham:
        kayit["hata"] = "site okunamadı"
        return kayit

    if "hakkinda" in ham:
        kayit.update(hakkinda_oku(ham["hakkinda"]))
    kayit["konum"] = konum_oku(ham.get("konum"), ham.get("hakkinda"))

    # Programlar ve sporlar: önce menü başlıklarında, sonra sayfa metinlerinde ara.
    metinler = {ad: metin(s) for ad, s in ham.items() if ad != "konum"}
    menu = " · ".join(t for t, _ in menu_basliklari(ham.get("harita", "")))
    kaynaklar = [("site haritası", menu), ("okulumuz hakkında", metinler.get("hakkinda", "")),
                 ("ana sayfa", metinler.get("ana", ""))]

    def tara(sozluk: dict[str, str]) -> dict:
        bulunan = {}
        for ad, desen in sozluk.items():
            for sayfa, t in kaynaklar:
                k = kanit_bul(desen, t)
                if k:
                    bulunan[ad] = {"sayfa": sayfa, "kanit": k}
                    break
        return bulunan

    kayit["programlar"] = tara(PROGRAMLAR)
    kayit["sporlar"] = tara(SPORLAR)
    kayit["belgeler"] = {
        t: (h if h.startswith("http") else kok + h)
        for t, h in menu_basliklari(ham.get("harita", ""))
        if re.search(r"yerle[sş]tirme|stratejik\s+plan|bro[sş][uü]r", t, re.I)
    }
    kayit["son_hareket"] = son_hareket(*ham.values())
    return kayit


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("hostlar", nargs="*", help="okul site adının .meb.k12.tr öncesi kısmı")
    ap.add_argument("--adresler", nargs="*", default=[], help="okul_adresleri.py çıktıları (CSV)")
    ap.add_argument("--cikti", default=str(KOK / "veri" / "okul-siteleri.json"))
    a = ap.parse_args()

    # host -> bizim kayıttaki okul (il, ilçe, ad)
    isler: dict[str, dict] = {h: {} for h in a.hostlar}
    for yol in a.adresler:
        import csv
        for r in csv.DictReader(open(yol, encoding="utf-8-sig"), delimiter=";"):
            if r["durum"] in ("bulundu", "elle") and r["host"]:
                isler[r["host"]] = {"il": r["il"], "ilce": r["ilce"], "okul": r["okul"]}
    cikti = Path(a.cikti)
    sonuclar = json.loads(cikti.read_text(encoding="utf-8")) if cikti.exists() else []
    yapilmis = {k["host"] for k in sonuclar if not k.get("hata")}
    sonuclar = [k for k in sonuclar if k["host"] in yapilmis]
    kalan = [h for h in isler if h not in yapilmis]
    print(f"{len(kalan)} okul okunacak ({len(yapilmis)} daha önce okunmuş).")
    for i, h in enumerate(kalan, 1):
        print(f"[{i}/{len(kalan)}] {h}", flush=True)
        sonuclar.append({**isler[h], **okul_oku(h)})
        if i % 20 == 0:
            cikti.write_text(json.dumps(sonuclar, ensure_ascii=False, indent=2), encoding="utf-8")
    cikti.write_text(json.dumps(sonuclar, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Yazıldı: {cikti}")


if __name__ == "__main__":
    main()
