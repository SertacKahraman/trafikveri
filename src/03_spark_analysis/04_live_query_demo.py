"""
Ogrenci 3 / Adim 4: Sunumda Canli PySpark Sorgu Degisikligi CLI Araci

Ornek kullanimlar:
  python src/03_spark_analysis/04_live_query_demo.py --months 2024-11 --hours 8 --top 10
  python src/03_spark_analysis/04_live_query_demo.py --districts Kadikoy Besiktas --weekend 1
  python src/03_spark_analysis/04_live_query_demo.py --side Avrupa --hours 17 18 19 --weekend 0 --top 10
"""
import argparse
import sys
import time
from pathlib import Path

from pyspark.sql import functions as F

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spark_session import get_spark

IN_PARQUET = Path("data/processed/cleaned_traffic.parquet")

TR_MAP = str.maketrans("çğıöşüÇĞİÖŞÜ", "cgiosuCGIOSU")


def norm_tr(text: str) -> str:
    return text.translate(TR_MAP).lower().strip()


def parse_args():
    p = argparse.ArgumentParser(
        description="Istanbul trafik verisi uzerinde canli PySpark sorgu araci (cleaned_traffic.parquet)."
    )
    p.add_argument("--months", nargs="+", help="Ay filtresi (partition pruning), orn: 2024-11 2024-10")
    p.add_argument("--districts", nargs="+", help="Ilce filtresi (Turkce karakter duyarsiz), orn: Kadikoy Besiktas")
    p.add_argument("--side", choices=["Avrupa", "Anadolu"], help="Yaka filtresi: Avrupa veya Anadolu")
    p.add_argument("--hours", nargs="+", type=int, help="Saat filtresi (0-23), orn: 8 9 18")
    p.add_argument("--weekend", type=int, choices=[0, 1], help="0 = hafta ici, 1 = hafta sonu")
    p.add_argument("--top", type=int, default=10, help="Gosterilecek en ust satir sayisi (varsayilan: 10)")
    p.add_argument("--sort-by", choices=["speed", "vehicles"], default="speed",
                   help="Siralama: speed (en yavas basa) veya vehicles (en yuksek arac basa)")
    p.add_argument("--include-partial", action="store_true",
                   help="Varsayilan olarak is_partial_hour == True satirlari haric tutulur; dahil etmek icin ekleyin.")
    return p.parse_args()


def print_table(headers, rows):
    widths = [len(h) for h in headers]
    str_rows = []
    for r in rows:
        sr = [str(v) for v in r]
        for i, v in enumerate(sr):
            widths[i] = max(widths[i], len(v))
        str_rows.append(sr)

    sep = "+-" + "-+-".join("-" * w for w in widths) + "-+"
    fmt = "| " + " | ".join(f"{{:<{w}}}" for w in widths) + " |"
    print(sep)
    print(fmt.format(*headers))
    print(sep)
    for sr in str_rows:
        print(fmt.format(*sr))
    print(sep)


