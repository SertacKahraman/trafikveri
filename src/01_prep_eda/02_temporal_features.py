import json
import sys
import time
from pathlib import Path

from pyspark.sql import functions as F

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spark_session import get_spark

IN_PARQUET = Path("data/processed/base_traffic.parquet")
OUT_PARQUET = Path("data/processed/enriched_temporal.parquet")
METRICS_PATH = Path("report/01_step3_temporal_metrics.json")


def dir_size_mb(path: Path) -> float:
    return round(sum(p.stat().st_size for p in path.rglob("*") if p.is_file()) / (1024 * 1024), 2)


def main():
    spark = get_spark("Step3_Temporal_Features", memory="4g")
    t0 = time.perf_counter()

    df = spark.read.parquet(str(IN_PARQUET))

    # ISO day_of_week: 1=Pazartesi ... 7=Pazar
    iso_dow = ((F.dayofweek("DATE_TIME") + 5) % 7) + 1

    day_name_expr = (
        F.when(iso_dow == 1, "Pazartesi")
        .when(iso_dow == 2, "Sali")
        .when(iso_dow == 3, "Carsamba")
        .when(iso_dow == 4, "Persembe")
        .when(iso_dow == 5, "Cuma")
        .when(iso_dow == 6, "Cumartesi")
        .otherwise("Pazar")
    )

    m = F.month("DATE_TIME")
    season_expr = (
        F.when(m.isin(12, 1, 2), "Kis")
        .when(m.isin(3, 4, 5), "Ilkbahar")
        .when(m.isin(6, 7, 8), "Yaz")
        .otherwise("Sonbahar")
    )

    h = F.hour("DATE_TIME")
    time_slot_expr = (
        F.when((h >= 0) & (h <= 5), "Gece (00-05)")
        .when((h >= 6) & (h <= 9), "Sabah Pik (06-09)")
        .when((h >= 10) & (h <= 15), "Gunduz (10-15)")
        .when((h >= 16) & (h <= 20), "Aksam Pik (16-20)")
        .otherwise("Aksam (21-23)")
    )

    df_enriched = (
        df.withColumn("year", F.year("DATE_TIME"))
        .withColumn("month", m)
        .withColumn("day", F.dayofmonth("DATE_TIME"))
        .withColumn("hour", h)
        .withColumn("day_of_week", iso_dow)
        .withColumn("day_name", day_name_expr)
        .withColumn("is_weekend", iso_dow >= 6)
        .withColumn("season", season_expr)
        .withColumn("time_slot", time_slot_expr)
    )

    (
        df_enriched.repartition("year_month")
        .write.mode("overwrite")
        .partitionBy("year_month")
        .option("compression", "snappy")
        .parquet(str(OUT_PARQUET))
    )
    enrich_sec = round(time.perf_counter() - t0, 2)

    # Dogrulama ve sunum ozetleri
    t1 = time.perf_counter()
    df_out = spark.read.parquet(str(OUT_PARQUET))
    total_rows = df_out.count()

    new_cols = ["year", "month", "day", "hour", "day_of_week", "day_name", "is_weekend", "season", "time_slot"]
    null_checks = df_out.select([F.sum(F.col(c).isNull().cast("int")).alias(c) for c in new_cols]).collect()[0].asDict()

    by_time_slot = [
        r.asDict()
        for r in df_out.groupBy("time_slot")
        .agg(
            F.count("*").alias("rows"),
            F.round(F.avg("AVERAGE_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
        )
        .orderBy("avg_speed")
        .collect()
    ]

    by_weekend = [
        r.asDict()
        for r in df_out.groupBy("is_weekend")
        .agg(
            F.count("*").alias("rows"),
            F.round(F.avg("AVERAGE_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
        )
        .orderBy("is_weekend")
        .collect()
    ]

    by_season = [
        r.asDict()
        for r in df_out.groupBy("season")
        .agg(
            F.count("*").alias("rows"),
            F.round(F.avg("AVERAGE_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
        )
        .orderBy("avg_speed")
        .collect()
    ]

    by_dow = [
        r.asDict()
        for r in df_out.groupBy("day_of_week", "day_name")
        .agg(
            F.count("*").alias("rows"),
            F.round(F.avg("AVERAGE_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
        )
        .orderBy("day_of_week")
        .collect()
    ]
    agg_sec = round(time.perf_counter() - t1, 2)

    metrics = {
        "input_size_mb": dir_size_mb(IN_PARQUET),
        "output_size_mb": dir_size_mb(OUT_PARQUET),
        "added_columns": new_cols,
        "total_columns": len(df_out.columns),
        "total_rows": total_rows,
        "enrichment_write_sec": enrich_sec,
        "summary_queries_sec": agg_sec,
        "null_checks": null_checks,
        "by_time_slot": by_time_slot,
        "by_weekend": by_weekend,
        "by_season": by_season,
        "by_day_of_week": by_dow,
    }

    METRICS_PATH.write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf-8")
    print("\n=== STEP 3 TEMPORAL METRICS ===")
    print(json.dumps(metrics, indent=2, ensure_ascii=False))
    spark.stop()


if __name__ == "__main__":
    main()
