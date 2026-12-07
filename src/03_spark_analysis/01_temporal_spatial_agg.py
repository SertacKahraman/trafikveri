"""
Ogrenci 3 / Adim 1: PySpark GroupBy & Zamansal-Uzamsal Agregasyon Analizi

Girdi : data/processed/cleaned_traffic.parquet (10.048.041 satir, 32 sutun, 6 partition)
Politika:
  - Kismi kesinti saatleri (is_partial_hour == True; 9 gizli kismi kesinti saati, 16.160 satir)
    analizlerden haric tutulur (analiz edilen: 10.031.881 satir).
  - Hiz metrigi olarak GPS sicramalari kirpilmis CLEAN_AVG_SPEED sutunu kullanilir.
Cikti : report/03_step1_temporal_spatial.json
"""
import json
import sys
import time
from pathlib import Path

from pyspark.sql import functions as F

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spark_session import get_spark

IN_PARQUET = Path("data/processed/cleaned_traffic.parquet")
OUT_JSON = Path("report/03_step1_temporal_spatial.json")

TIME_SLOT_ORDER = {
    "Gece (00-05)": 1,
    "Sabah Pik (06-09)": 2,
    "Gunduz (10-15)": 3,
    "Aksam Pik (16-20)": 4,
    "Aksam (21-23)": 5,
}
MIN_GEOHASH_OBS_HOURS = 2144  # ~%50 aktif saat kapsam esigi (4.288 non-partial aktif saat)


def rows_to_dicts(df):
    return [r.asDict() for r in df.collect()]


