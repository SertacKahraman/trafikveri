import json
import shutil
import sys
import time
from pathlib import Path

from pyspark.sql import DataFrame, functions as F

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from partial_hours import detect_partial_hours, hourly_profile
from spark_session import get_spark

IN_PARQUET = Path("data/processed/enriched_temporal.parquet")
LOOKUP_PARQUET = Path("data/reference/geohash_lookup.parquet")
OUT_PARQUET = Path("data/processed/cleaned_traffic.parquet")
OUT_METRICS = Path("report/02_step4_cleaning_metrics.json")

RURAL_HIGH_MISSING_DISTRICTS = ["Şile", "Sarıyer", "Arnavutköy", "Çatalca", "Beykoz"]


def dir_size_mb(path: Path) -> float:
    return round(sum(p.stat().st_size for p in path.rglob("*") if p.is_file()) / (1024 * 1024), 2)


def evaluate_imputation(train_df: DataFrame, test_df: DataFrame, label: str) -> dict:
    """Yontem A (GEOHASH) vs Yontem B (GEOHASH + is_weekend + is_holiday + hour) — Hiz ve Arac Sayisi."""
    imp_geo = train_df.groupBy("GEOHASH").agg(
        F.avg("CLEAN_AVG_SPEED").alias("p_geo_spd"),
        F.avg("NUMBER_OF_VEHICLES").alias("p_geo_veh"),
    )
    imp_st_base = train_df.groupBy("GEOHASH", "is_weekend", "hour").agg(
        F.avg("CLEAN_AVG_SPEED").alias("p_st0_spd"),
        F.avg("NUMBER_OF_VEHICLES").alias("p_st0_veh"),
    )
    imp_st_hol = train_df.groupBy("GEOHASH", "is_weekend", "is_holiday", "hour").agg(
        F.avg("CLEAN_AVG_SPEED").alias("p_st1_spd"),
        F.avg("NUMBER_OF_VEHICLES").alias("p_st1_veh"),
    )

    ev = (
        test_df
        .join(imp_geo, on="GEOHASH", how="left")
        .join(imp_st_base, on=["GEOHASH", "is_weekend", "hour"], how="left")
        .join(imp_st_hol, on=["GEOHASH", "is_weekend", "is_holiday", "hour"], how="left")
        .withColumn("p_b_spd", F.coalesce("p_st1_spd", "p_st0_spd", "p_geo_spd"))
        .withColumn("p_b_veh", F.coalesce("p_st1_veh", "p_st0_veh", "p_geo_veh"))
        .filter(F.col("p_geo_spd").isNotNull())
    )

    res = (
        ev.agg(
            F.count("*").alias("test_rows"),
            F.round(F.avg(F.abs(F.col("CLEAN_AVG_SPEED") - F.col("p_geo_spd"))), 3).alias("speed_a_mae"),
            F.round(F.sqrt(F.avg(F.pow(F.col("CLEAN_AVG_SPEED") - F.col("p_geo_spd"), 2))), 3).alias("speed_a_rmse"),
            F.round(F.avg(F.abs(F.col("CLEAN_AVG_SPEED") - F.col("p_b_spd"))), 3).alias("speed_b_mae"),
            F.round(F.sqrt(F.avg(F.pow(F.col("CLEAN_AVG_SPEED") - F.col("p_b_spd"), 2))), 3).alias("speed_b_rmse"),
            F.round(F.avg(F.abs(F.col("NUMBER_OF_VEHICLES") - F.col("p_geo_veh"))), 3).alias("veh_a_mae"),
            F.round(F.sqrt(F.avg(F.pow(F.col("NUMBER_OF_VEHICLES") - F.col("p_geo_veh"), 2))), 3).alias("veh_a_rmse"),
            F.round(F.avg(F.abs(F.col("NUMBER_OF_VEHICLES") - F.col("p_b_veh"))), 3).alias("veh_b_mae"),
            F.round(F.sqrt(F.avg(F.pow(F.col("NUMBER_OF_VEHICLES") - F.col("p_b_veh"), 2))), 3).alias("veh_b_rmse"),
        )
        .collect()[0]
        .asDict()
    )

    res["scenario"] = label
    res["speed_mae_improvement_pct"] = round((1 - res["speed_b_mae"] / res["speed_a_mae"]) * 100, 2)
    res["speed_rmse_improvement_pct"] = round((1 - res["speed_b_rmse"] / res["speed_a_rmse"]) * 100, 2)
    res["veh_mae_improvement_pct"] = round((1 - res["veh_b_mae"] / res["veh_a_mae"]) * 100, 2)
    res["veh_rmse_improvement_pct"] = round((1 - res["veh_b_rmse"] / res["veh_a_rmse"]) * 100, 2)
    return res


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
    # NOT: Eksik saat/hucreler icin sentetik satir EKLENMEZ. Iki ayri gerekce (bkz. imputation_policy):
    # 95 sistemik kesinti saati = olcum yok (MNAR degil); 338.674 hucre boslugu = MNAR (arac yok, hiz tanimsiz).
    df_joined = df_raw.join(F.broadcast(df_lookup), on="GEOHASH", how="left")
    df_istanbul = df_joined.filter(F.col("SIDE") != "Il Disi")

    # Gizli kismi kesinti saatleri (src/partial_hours.py): satirlar tutulur ama bayraklanir
    partial_hours = detect_partial_hours(hourly_profile(df_raw))
    partial_ts = [p["date_time"] for p in partial_hours]
    is_partial_hour = F.date_format("DATE_TIME", "yyyy-MM-dd HH:mm").isin(partial_ts) if partial_ts else F.lit(False)

    is_clipped = (
        (F.col("MAXIMUM_SPEED") > 180)
        | (F.col("AVERAGE_SPEED") > 130)
        | (F.col("MINIMUM_SPEED") == 0)
    )
    is_low_sample = F.col("NUMBER_OF_VEHICLES") <= 5

    quality_tier = (
        F.when(is_partial_hour, "PARTIAL_HOUR")
        .when(is_clipped & is_low_sample, "LOW_SAMPLE_AND_CLIPPED")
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
        .withColumn("is_partial_hour", is_partial_hour)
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

    # 3. Temizlik sonrasi istatistikler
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
            F.sum(F.col("is_partial_hour").cast("int")).alias("partial_hour_rows"),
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
    post_stats_sec = round(time.perf_counter() - t1, 2)

    # 4. 3 Senaryolu Gercekci Imputation Dogrulama Testi (Hiz + Arac Sayisi)
    # Kismi kesinti saatleri ne egitimde ne testte kullanilir (bozuk hedef degeri).
    t2 = time.perf_counter()
    base_cols = df_out.filter(~F.col("is_partial_hour")).select(
        "DATE_TIME", "GEOHASH", "DISTRICT", "is_weekend", "is_holiday", "hour",
        "CLEAN_AVG_SPEED", "NUMBER_OF_VEHICLES",
    )

    # Senaryo 1: Rastgele %2 maskeleme (MCAR - iyimser ust sinir)
    tr_mcar, te_mcar = base_cols.randomSplit([0.98, 0.02], seed=42)
    res_mcar = evaluate_imputation(tr_mcar, te_mcar, "mcar_random_2pct")

    # Senaryo 2: 48 saatlik tam gun blok kesinti simulasyonu (2024-10-15..16)
    is_block = (F.col("DATE_TIME") >= "2024-10-15 00:00:00") & (F.col("DATE_TIME") <= "2024-10-16 23:00:00")
    tr_blk = base_cols.filter(~is_block)
    te_blk = base_cols.filter(is_block)
    res_block = evaluate_imputation(tr_blk, te_blk, "block_outage_48h_oct15_16")

    # Senaryo 3: Gece (00-05) & kirsal yuksek eksikli ilceler (MNAR alt kumesi)
    te_mnar = te_mcar.filter((F.col("hour") <= 5) & (F.col("DISTRICT").isin(RURAL_HIGH_MISSING_DISTRICTS)))
    res_mnar = evaluate_imputation(tr_mcar, te_mnar, "mnar_night_00_05_rural")

    imp_sec = round(time.perf_counter() - t2, 2)
    removed_outside_rows = before_stats["rows"] - after_stats["rows"]

    metrics = {
        "timings_sec": {
            "clean_and_write_parquet": clean_write_sec,
            "post_clean_stats": post_stats_sec,
            "imputation_3_scenarios": imp_sec,
        },
        "output_parquet_size_mb": dir_size_mb(OUT_PARQUET),
        "output_columns": df_out.columns,
        "synthetic_rows_added": 0,
        "imputation_policy": {
            "summary": "cleaned_traffic.parquet icine sentetik doldurulmus satir YAZILMAMISTIR (synthetic_rows_added = 0).",
            "systemic_outage_hours": (
                "95 sistemik kesinti saati (14 Haz 24s, 25-26 Haz 48s, 7-10 Agu aksamlari 23s) ve "
                f"{len(partial_hours)} gizli kismi kesinti saati: tum sehir ayni anda olcum disi kalmistir. "
                "Bu MNAR degil, veri toplama kesintisidir; 72 saatlik tam gun bloklarini ortalamayla doldurmak "
                "veri uydurmak olur. Bosluk olarak birakilir (kismi saatler is_partial_hour ile bayraklanir), "
                "modellemede maskelenir."
            ),
            "cell_gaps": (
                "Aktif saatlerdeki 338.674 hucre boslugu MNAR'dir: gece/kirsal hucrelerden arac gecmemistir ve "
                "arac yokken hiz tanimsizdir. Ortalamayla doldurmak gece/kirsal trafigi oldugundan yogun gosterir; "
                "doldurulmaz."
            ),
            "imputation_test": (
                "3 senaryolu test yalnizca bir YONTEM KARSILASTIRMASIDIR: tahminler hicbir dosyaya yazilmaz, "
                "cleaned_traffic.parquet'i degistirmez."
            ),
        },
        "cleaning_rules": {
            "removed_outside_istanbul_rows": removed_outside_rows,
            "removed_outside_istanbul_pct": round(removed_outside_rows * 100.0 / before_stats["rows"], 3),
            "max_speed_cap_kmh": 180,
            "avg_speed_cap_kmh": 130,
            "min_speed_floor_kmh": 1,
            "low_sample_threshold_vehicles": 5,
            "partial_hours_flagged": len(partial_hours),
            "partial_hours": partial_ts,
        },
        "before_cleaning": before_stats,
        "after_cleaning": after_stats,
        "quality_tier_distribution": tier_dist,
        "imputation_benchmarks": {
            "mcar_random_2pct": res_mcar,
            "block_outage_48h": res_block,
            "mnar_night_rural": res_mnar,
        },
    }

    OUT_METRICS.write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf-8")
    print("\n=== OGRENCI 2 - STEP 4 UPDATED (3 SCENARIOS x 2 TARGETS) ===")
    print(json.dumps({
        "output_parquet_size_mb": metrics["output_parquet_size_mb"],
        "num_columns": len(metrics["output_columns"]),
        "synthetic_rows_added": 0,
        "timings_sec": metrics["timings_sec"],
        "imputation_benchmarks": metrics["imputation_benchmarks"],
    }, indent=2, ensure_ascii=False))
    spark.stop()


if __name__ == "__main__":
    main()
