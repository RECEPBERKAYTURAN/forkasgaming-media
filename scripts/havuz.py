"""Forkas Gaming haber havuzu.

Sabit kaynaklardan yeni haberleri toplar, daha önce görülenleri eler,
oyuna göre etiketler ve havuz/son.md + havuz/son.json dosyalarına yazar.
Yapay zeka kullanmaz; token harcamaz. Kaynak sağlığını havuz/durum.json'da tutar,
art arda 5 kez hata veren kaynağı kapatır.

Kullanım: python scripts/havuz.py
"""
import email.utils
import hashlib
import html
import json
import re
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote_plus, urljoin

import requests

ROOT = Path(__file__).resolve().parent.parent
HAVUZ = ROOT / "havuz"
KAYNAKLAR = HAVUZ / "kaynaklar.json"
DURUM = HAVUZ / "durum.json"
GORULEN = HAVUZ / "gorulen.json"
AKTIF = HAVUZ / "aktif.json"
AKTIF_SAAT = 14  # son.md bu kadar saatlik birikimi gösterir
TR = timezone(timedelta(hours=3))
UA = {"User-Agent": "forkasgaming-havuz/1.0 (+https://github.com/RECEPBERKAYTURAN/forkasgaming-media)"}
MAX_PER_SOURCE = 25
MAX_TOTAL = 60
SEEN_DAYS = 10
WINDOW_HOURS = 30  # bundan eski haberler havuza girmez

OYUN_ANAHTAR = {
    "BS": ["brawl stars"],
    "CLASH": ["clash royale", "clash of clans"],
    "RMT": ["rematch", "sloclap"],  # önce: "Major Rematch Championship" CS2 sayılmasın
    "BF6": ["battlefield", "redsec"],  # CS2'den önce: "major" kelimesi karışmasın
    "COD": ["call of duty", "warzone", "modern warfare", "black ops", "cdl ", "cod league"],  # CS2'den önce: "CDL Major"
    "CS2": ["cs2", "counter-strike", "counter strike", "hltv", "iem ", "blast", "pgl", "major", "esl pro"],
    "VAL": ["valorant", "vct", "vlr", "champions tour"],
    "LOL": ["league of legends", "lol ", "lec", "lck", "worlds", "msi", "tcl", "lolesports"],
    "PUBG": ["pubg", "pmgc", "pmpl", "pubg mobile", "pnc"],
    "FC": ["ea sports fc", "ea fc", "fc 26", "fc 27", "fc pro", "fifa", "ultimate team"],
    "GTA6": ["gta 6", "gta vi", "grand theft auto vi", "grand theft auto 6", "rockstar"],
    # Platformlar oyunlardan SONRA: oyun adı geçen haber oyunda kalır, geçmeyen platform haberi PS/XBOX olur (16.12)
    "PS": ["playstation", "ps5", "ps plus", "state of play", "dualsense", "ps portal"],
    "XBOX": ["xbox", "game pass", "developer_direct", "developer direct"],
    "UCRETSIZ": ["free", "ücretsiz", "giveaway", "bedava"],
}


def now_utc():
    return datetime.now(timezone.utc)


def load(path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        return default


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def clean(text, limit=200):
    text = html.unescape(re.sub(r"<[^>]+>", " ", text or ""))
    text = re.sub(r"\s+", " ", text).strip()
    return text[:limit]


def parse_date(value):
    if not value:
        return None
    try:
        return email.utils.parsedate_to_datetime(value).astimezone(timezone.utc)
    except Exception:  # noqa: BLE001
        pass
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)
    except Exception:  # noqa: BLE001
        return None


def etiketle(text, varsayilan):
    t = f" {text.lower()} "
    for oyun, kelimeler in OYUN_ANAHTAR.items():
        if oyun == "UCRETSIZ":
            continue
        if any(k in t for k in kelimeler):
            return oyun
    return varsayilan or "GENEL"


# ---- Kaynak okuyucular -------------------------------------------------------

