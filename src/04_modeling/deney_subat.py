"""
Deney: Hiç görülmemiş bir ayda (Şubat 2024) iki bölme yöntemi nasıl tahmin eder?

  A) Zaman sıralı: her ayın 1-21'i eğitim (bizim yöntem)
  B) Rastgele gün: günlerin %70'i eğitim (3 farklı tohum)

Eğitim verisi iki sistemde de Haziran-Kasım 2024. Test: Şubat 2024 (model hiç görmedi, farklı mevsim).
Aynı model (LightGBM), aynı özellikler. 'is_school_open' çıkarıldı: panelin okul bayrağı Haz-Kas için yazıldı, Şubat'ta yanlış olurdu.
Şubat özellikleri (dün/geçen hafta/kayan ortalama) Şubat'ın kendi saat ızgarasından hesaplanır; ilk 7 günde geçen hafta bilgisi boştur (ayrıca raporlanır).

Girdi : data/processed/model_panel.parquet, data/raw_subat/2024-02_ibb_trafik.csv
Çıktı : report/04_deney_subat.json
"""
import glob
import json
import time

import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor, early_stopping
from sklearn.metrics import mean_absolute_error

OZ = ["hour", "day_of_week", "is_weekend", "is_holiday",
      "lag_1h", "lag_2h", "lag_3h", "lag_24h", "lag_168h", "roll_mean_3h", "roll_mean_24h", "profile_veh"]
LAGS = (1, 2, 3, 24, 168)

# ------------------------------------------------------------ Haziran-Kasım paneli
df = pd.read_parquet("data/processed/model_panel.parquet",
                     columns=OZ + ["y", "GEOHASH", "DATE_TIME", "split", "is_gap", "is_missing"])
df = df[~df["is_missing"]].reset_index(drop=True)
df["GEOHASH"] = df["GEOHASH"].astype(str)
df["is_weekend"] = df["is_weekend"].astype("int8")
df["hour"] = df["hour"].astype("int8")
df["gun"] = df["DATE_TIME"].dt.normalize()
for c in OZ:
    if c not in ("is_weekend", "hour"):
        df[c] = df[c].astype("float32")
CELLS = sorted(df["GEOHASH"].unique())


def profil_hesapla(egit):
    """Hücre x hafta içi/sonu x saat ortalaması (tatil dışı) + hücre ortalaması (yedek)."""
    e = egit[egit["is_holiday"] == 0]
    p = e.groupby(["GEOHASH", "is_weekend", "hour"])["y"].mean().rename("profile_veh").reset_index()
    g = egit.groupby("GEOHASH")["y"].mean().rename("geo_mean").reset_index()
    return p, g


# ------------------------------------------------------------ Şubat paneli
dosya = glob.glob("data/raw_subat/*.csv")[0]
raw = pd.read_csv(dosya, usecols=["DATE_TIME", "GEOHASH", "NUMBER_OF_VEHICLES"], parse_dates=["DATE_TIME"])
raw = raw.drop_duplicates(["GEOHASH", "DATE_TIME"])
yeni_hucre = int((~raw["GEOHASH"].isin(CELLS)).sum())
raw = raw[raw["GEOHASH"].isin(CELLS)]
SAATLER = pd.date_range("2024-02-01", "2024-02-29 23:00", freq="h")
izgara = pd.MultiIndex.from_product([CELLS, SAATLER], names=["GEOHASH", "DATE_TIME"]).to_frame(index=False)
izgara = izgara.merge(raw.rename(columns={"NUMBER_OF_VEHICLES": "y"}), on=["GEOHASH", "DATE_TIME"], how="left")
izgara["is_missing"] = izgara["y"].isna()
izgara["hour"] = izgara["DATE_TIME"].dt.hour.astype("int8")
izgara["day_of_week"] = (izgara["DATE_TIME"].dt.dayofweek + 1).astype("float32")
izgara["is_weekend"] = (izgara["day_of_week"] >= 6).astype("int8")
izgara["is_holiday"] = np.float32(0)  # Şubat 2024'te resmi tatil yok
izgara["gun_no"] = izgara["DATE_TIME"].dt.day


