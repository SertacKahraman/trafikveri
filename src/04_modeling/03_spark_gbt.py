"""
Öğrenci 4 / Adım 3: Spark MLlib GBTRegressor (ölçeklenebilir teknoloji gösterimi), ufuk = 1 saat.

LightGBM (02_train_models.py) tek makinede doğruluk referansı; bu betik aynı problemi Spark MLlib ile çözer.
Eğitim, eğitim satırlarının %SAMPLE'ı üzerinde yapılır (yerel makine belleği/süresi); DEĞERLENDİRME tüm test satırlarında.
Ayrım, hedef (log1p) ve metrikler 02_train_models.py ile aynıdır, böylece sonuçlar karşılaştırılabilir.
Spark ağaçları NaN'ı yönetemez: boş lag/rolling değerleri profile_veh ile doldurulur (imputed bayrakları zaten özellikte).

Girdi : data/processed/model_panel.parquet
Çıktı : report/04_step3_spark_gbt_metrics.json
"""
import json
import sys
import time
from pathlib import Path

from pyspark.ml import Pipeline
from pyspark.ml.feature import StringIndexer, VectorAssembler
from pyspark.ml.regression import GBTRegressor
from pyspark.sql import functions as F

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spark_session import get_spark

PANEL = "data/processed/model_panel.parquet"
OUT_METRICS = Path("report/04_step3_spark_gbt_metrics.json")
SAMPLE = 0.15
NUM = ["hour", "day_of_week", "is_weekend", "is_holiday", "is_school_open", "lag_1h", "lag_2h", "lag_3h", "lag_24h",
       "lag_168h", "roll_mean_3h", "roll_mean_24h", "roll_obs_24h", "profile_veh", "lag_1h_imputed", "lag_2h_imputed",
       "lag_3h_imputed", "lag_24h_imputed", "lag_168h_imputed"]


def main():
    t0 = time.perf_counter()
    spark = get_spark("Ogr4_Step3_Spark_GBT", memory="6g")
    df = spark.read.parquet(PANEL).filter(~F.col("is_missing"))
    for c in ("lag_1h", "lag_2h", "lag_3h", "lag_24h", "lag_168h", "roll_mean_3h", "roll_mean_24h"):
        df = df.withColumn(c, F.coalesce(F.col(c), F.col("profile_veh")))
    df = df.withColumn("roll_obs_24h", F.coalesce(F.col("roll_obs_24h"), F.lit(0)))
    for c in ("is_weekend", "is_holiday", "is_school_open"):
        df = df.withColumn(c, F.col(c).cast("int"))
    # lag satırı hiç olmayan ilk saatlerde bayrak boş; değer profille doldurulduğu için "doldurulmuş" (1) sayılır
    for c in ("lag_1h_imputed", "lag_2h_imputed", "lag_3h_imputed", "lag_24h_imputed", "lag_168h_imputed"):
        df = df.withColumn(c, F.coalesce(F.col(c).cast("int"), F.lit(1)))
    df = df.withColumn("label", F.log1p("y"))

    train = df.filter((F.col("split") == "train") & ~F.col("is_gap")).sample(False, SAMPLE, seed=42)
    test = df.filter(F.col("split") == "test")
    n_train, n_test = train.count(), test.count()
    print(f"eğitim örneği {n_train:,} (%{SAMPLE * 100:.0f}) | test {n_test:,}")

    idx = [StringIndexer(inputCol=c, outputCol=f"{c}_idx", handleInvalid="keep") for c in ("DISTRICT", "SIDE")]
    asm = VectorAssembler(inputCols=NUM + ["DISTRICT_idx", "SIDE_idx"], outputCol="features")
    gbt = GBTRegressor(featuresCol="features", labelCol="label", maxIter=80, maxDepth=7, maxBins=64, stepSize=0.1,
                       subsamplingRate=0.8, seed=42)

    t1 = time.perf_counter()
    model = Pipeline(stages=idx + [asm, gbt]).fit(train)
    fit_sec = round(time.perf_counter() - t1, 1)
    print(f"eğitim: {fit_sec} sn")

    t2 = time.perf_counter()
    pred = model.transform(test).select("y", F.greatest(F.expm1("prediction"), F.lit(0.0)).alias("p"))
    m = pred.agg(
        F.avg(F.abs(F.col("y") - F.col("p"))).alias("mae"),
        F.sqrt(F.avg(F.pow(F.col("y") - F.col("p"), 2))).alias("rmse"),
        (F.sum(F.abs(F.col("y") - F.col("p"))) / F.sum("y") * 100).alias("wape_pct"),
        F.sum(F.pow(F.col("y") - F.col("p"), 2)).alias("sse"),
        F.var_pop("y").alias("var_y"), F.count("*").alias("n"),
    ).collect()[0].asDict()
    m["r2"] = 1 - m["sse"] / (m["var_y"] * m["n"])
    predict_sec = round(time.perf_counter() - t2, 1)
    out = {"model": "Spark MLlib GBTRegressor", "params": {"maxIter": 80, "maxDepth": 7, "maxBins": 64, "stepSize": 0.1},
           "train_sample_fraction": SAMPLE, "train_rows": n_train, "test_rows": n_test,
           "mae": round(m["mae"], 3), "rmse": round(m["rmse"], 3), "wape_pct": round(m["wape_pct"], 2),
           "r2": round(m["r2"], 4), "fit_sec": fit_sec, "predict_and_eval_sec": predict_sec,
           "total_sec": round(time.perf_counter() - t0, 1)}
    OUT_METRICS.write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(out, indent=2, ensure_ascii=False))
    spark.stop()


if __name__ == "__main__":
    main()
