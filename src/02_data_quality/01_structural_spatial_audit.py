import json
import sys
import time
from pathlib import Path

from pyspark.sql import functions as F

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spark_session import get_spark

IN_PARQUET = Path("data/processed/enriched_temporal.parquet")
LOOKUP_PARQUET = Path("data/reference/geohash_lookup.parquet")
OUT_METRICS = Path("report/02_step1_structural_metrics.json")

CORE_COLS = [
    "DATE_TIME", "LATITUDE", "LONGITUDE", "GEOHASH",
    "MINIMUM_SPEED", "MAXIMUM_SPEED", "AVERAGE_SPEED", "NUMBER_OF_VEHICLES",
]


def main():
    t0 = time.perf_counter()
    spark = get_spark("Ogr2_Step1_Structural_Spatial_Audit", memory="4g")

    df = spark.read.parquet(str(IN_PARQUET))
    df_lookup = spark.read.parquet(str(LOOKUP_PARQUET))
    total_rows = df.count()

    # 1. Null kontrolleri
    null_counts = (
        df.select([F.sum(F.col(c).isNull().cast("int")).alias(c) for c in CORE_COLS])
        .collect()[0]
        .asDict()
    )

    # 2. Yinelenen (DATE_TIME, GEOHASH) kayit kontrolu
    dup_groups = df.groupBy("DATE_TIME", "GEOHASH").count().filter(F.col("count") > 1)
    duplicate_key_groups = dup_groups.count()
    duplicate_extra_rows = (
        dup_groups.agg(F.coalesce(F.sum(F.col("count") - 1), F.lit(0)).alias("extra")).collect()[0]["extra"]
    )

    # 3. Mantiksal ve alan (domain) tutarlilik kontrolleri
    logic_row = (
        df.agg(
            F.sum((F.col("MINIMUM_SPEED") < 0).cast("int")).alias("neg_min_speed"),
            F.sum((F.col("MAXIMUM_SPEED") < 0).cast("int")).alias("neg_max_speed"),
            F.sum((F.col("AVERAGE_SPEED") < 0).cast("int")).alias("neg_avg_speed"),
            F.sum((F.col("MINIMUM_SPEED") == 0).cast("int")).alias("zero_min_speed"),
            F.sum((F.col("AVERAGE_SPEED") == 0).cast("int")).alias("zero_avg_speed"),
            F.sum((F.col("MINIMUM_SPEED") > F.col("MAXIMUM_SPEED")).cast("int")).alias("min_gt_max"),
            F.sum(((F.col("AVERAGE_SPEED") < F.col("MINIMUM_SPEED")) | (F.col("AVERAGE_SPEED") > F.col("MAXIMUM_SPEED"))).cast("int")).alias("avg_out_of_min_max"),
            F.sum((F.col("NUMBER_OF_VEHICLES") <= 0).cast("int")).alias("zero_or_neg_vehicles"),
            F.sum((F.length("GEOHASH") != 6).cast("int")).alias("geohash_len_not_6"),
            F.min("MINIMUM_SPEED").alias("global_min_speed_min"),
            F.max("MAXIMUM_SPEED").alias("global_max_speed_max"),
            F.min("AVERAGE_SPEED").alias("global_avg_speed_min"),
            F.max("AVERAGE_SPEED").alias("global_avg_speed_max"),
            F.min("NUMBER_OF_VEHICLES").alias("global_veh_min"),
            F.max("NUMBER_OF_VEHICLES").alias("global_veh_max"),
            F.round(F.min("LATITUDE"), 6).alias("lat_min"),
            F.round(F.max("LATITUDE"), 6).alias("lat_max"),
            F.round(F.min("LONGITUDE"), 6).alias("lon_min"),
            F.round(F.max("LONGITUDE"), 6).alias("lon_max"),
        )
        .collect()[0]
        .asDict()
    )

    # 4. Ay bazli yapisal ozet
    by_month = [
        r.asDict()
        for r in df.groupBy("year_month")
        .agg(
            F.count("*").alias("rows"),
            F.sum((F.col("MINIMUM_SPEED") == 0).cast("int")).alias("zero_min_speed"),
            F.min("MINIMUM_SPEED").alias("min_speed_floor"),
            F.max("MAXIMUM_SPEED").alias("max_speed_ceil"),
            F.max("AVERAGE_SPEED").alias("avg_speed_ceil"),
            F.max("NUMBER_OF_VEHICLES").alias("max_vehicles"),
        )
        .orderBy("year_month")
        .collect()
    ]

    # 5. Uzamsal sinir kalitesi (MATCH_TYPE ve SIDE bazinda)
    df_joined = df.join(
        F.broadcast(df_lookup.select("GEOHASH", "DISTRICT", "SIDE", "MATCH_TYPE", "NEAREST_KM")),
        on="GEOHASH",
        how="left",
    )

    spatial_match_summary = [
        r.asDict()
        for r in df_joined.groupBy("MATCH_TYPE")
        .agg(
            F.countDistinct("GEOHASH").alias("geohashes"),
            F.count("*").alias("rows"),
            F.round(F.count("*") * 100.0 / F.lit(total_rows), 3).alias("row_pct"),
            F.round(F.avg("AVERAGE_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.round(F.max("NEAREST_KM"), 3).alias("max_dist_km"),
        )
        .orderBy(F.desc("rows"))
        .collect()
    ]

    # Il disi 42 geohash ozeti (en uzak 10 nokta + bolge ozeti)
    outside_df = df_lookup.filter(F.col("MATCH_TYPE") == "outside_istanbul")
    outside_summary = outside_df.agg(
        F.count("*").alias("geohash_count"),
        F.round(F.min("NEAREST_KM"), 2).alias("min_km_outside"),
        F.round(F.max("NEAREST_KM"), 2).alias("max_km_outside"),
        F.round(F.avg("NEAREST_KM"), 2).alias("avg_km_outside"),
        F.round(F.min("LATITUDE"), 4).alias("lat_min"),
        F.round(F.max("LATITUDE"), 4).alias("lat_max"),
        F.round(F.min("LONGITUDE"), 4).alias("lon_min"),
        F.round(F.max("LONGITUDE"), 4).alias("lon_max"),
    ).collect()[0].asDict()

    outside_top10_farthest = [
        r.asDict()
        for r in outside_df.select("GEOHASH", "LATITUDE", "LONGITUDE", "NEAREST_KM", "OBS_COUNT_6M")
        .orderBy(F.desc("NEAREST_KM"))
        .limit(10)
        .collect()
    ]

    elapsed_sec = round(time.perf_counter() - t0, 2)

    metrics = {
        "total_rows": total_rows,
        "elapsed_sec": elapsed_sec,
        "null_counts": null_counts,
        "duplicates": {
            "duplicate_key_groups": duplicate_key_groups,
            "duplicate_extra_rows": int(duplicate_extra_rows),
        },
        "logic_and_domain_checks": logic_row,
        "monthly_structural_summary": by_month,
        "spatial_boundary_summary": spatial_match_summary,
        "outside_istanbul_detail": {
            "summary": outside_summary,
            "top10_farthest_geohashes": outside_top10_farthest,
        },
    }

    OUT_METRICS.parent.mkdir(parents=True, exist_ok=True)
    OUT_METRICS.write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf-8")
    print("\n=== OGRENCI 2 - STEP 1 METRICS ===")
    print(json.dumps(metrics, indent=2, ensure_ascii=False))
    spark.stop()


if __name__ == "__main__":
    main()
