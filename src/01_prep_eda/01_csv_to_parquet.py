import json
import os
import shutil
import sys
import time
from pathlib import Path

import pyarrow as pa
import pyarrow.csv as pacsv
import pyarrow.parquet as pq
from pyspark.sql import functions as F
from pyspark.sql.types import (
    DoubleType,
    IntegerType,
    StringType,
    StructField,
    StructType,
    TimestampType,
)

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spark_session import get_spark

RAW_DIR = Path("data/raw")
PARQUET_DIR = Path("data/processed/base_traffic.parquet")
METRICS_PATH = Path("report/01_step2_metrics.json")

SCHEMA = StructType([
    StructField("DATE_TIME", TimestampType(), True),
    StructField("LATITUDE", DoubleType(), True),
    StructField("LONGITUDE", DoubleType(), True),
    StructField("GEOHASH", StringType(), True),
    StructField("MINIMUM_SPEED", IntegerType(), True),
    StructField("MAXIMUM_SPEED", IntegerType(), True),
    StructField("AVERAGE_SPEED", IntegerType(), True),
    StructField("NUMBER_OF_VEHICLES", IntegerType(), True),
])


def dir_size_bytes(path: Path) -> int:
    if path.is_file():
        return path.stat().st_size
    return sum(p.stat().st_size for p in path.rglob("*") if p.is_file())


def write_partitioned_parquet_pyarrow(raw_dir: Path, out_dir: Path) -> None:
    """Windows'ta winutils.exe yoksa PyArrow ile Spark-uyumlu Hive-partitioned Parquet yazar."""
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    convert_opts = pacsv.ConvertOptions(
        column_types={
            "DATE_TIME": pa.timestamp("us"),
            "LATITUDE": pa.float64(),
            "LONGITUDE": pa.float64(),
            "GEOHASH": pa.string(),
            "MINIMUM_SPEED": pa.int32(),
            "MAXIMUM_SPEED": pa.int32(),
            "AVERAGE_SPEED": pa.int32(),
            "NUMBER_OF_VEHICLES": pa.int32(),
        }
    )
    for csv_file in sorted(raw_dir.glob("*_ibb_trafik.csv")):
        ym = csv_file.name[:7]  # e.g. 2024-06
        table = pacsv.read_csv(csv_file, convert_options=convert_opts)
        part_dir = out_dir / f"year_month={ym}"
        part_dir.mkdir(parents=True, exist_ok=True)
        pq.write_table(table, part_dir / f"{ym}.parquet", compression="snappy")


