"""
Model karşılaştırması, ileriye kayan değerlendirmeyle ve 8 girdiyle (Soru 1 ve Soru 2 sayfaları).

  Deneme 1: Haziran ile eğit -> Temmuz'u test et ... Deneme 5: Haziran-Ekim ile eğit -> Kasım'ı test et

Her denemede profil, eksik doldurma ve lag'ler yalnız eğitim aylarından yeniden üretilir (deney_ileriye_kayan.py ile aynı).
Modeller: basit tahminler, doğrusal regresyon, tek karar ağacı, rastgele orman (%20 örnek), XGBoost, LightGBM.
XGBoost ve LightGBM aynı koşulda: en fazla 800 ağaç, eğitimin son 7 günüyle erken durdurma.
Hata hacim kırılımıyla da verilir (Kurallar: yalnız ortalama yetmez).

Ayrıca Spark kıyası için Kasım denemesinin eğitim (%15 örnek) ve test verisi data/processed/fold_kasim/ altına yazılır;
03_spark_gbt.py aynı veriyle Spark'ı ölçer, burada da LightGBM/XGBoost aynı %15 örnekle ölçülür.

Çıktı: report/04_deney_model_kiyasi.json
"""
import json
import time

import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor, early_stopping
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.ensemble import RandomForestRegressor
from sklearn.tree import DecisionTreeRegressor
from xgboost import XGBRegressor

OZ = ["hour", "day_of_week", "is_holiday", "is_school_open", "lag_1h", "lag_24h", "lag_168h", "profile_veh"]
LAGS = (1, 24, 168)
AYLAR = ["2024-06", "2024-07", "2024-08", "2024-09", "2024-10", "2024-11"]
SPARK_ORNEK = 0.15
HACIM = [(0, 10), (10, 50), (50, 200), (200, 500), (500, 10**9)]

t0 = time.perf_counter()
izg = pd.read_parquet("data/processed/model_panel.parquet",
                      columns=["GEOHASH", "DATE_TIME", "y", "is_missing", "day_of_month",
                               "hour", "day_of_week", "is_weekend", "is_holiday", "is_school_open"])
izg["GEOHASH"] = izg["GEOHASH"].astype(str)
izg["ay"] = izg["DATE_TIME"].dt.strftime("%Y-%m")
izg = izg.sort_values(["GEOHASH", "DATE_TIME"]).reset_index(drop=True)
for c in ("hour", "is_weekend"):
    izg[c] = izg[c].astype("int8")
for c in ("day_of_week", "is_holiday", "is_school_open"):
    izg[c] = izg[c].astype("float32")
print(f"ızgara: {len(izg):,} satır, {time.perf_counter() - t0:.0f} sn", flush=True)


def ozellik_uret(egitim_maskesi):
    """deney_ileriye_kayan.py ile aynı: profil yalnız eğitimden; eksik saat profille doldurulur, sonra lag."""
    e = izg[egitim_maskesi & ~izg["is_missing"]]
    prof = e[e["is_holiday"] == 0].groupby(["GEOHASH", "is_weekend", "hour"])["y"].mean().rename("profile_veh")
    geo = e.groupby("GEOHASH")["y"].mean().rename("geo_mean")
    d = izg.join(prof, on=["GEOHASH", "is_weekend", "hour"]).join(geo, on="GEOHASH")
    d["profile_veh"] = d["profile_veh"].fillna(d["geo_mean"]).astype("float32")
    yf = d["y"].fillna(d["profile_veh"])
    g = yf.groupby(d["GEOHASH"])
    for k in LAGS:
        d[f"lag_{k}h"] = g.shift(k).astype("float32")
    return d


