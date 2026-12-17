#!/usr/bin/env python3
"""
LGS taban puanlarını basarisiralamalari.com il sayfalarından toplar.

Kaynak : https://www.basarisiralamalari.com/lise-taban-puanlari-ve-yuzdelik-dilimleri-lgs-meb/
Çıktı  : veri/liseler.csv  (noktalı virgülle ayrılmış, UTF-8, Excel için BOM'lu)
Sütunlar: il;ilce;okul;alan;program;dil;sure;yil;kontenjan;taban_puan;taban_yuzdelik
          Her okul-program-yıl için bir satır. Ondalık ayırıcı virgül (446,9122).
          O yıl hiç değeri olmayan satırlar (program henüz açılmamış) yazılmaz; kontenjanı
          olup taban puanı olmayan satırlar (kimse yerleşmemiş ya da kontenjan 0) yazılır.

Kullanım:
    python3 scripts/veri_cek.py              # indirir (önbellekte varsa kullanır) ve CSV yazar
    python3 scripts/veri_cek.py --yenile     # önbelleği yok sayıp her sayfayı yeniden indirir
    python3 scripts/veri_cek.py --il kilis   # yalnızca bir il (deneme için)

Kurallar:
    - robots.txt il sayfalarını yasaklamıyor (yalnızca arama, yönetim, yorum sayfaları kapalı).
    - İstekler arasında en az 2 saniye beklenir; hata olursa artan aralıklarla 3 kez denenir.
    - İndirilen sayfalar veri/.onbellek/ klasöründe tutulur (git'e girmez); tekrar çalıştırınca
      siteye yeniden istek gitmez.
Yalnızca Python standart kütüphanesi kullanır.
"""
from __future__ import annotations

import argparse
import csv
import re
import sys
import time
import urllib.request
from collections import Counter, defaultdict
from html import unescape
from html.parser import HTMLParser
from pathlib import Path

KOK = Path(__file__).resolve().parent.parent
ANA_SAYFA = "https://www.basarisiralamalari.com/lise-taban-puanlari-ve-yuzdelik-dilimleri-lgs-meb/"
IL_LINKI = re.compile(r'href="(https://www\.basarisiralamalari\.com/([a-z0-9-]+)-liseleri-taban-puanlari/?)"')
BEKLEME = 2.0
ZAMAN_ASIMI = 60
KIMLIK = "LiseRotasiVeriBetigi/1.0 (egitim amacli, saniyede en fazla 1 istek)"
SUTUNLAR = ["il", "ilce", "okul", "alan", "program", "dil", "sure", "yil",
            "kontenjan", "taban_puan", "taban_yuzdelik"]

# 81 il: sayfadaki BÜYÜK HARFLİ adı doğru yazılışa çevirmek için.
ILLER = """Adana Adıyaman Afyonkarahisar Ağrı Aksaray Amasya Ankara Antalya Ardahan Artvin Aydın
Balıkesir Bartın Batman Bayburt Bilecik Bingöl Bitlis Bolu Burdur Bursa Çanakkale Çankırı Çorum
Denizli Diyarbakır Düzce Edirne Elazığ Erzincan Erzurum Eskişehir Gaziantep Giresun Gümüşhane
Hakkari Hatay Iğdır Isparta İstanbul İzmir Kahramanmaraş Karabük Karaman Kars Kastamonu Kayseri
Kırıkkale Kırklareli Kırşehir Kilis Kocaeli Konya Kütahya Malatya Manisa Mardin Mersin Muğla Muş
Nevşehir Niğde Ordu Osmaniye Rize Sakarya Samsun Siirt Sinop Sivas Şanlıurfa Şırnak Tekirdağ Tokat
Trabzon Tunceli Uşak Van Yalova Yozgat Zonguldak""".split()


def tr_buyuk(s: str) -> str:
    return s.replace("i", "İ").replace("ı", "I").upper()


def tr_baslik(s: str) -> str:
    """'BAKIRKÖY' -> 'Bakırköy', 'ŞEHİTKAMİL' -> 'Şehitkamil' (Türkçe i/ı kurallarıyla)."""
    def kelime(k: str) -> str:
        if not k:
            return k
        kucuk = k[1:].replace("I", "ı").replace("İ", "i").lower()
        return k[0] + kucuk
    return " ".join("-".join(kelime(p) for p in w.split("-")) for w in s.split(" "))


IL_ADI = {tr_buyuk(i): i for i in ILLER}


def adres_adi(s: str) -> str:
    """'Şanlıurfa' -> 'sanliurfa' (sitenin adreslerinde kullandığı biçim)."""
    return s.translate(str.maketrans("çğıöşüÇĞİÖŞÜI", "cgiosuCGIOSUI")).lower()


IL_ADRES = {adres_adi(i): i for i in ILLER}


