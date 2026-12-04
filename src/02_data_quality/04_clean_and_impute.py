import json
import shutil
import sys
import time
from pathlib import Path

from pyspark.sql import functions as F

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spark_session import get_spark

IN_PARQUET = Path("data/processed/enriched_temporal.parquet")
LOOKUP_PARQUET = Path("data/reference/geohash_lookup.parquet")
OUT_PARQUET = Path("data/processed/cleaned_traffic.parquet")
OUT_METRICS = Path("report/02_step4_cleaning_metrics.json")


def dir_size_mb(path: Path) -> float:
    return round(sum(p.stat().st_size for p in path.rglob("*") if p.is_file()) / (1024 * 1024), 2)


def main():
    t0 = time.perf_counter()
    spark = get_spark("Ogr2_Step4_Clean_And_Impute", memory="4g")

    df_raw = spark.read.parquet(str(IN_PARQUET))
    df_lookup = spark.read.parquet(str(LOOKUP_PARQUET)).select(
        "GEOHASH", "GEOHASH_5", "DISTRICT", "SIDE", "MATCH_TYPE"
    )

    # 1. Temizlik oncesi (ham) istatistikler
    before_stats = (
        df_raw.agg(
            F.count("*").alias("rows"),
            F.round(F.avg("AVERAGE_SPEED"), 3).alias("avg_speed_mean"),
            F.round(F.stddev("AVERAGE_SPEED"), 3).alias("avg_speed_std"),
            F.max("AVERAGE_SPEED").alias("avg_speed_max"),
            F.round(F.avg("MAXIMUM_SPEED"), 3).alias("max_speed_mean"),
            F.round(F.stddev("MAXIMUM_SPEED"), 3).alias("max_speed_std"),
            F.max("MAXIMUM_SPEED").alias("max_speed_max"),
            F.min("MINIMUM_SPEED").alias("min_speed_min"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 3).alias("veh_mean"),
        )
        .collect()[0]
        .asDict()
    )

    # 2. Uzamsal join + il disi filtreleme + GPS hiz kirpma + kalite bayraklari
    df_joined = df_raw.join(F.broadcast(df_lookup), on="GEOHASH", how="left")
    df_istanbul = df_joined.filter(F.col("SIDE") != "Il Disi")

    is_clipped = (
        (F.col("MAXIMUM_SPEED") > 180)
        | (F.col("AVERAGE_SPEED") > 130)
        | (F.col("MINIMUM_SPEED") == 0)
    )
    is_low_sample = F.col("NUMBER_OF_VEHICLES") <= 5

    quality_tier = (
        F.when(is_clipped & is_low_sample, "LOW_SAMPLE_AND_CLIPPED")
        .when(is_clipped, "CLIPPED")
        .when(is_low_sample, "LOW_SAMPLE")
        .otherwise("HIGH")
    )

    df_clean = (
        df_istanbul
        .withColumn("CLEAN_MIN_SPEED", F.greatest(F.col("MINIMUM_SPEED"), F.lit(1)))
        .withColumn("CLEAN_MAX_SPEED", F.least(F.col("MAXIMUM_SPEED"), F.lit(180)))
        .withColumn("CLEAN_AVG_SPEED", F.least(F.col("AVERAGE_SPEED"), F.lit(130)))
        .withColumn("CLEAN_AVG_SPEED", F.least(F.col("CLEAN_AVG_SPEED"), F.col("CLEAN_MAX_SPEED")))
        .withColumn("CLEAN_MIN_SPEED", F.least(F.col("CLEAN_MIN_SPEED"), F.col("CLEAN_AVG_SPEED")))
        .withColumn("is_speed_clipped", is_clipped)
        .withColumn("is_low_sample", is_low_sample)
        .withColumn("quality_tier", quality_tier)
    )

    if OUT_PARQUET.exists():
        shutil.rmtree(OUT_PARQUET)

    (
        df_clean.repartition("year_month")
        .write.mode("overwrite")
        .partitionBy("year_month")
        .option("compression", "snappy")
        .parquet(str(OUT_PARQUET))
    )
    clean_write_sec = round(time.perf_counter() - t0, 2)

    # 3. Temizlik sonrasi istatistikler ve kalite katmani dagilimi
    t1 = time.perf_counter()
    df_out = spark.read.parquet(str(OUT_PARQUET))
    after_stats = (
        df_out.agg(
            F.count("*").alias("rows"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 3).alias("avg_speed_mean"),
            F.round(F.stddev("CLEAN_AVG_SPEED"), 3).alias("avg_speed_std"),
            F.max("CLEAN_AVG_SPEED").alias("avg_speed_max"),
            F.round(F.avg("CLEAN_MAX_SPEED"), 3).alias("max_speed_mean"),
            F.round(F.stddev("CLEAN_MAX_SPEED"), 3).alias("max_speed_std"),
            F.max("CLEAN_MAX_SPEED").alias("max_speed_max"),
            F.min("CLEAN_MIN_SPEED").alias("min_speed_min"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 3).alias("veh_mean"),
            F.sum(F.col("is_speed_clipped").cast("int")).alias("clipped_rows"),
            F.sum(F.col("is_low_sample").cast("int")).alias("low_sample_rows"),
        )
        .collect()[0]
        .asDict()
    )

    tier_dist = [
        r.asDict()
        for r in df_out.groupBy("quality_tier")
        .agg(
            F.count("*").alias("rows"),
            F.round(F.count("*") * 100.0 / F.lit(after_stats["rows"]), 3).alias("pct"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
        )
        .orderBy(F.desc("rows"))
        .collect()
    ]

    # 4. Imputation (Eksik Doldurma) Dogrulama Testi (%2 rastgele maskeleme)
    t2 = time.perf_counter()
    train_df, test_df = df_out.select("GEOHASH", "is_weekend", "hour", "CLEAN_AVG_SPEED").randomSplit([0.98, 0.02], seed=42)

    # Yontem A: Sadece GEOHASH ortalamasi
    imp_geo = train_df.groupBy("GEOHASH").agg(F.avg("CLEAN_AVG_SPEED").alias("pred_geo"))
    # Yontem B: (GEOHASH, is_weekend, hour) uzamsal-zamansal ortalama
    imp_st = train_df.groupBy("GEOHASH", "is_weekend", "hour").agg(F.avg("CLEAN_AVG_SPEED").alias("pred_st"))

    eval_df = (
        test_df
        .join(imp_geo, on="GEOHASH", how="left")
        .join(imp_st, on=["GEOHASH", "is_weekend", "hour"], how="left")
        .withColumn("pred_st_filled", F.coalesce("pred_st", "pred_geo"))
        .filter(F.col("pred_geo").isNotNull())
    )

    imp_res = (
        eval_df.agg(
            F.count("*").alias("masked_test_rows"),
            F.round(F.avg(F.abs(F.col("CLEAN_AVG_SPEED") - F.col("pred_geo"))), 3).alias("method_a_geo_mae"),
            F.round(F.sqrt(F.avg(F.pow(F.col("CLEAN_AVG_SPEED") - F.col("pred_geo"), 2))), 3).alias("method_a_geo_rmse"),
            F.round(F.avg(F.abs(F.col("CLEAN_AVG_SPEED") - F.col("pred_st_filled"))), 3).alias("method_b_st_mae"),
            F.round(F.sqrt(F.avg(F.pow(F.col("CLEAN_AVG_SPEED") - F.col("pred_st_filled"), 2))), 3).alias("method_b_st_rmse"),
        )
        .collect()[0]
        .asDict()
    )
    imp_res["mae_improvement_pct"] = round(
        (1 - imp_res["method_b_st_mae"] / imp_res["method_a_geo_mae"]) * 100, 2
    )
    imp_res["rmse_improvement_pct"] = round(
        (1 - imp_res["method_b_st_rmse"] / imp_res["method_a_geo_rmse"]) * 100, 2
    )
    imp_sec = round(time.perf_counter() - t2, 2)
    stats_sec = round(time.perf_counter() - t1 - imp_sec, 2)

    removed_outside_rows = before_stats["rows"] - after_stats["rows"]

    metrics = {
        "timings_sec": {
            "clean_and_write_parquet": clean_write_sec,
            "post_clean_stats": round(max(stats_sec, 0.0), 2),
            "imputation_validation": imp_sec,
        },
        "output_parquet_size_mb": dir_size_mb(OUT_PARQUET),
        "output_columns": df_out.columns,
        "cleaning_rules": {
            "removed_outside_istanbul_rows": removed_outside_rows,
            "removed_outside_istanbul_pct": round(removed_outside_rows * 100.0 / before_stats["rows"], 3),
            "max_speed_cap_kmh": 180,
            "avg_speed_cap_kmh": 130,
            "min_speed_floor_kmh": 1,
            "low_sample_threshold_vehicles": 5,
        },
        "before_cleaning": before_stats,
        "after_cleaning": after_stats,
        "quality_tier_distribution": tier_dist,
        "imputation_benchmark": imp_res,
    }

    OUT_METRICS.write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf-8")
    print("\n=== OGRENCI 2 - STEP 4 CLEANING & IMPUTATION METRICS ===")
    print(json.dumps(metrics, indent=2, ensure_ascii=False))
    spark.stop()


if __name__ == "__main__":
    main()
