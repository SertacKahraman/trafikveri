"""
Öğrenci 4 / Adım 2: Basit tahminler (baseline) ve LightGBM, iki ufuk için.

  Ufuk 1  : t saatindeki araç sayısını t-1 ve öncesiyle tahmin et (ana deney).
  Ufuk 24 : aynı hedefi yalnızca t-24 ve öncesiyle tahmin et (ikinci deney).

Ayrım  : her ayın 1-21'i eğitim, 22'si ve sonrası test (01_build_panel.py). Tem-Kas'ın 1'i is_gap, eğitimden çıkar.
Erken durdurma: eğitim günlerinin 19-21'i doğrulama, 1-18'i eğitim; en iyi tur sayısı bulununca
                1-21'in tamamıyla yeniden eğitilir (tur sayısı x 1,1).
Hedef  : log1p(araç); tahminler expm1 ile araç sayısına çevrilip araç biriminde değerlendirilir.
Ölçüt  : MAE (model seçimi), ayrıca RMSE, WAPE, R2. "Yoğun saat" sınıflandırması: y > hücrenin eğitim p90'ı.

Girdi : data/processed/model_panel.parquet
Çıktı : report/04_step2_model_metrics.json, data/processed/model_test_predictions.parquet
"""
import json
import os
import time
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
import pyarrow.dataset as ds
from sklearn.metrics import (confusion_matrix, f1_score, mean_absolute_error, mean_squared_error,
                             precision_score, r2_score, recall_score)

PANEL = "data/processed/model_panel.parquet"
LOO = os.environ.get("LOO") == "1"  # profil özelliğini eğitimde kendi hedefini dışlayarak hesapla (sızıntı testi)
NOPROF = os.environ.get("NOPROFILE") == "1"  # ablasyon: profil özelliği olmadan
SFX = ("_loo" if LOO else "") + ("_noprofile" if NOPROF else "")
OUT_METRICS = Path(f"report/04_step2_model_metrics{SFX}.json")
OUT_PRED = Path(f"data/processed/model_test_predictions{SFX}.parquet")

CAT = ["DISTRICT", "SIDE"]
CAL = ["hour", "day_of_week", "is_weekend", "is_holiday", "is_school_open"]
FEATS = {
    1: CAL + ["lag_1h", "lag_2h", "lag_3h", "lag_24h", "lag_168h", "roll_mean_3h", "roll_mean_24h", "roll_obs_24h",
              "profile_veh", "lag_1h_imputed", "lag_2h_imputed", "lag_3h_imputed", "lag_24h_imputed",
              "lag_168h_imputed"] + CAT,
    24: CAL + ["lag_24h", "lag_168h", "roll_mean_24h_d1", "profile_veh", "lag_24h_imputed", "lag_168h_imputed"] + CAT,
}
if NOPROF:
    FEATS = {h: [f for f in v if f != "profile_veh"] for h, v in FEATS.items()}
BASELINES = {
    1: {"1 saat önceki değer": "lag_1h", "geçen hafta aynı saat": "lag_168h", "hücre-saat profili": "profile_veh"},
    24: {"dün aynı saat": "lag_24h", "geçen hafta aynı saat": "lag_168h", "hücre-saat profili": "profile_veh"},
}
PARAMS = dict(objective="regression", metric="l2", learning_rate=0.1, num_leaves=127, min_data_in_leaf=200,
              feature_fraction=0.8, bagging_fraction=0.8, bagging_freq=1, lambda_l2=1.0, max_bin=255,
              verbose=-1, seed=42)


def load():
    cols = ["GEOHASH", "DATE_TIME", "split", "is_gap", "day_of_month", "y", "is_missing", *CAT, *CAL,
            "lag_1h", "lag_2h", "lag_3h", "lag_24h", "lag_168h", "lag_1h_imputed", "lag_2h_imputed",
            "lag_3h_imputed", "lag_24h_imputed", "lag_168h_imputed", "roll_mean_3h", "roll_mean_24h",
            "roll_obs_24h", "roll_mean_24h_d1", "profile_veh"]
    df = ds.dataset(PANEL, format="parquet", partitioning="hive").to_table(columns=cols).to_pandas()
    df = df[~df["is_missing"]].drop(columns="is_missing").reset_index(drop=True)
    for c in [c for c in df.columns if c.endswith("_imputed")]:
        # serinin ilk k saatinde lag satırı yok -> boş kalır (NaN), LightGBM bunu doğrudan işler
        df[c] = df[c].map({True: 1.0, False: 0.0}).astype("float32")
    for c in df.columns:
        if df[c].dtype == "float64":
            df[c] = df[c].astype("float32")
        elif df[c].dtype == "bool" and c not in ("is_gap",):
            df[c] = df[c].astype("int8")
    for c in CAT:
        df[c] = df[c].astype("category")
    return df