# ---------------------------------------------------------------- indirme
_son_istek = 0.0


def indir(url: str) -> str:
    global _son_istek
    for deneme in range(1, 4):
        bekle = BEKLEME - (time.monotonic() - _son_istek)
        if bekle > 0:
            time.sleep(bekle)
        _son_istek = time.monotonic()
        try:
            istek = urllib.request.Request(url, headers={"User-Agent": KIMLIK, "Accept-Language": "tr"})
            with urllib.request.urlopen(istek, timeout=ZAMAN_ASIMI) as y:
                return y.read().decode("utf-8", errors="replace")
        except Exception as e:  # noqa: BLE001
            print(f"  ! {url} ({deneme}. deneme): {e}", file=sys.stderr)
            time.sleep(BEKLEME * 2 ** deneme)
    raise RuntimeError(f"indirilemedi: {url}")


def sayfa(url: str, ad: str, onbellek: Path, yenile: bool) -> str:
    dosya = onbellek / f"{ad}.html"
    if dosya.exists() and not yenile:
        return dosya.read_text(encoding="utf-8")
    metin = indir(url)
    dosya.write_text(metin, encoding="utf-8")
    return metin


# ---------------------------------------------------------------- ayrıştırma
class TabloOkuyucu(HTMLParser):
    """Sayfadaki tablo satırlarını okur. Her hücre, <br> ve <span> sınırlarından parçalara bölünür."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.satirlar: list[list[list[str]]] = []
        self._tablo = 0
        self._satir: list[list[str]] | None = None
        self._hucre: list[str] | None = None
        self._parca: list[str] = []

    def _parcayi_bitir(self) -> None:
        if self._hucre is not None:
            t = " ".join("".join(self._parca).split())
            if t:
                self._hucre.append(t)
        self._parca = []

    def handle_starttag(self, tag, attrs):
        if tag == "table":
            self._tablo += 1
        elif self._tablo and tag == "tr":
            self._satir = []
        elif self._satir is not None and tag in ("td", "th"):
            self._hucre, self._parca = [], []
        elif self._hucre is not None and tag in ("br", "span"):
            self._parcayi_bitir()

    def handle_endtag(self, tag):
        if tag == "table":
            self._tablo -= 1
        elif self._hucre is not None and tag == "span":
            self._parcayi_bitir()
        elif self._hucre is not None and tag in ("td", "th"):
            self._parcayi_bitir()
            self._satir.append(self._hucre)
            self._hucre = None
        elif tag == "tr" and self._satir is not None:
            if self._satir:
                self.satirlar.append(self._satir)
            self._satir = None

    def handle_data(self, data):
        if self._hucre is not None:
            self._parca.append(data)


def sayi(s: str) -> str:
    """'446,9122' -> '446,9122'; '1.234' (binlik) -> '1234'; boş/'-' -> ''. Virgül ondalık kalır."""
    s = s.strip().replace(" ", "")
    if s in ("", "-", "–", "—"):
        return ""
    if re.fullmatch(r"\d{1,3}(\.\d{3})+", s):
        s = s.replace(".", "")
    if not re.fullmatch(r"\d+(,\d+)?", s.replace(".", ",", 1) if "," not in s else s):
        raise ValueError(s)
    return s.replace(".", ",")


def il_ayristir(html: str, beklenen_il: str, sorunlar: list[str]) -> list[dict]:
    okuyucu = TabloOkuyucu()
    okuyucu.feed(html)
    sonuc = []
    for hucreler in okuyucu.satirlar:
        if len(hucreler) != 6:
            continue
        okul_hucresi, sure_h, yil_h, kont_h, puan_h, yuzde_h = hucreler
        if not yil_h or not yil_h[0].isdigit():  # başlık satırı
            continue
        tam = " ".join(okul_hucresi)
        parcalar = [p.strip() for p in tam.split(" / ")]
        if len(parcalar) < 4:
            sorunlar.append(f"{beklenen_il}: okul bilgisi çözülemedi: {tam!r}")
            continue
        il_b, ilce_b, *orta, dil = parcalar
        if len(orta) == 1:          # dil yok: İL / İLÇE / OKUL / PROGRAM
            orta.append(dil)
            dil = ""
        okul, *kalan = orta
        if len(kalan) == 1:
            alan, program = "", kalan[0]
        elif len(kalan) == 2:
            alan, program = kalan
        else:                       # okul adında " / " olabilir: fazlasını okula kat
            okul = " / ".join([okul] + kalan[:-2])
            alan, program = kalan[-2:]
            sorunlar.append(f"{beklenen_il}: beklenmedik parça sayısı, okul adı birleştirildi: {tam!r}")
        il = IL_ADI.get(il_b)
        if il is None:
            sorunlar.append(f"{beklenen_il}: tanınmayan il adı {il_b!r}: {tam!r}")
            il = tr_baslik(il_b)
        elif il != beklenen_il:
            sorunlar.append(f"{beklenen_il}: satırdaki il farklı ({il}): {tam!r}")

        n = len(yil_h)
        if not (len(kont_h) == len(puan_h) == len(yuzde_h) == n):
            # Eksik değerler genelde sondaki yıllardır (okul yeni açılmış). Hizalanamıyorsa raporla.
            sorunlar.append(
                f"{il}: yıl/değer sayısı uyuşmuyor ({n} yıl, {len(kont_h)}/{len(puan_h)}/{len(yuzde_h)} değer): {okul}")
        for i, yil in enumerate(yil_h):
            if not re.fullmatch(r"20\d\d", yil):
                sorunlar.append(f"{il}: geçersiz yıl {yil!r}: {okul}")
                continue
            al = lambda liste: liste[i] if i < len(liste) else ""  # noqa: E731
            try:
                kont, puan, yuzde = sayi(al(kont_h)), sayi(al(puan_h)), sayi(al(yuzde_h))
            except ValueError as e:
                sorunlar.append(f"{il} {yil}: sayı okunamadı {e}: {okul}")
                continue
            sonuc.append({
                "il": il, "ilce": tr_baslik(ilce_b), "okul": okul, "alan": alan, "program": program,
                "dil": dil, "sure": " ".join(sure_h), "yil": yil,
                "kontenjan": kont, "taban_puan": puan, "taban_yuzdelik": yuzde,
            })
    return sonuc


# ---------------------------------------------------------------- kontrol
def ondalik(s: str) -> float | None:
    return float(s.replace(",", ".")) if s else None


def kontrol(satirlar: list[dict], il_sayisi: int, sorunlar: list[str]) -> str:
    r = []
    okul_anahtari = lambda x: (x["il"], x["ilce"], x["okul"], x["alan"], x["program"], x["dil"])  # noqa: E731
    programlar = {okul_anahtari(x) for x in satirlar}
    okullar = {(x["il"], x["ilce"], x["okul"]) for x in satirlar}
    r.append(f"Toplam satır (okul-program-yıl): {len(satirlar)}")
    r.append(f"Farklı okul: {len(okullar)} · farklı okul-program: {len(programlar)} · il: {il_sayisi}")
    yillar = Counter(x["yil"] for x in satirlar)
    r.append("Yıllara göre satır: " + ", ".join(f"{y}: {n}" for y, n in sorted(yillar.items(), reverse=True)))

    bos = Counter()
    hatali = []
    for x in satirlar:
        for k in ("kontenjan", "taban_puan", "taban_yuzdelik"):
            if not x[k]:
                bos[k] += 1
        p, y = ondalik(x["taban_puan"]), ondalik(x["taban_yuzdelik"])
        if p is not None and not 0 <= p <= 500:
            hatali.append(f"puan aralık dışı {p}: {x['il']}/{x['okul']} {x['yil']}")
        if y is not None and not 0 <= y <= 100:
            hatali.append(f"yüzdelik aralık dışı {y}: {x['il']}/{x['okul']} {x['yil']}")
    r.append("Boş değer: " + (", ".join(f"{k} {n}" for k, n in bos.items()) if bos else "yok"))

    # Aynı okul-program-yıl iki kez geçiyor mu?
    tekrar = [k for k, n in Counter(okul_anahtari(x) + (x["yil"],) for x in satirlar).items() if n > 1]
    r.append(f"Yinelenen okul-program-yıl: {len(tekrar)}")
    hatali += [f"yineleniyor: {k}" for k in tekrar[:20]]

    # Puan ile yüzdelik ters yönlü olmalı: aynı il ve yılda puan artarken yüzdelik azalmalı.
    ters = 0
    gruplar = defaultdict(list)
    for x in satirlar:
        if x["taban_puan"] and x["taban_yuzdelik"]:
            gruplar[x["yil"]].append((ondalik(x["taban_puan"]), ondalik(x["taban_yuzdelik"]), x))
    for yil, g in gruplar.items():
        g.sort(key=lambda t: -t[0])
        for (p1, y1, a), (p2, y2, b) in zip(g, g[1:]):
            if p1 - p2 > 1 and y1 > y2 + 0.5:
                ters += 1
                if ters <= 10:
                    hatali.append(f"{yil}: puan/yüzdelik ters: {a['okul']} ({p1}, %{y1}) > {b['okul']} ({p2}, %{y2})")
    r.append(f"Puan-yüzdelik tutarsızlığı: {ters}")
    r.append(f"Hatalı değer: {len(hatali)}")
    r += ["  - " + h for h in hatali[:40]]
    r.append(f"Ayrıştırma uyarısı: {len(sorunlar)}")
    r += ["  - " + s for s in sorunlar[:60]]

    # Örnek kontrol
    hp = [x for x in satirlar if x["il"] == "İstanbul" and "Hasan Polatkan" in x["okul"] and x["yil"] == "2025"]
    if hp:
        x = hp[0]
        dogru = x["taban_puan"] == "446,9122" and x["taban_yuzdelik"] == "4,04"
        r.append(f"Örnek kontrol (Hasan Polatkan AL, 2025): {x['ilce']} · puan {x['taban_puan']} · "
                 f"yüzdelik {x['taban_yuzdelik']} -> {'DOĞRU' if dogru else 'BEKLENENDEN FARKLI (446,9122 / 4,04)'}")
    else:
        r.append("Örnek kontrol (Hasan Polatkan AL, 2025): BULUNAMADI")

    il_okul = Counter(i for i, _, _ in okullar)
    r.append("İl başına okul sayısı:")
    r += [f"  {il:<15} {n}" for il, n in sorted(il_okul.items(), key=lambda t: t[0].replace("İ", "I").replace("Ç", "Cz").replace("Ş", "Sz").replace("Ö", "Oz").replace("Ü", "Uz"))]
    return "\n".join(r)


# ---------------------------------------------------------------- ana akış
def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--yenile", action="store_true", help="önbelleği yok say, sayfaları yeniden indir")
    ap.add_argument("--il", help="yalnızca bu il (adres adı, ör. kilis, istanbul)")
    ap.add_argument("--cikti", default=str(KOK / "veri" / "liseler.csv"))
    a = ap.parse_args()

    onbellek = KOK / "veri" / ".onbellek"
    onbellek.mkdir(parents=True, exist_ok=True)

    ana = sayfa(ANA_SAYFA, "_ana", onbellek, a.yenile)
    linkler = {}
    for url, ad in IL_LINKI.findall(ana):
        linkler.setdefault(ad, url)
    print(f"Ana sayfada {len(linkler)} il linki bulundu.")
    if len(linkler) != 81:
        print("UYARI: 81 il bekleniyordu.", file=sys.stderr)
    if a.il:
        linkler = {k: v for k, v in linkler.items() if k == a.il}
        if not linkler:
            print(f"'{a.il}' bulunamadı.", file=sys.stderr)
            return 1

    satirlar, sorunlar = [], []
    for i, (ad, url) in enumerate(sorted(linkler.items()), 1):
        html = sayfa(url, ad, onbellek, a.yenile)
        il = IL_ADRES.get(ad)
        if il is None:
            sorunlar.append(f"{ad}: adres adı bilinen bir ile karşılık gelmiyor")
            il = ad
        bulunan = il_ayristir(html, il, sorunlar)
        if not bulunan:
            sorunlar.append(f"{ad}: tabloda hiç satır yok")
        satirlar += bulunan
        print(f"[{i:2}/{len(linkler)}] {ad:<16} {len(bulunan):5} satır")

    # Temizlik 1: o yıl hiç değeri olmayan satırlar (program henüz açılmamış) çıkarılır.
    once = len(satirlar)
    satirlar = [x for x in satirlar if x["kontenjan"] or x["taban_puan"] or x["taban_yuzdelik"]]
    bos_cikan = once - len(satirlar)
    # Temizlik 2: sitede birebir aynı yazılmış satırlar bir kez tutulur; değerleri farklıysa raporlanır.
    tekil, gorulen = [], {}
    for x in satirlar:
        anahtar = tuple(x[k] for k in SUTUNLAR[:8])
        if anahtar in gorulen:
            if gorulen[anahtar] != x:
                sorunlar.append(f"aynı okul-program-yıl farklı değerlerle iki kez: {anahtar}")
                tekil.append(x)
            continue
        gorulen[anahtar] = x
        tekil.append(x)
    tekrar_cikan = len(satirlar) - len(tekil)
    satirlar = tekil
    print(f"Temizlik: {bos_cikan} boş satır (o yıl açılmamış program) ve "
          f"{tekrar_cikan} birebir tekrar eden satır çıkarıldı.")

    satirlar.sort(key=lambda x: (x["il"], x["ilce"], x["okul"], x["program"], x["dil"], -int(x["yil"])))
    cikti = Path(a.cikti)
    cikti.parent.mkdir(parents=True, exist_ok=True)
    with cikti.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=SUTUNLAR, delimiter=";")
        w.writeheader()
        w.writerows(satirlar)
    print(f"\nYazıldı: {cikti} ({len(satirlar)} satır)\n")

    rapor = (f"Temizlik: {bos_cikan} boş satır ve {tekrar_cikan} tekrar eden satır çıkarıldı.\n"
             + kontrol(satirlar, len({x['il'] for x in satirlar}), sorunlar))
    (cikti.parent / "liseler-kontrol.txt").write_text(rapor + "\n", encoding="utf-8")
    print(rapor)
    return 0


if __name__ == "__main__":
    sys.exit(main())
