#!/usr/bin/env python3
"""
Sitesi bulunamayan okulların konumunu OpenStreetMap'in arama servisinden (Nominatim) bulur.

Kullanım:
    python3 scripts/osm_konum.py --adresler veri/okul-adresleri-0.csv veri/okul-adresleri-1.csv
    python3 scripts/osm_konum.py --adresler ... --en-fazla 25        # deneme

Her okul için birkaç yazım denenir ("Okul, İlçe, İl", "Okul, İl", "… AİHL, İl" ...).
Bir sonuç ancak şunlar tutarsa kabul edilir:
  - OSM'de okul olarak işaretli (amenity=school/college) ve adında lise geçiyor,
  - il (ve ilçe Merkez değilse ilçe) adreste geçiyor,
  - okul adının ayırt edici kelimelerinin en az %60'ı OSM'deki adda var.

Nominatim kuralları: saniyede en fazla 1 istek, uygulamayı tanıtan User-Agent, sonuçlar saklanır
(aynı soru tekrar sorulmaz). Veriler © OpenStreetMap katkıcıları, ODbL lisansı.

Çıktı: veri/osm-konumlari.csv (il;ilce;okul;lat;lng;osm_ad;osm_turu;osm_id;durum)
Kaldığı yerden devam eder.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

KOK = Path(__file__).resolve().parent.parent
AJAN = "LiseRotasiVeriBetigi/1.0 (okul konumlari, tek seferlik)"
ALANLAR = ["il", "ilce", "okul", "lat", "lng", "osm_ad", "osm_turu", "osm_id", "durum"]
TUR_KISA = [
    ("Mesleki ve Teknik Anadolu Lisesi", "MTAL"),
    ("Anadolu İmam Hatip Lisesi", "AİHL"),
    ("Sosyal Bilimler Lisesi", "Sosyal Bilimler Lisesi"),
    ("Fen Lisesi", "Fen Lisesi"),
    ("Anadolu Lisesi", "Anadolu Lisesi"),
]
GENEL = {"lisesi", "lise", "anadolu", "mesleki", "ve", "teknik", "imam", "hatip", "kiz", "erkek",
         "fen", "sosyal", "bilimler", "mtal", "aihl", "ihl", "al"}
_son = 0.0


def ascii_(s: str) -> str:
    s = s.replace("ı", "i").replace("İ", "i")
    s = unicodedata.normalize("NFKD", s.lower()).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def kelimeler(s: str) -> set[str]:
    return {w for w in ascii_(s).split() if w not in GENEL and len(w) > 1}


def benzerlik(okul: str, osm_ad: str) -> float:
    k = kelimeler(okul)
    if not k:  # "Anadolu Lisesi" gibi yalnızca genel kelimelerden oluşan ad
        return 1.0 if ascii_(okul) == ascii_(osm_ad) else 0.0
    return len(k & kelimeler(osm_ad)) / len(k)


def lise_mi(ad: str) -> bool:
    a = ascii_(ad)
    return any(x in a.split() or x in a for x in ("lise", "mtal", "aihl"))


def ara(q: str, onbellek: dict) -> list[dict]:
    global _son
    if q in onbellek:
        return onbellek[q]
    time.sleep(max(0.0, 1.1 - (time.time() - _son)))
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(
        {"q": q, "countrycodes": "tr", "format": "jsonv2", "limit": 5, "addressdetails": 1})
    for deneme in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AJAN}), timeout=30) as y:
                sonuc = json.load(y)
            break
        except Exception:
            time.sleep(5 * (deneme + 1))
    else:
        sonuc = None
    _son = time.time()
    if sonuc is not None:
        onbellek[q] = sonuc
    return sonuc or []


def sorular(il: str, ilce: str, okul: str) -> list[str]:
    q = [f"{okul}, {ilce}, {il}" if ilce != "Merkez" else f"{okul}, {il}", f"{okul}, {il}"]
    for uzun, kisa in TUR_KISA:
        if okul.endswith(uzun):
            govde = okul[: -len(uzun)].strip()
            if kisa != uzun:
                q.append(f"{govde} {kisa}, {il}")
            if govde:
                q.append(f"{govde}, {il}")
            break
    return list(dict.fromkeys(q))


def uygun(r: dict, il: str, ilce: str, okul: str) -> bool:
    if r.get("category") != "amenity" or r.get("type") not in ("school", "college"):
        return False
    ad = r.get("name") or ""
    adres = ascii_(json.dumps(r.get("address", {}), ensure_ascii=False))
    if ascii_(il) not in adres or (ilce != "Merkez" and ascii_(ilce) not in adres):
        return False
    return lise_mi(ad) and benzerlik(okul, ad) >= 0.6


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--adresler", nargs="+", required=True, help="okul_adresleri.py çıktıları")
    ap.add_argument("--cikti", default=str(KOK / "veri" / "osm-konumlari.csv"))
    ap.add_argument("--en-fazla", type=int, default=None)
    a = ap.parse_args()

    okullar = []
    for d in a.adresler:
        for r in csv.DictReader(open(d, encoding="utf-8-sig"), delimiter=";"):
            if r["durum"] != "bulundu":
                okullar.append((r["il"], r["ilce"], r["okul"]))
    cikti = Path(a.cikti)
    kayit: dict[tuple, dict] = {}
    if cikti.exists():
        for r in csv.DictReader(open(cikti, encoding="utf-8-sig"), delimiter=";"):
            kayit[(r["il"], r["ilce"], r["okul"])] = r
    onbellek_yolu = KOK / "veri" / ".onbellek" / "nominatim.json"
    onbellek_yolu.parent.mkdir(parents=True, exist_ok=True)
    onbellek = json.loads(onbellek_yolu.read_text()) if onbellek_yolu.exists() else {}

    def yaz() -> None:
        with open(cikti, "w", encoding="utf-8-sig", newline="") as f:
            w = csv.DictWriter(f, ALANLAR, delimiter=";")
            w.writeheader()
            for k in sorted(kayit):
                w.writerow(kayit[k])
        onbellek_yolu.write_text(json.dumps(onbellek, ensure_ascii=False))

    yapilacak = [o for o in okullar if o not in kayit][: a.en_fazla]
    print(f"{len(yapilacak)} okul aranacak ({len(kayit)} daha önce yapılmış).", flush=True)
    for i, (il, ilce, okul) in enumerate(yapilacak, 1):
        sonuc = {"il": il, "ilce": ilce, "okul": okul, "lat": "", "lng": "", "osm_ad": "", "osm_turu": "", "osm_id": "", "durum": "bulunamadı"}
        for q in sorular(il, ilce, okul):
            r = next((r for r in ara(q, onbellek) if uygun(r, il, ilce, okul)), None)
            if r:
                sonuc.update(lat=r["lat"], lng=r["lon"], osm_ad=r["name"], osm_turu=r["osm_type"],
                             osm_id=r["osm_id"], durum="bulundu")
                break
        kayit[(il, ilce, okul)] = sonuc
        print(f"[{i}/{len(yapilacak)}] {sonuc['durum']:10} {il}/{ilce} {okul}", flush=True)
        if i % 25 == 0:
            yaz()
    yaz()
    print(f"Toplam: {sum(r['durum'] == 'bulundu' for r in kayit.values())}/{len(kayit)} okulun konumu bulundu.")


if __name__ == "__main__":
    main()