def subat_ozellikleri(prof, geo):
    d = izgara.merge(prof, on=["GEOHASH", "is_weekend", "hour"], how="left").merge(geo, on="GEOHASH", how="left")
    d["profile_veh"] = d["profile_veh"].fillna(d["geo_mean"]).astype("float32")
    d["y_filled"] = d["y"].fillna(d["profile_veh"])
    d = d.sort_values(["GEOHASH", "DATE_TIME"]).reset_index(drop=True)
    g = d.groupby("GEOHASH")["y_filled"]
    for k in LAGS:
        d[f"lag_{k}h"] = g.shift(k).astype("float32")
    kay = g.shift(1)
    d["roll_mean_3h"] = kay.groupby(d["GEOHASH"]).rolling(3, min_periods=1).mean().reset_index(level=0, drop=True).astype("float32")
    d["roll_mean_24h"] = kay.groupby(d["GEOHASH"]).rolling(24, min_periods=1).mean().reset_index(level=0, drop=True).astype("float32")
    return d[~d["is_missing"]].reset_index(drop=True)


def egit_ve_test(egitim, testler):
    """Modeli eğit (doğrulama için eğitim günlerinin %10'u), her test kümesinde MAE ölç."""
    gunler = np.sort(egitim["gun"].unique())
    dg = set(np.random.default_rng(1).choice(gunler, size=max(3, len(gunler) // 10), replace=False))
    dogrula, ogret = egitim[egitim["gun"].isin(dg)], egitim[~egitim["gun"].isin(dg)]
    m = LGBMRegressor(n_estimators=800, learning_rate=0.1, num_leaves=127, min_child_samples=200,
                      subsample=0.8, subsample_freq=1, colsample_bytree=0.8, random_state=42, verbose=-1)
    m.fit(ogret[OZ], np.log1p(ogret["y"]), eval_X=dogrula[OZ], eval_y=np.log1p(dogrula["y"]),
          callbacks=[early_stopping(30, verbose=False)])
    out = {}
    for ad, t in testler.items():
        p = np.expm1(m.predict(t[OZ])).clip(0)
        out[ad] = {"satir": len(t), "lightgbm_mae": round(float(mean_absolute_error(t["y"], p)), 3),
                   "profil_mae": round(float(mean_absolute_error(t["y"], t["profile_veh"])), 3)}
        out[ad]["iyilesme_pct"] = round((1 - out[ad]["lightgbm_mae"] / out[ad]["profil_mae"]) * 100, 1)
    return out


sonuc = {"subat_bilgi": {"ham_satir": int(len(raw)), "yeni_hucre_satir_atilan": yeni_hucre,
                         "subat_y_ortalama": round(float(raw["NUMBER_OF_VEHICLES"].mean()), 2),
                         "hazkas_y_ortalama": round(float(df["y"].mean()), 2)}}
t0 = time.perf_counter()

# ------------------------------------------------------------ A) zaman sıralı
egit_A = df[(df["split"] == "train") & ~df["is_gap"]]
test_A = df[df["split"] == "test"]
prof, geo = profil_hesapla(df[df["split"] == "train"])
sub = subat_ozellikleri(prof, geo)
testler = {"kendi_testi": test_A, "subat_tumu": sub, "subat_8_29": sub[sub["gun_no"] >= 8]}
sonuc["A_zaman_sirali"] = egit_ve_test(egit_A, testler)
print("A", sonuc["A_zaman_sirali"], f"{time.perf_counter() - t0:.0f} sn", flush=True)

# ------------------------------------------------------------ B) rastgele gün (3 tohum)
for tohum in (1, 2, 3):
    gunler = np.sort(df["gun"].unique())
    test_gun = set(np.random.default_rng(tohum).choice(gunler, size=int(len(gunler) * 0.3), replace=False))
    tm = df["gun"].isin(test_gun)
    prof, geo = profil_hesapla(df[~tm])
    d = df.drop(columns="profile_veh").merge(prof, on=["GEOHASH", "is_weekend", "hour"], how="left").merge(geo, on="GEOHASH", how="left")
    d["profile_veh"] = d["profile_veh"].fillna(d["geo_mean"]).astype("float32")
    tm = d["gun"].isin(test_gun)
    sub = subat_ozellikleri(prof, geo)
    testler = {"kendi_testi": d[tm], "subat_tumu": sub, "subat_8_29": sub[sub["gun_no"] >= 8]}
    sonuc[f"B_rastgele_gun_tohum{tohum}"] = egit_ve_test(d[~tm], testler)
    print("B", tohum, sonuc[f"B_rastgele_gun_tohum{tohum}"], f"{time.perf_counter() - t0:.0f} sn", flush=True)

json.dump(sonuc, open("report/04_deney_subat.json", "w", encoding="utf-8"), indent=2, ensure_ascii=False)
print("bitti", flush=True)
