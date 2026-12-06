"""
Öğrenci 4 / Adım 1: Modelleme paneli (tam saat ızgarası + zaman-doğru lag özellikleri)

PROBLEM TANIMI
  Hedef  : NUMBER_OF_VEHICLES, 1 saat sonrası (ana deney). İkinci deney: 24 saat sonrası.
  Neden  : Hız gün içinde dar bir bantta (~54-60 km/s) kalırken saatlik ortalama araç sayısı 29,5 (gece)
           ile 155,9 (pik) arasında oynar (hafta içi pik 07:00'de 178); tahmin edilecek gerçek değişim
           araç sayısında. Dağılım çok çarpık (medyan 59, maks 1.684, çarpıklık 2,59), log1p sonrası
           çarpıklık -0,36; bu yüzden modelleme adımında log1p(y) kullanılır.
  Satır  : (GEOHASH, t) => y = t saatindeki araç sayısı. Özellikler yalnızca t-1 ve öncesinden gelir.

VERİ HAZIRLIĞI
  1. İl dışı 42 hücre zaten cleaned_traffic içinde yok. Gözlem oranı < %50 olan hücreler çıkarılır
     (oran paydası: İBB'nin veri yayınladığı saatler, 4.392 - 95 sistemik kesinti = 4.297).
  2. Tam ızgara: her hücre × 4.392 saat (2024-06-01 00:00 .. 2024-11-30 23:00). Ölçümü olmayan satır
     is_missing=True; İBB'nin hiç yayın yapmadığı 95 saat ayrıca is_outage_hour=True.
     Izgara tam olduğu için lag(k) satır sayısı değil, kesin olarak k saat öncesidir (VERI_GUNLUGU lag sözleşmesi).
  3. Zaman bayrakları 02_temporal_features.py ile aynı tanımdan üretilir (eksik satırlarda da dolu olsun diye
     ızgara üzerinde yeniden hesaplanır): saat, ISO gün, hafta sonu, is_holiday, is_school_open.
  4. Lag ve kayan ortalamalar: 1, 2, 3, 24, 168 saat önce; son 3 ve son 24 saatin ortalaması (t-1'de biter).
  5. Eksik doldurma YALNIZCA ÖZELLİKLERDE: boş geçmiş değerler, sadece EĞİTİM döneminin tatil olmayan
     gözlemlerinden hesaplanan (GEOHASH, is_weekend, hour) ortalamasıyla doldurulur (Öğrenci 2'nin
     test ettiği Yöntem B). Her lag için *_imputed bayrağı tutulur. Hedef (y) asla doldurulmaz;
     modelleme adımı y boş olan satırları eğitimden ve değerlendirmeden çıkarır.
  6. Ayrım: her ayın 1-21'i eğitim, 22'si ve sonrası test (6 aydan 6 ayrı hafta-blok). Satır bazlı rastgele
     ayrım KULLANILMAZ (komşu saat sızıntısı). Test bloğundan sonraki ilk gün (her ayın 1'i, Tem-Kas) is_gap=True:
     lag_24h / roll_mean_24h o günde test bloğunun hedeflerinden beslendiği için eğitimden çıkarılır.
     Doldurma profili yalnızca bu eğitim günlerinden hesaplanır (test günleri profile girmez).

Girdi : data/processed/cleaned_traffic.parquet
Çıktı : data/processed/model_panel.parquet (year_month partition), report/04_step1_panel_metrics.json
"""
import json
import shutil
import sys
import time
from pathlib import Path

from pyspark.sql import Window, functions as F

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spark_session import get_spark

IN_PARQUET = Path("data/processed/cleaned_traffic.parquet")
OUT_PARQUET = Path("data/processed/model_panel.parquet")
OUT_METRICS = Path("report/04_step1_panel_metrics.json")

START, END = "2024-06-01 00:00:00", "2024-11-30 23:00:00"
EXPECTED_HOURS = 4392
MIN_COVERAGE = 0.50
TRAIN_LAST_DAY = 21  # ayın 1-21'i eğitim, 22+ test
LAGS = [1, 2, 3, 24, 168]


def dir_size_mb(path: Path) -> float:
    return round(sum(p.stat().st_size for p in path.rglob("*") if p.is_file()) / (1024 * 1024), 2)