def main():
    args = parse_args()
    t_start = time.perf_counter()
    spark = get_spark("Ogr3_Live_Query_Demo", memory="4g")
    t_query = time.perf_counter()

    df = spark.read.parquet(str(IN_PARQUET))

    applied = []
    if not args.include_partial:
        df = df.filter(~F.col("is_partial_hour"))
        applied.append("is_partial_hour=False")

    if args.months:
        df = df.filter(F.col("year_month").isin(args.months))
        applied.append(f"year_month IN {args.months} [partition pruning]")

    if args.side:
        df = df.filter(F.col("SIDE") == args.side)
        applied.append(f"SIDE={args.side}")

    if args.hours is not None:
        df = df.filter(F.col("hour").isin(args.hours))
        applied.append(f"hour IN {args.hours}")

    if args.weekend is not None:
        is_wknd = args.weekend == 1
        df = df.filter(F.col("is_weekend") == F.lit(is_wknd))
        applied.append("Hafta Sonu" if is_wknd else "Hafta Ici")

    if args.districts:
        # Turkce karakter duyarsiz ilce eslestirmesi
        targets = {norm_tr(d) for d in args.districts}
        all_dists = [r[0] for r in df.select("DISTRICT").distinct().collect()]
        matched = [d for d in all_dists if norm_tr(d) in targets]
        if not matched:
            print(f"[UYARI] Belirtilen ilceler bulunamadi: {args.districts}")
            spark.stop()
            sys.exit(1)
        df = df.filter(F.col("DISTRICT").isin(matched))
        applied.append(f"DISTRICT IN {matched}")

    # Genel ozet
    summary = (
        df.agg(
            F.count("*").alias("rows"),
            F.countDistinct("GEOHASH").alias("cells"),
            F.countDistinct("DISTRICT").alias("districts"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.sum("NUMBER_OF_VEHICLES").alias("total_vehicles"),
        )
        .collect()[0]
        .asDict()
    )

    if summary["rows"] == 0:
        print("Filtrelerle eslesen kayit bulunamadi.")
        spark.stop()
        return

    # Eger 1-3 ilce ozel olarak secildiyse GEOHASH bazli detay da goster, degilse ilce ozet tablosu
    order_col = F.asc("avg_speed") if args.sort_by == "speed" else F.desc("avg_vehicles")

    dist_rows = (
        df.groupBy("DISTRICT", "SIDE")
        .agg(
            F.count("*").alias("rows"),
            F.countDistinct("GEOHASH").alias("cells"),
            F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            F.sum("NUMBER_OF_VEHICLES").alias("total_vehicles"),
        )
        .orderBy(order_col)
        .limit(args.top)
        .collect()
    )

    hour_rows = None
    if args.districts and len(args.districts) <= 3:
        hour_rows = (
            df.groupBy("DISTRICT", "hour")
            .agg(
                F.round(F.avg("CLEAN_AVG_SPEED"), 2).alias("avg_speed"),
                F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
            )
            .orderBy(order_col)
            .limit(args.top)
            .collect()
        )

    query_sec = round(time.perf_counter() - t_query, 2)
    total_sec = round(time.perf_counter() - t_start, 2)
    spark.stop()

    print("\n" + "=" * 78)
    print("  CANLI PYSPARK TRAFIK SORGUSU — SONUCLAR")
    print("=" * 78)
    print(f"  Filtreler      : {', '.join(applied) if applied else 'Yok (tum veri)'}")
    print(f"  Filtrelenen    : {summary['rows']:,} satir | {summary['cells']:,} geohash | {summary['districts']} ilce")
    print(f"  Genel Ozet     : Ort. Hiz = {summary['avg_speed']} km/s | Ort. Arac = {summary['avg_vehicles']} | Toplam Arac = {summary['total_vehicles']:,}")
    print(f"  Sorgu Suresi   : {query_sec:.2f} sn (Spark acilisi dahil toplam: {total_sec:.2f} sn)")
    print("=" * 78)

    sort_label = "En Yavas -> En Hizli" if args.sort_by == "speed" else "En Yogun Arac -> En Az"
    print(f"\n[Ilce Bazli Ozet — Ilk {len(dist_rows)} ({sort_label})]")
    print_table(
        ["#", "Ilce", "Yaka", "Hucre", "Satir", "Ort. Hiz (km/s)", "Ort. Arac", "Toplam Arac"],
        [
            [
                i,
                r["DISTRICT"],
                r["SIDE"],
                r["cells"],
                f"{r['rows']:,}",
                f"{r['avg_speed']:.2f}",
                f"{r['avg_vehicles']:.2f}",
                f"{r['total_vehicles']:,}",
            ]
            for i, r in enumerate(dist_rows, 1)
        ],
    )

    if hour_rows:
        print(f"\n[Secili Ilcelerde Saat Bazli Kirilim — Ilk {len(hour_rows)} ({sort_label})]")
        print_table(
            ["#", "Ilce", "Saat", "Ort. Hiz (km/s)", "Ort. Arac"],
            [
                [i, r["DISTRICT"], f"{r['hour']:02d}:00", f"{r['avg_speed']:.2f}", f"{r['avg_vehicles']:.2f}"]
                for i, r in enumerate(hour_rows, 1)
            ],
        )


if __name__ == "__main__":
    main()
