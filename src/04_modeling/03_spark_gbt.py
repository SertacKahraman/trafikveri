"""
Öğrenci 4 / Adım 3: Spark ile aynı problemi çözmek (ölçeklenebilir teknoloji gösterimi), ufuk = 1 saat.

Adil kıyas için veri deney_model_kiyasi.py'nin Kasım denemesinden gelir (Haziran–Ekim ile eğit, Kasım'ı test et):
aynı 8 girdi, aynı %15 eğitim örneği, aynı test satırları. Tek makine sonuçları aynı JSON'da (spark_kiyasi_kasim).
  1) Spark MLlib GBTRegressor (Spark'ın kendi boosting'i)
  2) xgboost.spark.SparkXGBRegressor (tek makinedeki XGBoost'un Spark sürümü; ağaç sayısı tek makinedeki
     erken durdurmanın bulduğu sayı)
Spark ağaçları NaN'ı yönetemez: boş lag değerleri profile_veh ile doldurulur. Hedef log1p.

Girdi : data/processed/fold_kasim_egitim.parquet, fold_kasim_test.parquet, report/04_deney_model_kiyasi.json
Çıktı : report/04_step3_spark_gbt_metrics.json
"""
import json
import sys
import time
from pathlib import Path

from pyspark.ml.feature import VectorAssembler
from pyspark.ml.regression import GBTRegressor
from pyspark.sql import functions as F
from xgboost.spark import SparkXGBRegressor

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spark_session import get_spark

OUT_METRICS = Path("report/04_step3_spark_gbt_metrics.json")
OZ = ["hour", "day_of_week", "is_holiday", "is_school_open", "lag_1h", "lag_24h", "lag_168h", "profile_veh"]


def hazirla(df):
    for c in ("lag_1h", "lag_24h", "lag_168h"):
        df = df.withColumn(c, F.coalesce(F.col(c), F.col("profile_veh")))
    df = df.withColumn("label", F.log1p("y"))
    return VectorAssembler(inputCols=OZ, outputCol="features").transform(df)


def olc(model, test):
    pred = model.transform(test).select("y", F.greatest(F.expm1("prediction"), F.lit(0.0)).alias("p"))
    m = pred.agg(F.avg(F.abs(F.col("y") - F.col("p"))).alias("mae"),
                 (F.sum(F.abs(F.col("y") - F.col("p"))) / F.sum("y") * 100).alias("wape_pct")).collect()[0]
    return round(m["mae"], 3), round(m["wape_pct"], 2)


def main():
    t0 = time.perf_counter()
    tek = json.load(open("report/04_deney_model_kiyasi.json", encoding="utf-8"))["spark_kiyasi_kasim"]
    spark = get_spark("Ogr4_Step3_Spark", memory="6g")
    train = hazirla(spark.read.parquet("data/processed/fold_kasim_egitim.parquet")).cache()
    test = hazirla(spark.read.parquet("data/processed/fold_kasim_test.parquet")).cache()
    n_train, n_test = train.count(), test.count()
    print(f"eğitim {n_train:,} | test {n_test:,}", flush=True)

    out = {"deneme": "Haziran–Ekim ile eğit, Kasım'ı test et", "girdiler": OZ, "train_rows": n_train,
           "test_rows": n_test, "tek_makine": tek, "spark": {}}

    t = time.perf_counter()
    gbt = GBTRegressor(featuresCol="features", labelCol="label", maxIter=80, maxDepth=7, maxBins=64, stepSize=0.1,
                       subsamplingRate=0.8, seed=42).fit(train)
    fit = round(time.perf_counter() - t, 1)
    mae, wape = olc(gbt, test)
    out["spark"]["Spark MLlib GBT"] = {"mae": mae, "wape_pct": wape, "egitim_sn": fit,
                                       "params": {"maxIter": 80, "maxDepth": 7, "maxBins": 64, "stepSize": 0.1}}
    print("GBT", out["spark"]["Spark MLlib GBT"], flush=True)

    agac = tek["XGBoost (tek makine)"]["agac"]
    t = time.perf_counter()
    xgb = SparkXGBRegressor(features_col="features", label_col="label", n_estimators=agac, learning_rate=0.1,
                            max_depth=8, subsample=0.8, colsample_bytree=0.8, tree_method="hist", random_state=42,
                            num_workers=2).fit(train)
    fit = round(time.perf_counter() - t, 1)
    mae, wape = olc(xgb, test)
    out["spark"]["XGBoost (Spark)"] = {"mae": mae, "wape_pct": wape, "egitim_sn": fit, "agac": agac}
    print("XGBoost Spark", out["spark"]["XGBoost (Spark)"], flush=True)

    out["total_sec"] = round(time.perf_counter() - t0, 1)
    OUT_METRICS.write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(out, indent=2, ensure_ascii=False))
    spark.stop()


if __name__ == "__main__":
    main()
