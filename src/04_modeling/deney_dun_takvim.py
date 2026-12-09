"""
Deney: Dünün / yarının takvim bilgisi işe yarar mı?

Fikir (Hamza, 2026-12-09): "dünü hafta sonu olan bir yol bugün hafta içiyse kalabalığın artması beklenir".
Üç bayrak, 8 girdili modelin üstüne:
  dun_hafta_sonu : dün Cumartesi/Pazar mıydı (day_of_week'ten türetilir: bugün Pazartesi ya da Pazar ise 1)
  dun_tatil      : dün resmi tatil / bayram mıydı (lag_24h'nin yanıltıcı olduğu günler)
  yarin_tatil    : yarın tatil mi (arife, köprü; takvim önceden bilinir, geleceğe bakma değildir)

İleriye kayan değerlendirme (5 deneme: Temmuz..Kasım), deney_ozellik.py ile aynı özellik üretimi ve aynı sabit
parametreler (subsample=1, colsample=1: MAE farkı yalnız eklenen bilgiden gelir). Karşılaştırılanlar:
  A  : 8 girdi (mevcut model)
  B  : A + 3 bayrak
  C  : A + dun_tatil + yarin_tatil (hafta sonu bayrağı day_of_week'te zaten gizli, onsuz)
  K  : A + 3 bayrağın satırları karıştırılmış hali (KONTROL: sütun var, bilgi yok; bkz. deney_komsu.py)
Ayrıca hedefli bakış: "dün ya da yarın tatil" günlerindeki satırların MAE'si ve Pazartesilerin MAE'si.

GECIS=1 ortam değişkeni (2. tur, Hamza: "açık açık koy"): hafta sonundan/tatilden iş gününe GEÇİŞİ tek bayrak olarak verir:
  gecis_isgunu : bugün iş günü (hafta içi, tatil değil) ve dün iş günü değildi (hafta sonu ya da tatil)
  dun_gun_turu : dün 0 iş günü / 1 Cumartesi / 2 Pazar / 3 tatil
  A, D = A + gecis_isgunu, E = D + dun_gun_turu, K = A + karıştırılmış gecis_isgunu

Çıktı: report/04_deney_dun_takvim.json (GECIS=1 ise ..._gecis.json)
"""
import json
import os
import time

import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor, early_stopping
from sklearn.metrics import mean_absolute_error

OZ = ["hour", "day_of_week", "is_holiday", "is_school_open", "lag_1h", "lag_24h", "lag_168h", "profile_veh"]
BAYRAK = ["dun_hafta_sonu", "dun_tatil", "yarin_tatil"]
LAGS = (1, 24, 168)
AYLAR = ["2024-06", "2024-07", "2024-08", "2024-09", "2024-10", "2024-11"]
PARAM = dict(n_estimators=800, learning_rate=0.1, num_leaves=127, min_child_samples=200,
             subsample=1.0, colsample_bytree=1.0, random_state=42, verbose=-1)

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

# Yerel takvim günü. pandas DATE_TIME'ı UTC gibi gösteriyor (ham CSV yerel = UTC+3), `hour` sütunu yerel saat:
# hangisinin doğru olduğunu saat sütunuyla karşılaştırıp seç.
uyum_utc3 = ((izg["DATE_TIME"].dt.hour + 3) % 24 == izg["hour"]).mean()
uyum_ayni = (izg["DATE_TIME"].dt.hour == izg["hour"]).mean()
kayma = pd.Timedelta(hours=3) if uyum_utc3 > uyum_ayni else pd.Timedelta(0)
print(f"saat uyumu: DATE_TIME+3 sa {uyum_utc3:.3f}, DATE_TIME {uyum_ayni:.3f} -> kayma {kayma}", flush=True)
gun = (izg["DATE_TIME"] + kayma).dt.normalize()

tatil_gun = izg.groupby(gun)["is_holiday"].max()                      # yerel gün -> tatil mi
tam = pd.date_range(gun.min() - pd.Timedelta(days=1), gun.max() + pd.Timedelta(days=1))
tatil_gun = tatil_gun.reindex(tam).fillna(0)
izg["dun_hafta_sonu"] = izg["day_of_week"].isin([1.0, 7.0]).astype("float32")   # bugün Pzt/Paz -> dün Paz/Cmt
izg["dun_tatil"] = (gun - pd.Timedelta(days=1)).map(tatil_gun).fillna(0).astype("float32")
izg["yarin_tatil"] = (gun + pd.Timedelta(days=1)).map(tatil_gun).fillna(0).astype("float32")
print("bayrak günleri (yerel gün sayısı): dün_tatil", int(tatil_gun.shift(1).fillna(0).sum()),
      "yarın_tatil", int(tatil_gun.shift(-1).fillna(0).sum()), flush=True)
izg["gecis_isgunu"] = (((izg["is_weekend"] == 0) & (izg["is_holiday"] == 0))
                       & ((izg["dun_hafta_sonu"] == 1) | (izg["dun_tatil"] == 1))).astype("float32")