def metrics(y, p):
    y, p = np.asarray(y, dtype="float64"), np.asarray(p, dtype="float64")
    return {"mae": round(float(mean_absolute_error(y, p)), 3),
            "rmse": round(float(np.sqrt(mean_squared_error(y, p))), 3),
            "wape_pct": round(float(np.abs(y - p).sum() / y.sum() * 100), 2),  # sklearn'de WAPE yok
            "r2": round(float(r2_score(y, p)), 4)}


def confusion(dense_true, dense_pred):
    tn, fp, fn, tp = (int(v) for v in confusion_matrix(dense_true, dense_pred, labels=[False, True]).ravel())
    kw = dict(zero_division=0)
    return {"tp": tp, "fp": fp, "fn": fn, "tn": tn,
            "precision": round(float(precision_score(dense_true, dense_pred, **kw)), 4),
            "recall": round(float(recall_score(dense_true, dense_pred, **kw)), 4),
            "f1": round(float(f1_score(dense_true, dense_pred, **kw)), 4)}


def slot(h):
    return np.select([h <= 5, h <= 9, h <= 15, h <= 20], ["Gece 00-05", "Sabah pik 06-09", "Gündüz 10-15",
                                                          "Akşam pik 16-20"], "Akşam 21-23")


def loo_profile(tr):
    """Eğitim satırı için profil: kendi y'si hariç (hücre x hafta içi/sonu x saat, tatil dışı). Tatil satırı kendini içermez."""
    key = [tr["GEOHASH"].astype(str), tr["is_weekend"], tr["hour"]]
    nh = (tr["is_holiday"] == 0)
    yv = tr["y"].astype("float64").where(nh, 0.0)
    g = pd.DataFrame({"s": yv, "n": nh.astype("float64")}).groupby(key)
    s_tot, n_tot = g["s"].transform("sum"), g["n"].transform("sum")
    s_ex, n_ex = s_tot - yv, n_tot - nh.astype("float64")
    geo = tr.groupby("GEOHASH", observed=True)["y"].transform("mean").astype("float64")
    out = (s_ex / n_ex.where(n_ex > 0)).fillna(geo)
    return out.astype("float32")


def train_lgb(tr, feats):
    fit, val = tr[tr["day_of_month"] <= 18], tr[tr["day_of_month"] >= 19]
    cats = [c for c in CAT if c in feats]
    d_fit = lgb.Dataset(fit[feats], np.log1p(fit["y"]), categorical_feature=cats)
    d_val = lgb.Dataset(val[feats], np.log1p(val["y"]), categorical_feature=cats, reference=d_fit)
    m0 = lgb.train(PARAMS, d_fit, num_boost_round=800, valid_sets=[d_val],
                   callbacks=[lgb.early_stopping(30, verbose=False)])
    best = m0.best_iteration
    n_final = int(best * 1.1)
    d_all = lgb.Dataset(tr[feats], np.log1p(tr["y"]), categorical_feature=cats)
    m = lgb.train(PARAMS, d_all, num_boost_round=n_final)
    return m, best, n_final


