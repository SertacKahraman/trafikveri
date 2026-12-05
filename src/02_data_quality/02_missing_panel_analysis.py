import json
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path

from pyspark.sql import functions as F

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from partial_hours import (
    CELL_RATIO_COLLAPSE, VOL_RATIO_COLLAPSE, VOL_RATIO_EDGE, detect_partial_hours, hourly_profile,
)
from spark_session import get_spark

IN_PARQUET = Path("data/processed/enriched_temporal.parquet")
LOOKUP_PARQUET = Path("data/reference/geohash_lookup.parquet")
OUT_METRICS = Path("report/02_step2_missing_metrics.json")


def build_outage_blocks(missing_dts: list[datetime]) -> list[dict]:
    if not missing_dts:
        return []
    missing_dts = sorted(missing_dts)
    blocks = []
    start = prev = missing_dts[0]
    for dt in missing_dts[1:]:
        if dt - prev == timedelta(hours=1):
            prev = dt
        else:
            dur = int((prev - start).total_seconds() // 3600) + 1
            blocks.append({
                "start": start.strftime("%Y-%m-%d %H:%M"),
                "end": prev.strftime("%Y-%m-%d %H:%M"),
                "duration_hours": dur,
            })
            start = prev = dt
    dur = int((prev - start).total_seconds() // 3600) + 1
    blocks.append({
        "start": start.strftime("%Y-%m-%d %H:%M"),
        "end": prev.strftime("%Y-%m-%d %H:%M"),
        "duration_hours": dur,
    })
    return blocks


def main():
    t0 = time.perf_counter()
    spark = get_spark("Ogr2_Step2_Missing_Panel", memory="4g")

    df = spark.read.parquet(str(IN_PARQUET))
    df_lookup = spark.read.parquet(str(LOOKUP_PARQUET)).select("GEOHASH", "DISTRICT", "SIDE")
    total_rows = df.count()

    # 1. Sistemik saat kesintileri (2024-06-01 00:00 -> 2024-11-30 23:00 = 4392 saat)
    start_dt = datetime(2024, 6, 1, 0, 0)
    end_dt = datetime(2024, 11, 30, 23, 0)
    expected_dts = []
    cur = start_dt
    while cur <= end_dt:
        expected_dts.append(cur)
        cur += timedelta(hours=1)

    # Saatler Spark tarafinda (session TZ = Europe/Istanbul) metne cevrilerek toplanir; collect() ile gelen
    # datetime degerleri driver isletim sisteminin saat dilimine cevrildigi icin dogrudan kullanilmaz.
    profile = hourly_profile(df)  # {datetime: (aktif hucre, toplam arac, is_holiday)}
    present_map = {dt: cells for dt, (cells, _, _) in profile.items()}
    missing_dts = [dt for dt in expected_dts if dt not in present_map]
    outage_blocks = build_outage_blocks(missing_dts)

    # Gunluk kapsam (183 gun - grafik ve web timeline icin)
    daily_coverage = []
    d_cur = datetime(2024, 6, 1)
    while d_cur <= datetime(2024, 11, 30):
        hrs_present = 0
        geo_sum = 0
        for h in range(24):
            dt_h = d_cur + timedelta(hours=h)
            if dt_h in present_map:
                hrs_present += 1
                geo_sum += present_map[dt_h]
        daily_coverage.append({
            "date": d_cur.strftime("%Y-%m-%d"),
            "present_hours": hrs_present,
            "missing_hours": 24 - hrs_present,
            "avg_active_geohashes": round(geo_sum / hrs_present, 1) if hrs_present > 0 else 0.0,
        })
        d_cur += timedelta(days=1)

    active_hours = len(present_map)
    expected_hours = len(expected_dts)
    unique_geohashes = df_lookup.count()

    # 2. Panel boslugu (aktif saatler uzerinden vs tam takvim uzerinden)
    expected_panel_active = active_hours * unique_geohashes
    missing_panel_active = expected_panel_active - total_rows
    expected_panel_full = expected_hours * unique_geohashes
    missing_panel_full = expected_panel_full - total_rows

    # 3. Saat bazli (00-23) ortuk eksik orani (aktif saatler bazinda)
    hours_by_hod = {}
    for dt in present_map:
        hours_by_hod[dt.hour] = hours_by_hod.get(dt.hour, 0) + 1

    obs_by_hod = {
        int(r["hour"]): int(r["rows"])
        for r in df.groupBy("hour").agg(F.count("*").alias("rows")).collect()
    }
    missing_by_hour = []
    for h in range(24):
        exp_h = hours_by_hod.get(h, 0) * unique_geohashes
        obs_h = obs_by_hod.get(h, 0)
        miss_h = exp_h - obs_h
        missing_by_hour.append({
            "hour": h,
            "active_hours_count": hours_by_hod.get(h, 0),
            "expected_cells": exp_h,
            "observed_cells": obs_h,
            "missing_cells": miss_h,
            "missing_pct": round(miss_h * 100.0 / exp_h, 3) if exp_h > 0 else 0.0,
        })

    # 4. Ilce bazli ortuk eksik orani (aktif saatler bazinda)
    dist_geo_counts = {
        (r["DISTRICT"], r["SIDE"]): int(r["geohashes"])
        for r in df_lookup.groupBy("DISTRICT", "SIDE").agg(F.count("*").alias("geohashes")).collect()
    }
    df_joined = df.join(F.broadcast(df_lookup), on="GEOHASH", how="left")
    dist_obs = (
        df_joined.groupBy("DISTRICT", "SIDE")
        .agg(F.count("*").alias("observed_cells"))
        .collect()
    )
    missing_by_district = []
    for r in dist_obs:
        key = (r["DISTRICT"], r["SIDE"])
        n_geo = dist_geo_counts[key]
        exp_d = n_geo * active_hours
        obs_d = int(r["observed_cells"])
        miss_d = exp_d - obs_d
        missing_by_district.append({
            "DISTRICT": r["DISTRICT"],
            "SIDE": r["SIDE"],
            "geohashes": n_geo,
            "expected_cells": exp_d,
            "observed_cells": obs_d,
            "missing_cells": miss_d,
            "missing_pct": round(miss_d * 100.0 / exp_d, 3),
        })
    missing_by_district.sort(key=lambda x: x["missing_pct"], reverse=True)

    # 5. Geohash kapsama dagilimi
    geo_obs = [int(r["c"]) for r in df.groupBy("GEOHASH").agg(F.count("*").alias("c")).collect()]
    geo_obs.sort()
    cov_buckets = {
        "full_100pct": sum(1 for c in geo_obs if c == active_hours),
        "high_99_to_100pct": sum(1 for c in geo_obs if 0.99 * active_hours <= c < active_hours),
        "good_90_to_99pct": sum(1 for c in geo_obs if 0.90 * active_hours <= c < 0.99 * active_hours),
        "medium_50_to_90pct": sum(1 for c in geo_obs if 0.50 * active_hours <= c < 0.90 * active_hours),
        "low_under_50pct": sum(1 for c in geo_obs if c < 0.50 * active_hours),
        "min_obs": geo_obs[0],
        "median_obs": geo_obs[len(geo_obs) // 2],
        "max_obs": geo_obs[-1],
    }

    # 6. Gizli kismi kesintiler: satiri olan ama arac hacmi/hucre sayisi cokmus saatler
    partial_hours = detect_partial_hours(profile)
    partial_ts = [p["date_time"] for p in partial_hours]
    partial_rows = (
        df.filter(F.date_format("DATE_TIME", "yyyy-MM-dd HH:mm").isin(partial_ts)).count() if partial_ts else 0
    )

    elapsed_sec = round(time.perf_counter() - t0, 2)

    metrics = {
        "elapsed_sec": elapsed_sec,
        "systemic_outages": {
            "expected_hours": expected_hours,
            "active_hours": active_hours,
            "missing_hours": len(missing_dts),
            "missing_hours_pct": round(len(missing_dts) * 100.0 / expected_hours, 3),
            "outage_blocks": outage_blocks,
        },
        "partial_outage_hours": {
            "rules": {
                "collapse": f"tatil disi; hacim < %{int(VOL_RATIO_COLLAPSE * 100)} (ayni gun-saat medyani) "
                            f"veya hucre < %{int(CELL_RATIO_COLLAPSE * 100)} (ayni saat medyani)",
                "edge": f"tatil disi; kesinti/collapse saatine bitisik ve hacim < %{int(VOL_RATIO_EDGE * 100)}",
            },
            "count": len(partial_hours),
            "rows": partial_rows,
            "hours": partial_hours,
        },
        "panel_completeness": {
            "unique_geohashes": unique_geohashes,
            "observed_rows": total_rows,
            "active_hours_expected_cells": expected_panel_active,
            "active_hours_implicit_missing_cells": missing_panel_active,
            "active_hours_implicit_missing_pct": round(missing_panel_active * 100.0 / expected_panel_active, 3),
            "full_calendar_expected_cells": expected_panel_full,
            "full_calendar_total_missing_cells": missing_panel_full,
            "full_calendar_total_missing_pct": round(missing_panel_full * 100.0 / expected_panel_full, 3),
        },
        "geohash_coverage_buckets": cov_buckets,
        "missing_by_hour": missing_by_hour,
        "top10_highest_missing_districts": missing_by_district[:10],
        "top5_most_complete_districts": missing_by_district[-5:],
        "all_districts_missing": missing_by_district,
        "daily_coverage": daily_coverage,
    }

    OUT_METRICS.write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf-8")
    summary_print = {k: v for k, v in metrics.items() if k not in ("daily_coverage", "all_districts_missing", "missing_by_hour")}
    summary_print["worst_3_hours"] = sorted(missing_by_hour, key=lambda x: x["missing_pct"], reverse=True)[:3]
    summary_print["best_3_hours"] = sorted(missing_by_hour, key=lambda x: x["missing_pct"])[:3]
    print("\n=== OGRENCI 2 - STEP 2 MISSING METRICS (SUMMARY) ===")
    print(json.dumps(summary_print, indent=2, ensure_ascii=False))
    spark.stop()


if __name__ == "__main__":
    main()
