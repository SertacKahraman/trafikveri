"""
Sunum sitesindeki etkileşimli trafik haritası için veri üretir (offline, CDN yok).

Kullanım (repo kökünden):
    python web/scripts/build_map_data.py data/raw

Girdi : data/raw/YYYY-MM_ibb_trafik.csv (Haz-Kas 2024), data/reference/geohash_lookup.csv,
        data/reference/istanbul_districts.geojson
Çıktı : web/public/data/trafik_harita_meta.json  (hücreler, günler, olaylar, sadeleştirilmiş ilçe sınırları)
        web/public/data/trafik_harita_degerler.bin (Uint16, little-endian)

Kurallar (cleaned_traffic ile uyumlu):
  - İstanbul il sınırı dışındaki 42 hücre çıkarılır (SIDE == 'Il Disi').
  - Hız 130 km/s ile kırpılır (CLEAN_AVG_SPEED ile aynı tavan).
  - Eksik değer doldurulmaz: o hücre/dönem için ölçüm yoksa 65535 yazılır ve haritada boş görünür.

.bin yerleşimi: blok = hücre sayısı (N) kadar Uint16. Her blok önce araç (ortalama araç/saat, tam sayı),
sonra hız (km/s x 10) olarak iki kez gelir. Blok sırası:
  1) günler    : 183 blok   (gün içindeki tüm ölçümlerin ortalaması)
  2) ay x saat : 7 x 24 blok (ay 0..5 = Haz..Kas, 6 = tüm aylar)
  3) ay        : 7 blok      (ay 0..5, 6 = tüm aylar; tüm saatler)
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from shapely.geometry import mapping, shape

ROOT = Path(__file__).resolve().parents[2]
RAW = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "data" / "raw"
OUT = ROOT / "web" / "public" / "data"
OUT.mkdir(parents=True, exist_ok=True)
MISSING = 65535

EVENTS = {
    "2024-06-15": "Kurban Bayramı arifesi", "2024-06-16": "Kurban Bayramı 1. gün",
    "2024-06-17": "Kurban Bayramı 2. gün", "2024-06-18": "Kurban Bayramı 3. gün",
    "2024-06-19": "Kurban Bayramı 4. gün", "2024-06-20": "Bayram tatili (idari izin)",
    "2024-06-21": "Bayram tatili (idari izin)", "2024-06-22": "Bayram tatili",
    "2024-06-23": "Bayram tatili", "2024-07-15": "15 Temmuz Demokrasi ve Milli Birlik Günü",
    "2024-08-30": "30 Ağustos Zafer Bayramı", "2024-09-09": "Okulların açılışı",
    "2024-10-28": "29 Ekim arifesi (yarım gün)", "2024-10-29": "29 Ekim Cumhuriyet Bayramı",
    "2024-11-11": "Okul ara tatili", "2024-11-12": "Okul ara tatili", "2024-11-13": "Okul ara tatili",
    "2024-11-14": "Okul ara tatili", "2024-11-15": "Okul ara tatili",
}
B32 = "0123456789bcdefghjkmnpqrstuvwxyz"


def gh_bbox(g):
    lat, lon, even = [-90.0, 90.0], [-180.0, 180.0], True
    for ch in g:
        v = B32.index(ch)
        for b in range(4, -1, -1):
            rng = lon if even else lat
            mid = (rng[0] + rng[1]) / 2
            if (v >> b) & 1: rng[0] = mid
            else: rng[1] = mid
            even = not even
    return lat[0], lat[1], lon[0], lon[1]


# 1. Hücreler (İstanbul içi)
lk = pd.read_csv(ROOT / "data" / "reference" / "geohash_lookup.csv", encoding="utf-8-sig")
lk = lk[lk["SIDE"] != "Il Disi"].sort_values("GEOHASH").reset_index(drop=True)
GH = lk["GEOHASH"].tolist()
idx = {g: i for i, g in enumerate(GH)}
N = len(GH)

# 2. Ham veri
print("Ham CSV okunuyor...")
parts = []
for f in sorted(RAW.glob("*_ibb_trafik.csv")):
    df = pd.read_csv(f, usecols=["DATE_TIME", "GEOHASH", "AVERAGE_SPEED", "NUMBER_OF_VEHICLES"],
                     dtype={"GEOHASH": "string", "AVERAGE_SPEED": "int16", "NUMBER_OF_VEHICLES": "int32"})
    df["DATE_TIME"] = pd.to_datetime(df["DATE_TIME"], format="%Y-%m-%d %H:%M:%S")
    parts.append(df)
    print(f"  {f.name}: {len(df):,} satır")
T = pd.concat(parts, ignore_index=True)
T["c"] = T["GEOHASH"].map(idx)
T = T.dropna(subset=["c"])
T["c"] = T["c"].astype(np.int32)
T["spd"] = T["AVERAGE_SPEED"].clip(upper=130).astype(np.float32)
T["veh"] = T["NUMBER_OF_VEHICLES"].astype(np.float32)
T["day"] = (T["DATE_TIME"].dt.normalize() - pd.Timestamp("2024-06-01")).dt.days.astype(np.int16)
T["m"] = (T["DATE_TIME"].dt.month - 6).astype(np.int8)
T["h"] = T["DATE_TIME"].dt.hour.astype(np.int8)
print(f"İstanbul içi: {len(T):,} satır, {N} hücre")

DAYS = pd.date_range("2024-06-01", "2024-11-30", freq="D")


def blocks(keys, n_blocks, key_of):
    """keys: grup kolonları (son kolon hücre). Döner: (n_blocks, 2, N) uint16."""
    arr = np.full((n_blocks, 2, N), MISSING, dtype=np.uint16)
    g = T.groupby(keys, observed=True)[["veh", "spd"]].mean().reset_index()
    b = key_of(g)
    arr[b, 0, g["c"].to_numpy()] = np.clip(np.rint(g["veh"].to_numpy()), 0, 65534).astype(np.uint16)
    arr[b, 1, g["c"].to_numpy()] = np.rint(g["spd"].to_numpy() * 10).astype(np.uint16)
    return arr


day_blocks = blocks(["day", "c"], len(DAYS), lambda g: g["day"].to_numpy())
mh = blocks(["m", "h", "c"], 6 * 24, lambda g: g["m"].to_numpy() * 24 + g["h"].to_numpy())
mh_all = blocks(["h", "c"], 24, lambda g: g["h"].to_numpy())
m_blocks = blocks(["m", "c"], 6, lambda g: g["m"].to_numpy())
all_block = blocks(["c"], 1, lambda g: np.zeros(len(g), dtype=int))

monthhour = np.concatenate([mh.reshape(6, 24, 2, N), mh_all.reshape(1, 24, 2, N)]).reshape(7 * 24, 2, N)
months = np.concatenate([m_blocks, all_block])
values = np.concatenate([day_blocks, monthhour, months])
(OUT / "trafik_harita_degerler.bin").write_bytes(values.astype("<u2").tobytes())

# 3. Ölçek sınırları (tüm görünümlerde sabit, karşılaştırılabilir olsun diye)
def qbins(a, k=7):
    a = a[a != MISSING].astype(float)
    return [float(x) for x in np.unique(np.round(np.quantile(a, np.linspace(0, 1, k + 1)[1:-1]), 0))]


veh_bins = qbins(monthhour[:, 0, :].ravel())
spd_bins = [b / 10 for b in qbins(monthhour[:, 1, :].ravel())]

# 4. İlçe sınırları (sadeleştirilmiş, ~50 m tolerans)
gj = json.load(open(ROOT / "data" / "reference" / "istanbul_districts.geojson", encoding="utf-8"))
districts = []
for f in gj["features"]:
    geom = shape(f["geometry"]).simplify(0.0004, preserve_topology=True)
    polys = mapping(geom)["coordinates"]
    if geom.geom_type == "Polygon":
        polys = [polys]
    rings = [[[round(x, 4), round(y, 4)] for x, y in poly[0]] for poly in polys]
    districts.append({"name": f["properties"]["name"], "rings": rings})

cells = []
for g, d in zip(GH, lk["DISTRICT"]):
    la0, la1, lo0, lo1 = gh_bbox(g)
    cells.append([g, round(la0, 6), round(lo0, 6), d])
la0, la1, lo0, lo1 = gh_bbox(GH[0])
meta = {
    "n": N,
    "cell_size": {"dlat": la1 - la0, "dlon": lo1 - lo0},
    "cells": cells,
    "days": [d.strftime("%Y-%m-%d") for d in DAYS],
    "months": ["Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım"],
    "events": EVENTS,
    "layout": {"day": 0, "month_hour": len(DAYS), "month": len(DAYS) + 7 * 24, "missing": MISSING,
               "speed_scale": 10},
    "bins": {"veh": veh_bins, "spd": spd_bins},
    "districts": districts,
    "source": "İBB Açık Veri, Saatlik Trafik Yoğunluk Veri Seti (Haz-Kas 2024); il dışı hücreler hariç, hız 130 km/s ile kırpılmış.",
}
(OUT / "trafik_harita_meta.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
for p in OUT.glob("trafik_harita_*"):
    print(f"  -> {p.relative_to(ROOT)} ({p.stat().st_size / 1e6:.2f} MB)")
print("Ölçek (araç):", veh_bins, "| hız:", spd_bins)
print("Boş gün:", [meta["days"][i] for i in range(len(DAYS)) if (day_blocks[i, 0] == MISSING).all()])
