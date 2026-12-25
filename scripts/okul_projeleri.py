#!/usr/bin/env python3
"""
Okulların kendi sitelerindeki proje haberlerini okur: eTwinning, Erasmus+, TÜBİTAK, TEKNOFEST.
Ayrıca sosyal medya hesabı ve pansiyon bağlantılarını toplar.

Kullanım:
    python3 scripts/okul_projeleri.py --adresler veri/okul-siteleri-*.json            # sitesi bilinen okullar
    python3 scripts/okul_projeleri.py burakbora sabancilisesi --cikti /tmp/deneme.json

Nasıl çalışır (okul başına en fazla 2 + 8 sayfa):
  1. Site haritası ve ana sayfadaki yazı başlıklarında programların adı aranır.
  2. MEB sitelerinde yazı numarası (…_17585239.html) zamanla artar; 2023-2024 öğretim yılından
     eski numaralar hiç açılmaz.
  3. Kalan yazılar açılır: başlık, sitedeki yayın tarihi ve metin alınır. Tarihi ILK_TARIH'ten
     eski olanlar atılır.
Yazının metni olduğu gibi saklanır; derece ve kişi sayısı yalnızca metinde açıkça geçiyorsa alınır.

Aynı anda 4 farklı okul okunur, her okulda istekler arasında beklenir. Yarıda kalırsa kaldığı yerden sürer.
Çıktı: veri/okul-projeleri.json. Yalnızca standart kütüphane kullanır.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
import threading
import time
import urllib.parse
import urllib.robotparser
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date
from pathlib import Path

from okul_siteleri import AJAN, KOK, getir, metin

BEKLE = 1.5
ILK_TARIH = "2023-09-01"   # son üç öğretim yılı + içinde bulunulan yıl
EN_KUCUK_NO = 14_250_000   # Eylül 2023 dolayındaki yazı numarası
EN_FAZLA_YAZI = 8

PROGRAM = {
    "eTwinning": r"e[\s-]?twin\w*g",
    "Erasmus+": r"erasmus",
    "TEKNOFEST": r"teknofest",
    "TÜBİTAK projeleri": r"t[uü]b[iİı]tak|\b(4006|2204|4007)\b|bilim\s+(fuar|şenli)",
}
SOSYAL = {
    "Instagram": r"https?://(?:www\.|m\.)?instagram\.com/(?!p/|reel|explore|stories|share|accounts|invites)([A-Za-z0-9_.]{2,40})",
    "YouTube": r"https?://(?:www\.|m\.)?youtube\.com/((?:@|c/|channel/|user/)[^\"'\s<>?&]{2,80})",
    "Facebook": r"https?://(?:www\.|m\.|tr-tr\.)?facebook\.com/(?!share|sharer|plugins|tr\?|dialog|photo|watch|events|groups|hashtag)([A-Za-z0-9_.\-]{3,80})",
    "X": r"https?://(?:www\.|mobile\.)?(?:twitter|x)\.com/(?!intent|share|home|search|hashtag|i/)([A-Za-z0-9_]{2,20})(?![\w./-])",
}
# Okulun değil, bakanlığın ya da hazır şablonun hesapları.
RESMI = re.compile(r"^(tcmeb|meb|mebtc|milliegitim|eba|egitimbilisim|tcmilliegitim|yusuf__tekin|prof_mahmutozer|ziyaselcuk|"
                   r"profile\.php|pages|login|watch|people|tr|okulannesi|mebogm|ogmmeb|dinogretimi|meb.*)$", re.I)
DERECE = re.compile(
    r"birinci(?:si|liği|lik)|ikinci(?:si|liği|lik)|üçüncü(?:sü|lüğü|lük)|\b[123]\.\s?(?:oldu|olmuş|'?lik)|"
    r"finalist|finale|derece|ödül|madalya|şampiyon|kalite etiketi|mansiyon", re.I)
HAREKET = re.compile(r"katıl|git|gel|gerçekleş|hareketlilik|misafir|ağırla|ziyaret|mobility", re.I)
KISI = re.compile(r"(\d{1,3})\s+(öğrenci|öğretmen)", re.I)


def tarih_bul(s: str) -> str | None:
    m = re.search(r"icerik-tarihi[^>]*>(?:\s*<i[^>]*>\s*</i>)?\s*(\d{1,2})[./-](\d{1,2})[./-](20\d\d)", s)
    m = m or re.search(r"(?<!\d)(\d{1,2})\.(\d{1,2})\.(20\d\d)(?!\d)", metin(s))
    if not m:
        return None
    g, a, y = (int(x) for x in m.groups())
    return f"{y}-{a:02d}-{g:02d}" if 1 <= a <= 12 and 1 <= g <= 31 else None


def cumleler(t: str) -> list[str]:
    return [c.strip() for c in re.split(r"(?<=[.!?])\s+(?=[A-ZÇĞİÖŞÜ“\"])", t) if c.strip()]


def baglantilar(s: str, kok: str) -> list[tuple[str, str]]:
    r = []
    for h, t in re.findall(r'<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', s, re.S):
        t = metin(t)
        u = urllib.parse.urljoin(kok + "/", html.unescape(h))
        if urllib.parse.urlparse(u).hostname == urllib.parse.urlparse(kok).hostname:
            r.append((t, u))
    return r


def yazi_no(u: str) -> int | None:
    m = re.search(r"/icerikler/[^/]*_(\d+)\.html$", u)
    return int(m.group(1)) if m else None


def tur_bul(t: str) -> str | None:
    return next((ad for ad, d in PROGRAM.items() if re.search(d, t, re.I)), None)


def guvenli_adres(u: str) -> str:
    p = urllib.parse.urlsplit(u)
    return urllib.parse.urlunsplit(p._replace(path=urllib.parse.quote(p.path, safe="/%")))


def okul_oku(host: str) -> dict:
    kok = f"https://{host}.meb.k12.tr"
    kayit: dict = {"host": host, "okundu": date.today().isoformat(), "projeler": [], "sosyal": {}, "pansiyon": []}
    rp = urllib.robotparser.RobotFileParser(kok + "/robots.txt")
    try:
        rp.read()
    except Exception:
        pass

    def al(u: str) -> str | None:
        if rp.last_checked and not rp.can_fetch(AJAN, u):
            return None
        s = getir(guvenli_adres(u))
        time.sleep(BEKLE)
        return s

    ham = [s for s in (al(kok + "/tema/siteharitasi.php"), al(kok + "/")) if s]
    if not ham:
        kayit["hata"] = "site okunamadı"
        return kayit
    for ad, d in SOSYAL.items():
        for s in ham:
            m = next((m for m in re.finditer(d, s) if not RESMI.match(m.group(1).strip("/."))), None)
            if m:
                kayit["sosyal"][ad] = m.group(0).rstrip("/.")
                break

    kuyruk: dict[int, tuple[str, str, str]] = {}
    for s in ham:
        for t, u in baglantilar(s, kok):
            if re.search(r"pansiyon|yatılı", t, re.I) and len(kayit["pansiyon"]) < 5 and t not in kayit["pansiyon"]:
                kayit["pansiyon"].append(t[:120])
            t = re.sub(r"\s*\d{2}-\d{2}-20\d\d$", "", t)
            tur, no = tur_bul(t) or tur_bul(urllib.parse.unquote(u.rsplit("/", 1)[-1])), yazi_no(u)
            if not tur:
                continue
            if no and (no >= EN_KUCUK_NO or re.search(r"202[4-7]", t)):
                kuyruk[no] = (tur, t, u)
            elif not no and (m := re.search(r"/(?:dosyalar|resimler)/(20\d\d)_(\d\d)/", u)):
                # Doğrudan dosyaya (afiş, belge) giden başlık: ay yeter, dosya açılmaz.
                t2 = f"{m.group(1)}-{m.group(2)}-01"
                if t2 >= ILK_TARIH and len(t) > 12 and not re.search(r"izin|dilekçe|form|\.(pdf|docx?|jpe?g)$", t, re.I):
                    kayit["projeler"].append({"tur": tur, "ad": t[:160], "tarih": t2, "url": u, "ozet": ""})

    acilan: set[int] = set()
    while len(acilan) < EN_FAZLA_YAZI:
        kalan = sorted((n for n in kuyruk if n not in acilan), reverse=True)
        if not kalan:
            break
        # Programlar arasında dengeli git: en az yazısı açılan programın en yenisi önce.
        say = {ad: sum(1 for n in acilan if kuyruk[n][0] == ad) for ad in PROGRAM}
        no = min(kalan, key=lambda n: (say[kuyruk[n][0]], -n))
        acilan.add(no)
        tur, baslik, u = kuyruk[no]
        s = al(u)
        if not s:
            continue
        i = s.find("icerik-yazi")
        govde = s[i + 13:] if i >= 0 else s
        h1 = re.search(r"<h1[^>]*>(.*?)</h1>", govde, re.S) or re.search(r"<h1[^>]*>(.*?)</h1>", s, re.S)
        ad = metin(h1.group(1)) if h1 else baslik
        # Bazı şablonlarda <h1> yazının değil bölümün adıdır ("Haberler"); o zaman bağlantı yazısı kullanılır.
        kok_b = re.sub(r"\W*(\.\.\.|…)$", "", baslik)
        if len(kok_b) > 3 and not ad.lower().startswith(kok_b.lower()[:25]):
            ad = baslik
        # Yazının altındaki "Güncel" kutusu aynı bölümün diğer yazılarını listeler.
        son = re.search(r"Güncel\s*<|class=\"[^\"]*(?:guncel|son-?icerik|diger)|<footer|İLETİŞİM\s*<", govde)
        yan = govde[son.start():] if son else ""
        t = metin(govde[:son.start()] if son else govde)
        bolum = metin(" ".join(re.findall(r'<li class="breadcrumb-item">(.*?)</li>', s, re.S)))
        bolum_turu = tur_bul(bolum)
        for bt, bu in baglantilar(yan, kok):
            n = yazi_no(bu)
            if n and n >= EN_KUCUK_NO and n not in kuyruk and len(bt) > 5 and (bolum_turu or tur_bul(bt)):
                kuyruk[n] = (tur_bul(bt) or bolum_turu, bt, bu)
        tarih = tarih_bul(govde) or tarih_bul(s)
        if not tarih or tarih < ILK_TARIH:
            continue
        t = re.sub(r"\s*\d*\s*\d{1,2}\.\d{1,2}\.20\d\d\s+[\d.]+\s*", " ", t.replace(ad, "", 1)).strip()
        cum = cumleler(t)
        kisiler: dict[str, int] = {}
        for c in cum:
            if tur == "Erasmus+":
                for n, k in KISI.findall(c) if HAREKET.search(c) else []:
                    kisiler.setdefault(k.lower(), int(n))
        kayit["projeler"].append({
            "tur": tur, "ad": (ad or baslik)[:160], "tarih": tarih, "url": u, "ozet": t[:1500],
            "derece": [c[:260] for c in cum if DERECE.search(c)][:3], "kisi": kisiler,
        })
    kayit["projeler"].sort(key=lambda p: p["tarih"], reverse=True)
    return kayit


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("hostlar", nargs="*")
    ap.add_argument("--adresler", nargs="*", default=[], help="okul_siteleri.py çıktıları (JSON)")
    ap.add_argument("--cikti", default=str(KOK / "veri" / "okul-projeleri.json"))
    a = ap.parse_args()
    hostlar = list(a.hostlar)
    for y in a.adresler:
        hostlar += [r["host"] for r in json.loads(Path(y).read_text(encoding="utf-8")) if not r.get("hata")]
    cikti = Path(a.cikti)
    sonuc = {r["host"]: r for r in json.loads(cikti.read_text(encoding="utf-8"))} if cikti.exists() else {}
    kalan = [h for h in dict.fromkeys(hostlar) if h not in sonuc or sonuc[h].get("hata")]
    print(f"{len(kalan)} okul okunacak ({len(sonuc)} kayıt var).", flush=True)
    kilit = threading.Lock()

    def yaz() -> None:
        g = cikti.with_suffix(".gecici")
        g.write_text(json.dumps(list(sonuc.values()), ensure_ascii=False, indent=1), encoding="utf-8")
        g.replace(cikti)

    with ThreadPoolExecutor(4) as havuz:
        isler = {havuz.submit(okul_oku, h): h for h in kalan}
        for i, f in enumerate(as_completed(isler), 1):
            h = isler[f]
            try:
                r = f.result()
            except Exception as e:  # bir okulun bozuk sayfası diğerlerini durdurmasın
                print(f"  ! {h}: {e!r}", file=sys.stderr, flush=True)
                r = {"host": h, "hata": repr(e)}
            with kilit:
                sonuc[h] = r
                if i % 20 == 0 or i == len(kalan):
                    yaz()
            print(f"[{i}/{len(kalan)}] {h}: {len(r.get('projeler', []))} proje, {', '.join(r.get('sosyal', {})) or '-'}", flush=True)


if __name__ == "__main__":
    main()
