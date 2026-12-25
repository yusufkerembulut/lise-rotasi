#!/usr/bin/env python3
"""
Okulların MEB site adreslerini (xxx.meb.k12.tr) bulur.

MEB okul siteleri çoğunlukla okulun adından türetilir:
    Kabataş Erkek Lisesi         -> kabataserkeklisesi.meb.k12.tr
    Eskişehir Fatih Fen Lisesi   -> fatihfenlisesi.meb.k12.tr       (il adı atılmış)
    Hasan Polatkan İlkokulu      -> hasanpolatkanilkokulu38.meb.k12.tr (plaka eklenmiş)
    ... Anadolu İmam Hatip Lisesi -> ...aihl.meb.k12.tr              (kısaltılmış)
    Cemal Mümtaz Sosyal Bil. L.  -> cmsbl.meb.k12.tr                 (baş harfler)
    Beylikova Fen Lisesi         -> beylikovafen.meb.k12.tr
Olmayan bir adres MEB'in "HataliDns" sayfasına yönlenir; bu tek ve küçük bir istekle anlaşılır.
Betik her okul için birkaç aday adres dener. Bir aday ancak sitenin "Okulumuz Hakkında"
sayfasındaki il, ilçe ve okul adı bizim kayıtla tutuyorsa kabul edilir; yanlış okula
bağlanmamak için emin olunamayan okullar "bulunamadı" kalır.

Kullanım:
    python3 scripts/okul_adresleri.py                 # tüm okullar (kaldığı yerden devam eder)
    python3 scripts/okul_adresleri.py --il Eskişehir  # tek il
    python3 scripts/okul_adresleri.py --en-fazla 20   # deneme

Çıktı: veri/okul-adresleri.csv  (il;ilce;okul;host;kurum_kodu;durum)
Elle düzeltme: bir okulun host'unu CSV'de yazıp durumunu "elle" yaparsan betik ona dokunmaz.
"""
from __future__ import annotations

import argparse
import csv
import html
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.request
from pathlib import Path

KOK = Path(__file__).resolve().parent.parent
AJAN = "LiseRotasiVeriBetigi/1.0"
BEKLE = 1.0   # okul sayfası okunduktan sonra
HIZLI = 0.4   # yalnızca "bu adres var mı" sorusundan sonra
ALANLAR = ["il", "ilce", "okul", "host", "kurum_kodu", "durum"]

PLAKA = {
    "Adana": 1, "Adıyaman": 2, "Afyonkarahisar": 3, "Ağrı": 4, "Amasya": 5, "Ankara": 6, "Antalya": 7,
    "Artvin": 8, "Aydın": 9, "Balıkesir": 10, "Bilecik": 11, "Bingöl": 12, "Bitlis": 13, "Bolu": 14,
    "Burdur": 15, "Bursa": 16, "Çanakkale": 17, "Çankırı": 18, "Çorum": 19, "Denizli": 20,
    "Diyarbakır": 21, "Edirne": 22, "Elazığ": 23, "Erzincan": 24, "Erzurum": 25, "Eskişehir": 26,
    "Gaziantep": 27, "Giresun": 28, "Gümüşhane": 29, "Hakkari": 30, "Hatay": 31, "Isparta": 32,
    "Mersin": 33, "İstanbul": 34, "İzmir": 35, "Kars": 36, "Kastamonu": 37, "Kayseri": 38,
    "Kırklareli": 39, "Kırşehir": 40, "Kocaeli": 41, "Konya": 42, "Kütahya": 43, "Malatya": 44,
    "Manisa": 45, "Kahramanmaraş": 46, "Mardin": 47, "Muğla": 48, "Muş": 49, "Nevşehir": 50,
    "Niğde": 51, "Ordu": 52, "Rize": 53, "Sakarya": 54, "Samsun": 55, "Siirt": 56, "Sinop": 57,
    "Sivas": 58, "Tekirdağ": 59, "Tokat": 60, "Trabzon": 61, "Tunceli": 62, "Şanlıurfa": 63,
    "Uşak": 64, "Van": 65, "Yozgat": 66, "Zonguldak": 67, "Aksaray": 68, "Bayburt": 69,
    "Karaman": 70, "Kırıkkale": 71, "Batman": 72, "Şırnak": 73, "Bartın": 74, "Ardahan": 75,
    "Iğdır": 76, "Yalova": 77, "Karabük": 78, "Kilis": 79, "Osmaniye": 80, "Düzce": 81,
}