izg["dun_gun_turu"] = np.select([izg["dun_tatil"] == 1, izg["day_of_week"] == 7, izg["day_of_week"] == 1],
                                [3, 1, 2], default=0).astype("float32")
GECIS = bool(os.environ.get("GECIS"))
print("geçiş bayrağı=1 olan satır oranı:", round(float(izg["gecis_isgunu"].mean()), 4), flush=True)
rng = np.random.default_rng(42)
for b in BAYRAK + ["gecis_isgunu"]:  # kontrol: aynı değerler, rastgele satırlara dağıtılmış
    izg[b + "_kar"] = rng.permutation(izg[b].to_numpy())
print(f"ızgara: {len(izg):,} satır, {time.perf_counter() - t0:.0f} sn", flush=True)


def ozellik_uret(egitim_maskesi):
    e = izg[egitim_maskesi & ~izg["is_missing"]]
    prof = e[e["is_holiday"] == 0].groupby(["GEOHASH", "is_weekend", "hour"])["y"].mean().rename("profile_veh")
    geo = e.groupby("GEOHASH")["y"].mean().rename("geo_mean")
    d = izg.join(prof, on=["GEOHASH", "is_weekend", "hour"]).join(geo, on="GEOHASH")
    d["profile_veh"] = d["profile_veh"].fillna(d["geo_mean"]).astype("float32")
    g = d["y"].fillna(d["profile_veh"]).groupby(d["GEOHASH"])
    for k in LAGS:
        d[f"lag_{k}h"] = g.shift(k).astype("float32")
    return d


def egit_tahmin(ogret, dogrula, test, oz):
    m = LGBMRegressor(**PARAM)
    m.fit(ogret[oz], np.log1p(ogret["y"]), eval_X=dogrula[oz], eval_y=np.log1p(dogrula["y"]),
          callbacks=[early_stopping(30, verbose=False)])
    return np.expm1(m.predict(test[oz])).clip(0)


DENEMELER = {"A: 8 girdi": OZ, "B: + 3 bayrak": OZ + BAYRAK, "C: + dun_tatil + yarin_tatil": OZ + ["dun_tatil", "yarin_tatil"],
             "K: kontrol (karıştırılmış 3 bayrak)": OZ + [b + "_kar" for b in BAYRAK]}
if GECIS:
    DENEMELER = {"A: 8 girdi": OZ, "D: + gecis_isgunu": OZ + ["gecis_isgunu"],
                 "E: + gecis_isgunu + dun_gun_turu": OZ + ["gecis_isgunu", "dun_gun_turu"],
                 "K: kontrol (karıştırılmış gecis_isgunu)": OZ + ["gecis_isgunu_kar"]}
CIKTI = "report/04_deney_dun_takvim_gecis.json" if GECIS else "report/04_deney_dun_takvim.json"
sonuc = {"bayraklar": BAYRAK, "denemeler": {}}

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
    y = test["y"].to_numpy()
    yakin = ((test["dun_tatil"] == 1) | (test["yarin_tatil"] == 1)).to_numpy()   # tatilin ertesi/arifesi
    gecis = (test["gecis_isgunu"] == 1).to_numpy()
    pzt = (test["day_of_week"] == 1).to_numpy()
    r = {"satir": len(test), "tatil_yakin_satir": int(yakin.sum()), "pazartesi_satir": int(pzt.sum()),
         "gecis_satir": int(gecis.sum()), "modeller": {}}
    for ad, oz in DENEMELER.items():
        p = egit_tahmin(ogret, dogrula, test, oz)
        h = np.abs(p - y)
        r["modeller"][ad] = {"mae": round(float(h.mean()), 3),
                             "mae_tatil_yakin": round(float(h[yakin].mean()), 3) if yakin.any() else None,
                             "mae_pazartesi": round(float(h[pzt].mean()), 3) if pzt.any() else None,
                             "mae_gecis": round(float(h[gecis].mean()), 3) if gecis.any() else None}
    sonuc["denemeler"][test_ay] = r
    print(test_ay, {a: v["mae"] for a, v in r["modeller"].items()}, "tatil-yakın satır", int(yakin.sum()),
          {a: v["mae_tatil_yakin"] for a, v in r["modeller"].items()}, f"{time.perf_counter() - ti:.0f} sn", flush=True)

ort = {}
for ad in DENEMELER:
    ms = [v["modeller"][ad] for v in sonuc["denemeler"].values()]
    ort[ad] = {"mae": round(float(np.mean([m["mae"] for m in ms])), 3),
               "mae_ago_kas": round(float(np.mean([m["mae"] for m in ms[1:]])), 3)}
sonuc["ortalama"] = ort
json.dump(sonuc, open(CIKTI, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
print("ORTALAMA", json.dumps(ort, ensure_ascii=False), f"toplam {time.perf_counter() - t0:.0f} sn", flush=True)