def main():
    t_total = time.perf_counter()
    spark = get_spark("Ogr3_Step1_Temporal_Spatial_Agg", memory="4g")

    df_raw = spark.read.parquet(str(IN_PARQUET))
    total_input = df_raw.count()

    # Kismi kesinti saatlerini (is_partial_hour == True) haric tut
    df = (
        df_raw.filter(~F.col("is_partial_hour"))
        .select(
            "GEOHASH",
            "DATE_TIME",
            "LATITUDE",
            "LONGITUDE",
            "year_month",
            "hour",
            "day_of_week",
            "day_name",
            "is_weekend",
            "season",
            "time_slot",
            "is_holiday",
            "holiday_name",
            "is_school_open",
            "DISTRICT",
            "SIDE",
            "CLEAN_AVG_SPEED",
            "NUMBER_OF_VEHICLES",
            "is_low_sample",
            "quality_tier",
        )
        .cache()
    )
    analyzed_rows = df.count()
    excluded_partial = total_input - analyzed_rows

    t_agg = time.perf_counter()

    # 1. Genel ozet & kalite katmani dagilimi
    overall = (
        df.agg(
            F.count("*").alias("rows"),
            F.countDistinct("GEOHASH").alias("unique_geohashes"),
            F.countDistinct("DISTRICT").alias("unique_districts"),
            F.countDistinct("DATE_TIME").alias("unique_hours"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.stddev("CLEAN_AVG_SPEED"), 2).alias("std_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.sum("NUMBER_OF_VEHICLES").alias("total_vehicles"),
        )
        .collect()[0]
        .asDict()
    )

    quality_breakdown = rows_to_dicts(
        df.groupBy("quality_tier")
        .agg(
            F.count("*").alias("rows"),
            F.round(F.count("*") * 100.0 / F.lit(analyzed_rows), 2).alias("pct"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
        )
        .orderBy(F.desc("rows"))
    )

    # 2. 7x24 Gun x Saat matrisi
    day_hour_matrix = rows_to_dicts(
        df.groupBy("day_of_week", "day_name", "hour")
        .agg(
            F.count("*").alias("rows"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.sum("NUMBER_OF_VEHICLES").alias("total_vehicles"),
        )
        .orderBy("day_of_week", "hour")
    )

    slowest_cell = min(day_hour_matrix, key=lambda x: x["avg_speed"])
    fastest_cell = max(day_hour_matrix, key=lambda x: x["avg_speed"])
    busiest_cell = max(day_hour_matrix, key=lambda x: x["avg_vehicles"])
    quietest_cell = min(day_hour_matrix, key=lambda x: x["avg_vehicles"])

    # Saatlik profil (genel + hafta ici / hafta sonu)
    hourly_overall = rows_to_dicts(
        df.groupBy("hour")
        .agg(
            F.count("*").alias("rows"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.sum("NUMBER_OF_VEHICLES").alias("total_vehicles"),
        )
        .orderBy("hour")
    )

    hourly_by_weekend = rows_to_dicts(
        df.groupBy("is_weekend", "hour")
        .agg(
            F.count("*").alias("rows"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.sum("NUMBER_OF_VEHICLES").alias("total_vehicles"),
        )
        .orderBy("is_weekend", "hour")
    )

    # 3. Yaka (SIDE) analizi
    total_veh_all = overall["total_vehicles"]
    by_side = rows_to_dicts(
        df.groupBy("SIDE")
        .agg(
            F.count("*").alias("rows"),
            F.countDistinct("GEOHASH").alias("unique_geohashes"),
            F.countDistinct("DISTRICT").alias("unique_districts"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.sum("NUMBER_OF_VEHICLES").alias("total_vehicles"),
            F.round(F.sum("NUMBER_OF_VEHICLES") * 100.0 / F.lit(total_veh_all), 2).alias("vehicle_share_pct"),
            F.round(F.count("*") * 100.0 / F.lit(analyzed_rows), 2).alias("row_share_pct"),
        )
        .orderBy(F.desc("rows"))
    )

    # 4. 38 ilce analizi
    all_districts = rows_to_dicts(
        df.groupBy("DISTRICT", "SIDE")
        .agg(
            F.count("*").alias("rows"),
            F.countDistinct("GEOHASH").alias("unique_geohashes"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.sum("NUMBER_OF_VEHICLES").alias("total_vehicles"),
            F.round(F.avg(F.col("is_low_sample").cast("double")) * 100.0, 2).alias("low_sample_pct"),
        )
        .orderBy("avg_speed")
    )

    top10_slowest_districts = sorted(all_districts, key=lambda x: x["avg_speed"])[:10]
    top10_fastest_districts = sorted(all_districts, key=lambda x: x["avg_speed"], reverse=True)[:10]
    top10_busiest_districts = sorted(all_districts, key=lambda x: x["avg_vehicles"], reverse=True)[:10]
    top10_total_vehicle_districts = sorted(all_districts, key=lambda x: x["total_vehicles"], reverse=True)[:10]

    # 5. En yavas / en yogun 10 GEOHASH hucresi (>= %50 saat kapsami olan guvenilir hucreler)
    geo_df = (
        df.groupBy("GEOHASH", "DISTRICT", "SIDE")
        .agg(
            F.count("*").alias("obs_hours"),
            F.round(F.avg("LATITUDE"), 5).alias("latitude"),
            F.round(F.avg("LONGITUDE"), 5).alias("longitude"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.sum("NUMBER_OF_VEHICLES").alias("total_vehicles"),
        )
        .filter(F.col("obs_hours") >= MIN_GEOHASH_OBS_HOURS)
        .cache()
    )
    eligible_geohash_count = geo_df.count()
    top10_slowest_geohashes = rows_to_dicts(geo_df.orderBy(F.asc("avg_speed"), F.desc("avg_vehicles")).limit(10))
    top10_busiest_geohashes = rows_to_dicts(geo_df.orderBy(F.desc("avg_vehicles")).limit(10))
    geo_df.unpersist()

    # 6. Takvim & anomali kirilimlari
    by_weekend = rows_to_dicts(
        df.groupBy("is_weekend")
        .agg(
            F.count("*").alias("rows"),
            F.countDistinct(F.to_date("DATE_TIME")).alias("unique_days"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.sum("NUMBER_OF_VEHICLES").alias("total_vehicles"),
        )
        .orderBy("is_weekend")
    )

    by_holiday_all = rows_to_dicts(
        df.groupBy("is_holiday", "holiday_name")
        .agg(
            F.count("*").alias("rows"),
            F.countDistinct(F.to_date("DATE_TIME")).alias("unique_days"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.sum("NUMBER_OF_VEHICLES").alias("total_vehicles"),
        )
        .orderBy("is_holiday", "avg_vehicles")
    )

    by_holiday_weekday = rows_to_dicts(
        df.filter(~F.col("is_weekend"))
        .groupBy("is_holiday", "holiday_name")
        .agg(
            F.count("*").alias("rows"),
            F.countDistinct(F.to_date("DATE_TIME")).alias("unique_days"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.sum("NUMBER_OF_VEHICLES").alias("total_vehicles"),
        )
        .orderBy("is_holiday", "avg_vehicles")
    )
    normal_wd = next(r for r in by_holiday_weekday if r["holiday_name"] == "Normal")
    for r in by_holiday_weekday:
        r["veh_diff_vs_normal_pct"] = round((r["avg_vehicles"] / normal_wd["avg_vehicles"] - 1.0) * 100.0, 2)
        r["speed_diff_vs_normal_kmh"] = round(r["avg_speed"] - normal_wd["avg_speed"], 2)

    by_school_weekday_non_holiday = rows_to_dicts(
        df.filter(~F.col("is_weekend") & ~F.col("is_holiday"))
        .groupBy("is_school_open")
        .agg(
            F.count("*").alias("rows"),
            F.countDistinct(F.to_date("DATE_TIME")).alias("unique_days"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.sum("NUMBER_OF_VEHICLES").alias("total_vehicles"),
        )
        .orderBy("is_school_open")
    )
    school_closed = next(r for r in by_school_weekday_non_holiday if not r["is_school_open"])
    school_open = next(r for r in by_school_weekday_non_holiday if r["is_school_open"])
    school_impact = {
        "veh_diff_open_vs_closed_pct": round((school_open["avg_vehicles"] / school_closed["avg_vehicles"] - 1.0) * 100.0, 2),
        "speed_diff_open_vs_closed_kmh": round(school_open["avg_speed"] - school_closed["avg_speed"], 2),
    }

    by_time_slot = rows_to_dicts(
        df.groupBy("time_slot")
        .agg(
            F.count("*").alias("rows"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.sum("NUMBER_OF_VEHICLES").alias("total_vehicles"),
        )
    )
    by_time_slot.sort(key=lambda x: TIME_SLOT_ORDER.get(x["time_slot"], 99))

    by_month = rows_to_dicts(
        df.groupBy("year_month")
        .agg(
            F.count("*").alias("rows"),
            F.countDistinct("DATE_TIME").alias("unique_hours"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.sum("NUMBER_OF_VEHICLES").alias("total_vehicles"),
        )
        .orderBy("year_month")
    )

    agg_sec = round(time.perf_counter() - t_agg, 2)
    total_sec = round(time.perf_counter() - t_total, 2)

    df.unpersist()
    spark.stop()

    result = {
        "metadata": {
            "source_parquet": str(IN_PARQUET).replace("\\", "/"),
            "filter_policy": "is_partial_hour == False (9 gizli kismi kesinti saati haric tutuldu)",
            "speed_column": "CLEAN_AVG_SPEED",
            "total_rows_input": total_input,
            "excluded_partial_hour_rows": excluded_partial,
            "analyzed_rows": analyzed_rows,
            "min_geohash_obs_hours_for_top10": MIN_GEOHASH_OBS_HOURS,
            "eligible_geohashes_for_top10": eligible_geohash_count,
            "timings_sec": {
                "aggregations": agg_sec,
                "total": total_sec,
            },
        },
        "overall_summary": overall,
        "quality_breakdown": quality_breakdown,
        "day_hour_highlights": {
            "slowest_cell": slowest_cell,
            "fastest_cell": fastest_cell,
            "busiest_cell": busiest_cell,
            "quietest_cell": quietest_cell,
        },
        "day_hour_matrix": day_hour_matrix,
        "hourly_overall": hourly_overall,
        "hourly_by_weekend": hourly_by_weekend,
        "by_side": by_side,
        "all_districts": all_districts,
        "top10_slowest_districts": top10_slowest_districts,
        "top10_fastest_districts": top10_fastest_districts,
        "top10_busiest_districts": top10_busiest_districts,
        "top10_total_vehicle_districts": top10_total_vehicle_districts,
        "top10_slowest_geohashes": top10_slowest_geohashes,
        "top10_busiest_geohashes": top10_busiest_geohashes,
        "by_weekend": by_weekend,
        "by_holiday_all": by_holiday_all,
        "by_holiday_weekday": by_holiday_weekday,
        "by_school_weekday_non_holiday": by_school_weekday_non_holiday,
        "school_impact": school_impact,
        "by_time_slot": by_time_slot,
        "by_month": by_month,
    }

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding="utf-8")

    print("=== OGRENCI 3 / ADIM 1 TAMAMLANDI ===")
    print(f"Girdi: {total_input:,} | Haric (is_partial_hour): {excluded_partial:,} | Analiz: {analyzed_rows:,}")
    print(f"Sure: toplam {total_sec} sn (agregasyonlar: {agg_sec} sn)")
    print(f"En yavas 7x24 hucresi: {slowest_cell['day_name']} {slowest_cell['hour']:02d}:00 -> {slowest_cell['avg_speed']} km/s ({slowest_cell['avg_vehicles']} arac)")
    print(f"En yogun 7x24 hucresi: {busiest_cell['day_name']} {busiest_cell['hour']:02d}:00 -> {busiest_cell['avg_vehicles']} arac ({busiest_cell['avg_speed']} km/s)")
    print(f"En yavas 3 ilce: {[(d['DISTRICT'], d['avg_speed']) for d in top10_slowest_districts[:3]]}")
    print(f"En yogun 3 ilce (ort arac): {[(d['DISTRICT'], d['avg_vehicles']) for d in top10_busiest_districts[:3]]}")
    print(f"Cikti yazildi: {OUT_JSON}")


if __name__ == "__main__":
    main()