KISALTMALAR = [
    ("anadoluimamhatiplisesi", "aihl"),
    ("mesleki ve teknik anadolu lisesi", "mtal"),
    ("meslekiveteknikanadolulisesi", "mtal"),
    ("sosyalbilimlerlisesi", "sbl"),
    ("anadolulisesi", "al"),
    ("fenlisesi", "fl"),
]


def ascii_ad(s: str) -> str:
    s = s.replace("ı", "i").replace("İ", "i")
    s = unicodedata.normalize("NFKD", s.lower())
    return re.sub(r"[^a-z0-9]", "", s.encode("ascii", "ignore").decode())


TUR_KISA = [  # okul türü -> sitelerde görülen kısa biçimler
    ("Mesleki ve Teknik Anadolu Lisesi", ["mtal"]),
    ("Anadolu İmam Hatip Lisesi", ["aihl"]),
    ("Sosyal Bilimler Lisesi", ["sbl", "sosyalbilimlerlisesi"]),
    ("Çok Programlı Anadolu Lisesi", ["cpal"]),
    ("Güzel Sanatlar Lisesi", ["gsl", "guzelsanatlarlisesi"]),
    ("Spor Lisesi", ["sporlisesi"]),
    ("Fen Lisesi", ["fenlisesi", "fen", "fl"]),
    ("Anadolu Lisesi", ["anadolulisesi", "al"]),
    ("Lisesi", ["lisesi"]),
]


def bas_harfler(s: str) -> str:
    return "".join(ascii_ad(w)[:1] for w in re.split(r"[\s.\-]+", s) if ascii_ad(w))


def adaylar(il: str, ilce: str, okul: str, ek: bool = True) -> list[str]:
    """ek=False: yalnızca ilk turdaki kurallar (ikinci turda bunlar tekrar denenmez)."""
    il_a, ilce_a = ascii_ad(il), ascii_ad(ilce)
    sonuc: list[str] = [ascii_ad(okul)]
    for uzun, kisalar in TUR_KISA:
        if not okul.endswith(uzun):
            continue
        ad = okul[: -len(uzun)].strip()  # "Eskişehir Fatih", "Cemal Mümtaz"
        govdeler = [ascii_ad(ad)]
        for onek in (il_a, ilce_a, "sehit"):
            if govdeler[0].startswith(onek) and len(govdeler[0]) > len(onek) + 3:
                govdeler.append(govdeler[0][len(onek):])
        if ilce_a != "merkez" and not govdeler[0].startswith(ilce_a):
            govdeler.append(ilce_a + govdeler[0])
        for g in govdeler:
            sonuc += [g + k for k in kisalar]
        bh = bas_harfler(okul)                 # cmsbl
        sonuc += [bh, il_a + bh, il_a[:3] + bh]
        if ad:
            sonuc += [il_a + bas_harfler(ad) + kisalar[-1], ilce_a + bas_harfler(ad) + kisalar[-1]]
        break
    # Plaka eki (…38) liselerde az görülür; yalnızca ilk iki adaya eklenir.
    plaka = f"{PLAKA.get(il, 0):02d}"
    sonuc += [s + plaka for s in sonuc[:2]]
    if ek:  # ikinci tur: internette görülen kalıplar (kelkitaihl, izmitihl, tokatsbl, alanyafenlisesi, sdal06)
        sonuc.append(bas_harfler(okul) + plaka)
        for uzun, kisalar in TUR_KISA:
            if okul.endswith(uzun):
                kis = kisalar + (["ihl"] if "aihl" in kisalar else [])
                for k in kis:
                    sonuc += [ilce_a + k, il_a + k, ilce_a[:1] + k] if ilce_a != "merkez" else [il_a + k]
                break
    # Çok kısa adlar her okula uyabilir; denenmez. DNS etiketi en fazla 63 karakter.
    return [s for i, s in enumerate(sonuc) if 5 <= len(s) <= 63 and s not in sonuc[:i]]


