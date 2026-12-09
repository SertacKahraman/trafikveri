"""
Sitedeki "Modeli çalıştır" sayfası için: modeli eğit ve tarayıcının çalıştırabileceği biçimde dışa aktar.

Kurulum: ileriye kayan düzenin Ekim denemesi. Haziran-Eylül ile eğit, Ekim'i hiç görmeden tahmin et.
(Sitede Ekim gösteriliyor: Kasım'ın 18'inden sonra İBB verisinde tüm hücrelerde ~%20 eşit düşüş var,
ölçüm değişikliği şüphesi; Kasım sonuçları Sonuçlar sayfasında ayrıca ve açıkça veriliyor.)
Girdiler: seçilen 8 girdi (bkz. deney_ozellik.py). Model: LightGBM (model seçimi kesinleşince değişebilir).

Çıktılar (web/public/data/model/):
  agaclar.json   ağaçlar düz diziler halinde (tarayıcıda gezilir), girdi sırası
  hucreler.json  hücre listesi [geohash, ilçe], saat takvimi (yerel saat, gün, tatil, okul, hafta sonu)
  y.bin          Uint16, hücre x saat araç sayısı (65535 = ölçüm yok); test ayı + öncesindeki 7 gün
  profil.bin     Float32, hücre x (hafta sonu 0/1) x saat: olağan ortalama (yalnız eğitim aylarından)
  kontrol.json   Python tahminleri (birkaç hücre), tarayıcıdaki hesabın doğrulaması için
"""
import json
import time
from pathlib import Path

import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor, early_stopping
from sklearn.metrics import mean_absolute_error

GIRDILER = ["hour", "day_of_week", "is_holiday", "is_school_open", "lag_1h", "lag_24h", "lag_168h", "profile_veh"]
EGITIM_AYLARI = ["2024-06", "2024-07", "2024-08", "2024-09"]
TEST_AYI = "2024-10"
PARAM = dict(n_estimators=800, learning_rate=0.1, num_leaves=127, min_child_samples=200, subsample=0.8,
             subsample_freq=1, colsample_bytree=0.8, random_state=42, verbose=-1)
CIKTI = Path("web/public/data/model")
CIKTI.mkdir(parents=True, exist_ok=True)

t0 = time.perf_counter()
izg = pd.read_parquet("data/processed/model_panel.parquet",
                      columns=["GEOHASH", "DATE_TIME", "y", "is_missing", "year_month",
                               "hour", "day_of_week", "is_weekend", "is_holiday", "is_school_open"])
izg["GEOHASH"] = izg["GEOHASH"].astype(str)
izg["ay"] = izg["year_month"].astype(str)
izg = izg.sort_values(["GEOHASH", "DATE_TIME"]).reset_index(drop=True)
for c in ("hour", "is_weekend"):
    izg[c] = izg[c].astype("int8")
for c in ("day_of_week", "is_holiday", "is_school_open"):
    izg[c] = izg[c].astype("float32")

# ------------------------------------------------------------ özellikler (yalnız eğitim aylarından profil)
em = izg["ay"].isin(EGITIM_AYLARI)
e = izg[em & ~izg["is_missing"]]
prof = e[e["is_holiday"] == 0].groupby(["GEOHASH", "is_weekend", "hour"])["y"].mean().rename("profile_veh")
geo = e.groupby("GEOHASH")["y"].mean().rename("geo_mean")
d = izg.join(prof, on=["GEOHASH", "is_weekend", "hour"]).join(geo, on="GEOHASH")
d["profile_veh"] = d["profile_veh"].fillna(d["geo_mean"]).astype("float32")
yf = d["y"].fillna(d["profile_veh"])                      # ölçülmemiş saat: olağan ortalamayla doldur
g = yf.groupby(d["GEOHASH"])
for k in (1, 24, 168):
    d[f"lag_{k}h"] = g.shift(k).astype("float32")

# ------------------------------------------------------------ eğit
goz = ~d["is_missing"]
egitim = d[em & goz]
son7 = egitim["DATE_TIME"] >= egitim["DATE_TIME"].max().normalize() - pd.Timedelta(days=6)
m = LGBMRegressor(**PARAM)
m.fit(egitim.loc[~son7, GIRDILER], np.log1p(egitim.loc[~son7, "y"]),
      eval_X=egitim.loc[son7, GIRDILER], eval_y=np.log1p(egitim.loc[son7, "y"]),
      callbacks=[early_stopping(30, verbose=False)])
test = d[(d["ay"] == TEST_AYI) & goz]
p = np.expm1(m.predict(test[GIRDILER])).clip(0)
mae, prof_mae = mean_absolute_error(test["y"], p), mean_absolute_error(test["y"], test["profile_veh"])
print(f"{TEST_AYI}: model {mae:.3f}, olağan ortalama {prof_mae:.3f}, ağaç {m.booster_.num_trees()}, "
      f"{time.perf_counter() - t0:.0f} sn", flush=True)

