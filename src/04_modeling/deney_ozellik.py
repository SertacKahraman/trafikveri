"""
Deney: Hangi özellik gerçekten işe yarıyor? (13 girdinin gerekçesi)

İleriye kayan değerlendirme (5 deneme), deney_ileriye_kayan.py ile aynı özellik üretimi.
1) Önem (gain): tam modelde her sütun, ağaçlardaki bölmelerde hatayı toplam ne kadar düşürdü (%).
   Ayrıca split sayısı: o sütun kaç kez soru olarak seçildi.
2) Birini çıkar (drop-one): her sütun tek tek çıkarılıp model yeniden eğitilir; MAE ne kadar kötüleşiyor?

Rastgelelik kapalı (subsample=1, colsample_bytree=1): böylece MAE farkı yalnız çıkarılan bilgiden gelir,
sütun çekilişinin şansından değil (bkz. deney_komsu.py: çekiliş tek başına ~0,14 araç oynatabiliyor).

Çıktı: report/04_deney_ozellik.json
"""
import json
import time

import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor, early_stopping
from sklearn.metrics import mean_absolute_error

OZ = ["hour", "day_of_week", "is_weekend", "is_holiday", "is_school_open",
      "lag_1h", "lag_2h", "lag_3h", "lag_24h", "lag_168h", "roll_mean_3h", "roll_mean_24h", "profile_veh"]
LAGS = (1, 2, 3, 24, 168)
AYLAR = ["2024-06", "2024-07", "2024-08", "2024-09", "2024-10", "2024-11"]
PARAM = dict(n_estimators=800, learning_rate=0.1, num_leaves=127, min_child_samples=200,
             subsample=1.0, colsample_bytree=1.0, random_state=42, verbose=-1)

t0 = time.perf_counter()
izg = pd.read_parquet("data/processed/model_panel.parquet",
                      columns=["GEOHASH", "DATE_TIME", "y", "is_missing", "year_month",
                               "hour", "day_of_week", "is_weekend", "is_holiday", "is_school_open"])
izg["GEOHASH"] = izg["GEOHASH"].astype(str)
izg["ay"] = izg["year_month"].astype(str)          # bölüm sütunu (yerel ay)
izg = izg.sort_values(["GEOHASH", "DATE_TIME"]).reset_index(drop=True)
for c in ("hour", "is_weekend"):
    izg[c] = izg[c].astype("int8")
for c in ("day_of_week", "is_holiday", "is_school_open"):
    izg[c] = izg[c].astype("float32")


def ozellik_uret(egitim_maskesi):
    e = izg[egitim_maskesi & ~izg["is_missing"]]
    prof = e[e["is_holiday"] == 0].groupby(["GEOHASH", "is_weekend", "hour"])["y"].mean().rename("profile_veh")
    geo = e.groupby("GEOHASH")["y"].mean().rename("geo_mean")
    d = izg.join(prof, on=["GEOHASH", "is_weekend", "hour"]).join(geo, on="GEOHASH")
    d["profile_veh"] = d["profile_veh"].fillna(d["geo_mean"]).astype("float32")
    yf = d["y"].fillna(d["profile_veh"])
    g = yf.groupby(d["GEOHASH"])
    for k in LAGS:
        d[f"lag_{k}h"] = g.shift(k).astype("float32")
    kg = g.shift(1).groupby(d["GEOHASH"])
    d["roll_mean_3h"] = kg.rolling(3, min_periods=1).mean().reset_index(level=0, drop=True).astype("float32")
    d["roll_mean_24h"] = kg.rolling(24, min_periods=1).mean().reset_index(level=0, drop=True).astype("float32")
    return d


def egit_olc(ogret, dogrula, test, oz):
    m = LGBMRegressor(**PARAM)
    m.fit(ogret[oz], np.log1p(ogret["y"]), eval_X=dogrula[oz], eval_y=np.log1p(dogrula["y"]),
          callbacks=[early_stopping(30, verbose=False)])
    return m, float(mean_absolute_error(test["y"], np.expm1(m.predict(test[oz])).clip(0)))


sonuc = {"denemeler": {}}
for i in range(1, len(AYLAR)):
    ti = time.perf_counter()
    test_ay = AYLAR[i]
    em = izg["ay"].isin(AYLAR[:i])
    d = ozellik_uret(em)
    goz = ~d["is_missing"]
    egitim = d[em & goz]
    son7 = egitim["DATE_TIME"] >= egitim["DATE_TIME"].max().normalize() - pd.Timedelta(days=6)
    ogret, dogrula = egitim[~son7], egitim[son7]
    test = d[(d["ay"] == test_ay) & goz]

    m, tam = egit_olc(ogret, dogrula, test, OZ)
    gain = pd.Series(m.booster_.feature_importance("gain"), index=OZ)
    split = pd.Series(m.booster_.feature_importance("split"), index=OZ)
    r = {"tam_mae": round(tam, 3),
         "gain_pct": (gain / gain.sum() * 100).round(2).to_dict(),
         "split_pct": (split / split.sum() * 100).round(2).to_dict(),
         "cikarinca_fark": {}}
    for c in OZ:
        _, mae = egit_olc(ogret, dogrula, test, [x for x in OZ if x != c])
        r["cikarinca_fark"][c] = round(mae - tam, 3)
    sonuc["denemeler"][test_ay] = r
    print(test_ay, f"tam {tam:.3f}", r["cikarinca_fark"], f"{time.perf_counter() - ti:.0f} sn", flush=True)

dn = list(sonuc["denemeler"].values())
sonuc["ortalama"] = {
    "tam_mae": round(float(np.mean([x["tam_mae"] for x in dn])), 3),
    "gain_pct": {c: round(float(np.mean([x["gain_pct"][c] for x in dn])), 2) for c in OZ},
    "split_pct": {c: round(float(np.mean([x["split_pct"][c] for x in dn])), 2) for c in OZ},
    "cikarinca_fark": {c: round(float(np.mean([x["cikarinca_fark"][c] for x in dn])), 3) for c in OZ},
}
json.dump(sonuc, open("report/04_deney_ozellik.json", "w", encoding="utf-8"), indent=2, ensure_ascii=False)
print("ortalama", sonuc["ortalama"], f"toplam {time.perf_counter() - t0:.0f} sn", flush=True)