def rss(src):
    r = requests.get(src["url"], headers=UA, timeout=25)
    r.raise_for_status()
    root = ET.fromstring(r.content)
    out = []
    for it in root.iter("item"):
        title = clean(it.findtext("title"))
        link = (it.findtext("link") or "").strip()
        date = parse_date(it.findtext("pubDate"))
        origin = it.find("source")
        kaynak_adi = origin.text.strip() if origin is not None and origin.text else None
        out.append({"baslik": title, "link": link, "tarih": date, "kaynak_adi": kaynak_adi})
    for it in root.iter("{http://www.w3.org/2005/Atom}entry"):
        title = clean(it.findtext("{http://www.w3.org/2005/Atom}title"))
        link_el = it.find("{http://www.w3.org/2005/Atom}link")
        link = link_el.get("href") if link_el is not None else ""
        date = parse_date(it.findtext("{http://www.w3.org/2005/Atom}updated")
                          or it.findtext("{http://www.w3.org/2005/Atom}published"))
        out.append({"baslik": title, "link": link, "tarih": date, "kaynak_adi": None})
    return out


def google_news(src):
    q = quote_plus(src["sorgu"])
    s = dict(src, url=f"https://news.google.com/rss/search?q={q}&hl=tr&gl=TR&ceid=TR:tr")
    return rss(s)


def steam_news(src):
    url = ("https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/"
           f"?appid={src['appid']}&count=10&feeds=steam_community_announcements")
    r = requests.get(url, headers=UA, timeout=25)
    r.raise_for_status()
    out = []
    for n in r.json().get("appnews", {}).get("newsitems", []):
        out.append({"baslik": clean(n.get("title")), "link": n.get("url", ""),
                    "tarih": datetime.fromtimestamp(n.get("date", 0), timezone.utc), "kaynak_adi": "Steam (resmi)"})
    return out


def epic_free(src):
    url = "https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=tr&country=TR&allowCountries=TR"
    r = requests.get(url, headers=UA, timeout=25)
    r.raise_for_status()
    out = []
    els = r.json().get("data", {}).get("Catalog", {}).get("searchStore", {}).get("elements", [])
    for e in els:
        promos = (e.get("promotions") or {}).get("promotionalOffers") or []
        for block in promos:
            for offer in block.get("promotionalOffers", []):
                if (offer.get("discountSetting") or {}).get("discountPercentage") != 0:
                    continue
                slug = (e.get("productSlug") or e.get("urlSlug") or "").strip("/")
                if not slug:
                    maps = (e.get("catalogNs") or {}).get("mappings") or []
                    slug = maps[0]["pageSlug"] if maps else ""
                bitis = parse_date(offer.get("endDate"))
                bitis_tr = bitis.astimezone(TR).strftime("%d.%m %H:%M") if bitis else "?"
                out.append({"baslik": f"{e.get('title')} ücretsiz (bitiş {bitis_tr} TSİ)",
                            "link": f"https://store.epicgames.com/tr/p/{slug}" if slug else "https://store.epicgames.com/tr/free-games",
                            "tarih": parse_date(offer.get("startDate")) or now_utc(), "kaynak_adi": "Epic Games Store (resmi)",
                            "bitis": bitis.isoformat() if bitis else None})
    return out


def gamerpower(src):
    r = requests.get("https://www.gamerpower.com/api/giveaways?platform=steam&type=game", headers=UA, timeout=25)
    if r.status_code == 201:  # boş liste
        return []
    r.raise_for_status()
    out = []
    for g in r.json():
        out.append({"baslik": clean(f"{g.get('title')} — {g.get('worth')} → ücretsiz"),
                    "link": g.get("open_giveaway_url") or g.get("gamerpower_url", ""),
                    "tarih": parse_date((g.get("published_date") or "").replace(" ", "T") + "+00:00"),
                    "kaynak_adi": "GamerPower (ikincil, mağazadan doğrula)",
                    "bitis": g.get("end_date")})
    return out


def supercell_blog(src):
    """Supercell bloglarında RSS yok; liste sayfasının içindeki yazı verisi (başlık, bağlantı, tarih) okunur."""
    r = requests.get(src["url"], headers=UA, timeout=25)
    r.raise_for_status()
    veri = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', r.content.decode("utf-8"), re.S)
    if not veri:  # sayfa düzeni değişirse sessizce boş kalmasın, hata sayacı işlesin
        raise ValueError("sayfada yazı verisi bulunamadı")
    return [{"baslik": clean(a["title"]), "link": urljoin(src["url"], a["linkUrl"]),
             "tarih": parse_date(a["publishDate"]), "kaynak_adi": None}
            for a in json.loads(veri.group(1))["props"]["pageProps"]["articles"]]


OKUYUCU = {"rss": rss, "supercell_blog": supercell_blog, "google_news": google_news, "steam_news": steam_news,
           "epic_free": epic_free, "gamerpower": gamerpower}


