"""
Poisson tabanı: sayımlar Poisson gibi oynaksa (std = sqrt(lambda)) hiçbir modelin inemeyeceği ortalama mutlak hata.
Her satırda modelin tahmini lambda kabul edilir; E|X - lambda| = 2 e^-l l^(k+1) / k!, k = floor(l).
Girdi: data/processed/ik_tahmin_ileriye_kayan.parquet (deney_ileriye_kayan_tahmin.py çıktısı: GEOHASH, DT (UTC), ay, y, pred, profil)
Çıktı: ay ve hücre-büyüklüğü bandına göre model MAE / taban MAE / kaçınılmaz pay.
VARSAYIM: sayımlar Poisson. Aynı hücre-ay-saat-gün tipi grubunda varyans/ortalama medyanı 1,46 (Poisson'da 1) -> gerçek taban 7'nin üstünde olabilir.
"""
import numpy as np, pandas as pd
from scipy.special import gammaln

p = pd.read_parquet("data/processed/ik_tahmin_ileriye_kayan.parquet")
lam = np.clip(p["pred"].to_numpy(), 0.05, None); k = np.floor(lam)
p["taban"] = 2 * np.exp(-lam + (k + 1) * np.log(lam) - gammaln(k + 1))
p["hata"] = (p["y"] - p["pred"]).abs()
ozet = lambda d: pd.Series({"satir": len(d), "model_mae": d.hata.mean(), "taban_mae": d.taban.mean(),
                            "kacinilmaz_pay_pct": 100 * d.taban.mean() / d.hata.mean(),
                            "model_wape": 100 * d.hata.sum() / d.y.sum(), "taban_wape": 100 * d.taban.sum() / d.y.sum()})
print(p.groupby("ay").apply(ozet, include_groups=False).round(2).to_string())
print(ozet(p).round(2).to_string())
p["bant"] = pd.cut(p["pred"], [0, 10, 50, 200, 400, 1e9], labels=["0-10", "10-50", "50-200", "200-400", "400+"])
print(p.groupby("bant", observed=True).apply(ozet, include_groups=False).round(2).to_string())

# ---- Aşırı yayılım kontrolü (Poisson'da varyans/ortalama = 1). Aynı hücre x ay x gün tipi x saat grubu (>=8 gözlem).
# NOT: bu oran gerçek (öngörülebilir) günler arası farkı da içerir; yalnız gürültüyü ölçmez. Sonuç: medyan 1,46 (ilk hesap, 1–21/22+ test dosyasında); ileriye kayan tahminlerde tekrar edilmedi.
q = p.copy(); q["DT"] = pd.to_datetime(q["DT"]) + pd.Timedelta(hours=3)
q["m"] = q.DT.dt.month; q["hs"] = q.DT.dt.day_of_week >= 5; q["h"] = q.DT.dt.hour
s = q.groupby(["GEOHASH", "m", "hs", "h"]).y.agg(["mean", "var", "size"]); s = s[(s["size"] >= 8) & (s["mean"] > 0)]
print("var/ort medyan: %.2f" % (s["var"] / s["mean"]).median())
