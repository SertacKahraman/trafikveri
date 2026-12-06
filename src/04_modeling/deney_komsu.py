"""
Deney: Komşu hücrelerin geçmiş trafiği modele bir şey katıyor mu?

Yöntem: ileriye kayan değerlendirme (deney_ileriye_kayan.py ile aynı 5 deneme, aynı özellik üretimi).
Her denemede iki model:
  A) Komşusuz: mevcut 13 özellik
  B) Komşulu : + komşu_lag_1h, komşu_lag_24h (8 komşu hücrenin 1 saat / 24 saat önceki ortalaması;
               yalnız veride bulunan komşular, eksik saatler o denemenin profiliyle doldurulmuş değerle)
  C) Kontrol : + aynı iki sütun ama satırlar arasında karıştırılmış (bilgi taşımaz). B'nin kazancı C'den
               büyük değilse kazanç komşu bilgisinden değil, sütun sayısı değişince ağaçların rastgele değişmesinden.
Komşuluk: geohash ızgarasında 8 yön (kuzey, güney, doğu, batı ve çaprazlar).

Çıktı: report/04_deney_komsu.json
"""
import json
import time

import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor, early_stopping
from scipy.sparse import csr_matrix
from sklearn.metrics import mean_absolute_error

OZ = ["hour", "day_of_week", "is_weekend", "is_holiday", "is_school_open",
      "lag_1h", "lag_2h", "lag_3h", "lag_24h", "lag_168h", "roll_mean_3h", "roll_mean_24h", "profile_veh"]
KOMSU = ["komsu_lag_1h", "komsu_lag_24h"]
LAGS = (1, 2, 3, 24, 168)
AYLAR = ["2024-06", "2024-07", "2024-08", "2024-09", "2024-10", "2024-11"]
PARAM = dict(n_estimators=800, learning_rate=0.1, num_leaves=127, min_child_samples=200, subsample=0.8,
             subsample_freq=1, colsample_bytree=0.8, random_state=42, verbose=-1)

# ------------------------------------------------------------ geohash komşuları
B32 = "0123456789bcdefghjkmnpqrstuvwxyz"


def gh_kutu(gh):
    lat, lon, cift = [-90.0, 90.0], [-180.0, 180.0], True
    for ch in gh:
        v = B32.index(ch)
        for b in (16, 8, 4, 2, 1):
            a = lon if cift else lat
            orta = (a[0] + a[1]) / 2
            if v & b:
                a[0] = orta
            else:
                a[1] = orta
            cift = not cift
    return lat, lon


def gh_kodla(la, lo, n):
    lat, lon, cift, bit, ch, out = [-90.0, 90.0], [-180.0, 180.0], True, 0, 0, ""
    while len(out) < n:
        a, x = (lon, lo) if cift else (lat, la)
        orta = (a[0] + a[1]) / 2
        if x >= orta:
            ch |= (16 >> bit)
            a[0] = orta
        else:
            a[1] = orta
        cift = not cift
        bit += 1
        if bit == 5:
            out += B32[ch]
            bit, ch = 0, 0
    return out


def komsular(gh):
    lat, lon = gh_kutu(gh)
    dla, dlo = lat[1] - lat[0], lon[1] - lon[0]
    cla, clo = (lat[0] + lat[1]) / 2, (lon[0] + lon[1]) / 2
    return [gh_kodla(cla + i * dla, clo + j * dlo, len(gh)) for i in (-1, 0, 1) for j in (-1, 0, 1) if (i, j) != (0, 0)]


# ------------------------------------------------------------ veri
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

HUCRELER = sorted(izg["GEOHASH"].unique())
SIRA = {g: i for i, g in enumerate(HUCRELER)}
sat, sut = [], []
for g in HUCRELER:
    for k in komsular(g):
        if k in SIRA:
            sat.append(SIRA[k]); sut.append(SIRA[g])   # A[komşu, hücre] = 1