# ---- Ana akış ----------------------------------------------------------------

def main():
    kaynaklar = load(KAYNAKLAR, [])
    durum = load(DURUM, {})
    gorulen = load(GORULEN, {})
    simdi = now_utc()
    sinir = simdi - timedelta(hours=WINDOW_HOURS)
    yeni, rapor = [], []

    for src in kaynaklar:
        sid = src["id"]
        d = durum.setdefault(sid, {"aktif": True, "hata_serisi": 0, "son_adet": 0, "toplam_yeni": 0})
        if not src.get("aktif", True) or not d["aktif"]:
            rapor.append(f"- {sid}: kapalı")
            continue
        try:
            items = OKUYUCU[src["tip"]](src)[:MAX_PER_SOURCE]
            d["hata_serisi"] = 0
            d["son_hata"] = None
        except Exception as e:  # noqa: BLE001
            d["hata_serisi"] += 1
            d["son_hata"] = str(e)[:200]
            if d["hata_serisi"] >= 5:
                d["aktif"] = False
            rapor.append(f"- {sid}: HATA ({d['hata_serisi']}. kez) {d['son_hata']}")
            continue
        adet = 0
        for it in items:
            if not it["link"] or not it["baslik"]:
                continue
            if it["tarih"] and it["tarih"] < sinir and src["tip"] not in {"epic_free", "gamerpower"}:
                continue
            hid = hashlib.sha1(it["link"].encode()).hexdigest()[:16]
            if hid in gorulen:
                continue
            gorulen[hid] = simdi.isoformat()
            yeni.append({
                "id": hid, "oyun": etiketle(it["baslik"], src.get("oyun")),
                "baslik": it["baslik"], "kaynak": it.get("kaynak_adi") or src["ad"],
                "kademe": src.get("kademe", 2),
                "tarih_tsi": it["tarih"].astimezone(TR).strftime("%d.%m %H:%M") if it["tarih"] else "?",
                "link": it["link"], "bitis": it.get("bitis"), "kaynak_id": sid,
                "_ts": it["tarih"].timestamp() if it["tarih"] else 0,
            })
            adet += 1
        d["son_adet"] = adet
        d["toplam_yeni"] = d.get("toplam_yeni", 0) + adet
        d["son_calisma"] = simdi.isoformat()
        rapor.append(f"- {sid}: {adet} yeni")

    # eski görülenleri temizle
    esik = simdi - timedelta(days=SEEN_DAYS)
    gorulen = {k: v for k, v in gorulen.items() if datetime.fromisoformat(v) > esik}

    # sırala: kademe 1 önce, sonra yeni tarih
    for x in yeni:
        x["ilk_gorulme"] = simdi.isoformat()
    aktif = [x for x in load(AKTIF, []) if datetime.fromisoformat(x["ilk_gorulme"]) > simdi - timedelta(hours=AKTIF_SAAT)]
    aktif += yeni
    save(AKTIF, aktif)
    yeni_adet = len(yeni)
    yeni = sorted(aktif, key=lambda x: (x["kademe"], -x.get("_ts", 0)))[:MAX_TOTAL]

    stamp = simdi.astimezone(TR).strftime("%d.%m.%Y %H:%M")
    lines = [f"# Haber havuzu · {stamp} TSİ", "",
             f"Son {AKTIF_SAAT} saatte havuza giren {len(yeni)} haber (bu çalışmada {yeni_adet} yeni). Daha önceki günlerde görülenler tekrar gelmez.",
             "Kademe 2 ve ikincil kaynaklar doğrulanmadan aday yapılmaz.", "",
             "| # | Oyun | Başlık | Kaynak | K | Tarih (TSİ) | Link |", "|---|---|---|---|---|---|---|"]
    for i, x in enumerate(yeni, 1):
        baslik = x["baslik"].replace("|", "/")
        lines.append(f"| {i} | {x['oyun']} | {baslik} | {x['kaynak']} | {x['kademe']} | {x['tarih_tsi']} | {x['link']} |")
    lines += ["", "## Kaynak durumu", *rapor, ""]
    (HAVUZ / "son.md").write_text("\n".join(lines), encoding="utf-8")
    save(HAVUZ / "son.json", {"olusturma": simdi.isoformat(), "haberler": yeni})
    save(DURUM, durum)
    save(GORULEN, gorulen)
    print("\n".join(rapor))
    print(f"Bu çalışmada yeni: {yeni_adet} · havuzda: {len(yeni)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
