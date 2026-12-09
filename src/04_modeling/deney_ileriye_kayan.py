"""
Deney: İleriye kayan değerlendirme (walk-forward / rolling origin, genişleyen pencere)

  Deneme 1: Haziran ile eğit                 -> Temmuz'u test et
  Deneme 2: Haziran-Temmuz ile eğit          -> Ağustos'u test et
  ...
  Deneme 5: Haziran-Ekim ile eğit            -> Kasım'ı test et

Her denemede model test ayından SONRAKİ hiçbir günü görmez.
Sızıntı olmasın diye her denemede "profil" (hücrenin olağan ortalaması) ve eksik saatlerin doldurulması
yalnız o denemenin eğitim aylarından yeniden hesaplanır; lag/kayan ortalama özellikleri de buna göre yeniden üretilir.
Erken durdurma: eğitim döneminin son 7 günü doğrulama.

Karşılaştırma: aynı özelliklerle bizim mevcut bölme (her ayın 1-21'i eğitim, 22+ test), ay ay.
Çıktı: report/04_deney_ileriye_kayan.json
"""
import json
import time

import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor, early_stopping
from sklearn.metrics import mean_absolute_error

# 8 girdi (2026-12-06 kararı): lag_2h, lag_3h, roll_mean_3h, roll_mean_24h, is_weekend atıldı (katkısı ≈0)
OZ = ["hour", "day_of_week", "is_holiday", "is_school_open", "lag_1h", "lag_24h", "lag_168h", "profile_veh"]
LAGS = (1, 2, 3, 24, 168)
AYLAR = ["2024-06", "2024-07", "2024-08", "2024-09", "2024-10", "2024-11"]
PARAM = dict(n_estimators=800, learning_rate=0.1, num_leaves=127, min_child_samples=200, subsample=0.8,
             subsample_freq=1, colsample_bytree=0.8, random_state=42, verbose=-1)

t0 = time.perf_counter()
# Tam saat ızgarası (eksik saatler dahil): lag'leri her denemede yeniden üretmek için
izg = pd.read_parquet("data/processed/model_panel.parquet",
                      columns=["GEOHASH", "DATE_TIME", "y", "is_missing", "split", "is_gap", "day_of_month",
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
    """Profil yalnız eğitim maskesindeki gözlenmiş, tatil dışı satırlardan; sonra doldurma + lag + kayan ortalama."""
    e = izg[egitim_maskesi & ~izg["is_missing"]]
    prof = e[e["is_holiday"] == 0].groupby(["GEOHASH", "is_weekend", "hour"])["y"].mean().rename("profile_veh")
    geo = e.groupby("GEOHASH")["y"].mean().rename("geo_mean")
    d = izg.join(prof, on=["GEOHASH", "is_weekend", "hour"]).join(geo, on="GEOHASH")
    d["profile_veh"] = d["profile_veh"].fillna(d["geo_mean"]).astype("float32")
    yf = d["y"].fillna(d["profile_veh"])
    g = yf.groupby(d["GEOHASH"])
    for k in LAGS:
        d[f"lag_{k}h"] = g.shift(k).astype("float32")
    kay = g.shift(1)
    kg = kay.groupby(d["GEOHASH"])
    d["roll_mean_3h"] = kg.rolling(3, min_periods=1).mean().reset_index(level=0, drop=True).astype("float32")
    d["roll_mean_24h"] = kg.rolling(24, min_periods=1).mean().reset_index(level=0, drop=True).astype("float32")
    return d


def egit(ogret, dogrula):
    m = LGBMRegressor(**PARAM)
    m.fit(ogret[OZ], np.log1p(ogret["y"]), eval_X=dogrula[OZ], eval_y=np.log1p(dogrula["y"]),
          callbacks=[early_stopping(30, verbose=False)])
    return m


def olc(t, p):
    y = t["y"].to_numpy()
    pr = t["profile_veh"].to_numpy()
    mae = mean_absolute_error(y, p)
    prof = mean_absolute_error(y, pr)
    return {"satir": len(t), "lightgbm_mae": round(float(mae), 3), "profil_mae": round(float(prof), 3),
            "iyilesme_pct": round((1 - mae / prof) * 100, 1),
            # Site için: gerçek ve tahmin ortalaması, yön (sapma = tahmin - gerçek; eksi = az söylüyor),
            # hata payı yüzdesi (WAPE = toplam |hata| / toplam gerçek) ve fazla/az söylenen saat oranı
            "gercek_ort": round(float(y.mean()), 2),
            "model_tahmin_ort": round(float(p.mean()), 2), "model_sapma": round(float((p - y).mean()), 3),
            "model_wape_pct": round(float(np.abs(p - y).sum() / y.sum() * 100), 2),
            "model_fazla_pct": round(float((p > y).mean() * 100), 1), "model_az_pct": round(float((p < y).mean() * 100), 1),
            "profil_tahmin_ort": round(float(pr.mean()), 2), "profil_sapma": round(float((pr - y).mean()), 3),
            "profil_wape_pct": round(float(np.abs(pr - y).sum() / y.sum() * 100), 2)}


sonuc = {"ileriye_kayan": {}, "bizim_bolme": {}}

# ------------------------------------------------------------ 2. İleriye kayan (5 deneme)
for i in range(1, len(AYLAR)):
    ti = time.perf_counter()
    test_ay, egitim_aylari = AYLAR[i], AYLAR[:i]
    egitim_maskesi = izg["ay"].isin(egitim_aylari)
    d = ozellik_uret(egitim_maskesi)
    gozlenen = ~d["is_missing"]
    egitim = d[egitim_maskesi & gozlenen]
    son7 = egitim["DATE_TIME"] >= egitim["DATE_TIME"].max().normalize() - pd.Timedelta(days=6)
    m = egit(egitim[~son7], egitim[son7])
    test = d[(d["ay"] == test_ay) & gozlenen]
    p = np.expm1(m.predict(test[OZ])).clip(0)
    r = {"egitim_aylari": egitim_aylari, "tum_ay": olc(test, p)}
    k = (test["day_of_month"] >= 22).to_numpy()
    r["ayin_22_sonrasi"] = olc(test[k], p[k])
    sonuc["ileriye_kayan"][test_ay] = r
    print(test_ay, r, f"{time.perf_counter() - ti:.0f} sn", flush=True)

# ------------------------------------------------------------ Bizim bölme (aynı özellik üretimi ile), ay ay
ti = time.perf_counter()
egitim_maskesi = (izg["split"] == "train").to_numpy()
d = ozellik_uret(pd.Series(egitim_maskesi, index=izg.index))
gozlenen = ~d["is_missing"]
egitim = d[(d["split"] == "train") & ~d["is_gap"] & gozlenen]
dg = egitim["day_of_month"].between(19, 21)
m = egit(egitim[~dg], egitim[dg])
test = d[(d["split"] == "test") & gozlenen]
p = np.expm1(m.predict(test[OZ])).clip(0)
sonuc["bizim_bolme"]["toplam"] = olc(test, p)
for ay in AYLAR[1:]:
    k = (test["ay"] == ay).to_numpy()
    sonuc["bizim_bolme"][ay] = olc(test[k], p[k])
print("bizim", sonuc["bizim_bolme"], f"{time.perf_counter() - ti:.0f} sn", flush=True)

json.dump(sonuc, open("report/04_deney_ileriye_kayan.json", "w", encoding="utf-8"), indent=2, ensure_ascii=False)
print(f"bitti, toplam {time.perf_counter() - t0:.0f} sn", flush=True)
