"""
Ogrenci 3 / Adim 2: Ileri Analitik — PySpark Window Fonksiyonlari,
Serbest Akis Hizi, Darbogaz (Bottleneck), 7 Gunluk Kayan Pencere ve Koridor Yayilimi

Girdi : data/processed/cleaned_traffic.parquet
Politika:
  - Kismi kesinti saatleri (is_partial_hour == True; 16.160 satir) haric tutulur.
  - Serbest akis hizi (free_flow_speed): her GEOHASH icin gece 02:00-05:00 saatlerindeki
    CLEAN_AVG_SPEED 85. yuzdeligi (gece gozlemi yoksa o hucrenin genel 85. yuzdeligi fallback).
  - Yogunluk indeksi: congestion_index = max(0, 1 - CLEAN_AVG_SPEED / free_flow_speed).
Cikti : report/03_step2_window_bottleneck.json
"""
import json
import sys
import time
from pathlib import Path

from pyspark.sql import Window, functions as F

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spark_session import get_spark

IN_PARQUET = Path("data/processed/cleaned_traffic.parquet")
OUT_JSON = Path("report/03_step2_window_bottleneck.json")

MIN_PEAK_OBS_FOR_CELL_BOTTLENECK = 150  # hafta ici 3 saatlik pik penceresinde (maks ~390) guvenilirlik esigi


def rows_to_dicts(df):
    return [r.asDict() for r in df.collect()]


