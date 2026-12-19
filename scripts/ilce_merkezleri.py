#!/usr/bin/env python3
"""
İlçe merkezlerinin konumunu OpenStreetMap'in arama servisinden (Nominatim) bulur.

Kullanım:
    python3 scripts/ilce_merkezleri.py ILCELER.json
      ILCELER.json: [{"id", "ad", "lat", "lng", "iller": {"ad"}}]  (ilceler tablosunun dökümü)

Yalnızca konumu boş ilçeler sorulur. "Merkez" ilçe için ilin şehir merkezi aranır (ilin geniş idari bölgesi kabul edilmez).
Bir sonuç ancak Türkiye'deki bir yerleşim ya da idari bölgeyse ve il adresinde geçiyorsa kabul edilir.

Nominatim kuralları: saniyede en fazla 1 istek, uygulamayı tanıtan User-Agent, sonuçlar saklanır.
Veriler © OpenStreetMap katkıcıları, ODbL lisansı.

Çıktı: veri/ilce-merkezleri.csv (id;il;ilce;lat;lng;osm_ad;durum). Kaldığı yerden devam eder.
"""
from __future__ import annotations

import csv
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from osm_konum import KOK, ara, ascii_  # noqa: E402

CIKTI = KOK / "veri" / "ilce-merkezleri.csv"
ONBELLEK = KOK / "veri" / ".onbellek" / "nominatim.json"
ALANLAR = ["id", "il", "ilce", "lat", "lng", "osm_ad", "durum"]
YERLESIM = {"city", "town", "village", "municipality", "county", "district", "suburb", "province", "state"}


def uygun(r: dict, il: str, ilce: str) -> bool:
    if not (r.get("category") in ("boundary", "place") or r.get("class") in ("boundary", "place")):
        return False
    if r.get("type") not in YERLESIM | {"administrative"}:
        return False
    adres = " ".join(ascii_(str(v)) for v in (r.get("address") or {}).values())
    if ilce == "Merkez" and (r.get("addresstype") or r.get("type")) not in ("city", "town"):
        return False  # ilin kendisi (geniş bölge) değil, şehrin merkezi isteniyor
    hedef = ascii_(il if ilce == "Merkez" else ilce)
    return f" {ascii_(il)} " in f" {adres} " and hedef in ascii_(r.get("display_name", ""))


def main() -> None:
    ilceler = json.load(open(sys.argv[1], encoding="utf-8"))
    ONBELLEK.parent.mkdir(parents=True, exist_ok=True)
    onbellek = json.load(open(ONBELLEK, encoding="utf-8")) if ONBELLEK.exists() else {}
    kayit: dict[str, dict] = {}
    if CIKTI.exists():
        for r in csv.DictReader(open(CIKTI, encoding="utf-8-sig"), delimiter=";"):
            kayit[r["id"]] = r

    def yaz() -> None:
        with open(CIKTI, "w", encoding="utf-8-sig", newline="") as f:
            w = csv.DictWriter(f, ALANLAR, delimiter=";")
            w.writeheader()
            for k in sorted(kayit, key=int):
                w.writerow(kayit[k])
        json.dump(onbellek, open(ONBELLEK, "w", encoding="utf-8"), ensure_ascii=False)

    yapilacak = [i for i in ilceler if i["lat"] is None and str(i["id"]) not in kayit]
    print(f"{len(yapilacak)} ilçe sorulacak.", flush=True)
    for n, i in enumerate(yapilacak, 1):
        il, ilce = i["iller"]["ad"], i["ad"]
        sorular = [f"{il} şehir merkezi", f"{il}, {il}", il] if ilce == "Merkez" else [f"{ilce}, {il}", f"{ilce} ilçesi, {il}"]
        sonuc = {"id": str(i["id"]), "il": il, "ilce": ilce, "lat": "", "lng": "", "osm_ad": "", "durum": "bulunamadı"}
        for q in sorular:
            for r in ara(q, onbellek):
                if uygun(r, il, ilce):
                    sonuc.update(lat=r["lat"], lng=r["lon"], osm_ad=r.get("display_name", "")[:120], durum="bulundu")
                    break
            if sonuc["durum"] == "bulundu":
                break
        kayit[sonuc["id"]] = sonuc
        print(f"[{n}/{len(yapilacak)}] {sonuc['durum']:10} {il}/{ilce} {sonuc['lat']},{sonuc['lng']}", flush=True)
        if n % 25 == 0:
            yaz()
    yaz()
    print(f"Toplam: {sum(r['durum'] == 'bulundu' for r in kayit.values())}/{len(kayit)} ilçe bulundu.")


if __name__ == "__main__":
    main()
