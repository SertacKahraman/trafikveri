"""
Deney: Hangi özellik gerçekten işe yarıyor? (13 girdinin gerekçesi)

Varsayılan tek deneme: Haziran–Eylül ile eğit, Ekim'i test et (sitedeki canlı deneme ile aynı). TEST_AYLARI ortam
değişkeniyle değiştirilir; "2024-07,2024-08,2024-09,2024-10,2024-11" eski 5 denemeli ileriye kayan ölçümü verir
(her denemede eğitim = test ayından önceki tüm aylar). Özellik üretimi deney_ileriye_kayan.py ile aynı.
1) Önem (gain): tam modelde her sütun, ağaçlardaki bölmelerde hatayı toplam ne kadar düşürdü (%).
   Ayrıca split sayısı: o sütun kaç kez soru olarak seçildi.
2) Birini çıkar (drop-one): her sütun tek tek çıkarılıp model yeniden eğitilir; MAE ne kadar kötüleşiyor?

Rastgelelik kapalı (subsample=1, colsample_bytree=1): böylece MAE farkı yalnız çıkarılan bilgiden gelir,
sütun çekilişinin şansından değil (bkz. deney_komsu.py: çekiliş tek başına ~0,14 araç oynatabiliyor).

3) Grup çıkarma: atılan 5 girdi BİRDEN çıkarılınca (8 girdi) hata değişiyor mu? Birbirine benzeyen girdilerde tek tek
   çıkarmak yanıltır (biri çıkınca diğeri yerini doldurur); asıl kanıt budur. SADECE_GRUP=1: yalnız bu ölçüm,
   varolan json'a eklenir (tek tek çıkarma yeniden koşturulmaz).

Çıktı: report/04_deney_ozellik.json
"""
import json
import os
import time

import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor, early_stopping
from sklearn.metrics import mean_absolute_error

OZ = ["hour", "day_of_week", "is_weekend", "is_holiday", "is_school_open",
      "lag_1h", "lag_2h", "lag_3h", "lag_24h", "lag_168h", "roll_mean_3h", "roll_mean_24h", "profile_veh"]
LAGS = (1, 2, 3, 24, 168)
AYLAR = ["2024-06", "2024-07", "2024-08", "2024-09", "2024-10", "2024-11"]
TEST_AYLARI = os.environ.get("TEST_AYLARI", "2024-10").split(",")
ATILAN = ["lag_2h", "lag_3h", "roll_mean_3h", "roll_mean_24h", "is_weekend"]
SEKIZ = [c for c in OZ if c not in ATILAN]
CIKTI = "report/04_deney_ozellik.json"
GRUP_MODU = bool(os.environ.get("SADECE_GRUP"))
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


sonuc = json.load(open(CIKTI, encoding="utf-8")) if GRUP_MODU else {"denemeler": {}}
for test_ay in TEST_AYLARI:
    i = AYLAR.index(test_ay)
    ti = time.perf_counter()
    em = izg["ay"].isin(AYLAR[:i])
    d = ozellik_uret(em)
    goz = ~d["is_missing"]
    egitim = d[em & goz]
    son7 = egitim["DATE_TIME"] >= egitim["DATE_TIME"].max().normalize() - pd.Timedelta(days=6)
    ogret, dogrula = egitim[~son7], egitim[son7]
    test = d[(d["ay"] == test_ay) & goz]

    m, tam = egit_olc(ogret, dogrula, test, OZ)
    _, mae8 = egit_olc(ogret, dogrula, test, SEKIZ)
    if GRUP_MODU:
        sonuc["denemeler"][test_ay].update({"sekiz_girdi_mae": round(mae8, 3), "tam_mae_kontrol": round(tam, 3)})
        print(test_ay, f"13 girdi {tam:.3f} | 8 girdi {mae8:.3f}", flush=True)
        continue
    gain = pd.Series(m.booster_.feature_importance("gain"), index=OZ)
    split = pd.Series(m.booster_.feature_importance("split"), index=OZ)
    r = {"tam_mae": round(tam, 3), "sekiz_girdi_mae": round(mae8, 3),
         "gain_pct": (gain / gain.sum() * 100).round(2).to_dict(),
         "split_pct": (split / split.sum() * 100).round(2).to_dict(),
         "cikarinca_fark": {}}
    for c in OZ:
        _, mae = egit_olc(ogret, dogrula, test, [x for x in OZ if x != c])
        r["cikarinca_fark"][c] = round(mae - tam, 3)
    sonuc["denemeler"][test_ay] = r
    print(test_ay, f"tam {tam:.3f}", r["cikarinca_fark"], f"{time.perf_counter() - ti:.0f} sn", flush=True)

dn = list(sonuc["denemeler"].values())
if GRUP_MODU:
    sonuc["ortalama"]["sekiz_girdi_mae"] = round(float(np.mean([x["sekiz_girdi_mae"] for x in dn])), 3)
    json.dump(sonuc, open(CIKTI, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
    raise SystemExit(0)
sonuc["ortalama"] = {
    "sekiz_girdi_mae": round(float(np.mean([x["sekiz_girdi_mae"] for x in dn])), 3),
    "tam_mae": round(float(np.mean([x["tam_mae"] for x in dn])), 3),
    "gain_pct": {c: round(float(np.mean([x["gain_pct"][c] for x in dn])), 2) for c in OZ},
    "split_pct": {c: round(float(np.mean([x["split_pct"][c] for x in dn])), 2) for c in OZ},
    "cikarinca_fark": {c: round(float(np.mean([x["cikarinca_fark"][c] for x in dn])), 3) for c in OZ},
}
json.dump(sonuc, open(CIKTI, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
print("ortalama", sonuc["ortalama"], f"toplam {time.perf_counter() - t0:.0f} sn", flush=True)
