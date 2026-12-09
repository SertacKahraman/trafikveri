"""
"Modeli çalıştır" haritası için İstanbul yolları (sitede internetsiz çizilir).

OpenStreetMap verisinden (Overpass API, TEK istek) otoyol / ana yol / tali yol çizgileri alınır,
sadeleştirilir ve web/public/data/yollar.json'a yazılır. Lisans: ODbL, "© OpenStreetMap katkıcıları"
atfı haritada gösterilir. Ham yanıt data/processed/ altında (git dışı) saklanır; varsa yeniden indirilmez.

Çıktı: {"kaynak": ..., "sinif": ["otoyol","ana","tali"], "yollar": [[sinif_no, [lon,lat, lon,lat, ...]], ...]}
"""
import json
import urllib.parse
import urllib.request
from pathlib import Path

from shapely.geometry import LineString

# Aynalar sırayla denenir (hangisi ayakta ise; önce <ayna>/api/status ile bakılabilir). Başarılı ilk yanıt kullanılır.
URLLER = ["https://maps.mail.ru/osm/tools/overpass/api/interpreter",
          "https://overpass.openstreetmap.fr/api/interpreter",
          "https://overpass-api.de/api/interpreter",
          "https://overpass.private.coffee/api/interpreter"]
HAM = Path("data/processed/osm_yollar_istanbul.json")
CIKTI = Path("web/public/data/yollar.json")
BBOX = (40.80, 27.95, 41.60, 29.95)  # güney, batı, kuzey, doğu
SINIF = {"motorway": 0, "motorway_link": 0, "trunk": 0, "trunk_link": 0, "primary": 1, "primary_link": 1, "secondary": 2}
TOLERANS = {0: 0.0002, 1: 0.0002, 2: 0.00025}  # derece (~20 m): görünüşü bozmadan nokta sayısını azaltır

if not HAM.exists():
    HAM.parent.mkdir(parents=True, exist_ok=True)
    s, w, n, e = BBOX
    sorgu = f'[out:json][timeout:180];way["highway"~"^(motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary)$"]({s},{w},{n},{e});out geom;'
    veri_istek = urllib.parse.urlencode({"data": sorgu}).encode()
    govde = None
    for url in URLLER:
        try:
            istek = urllib.request.Request(url, data=veri_istek, headers={"User-Agent": "trafikveri-ders-projesi/1.0"})
            with urllib.request.urlopen(istek, timeout=300) as r:
                aday = r.read()
        except Exception as hata:
            print("ayna olmadı:", url, hata)
            continue
        if aday.lstrip().startswith(b"{"):  # sunucu meşgulse HTML hata sayfası döner: kaydetme, sıradakini dene
            govde = aday
            print("indirildi:", url, f"{len(aday) / 1e6:.1f} MB")
            break
        print("JSON yerine hata sayfası:", url, aday[:120].decode(errors="replace").replace(chr(10), " "))
    if govde is None:
        raise SystemExit("Hiçbir Overpass aynası yanıt vermedi; biraz sonra tekrar dene.")
    HAM.write_bytes(govde)

veri = json.loads(HAM.read_text(encoding="utf-8"))
yollar, nokta_once, nokta_sonra = [], 0, 0
for el in veri["elements"]:
    if el.get("type") != "way" or "geometry" not in el:
        continue
    sinif = SINIF.get(el.get("tags", {}).get("highway"))
    if sinif is None:
        continue
    pts = [(g["lon"], g["lat"]) for g in el["geometry"]]
    nokta_once += len(pts)
    if len(pts) >= 2:
        sade = LineString(pts).simplify(TOLERANS[sinif], preserve_topology=False)
        pts = list(sade.coords)
    if len(pts) < 2:
        continue
    nokta_sonra += len(pts)
    yollar.append([sinif, [round(v, 4) for p in pts for v in p]])

CIKTI.write_text(json.dumps({"kaynak": "© OpenStreetMap katkıcıları (ODbL)", "sinif": ["otoyol", "ana", "tali"],
                             "yollar": yollar}, separators=(",", ":")), encoding="utf-8")
print(f"{len(yollar)} yol, nokta {nokta_once} -> {nokta_sonra}, {CIKTI.stat().st_size / 1e6:.2f} MB")
