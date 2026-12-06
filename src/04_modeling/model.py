"""
Öğrenci 4: Trafik tahmin modeli (sunum sürümü)

SORU   : Bir geohash hücresinde 1 saat sonra kaç araç geçecek?
VERİ   : data/processed/model_panel.parquet (01_build_panel.py, Spark ile hazırlanır)
AYRIM  : Her ayın 1-21'i eğitim, 22'si ve sonrası test. Model testteki günleri hiç görmez.
ÖLÇÜT  : MAE = ortalama kaç araç yanılıyoruz (küçük olan iyi).

Adımlar:
  1. Veriyi oku
  2. Eğitim / test ayır
  3. Basit tahminler (model yokken ne kadar iyi tahmin edebiliriz?)
  4. Doğrusal regresyon (en basit makine öğrenmesi modeli)
  5. Karar ağacı ailesi: tek ağaç -> rastgele orman -> boosting (XGBoost, LightGBM)
  6. Sonuçları karşılaştır (hata + süre), hangi bilgi işe yaradı göster
"""
import time

import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor, early_stopping
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.tree import DecisionTreeRegressor
from xgboost import XGBRegressor
from sklearn.metrics import mean_absolute_error, r2_score

# ---------------------------------------------------------------- 1. Veriyi oku
OZELLIKLER = [
    # takvim
    "hour", "day_of_week", "is_weekend", "is_holiday", "is_school_open",
    # geçmiş değerler: 1, 2, 3, 24 ve 168 (1 hafta) saat önce kaç araç vardı
    "lag_1h", "lag_2h", "lag_3h", "lag_24h", "lag_168h",
    # son 3 ve son 24 saatin ortalaması
    "roll_mean_3h", "roll_mean_24h",
    # hücrenin bu saatteki olağan ortalaması (yalnız eğitim günlerinden)
    "profile_veh",
]
HEDEF = "y"  # o saatte geçen araç sayısı

df = pd.read_parquet("data/processed/model_panel.parquet",
                     columns=OZELLIKLER + [HEDEF, "split", "is_gap", "day_of_month", "is_missing"])
df = df[~df["is_missing"]]                                 # yalnızca gerçekten ölçülmüş saatler
df[OZELLIKLER] = df[OZELLIKLER].astype("float32")

# ---------------------------------------------------------------- 2. Eğitim / test
egitim = df[(df["split"] == "train") & ~df["is_gap"]]
test = df[df["split"] == "test"]
print(f"Eğitim: {len(egitim):,} satır | Test: {len(test):,} satır\n")

sonuclar = {}


def degerlendir(ad, tahmin, sure=0.0):
    sonuclar[ad] = {"MAE (araç)": mean_absolute_error(test[HEDEF], tahmin),
                    "R2": r2_score(test[HEDEF], tahmin), "Eğitim (sn)": sure}


def egit_ve_olc(ad, model, veri=egitim, log=True):
    """Modeli eğit, testte tahmin et, süreyi ölç. log=True: araç sayısı çarpık olduğu için log1p ile öğret."""
    t0 = time.perf_counter()
    model.fit(veri[OZELLIKLER], np.log1p(veri[HEDEF]) if log else veri[HEDEF])
    sure = time.perf_counter() - t0
    tahmin = model.predict(test[OZELLIKLER])
    degerlendir(ad, (np.expm1(tahmin) if log else tahmin).clip(0), sure)
    return model


# ---------------------------------------------------------------- 3. Basit tahminler
degerlendir("Basit: 1 saat önceki değer", test["lag_1h"].fillna(test["profile_veh"]))
degerlendir("Basit: hücrenin olağan ortalaması", test["profile_veh"])

# ---------------------------------------------------------------- 4. Doğrusal regresyon
# Her özelliğe tek bir katsayı verir. Boş değerleri (serinin ilk saatleri) 0 yapıyoruz,
# çünkü bu model boş değer kabul etmiyor.
t0 = time.perf_counter()
dogrusal = LinearRegression().fit(egitim[OZELLIKLER].fillna(0), egitim[HEDEF])  # log yok: doğrusal model log ölçeğinde uçlarda patlar
sure = time.perf_counter() - t0
degerlendir("Doğrusal regresyon", dogrusal.predict(test[OZELLIKLER].fillna(0)).clip(0), sure)

# ---------------------------------------------------------------- 5. Karar ağacı ailesi
# Hepsi aynı veriyle, aynı özelliklerle. Araç sayısı çok çarpık olduğu için log1p ile öğretilir.

# 5a. Tek karar ağacı: sorularla veriyi dallara ayırır. Anlaşılır ama tek başına kaba.
egit_ve_olc("Tek karar ağacı", DecisionTreeRegressor(max_depth=12, min_samples_leaf=200, random_state=42))

# 5b. Rastgele orman: 50 bağımsız ağaç, tahminlerin ortalaması. Yavaş olduğu için eğitim
#     verisinin %20'siyle eğitilir (tabloda not edilir).
orman_verisi = egitim.sample(frac=0.2, random_state=42)
egit_ve_olc("Rastgele orman (%20 örnek)",
            RandomForestRegressor(n_estimators=50, max_depth=14, min_samples_leaf=100, n_jobs=-1, random_state=42),
            veri=orman_verisi.fillna(-1))  # sklearn ormanı boş değeri bu sürümde doğrudan işler; -1 güvenlik için

# 5c/5d. Boosting: ağaçlar art arda, her biri öncekinin hatasını düzeltir.
egit_ve_olc("XGBoost (boosting)", XGBRegressor(n_estimators=300, learning_rate=0.1, max_depth=8, subsample=0.8,
                                              colsample_bytree=0.8, tree_method="hist", n_jobs=-1, random_state=42))

# LightGBM'de ayın 19-21'ini doğrulama olarak ayırıp erken durduruyoruz (doğrulama hatası düzelmeyi bırakınca dur).
ogret, dogrula = egitim[egitim["day_of_month"] <= 18], egitim[egitim["day_of_month"] >= 19]
lgbm = LGBMRegressor(n_estimators=800, learning_rate=0.1, num_leaves=127, min_child_samples=200,
                     subsample=0.8, subsample_freq=1, colsample_bytree=0.8, random_state=42, verbose=-1)
t0 = time.perf_counter()
lgbm.fit(ogret[OZELLIKLER], np.log1p(ogret[HEDEF]), eval_X=dogrula[OZELLIKLER], eval_y=np.log1p(dogrula[HEDEF]),
         callbacks=[early_stopping(30, verbose=False)])
degerlendir("LightGBM (boosting)", np.expm1(lgbm.predict(test[OZELLIKLER])).clip(0), time.perf_counter() - t0)

# ---------------------------------------------------------------- 6. Sonuçlar
tablo = pd.DataFrame(sonuclar).T.round(3).sort_values("MAE (araç)", ascending=False)
print(tablo.to_string(), end="\n\n")

onem = pd.Series(lgbm.booster_.feature_importance("gain"), index=OZELLIKLER)
print("LightGBM'in en çok kullandığı bilgiler (%):")
print((onem / onem.sum() * 100).round(1).sort_values(ascending=False).head(6).to_string())
tablo.to_csv("report/04_model_karsilastirma.csv", encoding="utf-8-sig")