def main():
    t0 = time.perf_counter()
    df = load()
    print(f"yüklendi: {len(df):,} gözlenmiş satır, {time.perf_counter() - t0:.0f} sn")
    tr = df[(df["split"] == "train") & ~df["is_gap"]].reset_index(drop=True)
    te = df[df["split"] == "test"].reset_index(drop=True)
    print(f"eğitim {len(tr):,} | test {len(te):,}")
    if LOO:
        tr["profile_veh"] = loo_profile(tr)

    thr = tr.groupby("GEOHASH", observed=True)["y"].quantile(0.9)
    te_thr = te["GEOHASH"].map(thr).astype("float64").to_numpy()
    dense_true = te["y"].to_numpy() > te_thr
    cell_mean = tr.groupby("GEOHASH", observed=True)["y"].mean()
    tier = pd.qcut(te["GEOHASH"].map(cell_mean).astype("float64"), 3, labels=["düşük hacimli hücre", "orta", "yüksek"])

    y = te["y"].to_numpy()
    result = {"rows": {"train": len(tr), "test": len(te)}, "split": "ayın 1-21'i eğitim, 22+ test, Tem-Kas ayın 1'i boşluk",
              "dense_definition": "y > hücrenin eğitim dönemi p90'ı", "horizons": {}}
    preds = te[["GEOHASH", "DATE_TIME", "y"]].copy()

    for h in (1, 24):
        th = time.perf_counter()
        feats = FEATS[h]
        print(f"\n=== Ufuk {h} saat: {len(feats)} özellik ===")
        res = {"features": feats, "baselines": {}, "models": {}}
        base_pred = {}
        for name, col in BASELINES[h].items():
            p = te[col].fillna(te["profile_veh"]).to_numpy()
            base_pred[name] = p
            res["baselines"][name] = metrics(y, p)
            res["baselines"][name]["dense"] = confusion(dense_true, p > te_thr)
        m, best, n_final = train_lgb(tr, feats)
        p = np.clip(np.expm1(m.predict(te[feats])), 0, None)
        preds[f"pred_lgbm_{h}h"] = p.astype("float32")
        res["models"]["LightGBM"] = {**metrics(y, p), "best_iteration": best, "final_rounds": n_final,
                                      "dense": confusion(dense_true, p > te_thr), "train_sec": round(time.perf_counter() - th, 1)}
        best_base = min(res["baselines"], key=lambda k: res["baselines"][k]["mae"])
        res["best_baseline"] = best_base
        res["mae_improvement_vs_best_baseline_pct"] = round(
            (1 - res["models"]["LightGBM"]["mae"] / res["baselines"][best_base]["mae"]) * 100, 1)
        imp = pd.Series(m.feature_importance("gain"), index=feats)
        res["feature_importance_gain_pct"] = (imp / imp.sum() * 100).round(1).sort_values(ascending=False).to_dict()

        # dilimler: nerede iyi, nerede kötü?
        sl = {}
        for key, grp in (("zaman dilimi", slot(te["hour"].to_numpy())), ("ay", te["DATE_TIME"].dt.month.to_numpy()),
                         ("tatil", np.where(te["is_holiday"] == 1, "tatil", "normal gün")),
                         ("hücre hacmi", tier.astype(str).to_numpy())):
            rows = {}
            for g in pd.unique(grp):
                mask = grp == g
                rows[str(g)] = {"n": int(mask.sum()), "lgbm_mae": metrics(y[mask], p[mask])["mae"],
                                "baseline_mae": metrics(y[mask], base_pred[best_base][mask])["mae"],
                                "y_mean": round(float(y[mask].mean()), 1)}
            sl[key] = rows
        # 18 Kasım öncesi / sonrası (açıklanamayan düşüş)
        d = te["DATE_TIME"]
        nov = (d.dt.month == 11).to_numpy()
        sl["kasım 22-30 (18 Kas düşüşü sonrası)"] = {"lgbm_mae": metrics(y[nov], p[nov])["mae"],
                                                     "baseline_mae": metrics(y[nov], base_pred[best_base][nov])["mae"],
                                                     "y_mean": round(float(y[nov].mean()), 1),
                                                     "diğer aylar y_mean": round(float(y[~nov].mean()), 1),
                                                     "diğer aylar lgbm_mae": metrics(y[~nov], p[~nov])["mae"]}
        res["slices"] = sl
        result["horizons"][f"{h}h"] = res

        print(f"  baseline MAE: " + ", ".join(f"{k} {v['mae']}" for k, v in res["baselines"].items()))
        lg = res["models"]["LightGBM"]
        print(f"  LightGBM  MAE {lg['mae']} RMSE {lg['rmse']} WAPE %{lg['wape_pct']} R2 {lg['r2']} "
              f"(en iyi baseline'a göre %{res['mae_improvement_vs_best_baseline_pct']} iyi, {lg['train_sec']} sn)")
        print(f"  yoğun saat F1: LightGBM {lg['dense']['f1']} | {best_base} {res['baselines'][best_base]['dense']['f1']}")

    result["total_sec"] = round(time.perf_counter() - t0, 1)
    OUT_METRICS.write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding="utf-8")
    preds.to_parquet(OUT_PRED, index=False)
    print(f"\n-> {OUT_METRICS}  ({result['total_sec']} sn)")


if __name__ == "__main__":
    main()