def adaylar3(il: str, ilce: str, okul: str) -> list[str]:
    """Üçüncü tur: kısa baş harfler (iafl, ifl) ve "kelime + lisesi/anadolu" (sabancilisesi,
    besiktasanadolu). Kısa adresler başka okula gidebilir; bunu dogrula() eler."""
    il_a, ilce_a = ascii_ad(il), ascii_ad(ilce)
    bh = bas_harfler(okul)
    sonuc = [bh, bh + "l" if not bh.endswith("l") else bh]
    govde = okul
    for uzun, _ in TUR_KISA:
        if okul.endswith(uzun):
            govde = okul[: -len(uzun)].strip()
            break
    tur = okul[len(govde):].strip()
    tur_k = {"Anadolu Lisesi": ["anadolu", "al", "lisesi", "anadolulisesi"],
             "Fen Lisesi": ["fen", "fenlisesi", "fl"],
             "Anadolu İmam Hatip Lisesi": ["aihl", "ihl", "imamhatip"],
             "Sosyal Bilimler Lisesi": ["sbl", "sosyal"],
             "Mesleki ve Teknik Anadolu Lisesi": ["mtal", "meslek"],
             "Lisesi": ["lisesi"]}.get(tur, ["lisesi"])
    sozcukler = [ascii_ad(w) for w in re.split(r"[\s.\-]+", govde) if ascii_ad(w)]
    ayirt = [w for w in sozcukler if w not in (il_a, ilce_a, "sehit", "prof", "dr", "kiz", "erkek")]
    if govde:
        sonuc.append(bas_harfler(govde) + bas_harfler(tur))
    for w in ayirt + ([ilce_a] if ilce_a != "merkez" else []) + [il_a]:
        sonuc += [w + k for k in tur_k]
    if len(ayirt) >= 2:
        sonuc += [ayirt[-2] + ayirt[-1] + k for k in tur_k[:2]]
        sonuc += [ayirt[0] + ayirt[1] + k for k in tur_k[:2]]
    return [x for i, x in enumerate(sonuc) if 3 <= len(x) <= 63 and x not in sonuc[:i]]


def okul_kaydi_var(kayit: dict, o: tuple) -> bool:
    return o in kayit and kayit[o]["durum"] == "bulunamadı"


def adres_var(host: str) -> bool:
    """Var olmayan adresler HataliDns sayfasına yönlenir. Yönlendirmeyi izlemeden bakılır."""
    class Durdur(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **k):
            return None
    acici = urllib.request.build_opener(Durdur)
    try:
        istek = urllib.request.Request(f"https://{host}.meb.k12.tr/", method="HEAD", headers={"User-Agent": AJAN})
        acici.open(istek, timeout=15)
        return True
    except urllib.error.HTTPError as e:
        return not (300 <= e.code < 400 and "HataliDns" in (e.headers.get("Location") or ""))
    except Exception:
        return False


def getir(url: str) -> str | None:
    try:
        istek = urllib.request.Request(url, headers={"User-Agent": AJAN})
        with urllib.request.urlopen(istek, timeout=20) as y:
            return y.read().decode("utf-8", errors="replace")
    except Exception:
        return None


def metin(s: str) -> str:
    s = re.sub(r"(?s)<(script|style)[^>]*>.*?</\1>", " ", s)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s)))


def kelimeler(s: str) -> set[str]:
    durak = {"lisesi", "anadolu", "ve", "kiz", "erkek"}
    return {w for w in re.findall(r"[a-z0-9]+", ascii_ad_bosluklu(s)) if w not in durak and len(w) > 1}


def ascii_ad_bosluklu(s: str) -> str:
    s = s.replace("ı", "i").replace("İ", "i")
    s = unicodedata.normalize("NFKD", s.lower()).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", s)