def main():
    t_total = time.perf_counter()
    spark = get_spark("Ogr3_Step2_Window_Bottleneck_Corridor", memory="4g")

    df_raw = spark.read.parquet(str(IN_PARQUET))
    total_input = df_raw.count()

    df_base = (
        df_raw.filter(~F.col("is_partial_hour"))
        .select(
            "GEOHASH",
            "DATE_TIME",
            "LATITUDE",
            "LONGITUDE",
            "hour",
            "day_of_week",
            "day_name",
            "is_weekend",
            "is_holiday",
            "holiday_name",
            "is_school_open",
            "DISTRICT",
            "SIDE",
            "CLEAN_AVG_SPEED",
            "NUMBER_OF_VEHICLES",
        )
        .cache()
    )
    analyzed_rows = df_base.count()
    excluded_partial = total_input - analyzed_rows

    t_calc = time.perf_counter()

    # ------------------------------------------------------------------
    # 1. Serbest Akis Hizi (02:00-05:00 P85) ve Congestion Index
    # ------------------------------------------------------------------
    ff_night = (
        df_base.filter(F.col("hour").isin(2, 3, 4, 5))
        .groupBy("GEOHASH")
        .agg(
            F.percentile_approx("CLEAN_AVG_SPEED", 0.85, 10000).cast("double").alias("night_p85"),
            F.count("*").alias("night_obs"),
        )
    )
    ff_all = (
        df_base.groupBy("GEOHASH")
        .agg(
            F.percentile_approx("CLEAN_AVG_SPEED", 0.85, 10000).cast("double").alias("all_p85"),
        )
    )
    ff_df = (
        ff_all.join(ff_night, on="GEOHASH", how="left")
        .withColumn("free_flow_speed", F.coalesce("night_p85", "all_p85"))
        .withColumn("used_fallback", F.col("night_p85").isNull())
        .select("GEOHASH", "free_flow_speed", "used_fallback")
        .cache()
    )

    ff_meta = (
        ff_df.agg(
            F.count("*").alias("total_cells"),
            F.sum(F.col("used_fallback").cast("int")).alias("fallback_cells"),
            F.round(F.avg("free_flow_speed"), 2).alias("mean_free_flow_speed"),
            F.round(F.percentile_approx("free_flow_speed", 0.5, 10000), 2).alias("median_free_flow_speed"),
            F.round(F.min("free_flow_speed"), 2).alias("min_free_flow_speed"),
            F.round(F.max("free_flow_speed"), 2).alias("max_free_flow_speed"),
        )
        .collect()[0]
        .asDict()
    )

    df = (
        df_base.join(F.broadcast(ff_df.select("GEOHASH", "free_flow_speed")), on="GEOHASH", how="left")
        .withColumn(
            "congestion_index",
            F.when(
                F.col("free_flow_speed") > 0,
                F.greatest(F.lit(0.0), F.lit(1.0) - (F.col("CLEAN_AVG_SPEED") / F.col("free_flow_speed"))),
            ).otherwise(F.lit(0.0)),
        )
        .cache()
    )

    # Saatlik ve yaka bazli congestion ozeti
    ci_overall = (
        df.agg(
            F.round(F.avg("congestion_index"), 4).alias("avg_congestion_index"),
            F.round(F.avg("congestion_index") * 100.0, 2).alias("avg_congestion_pct"),
            F.round(F.avg("free_flow_speed"), 2).alias("weighted_avg_free_flow_speed"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
        )
        .collect()[0]
        .asDict()
    )

    ci_by_hour_weekend = rows_to_dicts(
        df.groupBy("is_weekend", "hour")
        .agg(
            F.round(F.avg("congestion_index"), 4).alias("avg_congestion_index"),
            F.round(F.avg("congestion_index") * 100.0, 2).alias("avg_congestion_pct"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
        )
        .orderBy("is_weekend", "hour")
    )

    ci_by_side = rows_to_dicts(
        df.groupBy("SIDE")
        .agg(
            F.round(F.avg("free_flow_speed"), 2).alias("avg_free_flow_speed"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("congestion_index"), 4).alias("avg_congestion_index"),
            F.round(F.avg("congestion_index") * 100.0, 2).alias("avg_congestion_pct"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
        )
        .orderBy(F.desc("avg_congestion_index"))
    )

    # ------------------------------------------------------------------
    # 2. Darbogaz (Bottleneck) Tespiti: Window.partitionBy + dense_rank()
    #    Hafta ici Sabah Pik (07-09) ve Aksam Pik (17-19)
    # ------------------------------------------------------------------
    df_peaks = (
        df.filter(~F.col("is_weekend") & (F.col("hour").isin(7, 8, 9, 17, 18, 19)))
        .withColumn(
            "peak_period",
            F.when(F.col("hour").isin(7, 8, 9), F.lit("Sabah Pik (07-09)")).otherwise(F.lit("Aksam Pik (17-19)")),
        )
    )

    # Hucre (GEOHASH) bazli darbogaz siralamasi (dense_rank)
    cell_peak_agg = (
        df_peaks.groupBy("peak_period", "GEOHASH", "DISTRICT", "SIDE")
        .agg(
            F.count("*").alias("obs_hours"),
            F.round(F.avg("LATITUDE"), 5).alias("latitude"),
            F.round(F.avg("LONGITUDE"), 5).alias("longitude"),
            F.round(F.avg("free_flow_speed"), 2).alias("free_flow_speed"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("congestion_index"), 4).alias("avg_congestion_index"),
            F.round(F.avg("congestion_index") * 100.0, 2).alias("avg_congestion_pct"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
        )
        .filter(F.col("obs_hours") >= MIN_PEAK_OBS_FOR_CELL_BOTTLENECK)
    )

    w_cell_rank = Window.partitionBy("peak_period").orderBy(
        F.desc("avg_congestion_index"), F.desc("avg_vehicles")
    )
    ranked_cells = cell_peak_agg.withColumn("bottleneck_rank", F.dense_rank().over(w_cell_rank))

    bottleneck_cells_morning = rows_to_dicts(
        ranked_cells.filter((F.col("peak_period") == "Sabah Pik (07-09)") & (F.col("bottleneck_rank") <= 15))
        .orderBy("bottleneck_rank")
    )
    bottleneck_cells_evening = rows_to_dicts(
        ranked_cells.filter((F.col("peak_period") == "Aksam Pik (17-19)") & (F.col("bottleneck_rank") <= 15))
        .orderBy("bottleneck_rank")
    )

    # Ilce bazli darbogaz siralamasi (dense_rank)
    dist_peak_agg = (
        df_peaks.groupBy("peak_period", "DISTRICT", "SIDE")
        .agg(
            F.count("*").alias("rows"),
            F.countDistinct("GEOHASH").alias("unique_geohashes"),
            F.round(F.avg("free_flow_speed"), 2).alias("avg_free_flow_speed"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("congestion_index"), 4).alias("avg_congestion_index"),
            F.round(F.avg("congestion_index") * 100.0, 2).alias("avg_congestion_pct"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
        )
    )
    w_dist_rank = Window.partitionBy("peak_period").orderBy(F.desc("avg_congestion_index"))
    ranked_districts = dist_peak_agg.withColumn("bottleneck_rank", F.dense_rank().over(w_dist_rank))

    bottleneck_districts_morning = rows_to_dicts(
        ranked_districts.filter(F.col("peak_period") == "Sabah Pik (07-09)").orderBy("bottleneck_rank")
    )
    bottleneck_districts_evening = rows_to_dicts(
        ranked_districts.filter(F.col("peak_period") == "Aksam Pik (17-19)").orderBy("bottleneck_rank")
    )

    # Tum ilceler genel congestion ozeti
    district_congestion_overall = rows_to_dicts(
        df.groupBy("DISTRICT", "SIDE")
        .agg(
            F.countDistinct("GEOHASH").alias("unique_geohashes"),
            F.round(F.avg("free_flow_speed"), 2).alias("avg_free_flow_speed"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("congestion_index"), 4).alias("avg_congestion_index"),
            F.round(F.avg("congestion_index") * 100.0, 2).alias("avg_congestion_pct"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
        )
        .orderBy(F.desc("avg_congestion_index"))
    )

    # ------------------------------------------------------------------
    # 3. 7 Gunluk Kayan Pencere (rowsBetween(-6, 0)) & Anomali Gunler
    # ------------------------------------------------------------------
    daily_city = (
        df.withColumn("date", F.to_date("DATE_TIME"))
        .groupBy("date", "day_of_week", "day_name", "is_weekend", "is_holiday", "holiday_name", "is_school_open")
        .agg(
            F.count("*").alias("rows"),
            F.countDistinct("DATE_TIME").alias("active_hours"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.sum("NUMBER_OF_VEHICLES").alias("total_vehicles"),
            F.round(F.avg("congestion_index") * 100.0, 2).alias("avg_congestion_pct"),
        )
    )

    w_roll7 = Window.orderBy("date").rowsBetween(-6, 0)
    w_ord = Window.orderBy("date")

    daily_city_win = (
        daily_city
        .withColumn("roll7d_avg_speed", F.round(F.avg("avg_speed").over(w_roll7), 2))
        .withColumn("roll7d_avg_vehicles", F.round(F.avg("avg_vehicles").over(w_roll7), 2))
        .withColumn("roll7d_congestion_pct", F.round(F.avg("avg_congestion_pct").over(w_roll7), 2))
        .withColumn("lag7d_avg_vehicles", F.lag("avg_vehicles", 7).over(w_ord))
        .withColumn(
            "veh_dev_roll7d_pct",
            F.round((F.col("avg_vehicles") - F.col("roll7d_avg_vehicles")) / F.col("roll7d_avg_vehicles") * 100.0, 2),
        )
        .withColumn(
            "speed_dev_roll7d_kmh",
            F.round(F.col("avg_speed") - F.col("roll7d_avg_speed"), 2),
        )
        .withColumn("abs_veh_dev_pct", F.abs(F.col("veh_dev_roll7d_pct")))
        .withColumn("date", F.date_format("date", "yyyy-MM-dd"))
        .orderBy("date")
    )

    daily_rolling_city = rows_to_dicts(daily_city_win)

    # Anomali gunler: tam/yakin-tam gunler (active_hours >= 18) icinde 7 gunluk kayan ortalamadan en cok sapanlar
    w_anom_all = Window.orderBy(F.desc("abs_veh_dev_pct"))
    top_anomaly_days_all = rows_to_dicts(
        daily_city_win.filter(F.col("active_hours") >= 18)
        .withColumn("anomaly_rank", F.dense_rank().over(w_anom_all))
        .filter(F.col("anomaly_rank") <= 15)
        .orderBy("anomaly_rank")
    )

    # Hafta ici anomali gunleri (Pazar dususleri haric: bayram, resmi tatil, okul acilisi net gorunur)
    w_anom_wd = Window.orderBy(F.desc("abs_veh_dev_pct"))
    top_anomaly_days_weekday = rows_to_dicts(
        daily_city_win.filter((F.col("active_hours") >= 18) & (~F.col("is_weekend")))
        .withColumn("anomaly_rank", F.dense_rank().over(w_anom_wd))
        .filter(F.col("anomaly_rank") <= 15)
        .orderBy("anomaly_rank")
    )

    # Yaka bazli 7 gunluk kayan pencere
    daily_side = (
        df.withColumn("date", F.to_date("DATE_TIME"))
        .groupBy("SIDE", "date", "is_weekend", "is_holiday", "holiday_name", "is_school_open")
        .agg(
            F.countDistinct("DATE_TIME").alias("active_hours"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.round(F.avg("congestion_index") * 100.0, 2).alias("avg_congestion_pct"),
        )
    )
    w_side_roll7 = Window.partitionBy("SIDE").orderBy("date").rowsBetween(-6, 0)
    daily_rolling_by_side = rows_to_dicts(
        daily_side
        .withColumn("roll7d_avg_speed", F.round(F.avg("avg_speed").over(w_side_roll7), 2))
        .withColumn("roll7d_avg_vehicles", F.round(F.avg("avg_vehicles").over(w_side_roll7), 2))
        .withColumn("roll7d_congestion_pct", F.round(F.avg("avg_congestion_pct").over(w_side_roll7), 2))
        .withColumn("date", F.date_format("date", "yyyy-MM-dd"))
        .orderBy("SIDE", "date")
    )

    # ------------------------------------------------------------------
    # 4. Koridor / Saatlik Yayilim Analizi (Hafta ici Sabah 06->09 & Aksam 16->20)
    # ------------------------------------------------------------------
    df_corr = (
        df.filter(~F.col("is_weekend") & (F.col("hour").isin(6, 7, 8, 9, 16, 17, 18, 19, 20)))
        .withColumn(
            "corridor_window",
            F.when(F.col("hour").isin(6, 7, 8, 9), F.lit("Sabah (06-09)")).otherwise(F.lit("Aksam (16-20)")),
        )
    )

    # Yaka bazli saatlik yayilim (lag ile bir onceki saate gore degisim)
    w_side_hr = Window.partitionBy("SIDE", "corridor_window").orderBy("hour")
    corridor_by_side = rows_to_dicts(
        df_corr.groupBy("SIDE", "corridor_window", "hour")
        .agg(
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.round(F.avg("congestion_index") * 100.0, 2).alias("avg_congestion_pct"),
        )
        .withColumn("prev_speed", F.lag("avg_speed", 1).over(w_side_hr))
        .withColumn("prev_vehicles", F.lag("avg_vehicles", 1).over(w_side_hr))
        .withColumn("prev_congestion_pct", F.lag("avg_congestion_pct", 1).over(w_side_hr))
        .withColumn("delta_speed_kmh", F.round(F.col("avg_speed") - F.col("prev_speed"), 2))
        .withColumn("delta_vehicles", F.round(F.col("avg_vehicles") - F.col("prev_vehicles"), 2))
        .withColumn(
            "delta_vehicles_pct",
            F.round((F.col("avg_vehicles") - F.col("prev_vehicles")) / F.col("prev_vehicles") * 100.0, 2),
        )
        .withColumn("delta_congestion_pp", F.round(F.col("avg_congestion_pct") - F.col("prev_congestion_pct"), 2))
        .drop("prev_speed", "prev_vehicles", "prev_congestion_pct")
        .orderBy("corridor_window", "SIDE", "hour")
    )

    # En kritik 10 darbogaz ilcesi (aksam pik congestion index'e gore) icin saatlik yayilim
    top10_corridor_districts = [d["DISTRICT"] for d in bottleneck_districts_evening[:10]]
    w_dist_hr = Window.partitionBy("DISTRICT", "corridor_window").orderBy("hour")
    corridor_top_districts = rows_to_dicts(
        df_corr.filter(F.col("DISTRICT").isin(top10_corridor_districts))
        .groupBy("DISTRICT", "SIDE", "corridor_window", "hour")
        .agg(
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.round(F.avg("congestion_index") * 100.0, 2).alias("avg_congestion_pct"),
        )
        .withColumn("prev_speed", F.lag("avg_speed", 1).over(w_dist_hr))
        .withColumn("prev_vehicles", F.lag("avg_vehicles", 1).over(w_dist_hr))
        .withColumn("delta_speed_kmh", F.round(F.col("avg_speed") - F.col("prev_speed"), 2))
        .withColumn("delta_vehicles", F.round(F.col("avg_vehicles") - F.col("prev_vehicles"), 2))
        .withColumn(
            "delta_vehicles_pct",
            F.round((F.col("avg_vehicles") - F.col("prev_vehicles")) / F.col("prev_vehicles") * 100.0, 2),
        )
        .drop("prev_speed", "prev_vehicles")
        .orderBy("corridor_window", "DISTRICT", "hour")
    )

    # Koridor ozet metrikleri: 06->08 sabah zirve ve 16->18 aksam zirve net degisim
    def build_corridor_deltas(rows, window_name, h_start, h_end):
        out = []
        grouped = {}
        for r in rows:
            if r["corridor_window"] == window_name:
                grouped.setdefault(r["DISTRICT"], {})[r["hour"]] = r
        for dist, hmap in grouped.items():
            if h_start in hmap and h_end in hmap:
                a, b = hmap[h_start], hmap[h_end]
                out.append({
                    "DISTRICT": dist,
                    "SIDE": a["SIDE"],
                    "start_hour": h_start,
                    "end_hour": h_end,
                    "start_speed": a["avg_speed"],
                    "end_speed": b["avg_speed"],
                    "speed_change_kmh": round(b["avg_speed"] - a["avg_speed"], 2),
                    "start_vehicles": a["avg_vehicles"],
                    "end_vehicles": b["avg_vehicles"],
                    "vehicles_change_pct": round((b["avg_vehicles"] / a["avg_vehicles"] - 1.0) * 100.0, 2),
                    "start_congestion_pct": a["avg_congestion_pct"],
                    "end_congestion_pct": b["avg_congestion_pct"],
                    "congestion_change_pp": round(b["avg_congestion_pct"] - a["avg_congestion_pct"], 2),
                })
        return sorted(out, key=lambda x: x["speed_change_kmh"])

    corridor_summary = {
        "morning_06_to_08_top_districts": build_corridor_deltas(corridor_top_districts, "Sabah (06-09)", 6, 8),
        "evening_16_to_18_top_districts": build_corridor_deltas(corridor_top_districts, "Aksam (16-20)", 16, 18),
    }

    calc_sec = round(time.perf_counter() - t_calc, 2)
    total_sec = round(time.perf_counter() - t_total, 2)

    df.unpersist()
    df_base.unpersist()
    ff_df.unpersist()
    spark.stop()

    result = {
        "metadata": {
            "source_parquet": str(IN_PARQUET).replace("\\", "/"),
            "filter_policy": "is_partial_hour == False (9 gizli kismi kesinti saati haric tutuldu)",
            "free_flow_definition": "Her GEOHASH icin gece 02:00-05:00 CLEAN_AVG_SPEED 85. yuzdeligi (gece gozlemi yoksa genel P85 fallback)",
            "congestion_index_formula": "max(0, 1 - CLEAN_AVG_SPEED / free_flow_speed)",
            "bottleneck_scope": "Hafta ici Sabah Pik (07:00-09:00) ve Aksam Pik (17:00-19:00)",
            "min_peak_obs_for_cell_bottleneck": MIN_PEAK_OBS_FOR_CELL_BOTTLENECK,
            "total_rows_input": total_input,
            "excluded_partial_hour_rows": excluded_partial,
            "analyzed_rows": analyzed_rows,
            "timings_sec": {
                "window_and_bottleneck_calc": calc_sec,
                "total": total_sec,
            },
        },
        "free_flow_summary": ff_meta,
        "congestion_overall": ci_overall,
        "congestion_by_side": ci_by_side,
        "congestion_by_hour_weekend": ci_by_hour_weekend,
        "district_congestion_overall": district_congestion_overall,
        "bottleneck_cells_morning": bottleneck_cells_morning,
        "bottleneck_cells_evening": bottleneck_cells_evening,
        "bottleneck_districts_morning": bottleneck_districts_morning,
        "bottleneck_districts_evening": bottleneck_districts_evening,
        "daily_rolling_city": daily_rolling_city,
        "daily_rolling_by_side": daily_rolling_by_side,
        "top_anomaly_days_all": top_anomaly_days_all,
        "top_anomaly_days_weekday": top_anomaly_days_weekday,
        "corridor_top10_districts": top10_corridor_districts,
        "corridor_by_side": corridor_by_side,
        "corridor_top_districts": corridor_top_districts,
        "corridor_summary": corridor_summary,
    }

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding="utf-8")

    print("=== OGRENCI 3 / ADIM 2 TAMAMLANDI ===")
    print(f"Sure: toplam {total_sec} sn (hesaplama: {calc_sec} sn)")
    print(f"Serbest akis hizi ort: {ff_meta['mean_free_flow_speed']} km/s | Fallback hucre: {ff_meta['fallback_cells']}/{ff_meta['total_cells']}")
    print(f"Genel ort congestion index: %{ci_overall['avg_congestion_pct']}")
    print(f"Sabah Pik Top 3 Darbogaz Ilce: {[(d['DISTRICT'], d['avg_congestion_pct']) for d in bottleneck_districts_morning[:3]]}")
    print(f"Aksam Pik Top 3 Darbogaz Ilce: {[(d['DISTRICT'], d['avg_congestion_pct']) for d in bottleneck_districts_evening[:3]]}")
    print(f"Sabah Pik Top 3 Darbogaz Hucre: {[(c['GEOHASH'], c['DISTRICT'], c['avg_congestion_pct']) for c in bottleneck_cells_morning[:3]]}")
    print(f"Aksam Pik Top 3 Darbogaz Hucre: {[(c['GEOHASH'], c['DISTRICT'], c['avg_congestion_pct']) for c in bottleneck_cells_evening[:3]]}")
    print(f"Hafta Ici Top 5 Anomali Gun: {[(d['date'], d['holiday_name'], d['veh_dev_roll7d_pct']) for d in top_anomaly_days_weekday[:5]]}")
    print(f"Cikti yazildi: {OUT_JSON}")


if __name__ == "__main__":
    main()