def main():
    spark = get_spark("Step2_CSV_to_Parquet", memory="4g")
    csv_glob = str(RAW_DIR / "*_ibb_trafik.csv")
    csv_size_bytes = dir_size_bytes(RAW_DIR)

    # 1. CSV -> Partitioned Parquet donusumu (eski kalinti kalmamasi icin temiz basla)
    if PARQUET_DIR.exists():
        shutil.rmtree(PARQUET_DIR)
    t0 = time.perf_counter()
    write_engine = "PySpark"
    try:
        df_csv = (
            spark.read
            .option("header", True)
            .option("quote", '"')
            .schema(SCHEMA)
            .csv(csv_glob)
            .withColumn("year_month", F.date_format(F.col("DATE_TIME"), "yyyy-MM"))
        )
        (
            df_csv.repartition("year_month")
            .write.mode("overwrite")
            .partitionBy("year_month")
            .option("compression", "snappy")
            .parquet(str(PARQUET_DIR))
        )
    except Exception as e:
        print(f"[INFO] Spark Windows NativeIO/winutils nedeniyle PyArrow Parquet yazicina gecildi: {type(e).__name__}")
        write_engine = "PyArrow (Snappy, Hive-Partitioned)"
        write_partitioned_parquet_pyarrow(RAW_DIR, PARQUET_DIR)
    conversion_sec = round(time.perf_counter() - t0, 2)

    parquet_size_bytes = dir_size_bytes(PARQUET_DIR)
    compression_ratio_pct = round((1 - parquet_size_bytes / csv_size_bytes) * 100, 2)
    size_reduction_x = round(csv_size_bytes / parquet_size_bytes, 2)

    # Benchmark kosullari: her sorgu TEK kez olculur ve CSV'ler Parquet yazimi icin az once okundugundan
    # isletim sistemi onbelleginde "sicak"tir; CSV sureleri iyimser, hizlanma oranlari temkinli (alt sinir)
    # okunmalidir. Soguk okuma + tekrarli olcum Ogrenci 5'in 1/2/4/6 ay benchmark'inda yapilir.

    # 2. Benchmark 1: Tam Tarama - count() (CSV vs Parquet)
    t0 = time.perf_counter()
    df_csv_read = (
        spark.read.option("header", True).option("quote", '"')
        .schema(SCHEMA).csv(csv_glob)
    )
    csv_rows = df_csv_read.count()
    csv_count_sec = round(time.perf_counter() - t0, 2)

    t0 = time.perf_counter()
    df_pq_read = spark.read.parquet(str(PARQUET_DIR))
    pq_rows = df_pq_read.count()
    pq_count_sec = round(time.perf_counter() - t0, 2)

    # 3. Benchmark 2: Sutun Secimli Agregasyon (GEOHASH bazli ort hiz & arac)
    t0 = time.perf_counter()
    _ = (
        spark.read.option("header", True).option("quote", '"')
        .schema(SCHEMA).csv(csv_glob)
        .groupBy("GEOHASH")
        .agg(F.avg("AVERAGE_SPEED"), F.sum("NUMBER_OF_VEHICLES"))
        .collect()
    )
    csv_agg_sec = round(time.perf_counter() - t0, 2)

    t0 = time.perf_counter()
    _ = (
        spark.read.parquet(str(PARQUET_DIR))
        .groupBy("GEOHASH")
        .agg(F.avg("AVERAGE_SPEED"), F.sum("NUMBER_OF_VEHICLES"))
        .collect()
    )
    pq_agg_sec = round(time.perf_counter() - t0, 2)

    # 4. Benchmark 3: Partition Pruning (Tek Ay Filtresi: 2024-11)
    t0 = time.perf_counter()
    csv_nov_rows = (
        spark.read.option("header", True).option("quote", '"')
        .schema(SCHEMA).csv(csv_glob)
        .filter((F.col("DATE_TIME") >= "2024-11-01") & (F.col("DATE_TIME") < "2024-12-01"))
        .count()
    )
    csv_filter_sec = round(time.perf_counter() - t0, 2)

    t0 = time.perf_counter()
    pq_nov_rows = (
        spark.read.parquet(str(PARQUET_DIR))
        .filter(F.col("year_month") == "2024-11")
        .count()
    )
    pq_filter_sec = round(time.perf_counter() - t0, 2)

    # 5. Ay bazli satir & benzersiz saat/geohash ozeti
    monthly_df = (
        spark.read.parquet(str(PARQUET_DIR))
        .groupBy("year_month")
        .agg(
            F.count("*").alias("rows"),
            F.countDistinct("DATE_TIME").alias("unique_hours"),
            F.countDistinct("GEOHASH").alias("unique_geohashes"),
            F.round(F.avg("AVERAGE_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
        )
        .orderBy("year_month")
        .collect()
    )
    monthly_summary = [row.asDict() for row in monthly_df]

    metrics = {
        "write_engine": write_engine,
        "csv_size_mb": round(csv_size_bytes / (1024 * 1024), 2),
        "parquet_size_mb": round(parquet_size_bytes / (1024 * 1024), 2),
        "compression_ratio_pct": compression_ratio_pct,
        "size_reduction_x": size_reduction_x,
        "conversion_sec": conversion_sec,
        "total_rows_csv": csv_rows,
        "total_rows_parquet": pq_rows,
        "benchmarks": {
            "full_count": {
                "csv_sec": csv_count_sec,
                "parquet_sec": pq_count_sec,
                "speedup_x": round(csv_count_sec / max(pq_count_sec, 0.01), 2),
            },
            "columnar_groupby": {
                "csv_sec": csv_agg_sec,
                "parquet_sec": pq_agg_sec,
                "speedup_x": round(csv_agg_sec / max(pq_agg_sec, 0.01), 2),
            },
            "single_month_filter_2024_11": {
                "csv_sec": csv_filter_sec,
                "parquet_sec": pq_filter_sec,
                "speedup_x": round(csv_filter_sec / max(pq_filter_sec, 0.01), 2),
                "rows_csv": csv_nov_rows,
                "rows_parquet": pq_nov_rows,
            },
        },
        "monthly_summary": monthly_summary,
    }

    METRICS_PATH.parent.mkdir(parents=True, exist_ok=True)
    METRICS_PATH.write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf-8")

    print("\n=== STEP 2 METRICS ===")
    print(json.dumps(metrics, indent=2, ensure_ascii=False))
    spark.stop()


if __name__ == "__main__":
    main()