def dogrula(host: str, il: str, ilce: str, okul: str) -> tuple[bool, str | None]:
    s = getir(f"https://{host}.meb.k12.tr/tema/okulumuz_hakkinda.php")
    if not s:
        return False, None
    t = ascii_ad_bosluklu(metin(s))
    il_tutar = f" {ascii_ad_bosluklu(il).strip()} " in f" {t} "
    ilce_tutar = ilce == "Merkez" or f" {ascii_ad_bosluklu(ilce).strip()} " in f" {t} "
    # Okul adının ayırt edici kelimelerinin çoğu sayfada geçmeli (eski şablonun başlığında ad yok).
    bizim, sayfa = kelimeler(okul), set(t.split())
    ortak = len(bizim & sayfa) / max(1, len(bizim))
    kod = re.search(r"meb_iys_dosyalar/\d+/\d+/(\d{5,7})/", s)
    return (il_tutar and ilce_tutar and ortak >= 0.8), (kod.group(1) if kod else None)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--girdi", default=str(KOK / "veri" / "liseler.csv"), help="il;ilce;okul sütunlu CSV")
    ap.add_argument("--il")
    ap.add_argument("--en-fazla", type=int)
    ap.add_argument("--yeniden", action="store_true", help="'bulunamadı' olanları tekrar dene")
    ap.add_argument("--tur3", action="store_true", help="'bulunamadı' olanlara yalnızca 3. tur kurallarını dene")
    ap.add_argument("--atla", help="yarıda kalan bir işin günlüğü: orada geçen okullar atlanır")
    ap.add_argument("--parca", help="işi bölmek için: 0/2 ve 1/2 iki ayrı işlemde (ayrı --cikti ile)")
    ap.add_argument("--cikti", default=str(KOK / "veri" / "okul-adresleri.csv"))
    a = ap.parse_args()

    okullar = sorted({
        (r["il"], r["ilce"], r["okul"])
        for r in csv.DictReader(open(a.girdi, encoding="utf-8-sig"), delimiter=";")
    })
    cikti = Path(a.cikti)
    kayit: dict[tuple, dict] = {}
    if cikti.exists():
        for r in csv.DictReader(open(cikti, encoding="utf-8-sig"), delimiter=";"):
            kayit[(r["il"], r["ilce"], r["okul"])] = r

    def yaz() -> None:
        with open(cikti, "w", encoding="utf-8-sig", newline="") as f:
            w = csv.DictWriter(f, ALANLAR, delimiter=";")
            w.writeheader()
            for k in sorted(kayit):
                w.writerow(kayit[k])

    if a.parca:  # bölme tüm liste üzerinden yapılır; böylece her işin payı hep aynı kalır
        n, m = map(int, a.parca.split("/"))
        okullar = [o for i, o in enumerate(okullar) if i % m == n]
    yapilacak = [
        o for o in okullar
        if (not a.il or o[0] == a.il)
        and (o not in kayit or ((a.yeniden or a.tur3) and kayit[o]["durum"] == "bulunamadı"))
    ][: a.en_fazla]
    if a.atla:
        gunluk = Path(a.atla).read_text(encoding="utf-8")
        yapilacak = [o for o in yapilacak if f" {o[0]}/{o[1]} {o[2]} " not in gunluk]
    print(f"{len(yapilacak)} okul denenecek ({len(kayit)} okul daha önce yapılmış).")
    for i, (il, ilce, okul) in enumerate(yapilacak, 1):
        sonuc = {"il": il, "ilce": ilce, "okul": okul, "host": "", "kurum_kodu": "", "durum": "bulunamadı"}
        eski = set(adaylar(il, ilce, okul, ek=False)) if a.yeniden and okul_kaydi_var(kayit, (il, ilce, okul)) else set()
        if a.tur3:
            onceki = set(adaylar(il, ilce, okul))
            denenecek = [h for h in adaylar3(il, ilce, okul) if h not in onceki]
        else:
            denenecek = [h for h in adaylar(il, ilce, okul) if h not in eski]
        for h in denenecek:
            var = adres_var(h)
            time.sleep(HIZLI)
            if not var:
                continue
            tamam, kod = dogrula(h, il, ilce, okul)
            time.sleep(BEKLE)
            if tamam:
                sonuc.update(host=h, kurum_kodu=kod or "", durum="bulundu")
                break
        kayit[(il, ilce, okul)] = sonuc
        print(f"[{i}/{len(yapilacak)}] {sonuc['durum']:10} {il}/{ilce} {okul} {sonuc['host']}", flush=True)
        if i % 25 == 0:
            yaz()
    yaz()
    bulunan = sum(1 for r in kayit.values() if r["durum"] in ("bulundu", "elle"))
    print(f"Toplam: {bulunan}/{len(kayit)} okulun adresi biliniyor. Yazıldı: {cikti}")


if __name__ == "__main__":
    main()
