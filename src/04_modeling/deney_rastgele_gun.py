"""
Deney: Günleri rastgele bölsek (%70 eğitim, %30 test) hata ne olurdu?

Karşılaştırma: model.py'deki zaman sıralı bölme (ayın 1-21'i eğitim, 22+ test).
Aynı model (LightGBM), aynı özellikler, aynı ayarlar. Tek fark: günlerin eğitim/test'e dağıtılma şekli.
Adillik için "profil" özelliği (hücrenin olağan ortalaması) rastgele bölmenin KENDİ eğitim günlerinden yeniden hesaplanır.

Çıktı: report/04_deney_rastgele_gun.json
"""
import json
import time

import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor, early_stopping
from sklearn.metrics import mean_absolute_error

OZELLIKLER = ["hour", "day_of_week", "is_weekend", "is_holiday", "is_school_open",
              "lag_1h", "lag_2h", "lag_3h", "lag_24h", "lag_168h", "roll_mean_3h", "roll_mean_24h", "profile_veh"]
HEDEF = "y"

df = pd.read_parquet("data/processed/model_panel.parquet",
                     columns=OZELLIKLER + [HEDEF, "GEOHASH", "DATE_TIME", "split", "is_gap", "day_of_month", "is_missing"])
df = df[~df["is_missing"]].reset_index(drop=True)
df[OZELLIKLER] = df[OZELLIKLER].astype("float32")
df["gun"] = df["DATE_TIME"].dt.normalize()


def egit_ve_olc(egitim, test, ad):
    t0 = time.perf_counter()
    gunler = np.sort(egitim["gun"].unique())
    dogr_gun = set(np.random.default_rng(1).choice(gunler, size=max(3, len(gunler) // 10), replace=False))
    dogrula = egitim[egitim["gun"].isin(dogr_gun)]
    ogret = egitim[~egitim["gun"].isin(dogr_gun)]
    m = LGBMRegressor(n_estimators=800, learning_rate=0.1, num_leaves=127, min_child_samples=200,
                      subsample=0.8, subsample_freq=1, colsample_bytree=0.8, random_state=42, verbose=-1)
    m.fit(ogret[OZELLIKLER], np.log1p(ogret[HEDEF]), eval_X=dogrula[OZELLIKLER], eval_y=np.log1p(dogrula[HEDEF]),
          callbacks=[early_stopping(30, verbose=False)])
    p = np.expm1(m.predict(test[OZELLIKLER])).clip(0)
    out = {"ad": ad, "egitim_satir": len(egitim), "test_satir": len(test),
           "lightgbm_mae": round(float(mean_absolute_error(test[HEDEF], p)), 3),
           "profil_mae": round(float(mean_absolute_error(test[HEDEF], test["profile_veh"])), 3),
           "sure_sn": round(time.perf_counter() - t0, 1)}
    print(out, flush=True)
    return out


sonuc = {}

# 1) Zaman sıralı bölme (bizim yöntem): profil panelden gelir (eğitim günlerinden hesaplı)
tr = df[(df["split"] == "train") & ~df["is_gap"]]
te = df[df["split"] == "test"]
sonuc["zaman_sirali"] = egit_ve_olc(tr, te, "Zaman sıralı (ayın 1-21 / 22+)")

# 2) Rastgele gün bölmesi: farklı tohumlarla 3 tekrar, profil kendi eğitim günlerinden
for tohum in (1, 2, 3):
    gunler = np.sort(df["gun"].unique())
    test_gun = set(np.random.default_rng(tohum).choice(gunler, size=int(len(gunler) * 0.3), replace=False))
    d = df.copy()
    is_test = d["gun"].isin(test_gun)
    egit = d[~is_test & (d["is_holiday"] == 0)]
    prof = egit.groupby(["GEOHASH", "is_weekend", "hour"], observed=True)[HEDEF].mean().rename("profile_new").reset_index()
    geo = d[~is_test].groupby("GEOHASH", observed=True)[HEDEF].mean().rename("geo_mean").reset_index()
    d = d.merge(prof, on=["GEOHASH", "is_weekend", "hour"], how="left").merge(geo, on="GEOHASH", how="left")
    d["profile_veh"] = d["profile_new"].fillna(d["geo_mean"]).astype("float32")
    is_test = d["gun"].isin(test_gun)
    sonuc[f"rastgele_gun_tohum{tohum}"] = egit_ve_olc(d[~is_test], d[is_test], f"Rastgele gün %70/%30 (tohum {tohum})")

json.dump(sonuc, open("report/04_deney_rastgele_gun.json", "w", encoding="utf-8"), indent=2, ensure_ascii=False)
print("bitti", flush=True)
