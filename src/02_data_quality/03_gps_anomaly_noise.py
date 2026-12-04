import json
import sys
import time
from pathlib import Path

from pyspark.sql import Window
from pyspark.sql import functions as F

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spark_session import get_spark

IN_PARQUET = Path("data/processed/enriched_temporal.parquet")
LOOKUP_PARQUET = Path("data/reference/geohash_lookup.parquet")
OUT_METRICS = Path("report/02_step3_anomaly_metrics.json")


def main():
    t0 = time.perf_counter()
    spark = get_spark("Ogr2_Step3_GPS_Anomaly_Noise", memory="4g")

    df = spark.read.parquet(str(IN_PARQUET))
    df_lookup = spark.read.parquet(str(LOOKUP_PARQUET)).select("GEOHASH", "DISTRICT", "SIDE")
    total_rows = df.count()

    df = df.withColumn("speed_spread", F.col("MAXIMUM_SPEED") - F.col("MINIMUM_SPEED"))

    # 1. Global GPS hiz sicramasi ve spread esikleri
    th_row = (
        df.agg(
            F.sum((F.col("MAXIMUM_SPEED") > 130).cast("int")).alias("max_gt_130"),
            F.sum((F.col("MAXIMUM_SPEED") > 150).cast("int")).alias("max_gt_150"),
            F.sum((F.col("MAXIMUM_SPEED") > 180).cast("int")).alias("max_gt_180"),
            F.sum((F.col("MAXIMUM_SPEED") > 200).cast("int")).alias("max_gt_200"),
            F.sum((F.col("MAXIMUM_SPEED") > 220).cast("int")).alias("max_gt_220"),
            F.sum((F.col("AVERAGE_SPEED") > 120).cast("int")).alias("avg_gt_120"),
            F.sum((F.col("AVERAGE_SPEED") > 130).cast("int")).alias("avg_gt_130"),
            F.sum((F.col("AVERAGE_SPEED") > 150).cast("int")).alias("avg_gt_150"),
            F.sum((F.col("MINIMUM_SPEED") > 120).cast("int")).alias("min_gt_120"),
            F.sum((F.col("speed_spread") > 100).cast("int")).alias("spread_gt_100"),
            F.sum((F.col("speed_spread") > 120).cast("int")).alias("spread_gt_120"),
            F.sum((F.col("speed_spread") > 150).cast("int")).alias("spread_gt_150"),
            F.round(F.avg("speed_spread"), 2).alias("mean_spread"),
            F.expr("percentile_approx(MAXIMUM_SPEED, array(0.5, 0.90, 0.95, 0.99, 0.999))").alias("max_speed_quantiles"),
            F.expr("percentile_approx(AVERAGE_SPEED, array(0.01, 0.05, 0.5, 0.95, 0.99, 0.999))").alias("avg_speed_quantiles"),
        )
        .collect()[0]
        .asDict()
    )

    thresholds_pct = {
        k: {"count": int(v), "pct": round(int(v) * 100.0 / total_rows, 4)}
        for k, v in th_row.items()
        if k not in ("mean_spread", "max_speed_quantiles", "avg_speed_quantiles")
    }

    # 2. Aylik anomali trendi
    by_month = [
        r.asDict()
        for r in df.groupBy("year_month")
        .agg(
            F.count("*").alias("rows"),
            F.round(F.avg((F.col("MAXIMUM_SPEED") > 150).cast("double")) * 100, 3).alias("max_gt_150_pct"),
            F.round(F.avg((F.col("MAXIMUM_SPEED") > 200).cast("double")) * 100, 4).alias("max_gt_200_pct"),
            F.sum((F.col("MAXIMUM_SPEED") > 200).cast("int")).alias("max_gt_200_cnt"),
            F.sum((F.col("AVERAGE_SPEED") > 130).cast("int")).alias("avg_gt_130_cnt"),
            F.round(F.avg((F.col("speed_spread") > 120).cast("double")) * 100, 3).alias("spread_gt_120_pct"),
        )
        .orderBy("year_month")
        .collect()
    ]

    # 3. Saatlik anomali profili (00-23)
    by_hour = [
        r.asDict()
        for r in df.groupBy("hour")
        .agg(
            F.round(F.avg((F.col("MAXIMUM_SPEED") > 150).cast("double")) * 100, 3).alias("max_gt_150_pct"),
            F.round(F.avg((F.col("MAXIMUM_SPEED") > 200).cast("double")) * 100, 4).alias("max_gt_200_pct"),
            F.round(F.avg((F.col("AVERAGE_SPEED") > 130).cast("double")) * 100, 4).alias("avg_gt_130_pct"),
            F.round(F.avg("speed_spread"), 2).alias("mean_spread"),
        )
        .orderBy("hour")
        .collect()
    ]

    # 4. Ilce bazli GPS sicrama oranlari
    df_joined = df.join(F.broadcast(df_lookup), on="GEOHASH", how="left")
    by_district = [
        r.asDict()
        for r in df_joined.groupBy("DISTRICT", "SIDE")
        .agg(
            F.count("*").alias("rows"),
            F.sum((F.col("MAXIMUM_SPEED") > 200).cast("int")).alias("max_gt_200_cnt"),
            F.round(F.avg((F.col("MAXIMUM_SPEED") > 200).cast("double")) * 100, 4).alias("max_gt_200_pct"),
            F.round(F.avg((F.col("MAXIMUM_SPEED") > 150).cast("double")) * 100, 3).alias("max_gt_150_pct"),
            F.sum((F.col("AVERAGE_SPEED") > 130).cast("int")).alias("avg_gt_130_cnt"),
        )
        .orderBy(F.desc("max_gt_200_pct"))
        .collect()
    ]

    # 5. Dusuk orneklem gurultusu (hucrenin kendi saatlik ortalamasindan sapma ile!)
    w_cell_hour = Window.partitionBy("GEOHASH", "hour")
    v = F.col("NUMBER_OF_VEHICLES")
    veh_id = (
        F.when(v == 1, 1)
        .when(v <= 5, 2)
        .when(v <= 10, 3)
        .when(v <= 20, 4)
        .when(v <= 50, 5)
        .when(v <= 100, 6)
        .otherwise(7)
    )
    veh_lbl = (
        F.when(v == 1, "1 arac")
        .when(v <= 5, "2-5 arac")
        .when(v <= 10, "6-10 arac")
        .when(v <= 20, "11-20 arac")
        .when(v <= 50, "21-50 arac")
        .when(v <= 100, "51-100 arac")
        .otherwise("100+ arac")
    )

    df_dev = (
        df.withColumn("cell_hour_mean_speed", F.avg("AVERAGE_SPEED").over(w_cell_hour))
        .withColumn("abs_dev_from_cell_mean", F.abs(F.col("AVERAGE_SPEED") - F.col("cell_hour_mean_speed")))
        .withColumn("veh_bucket_id", veh_id)
        .withColumn("veh_bucket", veh_lbl)
    )

    low_sample_noise = [
        r.asDict()
        for r in df_dev.groupBy("veh_bucket_id", "veh_bucket")
        .agg(
            F.count("*").alias("rows"),
            F.round(F.count("*") * 100.0 / F.lit(total_rows), 3).alias("row_pct"),
            F.round(F.avg("AVERAGE_SPEED"), 2).alias("mean_avg_speed"),
            F.round(F.stddev("AVERAGE_SPEED"), 2).alias("global_std_speed"),
            F.round(F.avg("abs_dev_from_cell_mean"), 2).alias("mae_from_cell_hour_mean"),
            F.round(F.stddev("abs_dev_from_cell_mean"), 2).alias("std_dev_from_cell_mean"),
            F.round(F.avg((F.col("AVERAGE_SPEED") > 130).cast("double")) * 100, 4).alias("avg_gt_130_pct"),
            F.round(F.avg((F.col("AVERAGE_SPEED") < 10).cast("double")) * 100, 4).alias("avg_lt_10_pct"),
        )
        .orderBy("veh_bucket_id")
        .collect()
    ]

    elapsed_sec = round(time.perf_counter() - t0, 2)

    metrics = {
        "total_rows": total_rows,
        "elapsed_sec": elapsed_sec,
        "speed_anomaly_thresholds": thresholds_pct,
        "mean_speed_spread": th_row["mean_spread"],
        "max_speed_quantiles_p50_90_95_99_999": th_row["max_speed_quantiles"],
        "avg_speed_quantiles_p01_05_50_95_99_999": th_row["avg_speed_quantiles"],
        "monthly_anomaly_trend": by_month,
        "hourly_anomaly_profile": by_hour,
        "top10_anomaly_districts_max_gt_200": by_district[:10],
        "all_districts_anomalies": by_district,
        "low_sample_noise_by_vehicle_bucket": low_sample_noise,
    }

    OUT_METRICS.write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf-8")
    summary_print = {
        k: v for k, v in metrics.items()
        if k not in ("all_districts_anomalies", "hourly_anomaly_profile")
    }
    print("\n=== OGRENCI 2 - STEP 3 ANOMALY & NOISE METRICS (SUMMARY) ===")
    print(json.dumps(summary_print, indent=2, ensure_ascii=False))
    spark.stop()


if __name__ == "__main__":
    main()