# ------------------------------------------------------------ ağaçları düz dizilere çevir
dump = m.booster_.dump_model()
assert dump["objective"].startswith("regression"), dump["objective"]
agaclar = []
for t in dump["tree_info"]:
    f, th, sol, sag, varsayilan_sol, yaprak = [], [], [], [], [], []

    def gez(n):
        if "leaf_value" in n or "split_feature" not in n:
            yaprak.append(n.get("leaf_value", 0.0))
            return -len(yaprak)                            # yaprak: negatif kod (-1 = ilk yaprak)
        i = len(f)
        f.append(n["split_feature"]); th.append(n["threshold"]); sol.append(0); sag.append(0)
        assert n["decision_type"] == "<=", n["decision_type"]
        varsayilan_sol.append(1 if n["default_left"] else 0)
        sol[i] = gez(n["left_child"]); sag[i] = gez(n["right_child"])
        return i

    gez(t["tree_structure"])
    agaclar.append({"f": f, "t": th, "l": sol, "r": sag, "d": varsayilan_sol, "v": yaprak})
json.dump({"girdiler": GIRDILER, "agaclar": agaclar, "egitim": EGITIM_AYLARI, "test": TEST_AYI,
           "test_mae": round(mae, 3), "test_profil_mae": round(prof_mae, 3)},
          open(CIKTI / "agaclar.json", "w", encoding="utf-8"), separators=(",", ":"))

# ------------------------------------------------------------ veri: test ayı + öncesindeki 168 saat
bas = d.loc[d["ay"] == TEST_AYI, "DATE_TIME"].min() - pd.Timedelta(hours=168)
pen = d[d["DATE_TIME"] >= bas]
HUCRE = sorted(pen["GEOHASH"].unique())
saatler = np.sort(pen["DATE_TIME"].unique())
Y = pen.pivot(index="GEOHASH", columns="DATE_TIME", values="y").reindex(index=HUCRE, columns=saatler)
assert Y.shape == (len(HUCRE), len(saatler))
y_arr = np.where(Y.isna(), 65535, Y.fillna(0)).astype("<u2")
assert Y.max().max() < 65535
y_arr.tofile(CIKTI / "y.bin")

pr = d[d["ay"].isin(EGITIM_AYLARI)].groupby(["GEOHASH", "is_weekend", "hour"])["profile_veh"].first()
P = np.full((len(HUCRE), 2, 24), np.nan, dtype="<f4")
idx = {h: i for i, h in enumerate(HUCRE)}
for (h, w, s), v in pr.items():
    if h in idx:
        P[idx[h], w, s] = v
geo_d = geo.reindex(HUCRE).to_numpy("float32")
P = np.where(np.isnan(P), geo_d[:, None, None], P).astype("<f4")
P.tofile(CIKTI / "profil.bin")

takvim = pen[pen["GEOHASH"] == HUCRE[0]].sort_values("DATE_TIME")
yerel = takvim["DATE_TIME"] + pd.Timedelta(hours=3)      # DATE_TIME UTC, İstanbul UTC+3
meta = json.load(open("web/public/data/trafik_harita_meta.json", encoding="utf-8"))
ilce = {c[0]: c[3] for c in meta["cells"]}
json.dump({
    "hucreler": [[h, ilce.get(h, "?")] for h in HUCRE],
    "saat_sayisi": len(saatler), "gecmis": 168,
    "yerel": yerel.dt.strftime("%Y-%m-%d %H").tolist(),
    "hour": takvim["hour"].astype(int).tolist(), "day_of_week": takvim["day_of_week"].astype(int).tolist(),
    "is_holiday": takvim["is_holiday"].astype(int).tolist(), "is_school_open": takvim["is_school_open"].astype(int).tolist(),
    "is_weekend": takvim["is_weekend"].astype(int).tolist(),
}, open(CIKTI / "hucreler.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

# ------------------------------------------------------------ doğrulama: birkaç hücrede Python tahmini
kontrol = {}
for h in ("sxk9n2", "sx7fvb", HUCRE[100]):
    t = test[test["GEOHASH"] == h].sort_values("DATE_TIME").head(72)
    kontrol[h] = {"yerel": (t["DATE_TIME"] + pd.Timedelta(hours=3)).dt.strftime("%Y-%m-%d %H").tolist(),
                  "tahmin": np.expm1(m.predict(t[GIRDILER])).round(4).tolist(),
                  "girdi": t[GIRDILER].astype(float).round(4).values.tolist()}
json.dump(kontrol, open("report/04_site_modeli_kontrol.json", "w", encoding="utf-8"))
boyut = {f.name: f"{f.stat().st_size / 1e6:.2f} MB" for f in CIKTI.iterdir()}
print("yazıldı", boyut, f"{time.perf_counter() - t0:.0f} sn")