def main():
    t0 = time.perf_counter()
    spark = get_spark("Ogr4_Step1_Build_Panel", memory="6g")

    obs = spark.read.parquet(str(IN_PARQUET)).select(
        "GEOHASH", "DATE_TIME", "NUMBER_OF_VEHICLES", "DISTRICT", "SIDE"
    )

    # 1. Saat iskeleti ve sistemik kesinti saatleri
    hours = spark.sql(
        f"SELECT explode(sequence(timestamp'{START}', timestamp'{END}', interval 1 hour)) AS DATE_TIME"
    ).cache()
    n_hours = hours.count()
    assert n_hours == EXPECTED_HOURS, f"Saat iskeleti {n_hours} != {EXPECTED_HOURS}"

    published = obs.select("DATE_TIME").distinct().withColumn("_pub", F.lit(True))
    hours = hours.join(published, "DATE_TIME", "left").withColumn("is_outage_hour", F.col("_pub").isNull()).drop("_pub")
    n_outage = hours.filter("is_outage_hour").count()
    published_hours = n_hours - n_outage

    # 2. Hücre seçimi: gözlem oranı >= %50
    cells_all = obs.groupBy("GEOHASH", "DISTRICT", "SIDE").agg(F.count("*").alias("obs_hours"))
    cells_all = cells_all.withColumn("coverage", F.col("obs_hours") / F.lit(published_hours))
    cells = cells_all.filter(F.col("coverage") >= MIN_COVERAGE).cache()
    n_cells_all, n_cells = cells_all.count(), cells.count()
    dropped_rows = cells_all.filter(F.col("coverage") < MIN_COVERAGE).agg(F.sum("obs_hours")).collect()[0][0] or 0

    # 3. Tam ızgara + gözlemler
    grid = (
        F.broadcast(cells.select("GEOHASH", "DISTRICT", "SIDE"))
        .crossJoin(hours)
        .join(obs.select("GEOHASH", "DATE_TIME", F.col("NUMBER_OF_VEHICLES").cast("double").alias("y")),
              ["GEOHASH", "DATE_TIME"], "left")
        .withColumn("is_missing", F.col("y").isNull())
    )

    # 4. Zaman bayrakları (02_temporal_features.py ile birebir aynı tanım)
    d_str = F.date_format("DATE_TIME", "yyyy-MM-dd")
    iso_dow = ((F.dayofweek("DATE_TIME") + 5) % 7) + 1
    holiday_name = (
        F.when((d_str >= "2024-06-15") & (d_str <= "2024-06-23"), "Kurban Bayrami")
        .when(d_str == "2024-07-15", "15 Temmuz")
        .when(d_str == "2024-08-30", "30 Agustos")
        .when(d_str == "2024-10-29", "29 Ekim")
        .otherwise("Normal")
    )
    is_school_open = (d_str >= "2024-09-09") & ~((d_str >= "2024-11-11") & (d_str <= "2024-11-15"))
    split = F.when(F.dayofmonth("DATE_TIME") <= TRAIN_LAST_DAY, "train").otherwise("test")
    is_gap = (F.dayofmonth("DATE_TIME") == 1) & (F.month("DATE_TIME") > 6)
    grid = (
        grid.withColumn("hour", F.hour("DATE_TIME"))
        .withColumn("day_of_week", iso_dow)
        .withColumn("is_weekend", iso_dow >= 6)
        .withColumn("holiday_name", holiday_name)
        .withColumn("is_holiday", F.col("holiday_name") != "Normal")
        .withColumn("is_school_open", is_school_open)
        .withColumn("split", split)
        .withColumn("is_gap", is_gap)
        .withColumn("day_of_month", F.dayofmonth("DATE_TIME"))
        .withColumn("year_month", F.date_format("DATE_TIME", "yyyy-MM"))
    )

    # 5. Doldurma profili: yalnızca train, tatil dışı, gözlenen satırlar
    profile = (
        grid.filter((F.col("split") == "train") & ~F.col("is_missing") & ~F.col("is_holiday"))
        .groupBy("GEOHASH", "is_weekend", "hour")
        .agg(F.avg("y").alias("profile_veh"))
    )
    geo_fallback = (
        grid.filter((F.col("split") == "train") & ~F.col("is_missing"))
        .groupBy("GEOHASH").agg(F.avg("y").alias("_geo_mean"))
    )
    grid = (
        grid.join(profile, ["GEOHASH", "is_weekend", "hour"], "left")
        .join(geo_fallback, "GEOHASH", "left")
        .withColumn("profile_veh", F.coalesce("profile_veh", "_geo_mean"))
        .drop("_geo_mean")
        .withColumn("y_filled", F.coalesce("y", "profile_veh"))  # SADECE geçmiş özellikler için
    )

    # 6. Zaman-doğru lag ve kayan ortalamalar (tam ızgara => lag(k) = k saat önce)
    w = Window.partitionBy("GEOHASH").orderBy("DATE_TIME")
    for k in LAGS:
        grid = (
            grid.withColumn(f"lag_{k}h", F.lag("y_filled", k).over(w))
            .withColumn(f"lag_{k}h_imputed", F.lag("is_missing", k).over(w))
        )
    grid = (
        grid.withColumn("roll_mean_3h", F.avg("y_filled").over(w.rowsBetween(-3, -1)))
        .withColumn("roll_mean_24h", F.avg("y_filled").over(w.rowsBetween(-24, -1)))
        .withColumn("roll_obs_24h", F.sum((~F.col("is_missing")).cast("int")).over(w.rowsBetween(-24, -1)))
        # 24 saat sonrası deneyi için: tahmin anında (t-24) bilinen en yakın bilgi
        .withColumn("roll_mean_24h_d1", F.avg("y_filled").over(w.rowsBetween(-48, -25)))
        .withColumn("y_log1p", F.log1p("y"))
    )

    out = grid.select(
        "GEOHASH", "DATE_TIME", "year_month", "split", "is_gap", "day_of_month", "DISTRICT", "SIDE",
        "y", "y_log1p", "is_missing", "is_outage_hour",
        "hour", "day_of_week", "is_weekend", "is_holiday", "holiday_name", "is_school_open",
        *[f"lag_{k}h" for k in LAGS], *[f"lag_{k}h_imputed" for k in LAGS],
        "roll_mean_3h", "roll_mean_24h", "roll_obs_24h", "roll_mean_24h_d1", "profile_veh",
    )

    if OUT_PARQUET.exists():
        shutil.rmtree(OUT_PARQUET)
    out.repartition("year_month").write.mode("overwrite").partitionBy("year_month") \
        .option("compression", "snappy").parquet(str(OUT_PARQUET))
    build_sec = round(time.perf_counter() - t0, 2)

    # 7. Doğrulama
    t1 = time.perf_counter()
    p = spark.read.parquet(str(OUT_PARQUET))
    total = p.count()
    assert total == n_cells * EXPECTED_HOURS, f"Izgara {total} != {n_cells} x {EXPECTED_HOURS}"

    # (a) lag_1h, gözlenmiş bir önceki saatte gerçek değere eşit mi? (öz-join ile bağımsız kontrol)
    prev = p.select("GEOHASH", (F.col("DATE_TIME") + F.expr("INTERVAL 1 HOUR")).alias("DATE_TIME"),
                    F.col("y").alias("_y_prev"))
    lag_chk = (
        p.filter(~F.col("lag_1h_imputed")).join(prev, ["GEOHASH", "DATE_TIME"])
        .agg(F.count("*").alias("n"), F.sum((F.abs(F.col("lag_1h") - F.col("_y_prev")) > 1e-9).cast("int")).alias("mismatch"))
        .collect()[0].asDict()
    )
    # (b) 168 saat lag'i: aynı kontrol
    prev168 = p.select("GEOHASH", (F.col("DATE_TIME") + F.expr("INTERVAL 168 HOURS")).alias("DATE_TIME"),
                       F.col("y").alias("_y_prev"))
    lag168_chk = (
        p.filter(~F.col("lag_168h_imputed")).join(prev168, ["GEOHASH", "DATE_TIME"])
        .agg(F.count("*").alias("n"), F.sum((F.abs(F.col("lag_168h") - F.col("_y_prev")) > 1e-9).cast("int")).alias("mismatch"))
        .collect()[0].asDict()
    )
    # (c) Gözlenen satır sayısı kaynakla tutuyor mu?
    observed = p.filter(~F.col("is_missing")).count()
    src_rows_kept = obs.join(cells.select("GEOHASH"), "GEOHASH", "left_semi").count()

    by_split = [r.asDict() for r in p.groupBy("split").agg(
        F.count("*").alias("rows"),
        F.sum((~F.col("is_missing")).cast("int")).alias("observed_rows"),
        F.round(F.avg(F.col("is_missing").cast("double")) * 100, 2).alias("missing_pct"),
        F.round(F.avg("y"), 2).alias("y_mean"),
        F.round(F.expr("percentile_approx(y, 0.5)"), 1).alias("y_median"),
        F.min("DATE_TIME").cast("string").alias("from"),
        F.max("DATE_TIME").cast("string").alias("to"),
    ).orderBy("from").collect()]

    imputed_pct = p.filter(~F.col("is_missing")).select(
        *[F.round(F.avg(F.col(f"lag_{k}h_imputed").cast("double")) * 100, 2).alias(f"lag_{k}h") for k in LAGS]
    ).collect()[0].asDict()
    nulls = p.select(*[F.sum(F.col(c).isNull().cast("int")).alias(c) for c in
                       [f"lag_{k}h" for k in LAGS] + ["roll_mean_3h", "roll_mean_24h", "profile_veh"]]).collect()[0].asDict()

    # Problem tanımını destekleyen saatlik profil (gözlenen satırlar)
    hourly = p.filter(~F.col("is_missing")).groupBy("hour").agg(F.avg("y").alias("v")).agg(
        F.round(F.min("v"), 1).alias("min_hourly_mean"), F.round(F.max("v"), 1).alias("max_hourly_mean")
    ).collect()[0].asDict()
    y_dist = p.filter(~F.col("is_missing")).agg(
        F.round(F.expr("percentile_approx(y, 0.5)"), 1).alias("median"),
        F.max("y").alias("max"), F.round(F.skewness("y"), 2).alias("skewness"),
        F.round(F.skewness("y_log1p"), 2).alias("skewness_log1p"),
    ).collect()[0].asDict()
    verify_sec = round(time.perf_counter() - t1, 2)

    metrics = {
        "timings_sec": {"build_and_write": build_sec, "verification": verify_sec},
        "output_parquet_size_mb": dir_size_mb(OUT_PARQUET),
        "target": "NUMBER_OF_VEHICLES (t saati); ozellikler t-1 ve oncesi; modelde log1p",
        "grid": {
            "hours": n_hours, "outage_hours": n_outage, "published_hours": published_hours,
            "cells_in_cleaned": n_cells_all, "cells_kept": n_cells,
            "cells_dropped_low_coverage": n_cells_all - n_cells, "min_coverage": MIN_COVERAGE,
            "observed_rows_dropped_with_cells": int(dropped_rows),
            "panel_rows": total, "observed_rows": observed, "missing_rows": total - observed,
        },
        "split": {"train": f"ayin 1-{TRAIN_LAST_DAY}'i", "test": f"ayin {TRAIN_LAST_DAY + 1}'i ve sonrasi",
                  "gap": "Tem-Kas aylarinin 1'i egitimden cikarilir (is_gap)"},
        "by_split": by_split,
        "feature_imputation": {
            "policy": "Yalnizca gecmis ozellikler doldurulur; profil = train, tatil disi, gozlenen satirlarin "
                      "(GEOHASH, is_weekend, hour) ortalamasi; yoksa GEOHASH train ortalamasi. Hedef doldurulmaz.",
            "imputed_lag_pct_on_observed_rows": imputed_pct,
            "remaining_nulls": nulls,
        },
        "checks": {
            "grid_complete": total == n_cells * EXPECTED_HOURS,
            "observed_rows_match_source": observed == src_rows_kept,
            "lag_1h_exact": lag_chk,
            "lag_168h_exact": lag168_chk,
        },
        "problem_evidence": {"hourly_mean_vehicles": hourly, "target_distribution": y_dist},
    }
    OUT_METRICS.write_text(json.dumps(metrics, indent=2, ensure_ascii=False, default=str), encoding="utf-8")
    print(json.dumps(metrics, indent=2, ensure_ascii=False, default=str))
    spark.stop()


if __name__ == "__main__":
    main()