def olc(y, p):
    """MAE + hacim kırılımı: hücre-saat gerçek hacmine göre MAE, en kötü %10, 50+ araç yanılma oranı."""
    h = np.abs(p - y)
    r = {"mae": round(float(h.mean()), 3), "r2": round(float(r2_score(y, p)), 4),
         "wape_pct": round(float(h.sum() / y.sum() * 100), 2),
         "en_kotu_yuzde10_ort": round(float(np.sort(h)[-max(1, len(h) // 10):].mean()), 2),
         "hata_50_ustu_pct": round(float((h > 50).mean() * 100), 2), "hacim": {}}
    for a, b in HACIM:
        k = (y >= a) & (y < b)
        if k.any():
            r["hacim"][f"{a}-{b if b < 10**9 else ''}"] = {"satir_pct": round(float(k.mean() * 100), 1),
                                                         "mae": round(float(h[k].mean()), 2)}
    return r


def boosting(ad, ogret, dogrula):
    if ad == "XGBoost":
        m = XGBRegressor(n_estimators=800, learning_rate=0.1, max_depth=8, subsample=0.8, colsample_bytree=0.8,
                         tree_method="hist", n_jobs=-1, random_state=42, early_stopping_rounds=30)
        m.fit(ogret[OZ], np.log1p(ogret["y"]), eval_set=[(dogrula[OZ], np.log1p(dogrula["y"]))], verbose=False)
        agac = int(m.best_iteration) + 1
    else:
        m = LGBMRegressor(n_estimators=800, learning_rate=0.1, num_leaves=127, min_child_samples=200, subsample=0.8,
                          subsample_freq=1, colsample_bytree=0.8, random_state=42, verbose=-1)
        m.fit(ogret[OZ], np.log1p(ogret["y"]), eval_set=[(dogrula[OZ], np.log1p(dogrula["y"]))],
              callbacks=[early_stopping(30, verbose=False)])
        agac = int(m.best_iteration_)
    return m, agac


sonuc = {"girdiler": OZ, "denemeler": {}, "ortalama": {}, "spark_kiyasi_kasim": {}}

for i in range(1, len(AYLAR)):
    ti = time.perf_counter()
    test_ay, egitim_aylari = AYLAR[i], AYLAR[:i]
    egitim_maskesi = izg["ay"].isin(egitim_aylari)
    d = ozellik_uret(egitim_maskesi)
    gozlenen = ~d["is_missing"]
    egitim = d[egitim_maskesi & gozlenen]
    test = d[(d["ay"] == test_ay) & gozlenen]
    son7 = egitim["DATE_TIME"] >= egitim["DATE_TIME"].max().normalize() - pd.Timedelta(days=6)
    ogret, dogrula = egitim[~son7], egitim[son7]
    y = test["y"].to_numpy(dtype="float64")
    r = {"egitim_aylari": egitim_aylari, "test_satir": len(test), "modeller": {}}

    def kaydet(ad, p, sure=0.0, **ek):
        r["modeller"][ad] = {**olc(y, np.asarray(p, dtype="float64").clip(0)), "egitim_sn": round(sure, 1), **ek}

    kaydet("Basit: 1 saat önceki değer", test["lag_1h"].fillna(test["profile_veh"]))
    kaydet("Basit: hücrenin olağan ortalaması", test["profile_veh"])

    t = time.perf_counter()
    lin = LinearRegression().fit(egitim[OZ].fillna(0), egitim["y"])
    kaydet("Doğrusal regresyon", lin.predict(test[OZ].fillna(0)), time.perf_counter() - t)

    t = time.perf_counter()
    ag = DecisionTreeRegressor(max_depth=12, min_samples_leaf=200, random_state=42).fit(
        egitim[OZ].fillna(-1), np.log1p(egitim["y"]))
    kaydet("Tek karar ağacı", np.expm1(ag.predict(test[OZ].fillna(-1))), time.perf_counter() - t)

    t = time.perf_counter()
    ov = egitim.sample(frac=0.2, random_state=42)
    rf = RandomForestRegressor(n_estimators=50, max_depth=14, min_samples_leaf=100, n_jobs=-1, random_state=42).fit(
        ov[OZ].fillna(-1), np.log1p(ov["y"]))
    kaydet("Rastgele orman (%20 örnek)", np.expm1(rf.predict(test[OZ].fillna(-1))), time.perf_counter() - t)

    for ad in ("XGBoost", "LightGBM"):
        t = time.perf_counter()
        m, agac = boosting(ad, ogret, dogrula)
        sure = time.perf_counter() - t
        kaydet(ad, np.expm1(m.predict(test[OZ])), sure, agac=agac)

    # Kasım denemesi: Spark kıyası için aynı %15 eğitim örneği
    if test_ay == "2024-11":
        orn = ogret.sample(frac=SPARK_ORNEK, random_state=42)
        sk = {"ornek_orani": SPARK_ORNEK, "egitim_satir": len(orn), "test_satir": len(test)}
        for ad in ("XGBoost", "LightGBM"):
            t = time.perf_counter()
            m, agac = boosting(ad, orn, dogrula)
            sure = time.perf_counter() - t
            sk[ad + " (tek makine)"] = {"mae": olc(y, np.expm1(m.predict(test[OZ])).clip(0))["mae"],
                                        "egitim_sn": round(sure, 1), "agac": agac}
        sonuc["spark_kiyasi_kasim"] = sk
        kol = OZ + ["y"]
        orn[kol].to_parquet("data/processed/fold_kasim_egitim.parquet", index=False)
        test[kol].to_parquet("data/processed/fold_kasim_test.parquet", index=False)

    sonuc["denemeler"][test_ay] = r
    print(test_ay, {k: v["mae"] for k, v in r["modeller"].items()}, f"{time.perf_counter() - ti:.0f} sn", flush=True)

for ad in next(iter(sonuc["denemeler"].values()))["modeller"]:
    m = [r["modeller"][ad] for r in sonuc["denemeler"].values()]
    sonuc["ortalama"][ad] = {k: round(float(np.mean([x[k] for x in m])), 3)
                             for k in ("mae", "wape_pct", "en_kotu_yuzde10_ort", "hata_50_ustu_pct", "egitim_sn")}
print("ortalama", {k: v["mae"] for k, v in sonuc["ortalama"].items()}, flush=True)

json.dump(sonuc, open("report/04_deney_model_kiyasi.json", "w", encoding="utf-8"), indent=2, ensure_ascii=False)
print(f"bitti, toplam {time.perf_counter() - t0:.0f} sn", flush=True)
