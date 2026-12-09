"""
Öğrenci 4 / site içeriği: deney raporlarını web/src/content/ altına kopyalar.

  report/04_deney_ileriye_kayan.json -> web/src/content/ileriye_kayan.json
  report/04_deney_komsu.json         -> web/src/content/komsu.json
  report/04_deney_ozellik.json       -> web/src/content/ozellik.json (+ korelasyon matrisi)
  report/04_deney_model_kiyasi.json  -> web/src/content/model_kiyasi.json (Soru 1–2)
  report/04_step3_spark_gbt_metrics.json -> web/src/content/spark.json (Soru 3)

Korelasyon: model_panel'in gözlenen satırlarından 1 milyon satırlık örnek (tohum 42), Pearson.
Önce deney_ileriye_kayan.py, deney_komsu.py, deney_ozellik.py çalıştırılmış olmalı.
"""
import json
from pathlib import Path

import pandas as pd

CONTENT = Path("web/src/content")
SUTUNLAR = ["y", "hour", "day_of_week", "is_weekend", "is_holiday", "is_school_open",
            "lag_1h", "lag_2h", "lag_3h", "lag_24h", "lag_168h", "roll_mean_3h", "roll_mean_24h", "profile_veh"]


def oku(ad):
    return json.load(open(f"report/04_deney_{ad}.json", encoding="utf-8"))


def main():
    # İleriye kayan: her test ayına gerçek araç ortalamasını ekle (hata "kaç araçta kaç araç" okunabilsin)
    ileri = oku("ileriye_kayan")
    y = pd.read_parquet("data/processed/model_panel.parquet", columns=["y", "is_missing", "DATE_TIME"])
    # Ay, deney_ileriye_kayan.py ile birebir aynı tanımla (DATE_TIME'dan) bulunur, satırlar tutsun diye
    y["ay"] = y["DATE_TIME"].dt.strftime("%Y-%m")
    y = y[~y["is_missing"]].groupby("ay")["y"].agg(["mean", "size"])
    for ay, v in ileri["ileriye_kayan"].items():
        t = v["tum_ay"]
        assert int(y.loc[ay, "size"]) == t["satir"], f"{ay}: satır sayısı tutmuyor ({y.loc[ay, 'size']} != {t['satir']})"
        if "model_tahmin_ort" in t:  # yeni deney çıktısı: gerçek ortalama zaten var, yalnız doğrula
            assert abs(t["gercek_ort"] - float(y.loc[ay, "mean"])) < 0.01, f"{ay}: gerçek ortalama tutmuyor"
        else:
            t["gercek_ort"] = round(float(y.loc[ay, "mean"]), 2)
    (CONTENT / "ileriye_kayan.json").write_text(json.dumps(ileri, indent=2, ensure_ascii=False), encoding="utf-8")
    (CONTENT / "komsu.json").write_text(json.dumps(oku("komsu"), indent=2, ensure_ascii=False), encoding="utf-8")

    (CONTENT / "model_kiyasi.json").write_text(json.dumps(oku("model_kiyasi"), indent=2, ensure_ascii=False), encoding="utf-8")
    spark = json.load(open("report/04_step3_spark_gbt_metrics.json", encoding="utf-8"))
    (CONTENT / "spark.json").write_text(json.dumps(spark, indent=2, ensure_ascii=False), encoding="utf-8")

    ozellik = oku("ozellik")
    df = pd.read_parquet("data/processed/model_panel.parquet", columns=SUTUNLAR + ["is_missing"])
    df = df[~df["is_missing"]].drop(columns="is_missing").sample(n=1_000_000, random_state=42).astype("float64")
    kor = df.corr(method="pearson").round(2)
    ozellik["korelasyon"] = {
        "sutunlar": SUTUNLAR,
        "degerler": kor.loc[SUTUNLAR, SUTUNLAR].values.tolist(),
        "not": "Pearson, model_panel gözlenen satırlardan 1 milyon örnek",
    }
    (CONTENT / "ozellik.json").write_text(json.dumps(ozellik, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("site içeriği yazıldı:", [p.name for p in CONTENT.glob("*.json") if p.stem in ("ileriye_kayan", "komsu", "ozellik", "model_kiyasi", "spark")])


if __name__ == "__main__":
    main()