A = csr_matrix((np.ones(len(sat), dtype=np.float32), (sat, sut)), shape=(len(HUCRELER),) * 2)
komsu_sayisi = np.asarray(A.sum(axis=0)).ravel()
print(f"ızgara {len(izg):,} satır, {len(HUCRELER)} hücre; komşu sayısı ort {komsu_sayisi.mean():.2f}, "
      f"komşusuz hücre {(komsu_sayisi == 0).sum()}; {time.perf_counter() - t0:.0f} sn", flush=True)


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
    kay = g.shift(1)
    kg = kay.groupby(d["GEOHASH"])
    d["roll_mean_3h"] = kg.rolling(3, min_periods=1).mean().reset_index(level=0, drop=True).astype("float32")
    d["roll_mean_24h"] = kg.rolling(24, min_periods=1).mean().reset_index(level=0, drop=True).astype("float32")

    # komşu ortalaması: saat x hücre tablosu, komşuluk matrisiyle çarp, sonra zamanda kaydır
    W = pd.DataFrame({"t": d["DATE_TIME"], "h": d["GEOHASH"], "v": yf}).pivot(index="t", columns="h", values="v")
    W = W.reindex(columns=HUCRELER).asfreq("h")
    var = W.notna().to_numpy(np.float32)
    top = W.fillna(0).to_numpy(np.float32) @ A
    say = var @ A
    with np.errstate(invalid="ignore", divide="ignore"):
        ort = pd.DataFrame(np.where(say > 0, top / say, np.nan), index=W.index, columns=HUCRELER)
    for k in (1, 24):
        s = ort.shift(k).stack(future_stack=True).rename(f"komsu_lag_{k}h").astype("float32")
        d = d.join(s, on=["DATE_TIME", "GEOHASH"])
    return d


def egit(ogret, dogrula, oz):
    m = LGBMRegressor(**PARAM)
    m.fit(ogret[oz], np.log1p(ogret["y"]), eval_X=dogrula[oz], eval_y=np.log1p(dogrula["y"]),
          callbacks=[early_stopping(30, verbose=False)])
    return m


sonuc = {"komsu_sayisi_ort": round(float(komsu_sayisi.mean()), 2), "denemeler": {}}
for i in range(1, len(AYLAR)):
    ti = time.perf_counter()
    test_ay, egitim_aylari = AYLAR[i], AYLAR[:i]
    em = izg["ay"].isin(egitim_aylari)
    d = ozellik_uret(em)
    goz = ~d["is_missing"]
    egitim = d[em & goz]
    son7 = egitim["DATE_TIME"] >= egitim["DATE_TIME"].max().normalize() - pd.Timedelta(days=6)
    test = d[(d["ay"] == test_ay) & goz]
    r = {"egitim_aylari": egitim_aylari, "satir": len(test),
         "profil_mae": round(float(mean_absolute_error(test["y"], test["profile_veh"])), 3)}
    rng = np.random.default_rng(7)
    for c in KOMSU:
        d[f"{c}_kar"] = rng.permutation(d[c].to_numpy())
    egitim = d[em & goz]
    test = d[(d["ay"] == test_ay) & goz]
    KAR = [f"{c}_kar" for c in KOMSU]
    for ad, oz in (("komsusuz", OZ), ("komsulu", OZ + KOMSU), ("kontrol", OZ + KAR)):
        m = egit(egitim[~son7], egitim[son7], oz)
        p = np.expm1(m.predict(test[oz])).clip(0)
        r[f"{ad}_mae"] = round(float(mean_absolute_error(test["y"], p)), 3)
        if ad == "komsulu":
            gain = pd.Series(m.booster_.feature_importance("gain"), index=oz)
            r["komsu_onem_pct"] = round(float(gain[KOMSU].sum() / gain.sum() * 100), 2)
    r["fark"] = round(r["komsulu_mae"] - r["komsusuz_mae"], 3)
    r["kontrol_fark"] = round(r["kontrol_mae"] - r["komsusuz_mae"], 3)
    sonuc["denemeler"][test_ay] = r
    print(test_ay, r, f"{time.perf_counter() - ti:.0f} sn", flush=True)

dn = sonuc["denemeler"].values()
sonuc["ortalama"] = {k: round(float(np.mean([x[k] for x in dn])), 3) for k in ("komsusuz_mae", "komsulu_mae", "kontrol_mae", "fark", "kontrol_fark")}
json.dump(sonuc, open("report/04_deney_komsu.json", "w", encoding="utf-8"), indent=2, ensure_ascii=False)
print("ortalama", sonuc["ortalama"], f"toplam {time.perf_counter() - t0:.0f} sn", flush=True)
