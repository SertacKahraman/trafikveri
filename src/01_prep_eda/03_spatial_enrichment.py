import json
import math
import sys
import time
from pathlib import Path

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
from pyspark.sql import functions as F
from shapely.geometry import Point, shape

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spark_session import get_spark

IN_PARQUET = Path("data/processed/enriched_temporal.parquet")
GEOJSON_PATH = Path("data/reference/istanbul_districts.geojson")
LOOKUP_PARQUET = Path("data/reference/geohash_lookup.parquet")
LOOKUP_CSV = Path("data/reference/geohash_lookup.csv")
METRICS_PATH = Path("report/01_step4_spatial_metrics.json")

ANADOLU_DISTRICTS = {
    "Adalar", "Ataşehir", "Beykoz", "Çekmeköy", "Kadıköy", "Kartal", "Maltepe",
    "Pendik", "Sancaktepe", "Sultanbeyli", "Şile", "Tuzla", "Ümraniye", "Üsküdar",
}


def approx_deg_to_km(deg_dist: float, lat: float = 41.0) -> float:
    return deg_dist * 111.32 * math.cos(math.radians(lat))


def main():
    spark = get_spark("Step4_Spatial_Enrichment", memory="4g")
    t0 = time.perf_counter()

    # 1. Tum 12 aydaki benzersiz GEOHASH noktalarini cikar
    df = spark.read.parquet(str(IN_PARQUET))
    geo_rows = (
        df.groupBy("GEOHASH")
        .agg(
            F.avg("LATITUDE").alias("LATITUDE"),
            F.avg("LONGITUDE").alias("LONGITUDE"),
            F.count("*").alias("obs_count"),
        )
        .orderBy("GEOHASH")
        .collect()
    )
    extract_sec = round(time.perf_counter() - t0, 2)

    # 2. GeoJSON ilce poligonlarini yukle ve spatial join yap
    t1 = time.perf_counter()
    with open(GEOJSON_PATH, encoding="utf-8") as f:
        gj = json.load(f)

    polygons = [(feat["properties"]["name"], shape(feat["geometry"])) for feat in gj["features"]]

    lookup_records = []
    exact_cnt = 0
    nearest_cnt = 0
    outside_cnt = 0

    for row in geo_rows:
        gh = row["GEOHASH"]
        lat = float(row["LATITUDE"])
        lon = float(row["LONGITUDE"])
        pt = Point(lon, lat)

        matched_district = None
        match_type = "exact"
        nearest_km = 0.0

        for name, poly in polygons:
            if poly.contains(pt) or poly.touches(pt):
                matched_district = name
                exact_cnt += 1
                break

        if matched_district is None:
            best_name = None
            best_deg = float("inf")
            for name, poly in polygons:
                d = poly.distance(pt)
                if d < best_deg:
                    best_deg = d
                    best_name = name
            nearest_km = round(approx_deg_to_km(best_deg, lat), 3)
            if nearest_km <= 3.0:
                matched_district = best_name
                match_type = "nearest_coastal_or_bridge"
                nearest_cnt += 1
            else:
                matched_district = "Il Siniri Disi"
                match_type = "outside_istanbul"
                outside_cnt += 1

        if matched_district == "Il Siniri Disi":
            side = "Il Disi"
        elif matched_district in ANADOLU_DISTRICTS:
            side = "Anadolu"
        else:
            side = "Avrupa"

        lookup_records.append({
            "GEOHASH": gh,
            "GEOHASH_5": gh[:5],
            "GEOHASH_4": gh[:4],
            "LATITUDE": round(lat, 6),
            "LONGITUDE": round(lon, 6),
            "DISTRICT": matched_district,
            "SIDE": side,
            "MATCH_TYPE": match_type,
            "NEAREST_KM": nearest_km,
            "OBS_COUNT_12M": int(row["obs_count"]),
        })

    pdf_lookup = pd.DataFrame(lookup_records)
    pq.write_table(pa.Table.from_pandas(pdf_lookup, preserve_index=False), LOOKUP_PARQUET, compression="snappy")
    pdf_lookup.to_csv(LOOKUP_CSV, index=False, encoding="utf-8-sig")
    spatial_join_sec = round(time.perf_counter() - t1, 2)

    # 3. PySpark Broadcast Join ile 19.89M satir uzerinde Yaka & Ilce ozetleri
    t2 = time.perf_counter()
    df_lookup = spark.read.parquet(str(LOOKUP_PARQUET)).select("GEOHASH", "GEOHASH_5", "DISTRICT", "SIDE")
    df_joined = df.join(F.broadcast(df_lookup), on="GEOHASH", how="left")

    by_side = [
        r.asDict()
        for r in df_joined.groupBy("SIDE")
        .agg(
            F.countDistinct("GEOHASH").alias("geohashes"),
            F.count("*").alias("rows"),
            F.round(F.avg("AVERAGE_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
        )
        .orderBy(F.desc("rows"))
        .collect()
    ]

    by_district = [
        r.asDict()
        for r in df_joined.groupBy("DISTRICT", "SIDE")
        .agg(
            F.countDistinct("GEOHASH").alias("geohashes"),
            F.count("*").alias("rows"),
            F.round(F.avg("AVERAGE_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
        )
        .orderBy("avg_speed")
        .collect()
    ]
    broadcast_agg_sec = round(time.perf_counter() - t2, 2)

    metrics = {
        "unique_geohashes_12m": len(lookup_records),
        "unique_geohash_5": int(pdf_lookup["GEOHASH_5"].nunique()),
        "unique_districts_matched": int(pdf_lookup[pdf_lookup["DISTRICT"] != "Il Siniri Disi"]["DISTRICT"].nunique()),
        "match_breakdown": {
            "exact_polygon": exact_cnt,
            "nearest_coastal_or_bridge_le_3km": nearest_cnt,
            "outside_istanbul_gt_3km": outside_cnt,
        },
        "timings_sec": {
            "extract_unique_geohashes": extract_sec,
            "shapely_spatial_join": spatial_join_sec,
            "spark_broadcast_join_19_89M": broadcast_agg_sec,
        },
        "by_side": by_side,
        "slowest_10_districts": by_district[:10],
        "fastest_5_districts": by_district[-5:],
        "busiest_10_districts_by_vehicles": sorted(by_district, key=lambda x: x["avg_vehicles"], reverse=True)[:10],
        "all_districts": by_district,
    }

    METRICS_PATH.write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf-8")
    print("\n=== STEP 4 SPATIAL METRICS (SUMMARY) ===")
    summary_print = {k: v for k, v in metrics.items() if k != "all_districts"}
    print(json.dumps(summary_print, indent=2, ensure_ascii=False))
    spark.stop()


if __name__ == "__main__":
    main()
