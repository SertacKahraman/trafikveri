import json
import sys
import time
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
from pyspark.sql import functions as F
from shapely.geometry import shape

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spark_session import get_spark

ENRICHED_PARQUET = Path("data/processed/enriched_temporal.parquet")
LOOKUP_PARQUET = Path("data/reference/geohash_lookup.parquet")
GEOJSON_PATH = Path("data/reference/istanbul_districts.geojson")
STEP2_METRICS = Path("report/01_step2_metrics.json")
STEP3_METRICS = Path("report/01_step3_temporal_metrics.json")
STEP4_METRICS = Path("report/01_step4_spatial_metrics.json")
FIG_DIR = Path("report/figures")
OUT_METRICS = Path("report/01_step5_eda_metrics.json")

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "axes.edgecolor": "#CBD5E1",
    "axes.linewidth": 0.8,
    "axes.titlesize": 13,
    "axes.titleweight": "bold",
    "axes.labelsize": 11,
    "xtick.labelsize": 9.5,
    "ytick.labelsize": 9.5,
    "figure.facecolor": "white",
    "axes.facecolor": "white",
})

EXPECTED_HOURS = {
    "2024-02": 696, "2024-03": 744, "2024-04": 720, "2024-05": 744,
    "2024-06": 720, "2024-07": 744, "2024-08": 744, "2024-09": 720,
    "2024-10": 744, "2024-11": 720, "2024-12": 744, "2025-01": 744,
}


def save_fig(fig, name: str) -> str:
    FIG_DIR.mkdir(parents=True, exist_ok=True)
    p = FIG_DIR / name
    fig.savefig(p, dpi=300, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    return str(p)


def plot_1_csv_vs_parquet(m2: dict) -> str:
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(13, 5))

    # Sol: Disk boyutu
    labels = ["Ham CSV\n(12 Dosya)", "Partitioned Parquet\n(Snappy)"]
    sizes = [m2["csv_size_mb"], m2["parquet_size_mb"]]
    colors = ["#EF4444", "#10B981"]
    bars = ax1.bar(labels, sizes, color=colors, width=0.52, edgecolor="none")
    ax1.set_title("Disk Boyutu Karşılaştırması (19,89M Satır)")
    ax1.set_ylabel("Boyut (MB)")
    ax1.set_ylim(0, max(sizes) * 1.18)
    ax1.grid(axis="y", linestyle="--", alpha=0.4)
    for b, v in zip(bars, sizes):
        ax1.text(b.get_x() + b.get_width() / 2, v + 25, f"{v:,.1f} MB", ha="center", fontweight="bold", fontsize=10.5)
    ax1.annotate(
        f"-%{m2['compression_ratio_pct']} sıkıştırma\n({m2['size_reduction_x']}× daha küçük)",
        xy=(1, sizes[1] + 50), xytext=(0.45, sizes[0] * 0.62),
        arrowprops=dict(arrowstyle="->", color="#059669", lw=1.8),
        fontsize=10.5, fontweight="bold", color="#065F46",
        bbox=dict(boxstyle="round,pad=0.4", facecolor="#D1FAE5", edgecolor="#10B981")
    )

    # Sag: Sorgu hizlari
    bm = m2["benchmarks"]
    q_labels = ["Tam Tarama\n(count)", "Kolon Agregasyon\n(groupBy GEOHASH)", "Tek Ay Filtresi\n(Partition Pruning)"]
    csv_t = [bm["full_count"]["csv_sec"], bm["columnar_groupby"]["csv_sec"], bm["single_month_filter_2025_01"]["csv_sec"]]
    pq_t = [bm["full_count"]["parquet_sec"], bm["columnar_groupby"]["parquet_sec"], bm["single_month_filter_2025_01"]["parquet_sec"]]
    sp = [bm["full_count"]["speedup_x"], bm["columnar_groupby"]["speedup_x"], bm["single_month_filter_2025_01"]["speedup_x"]]

    x = np.arange(len(q_labels))
    w = 0.35
    b1 = ax2.bar(x - w / 2, csv_t, w, label="Ham CSV", color="#EF4444", alpha=0.9)
    b2 = ax2.bar(x + w / 2, pq_t, w, label="Parquet (Snappy)", color="#10B981", alpha=0.95)
    ax2.set_title("PySpark Sorgu Süreleri (CSV vs. Parquet)")
    ax2.set_ylabel("Süre (saniye) — Düşük Daha İyi")
    ax2.set_xticks(x)
    ax2.set_xticklabels(q_labels)
    ax2.set_ylim(0, max(csv_t) * 1.25)
    ax2.grid(axis="y", linestyle="--", alpha=0.4)
    ax2.legend(frameon=True)

    for i in range(len(x)):
        ax2.text(x[i] - w / 2, csv_t[i] + 0.12, f"{csv_t[i]:.2f}s", ha="center", fontsize=9)
        ax2.text(x[i] + w / 2, pq_t[i] + 0.12, f"{pq_t[i]:.2f}s", ha="center", fontsize=9, fontweight="bold", color="#065F46")
        ax2.text(x[i], max(csv_t[i], pq_t[i]) + 0.55, f"{sp[i]}× hızlı", ha="center", fontsize=9.5, fontweight="bold",
                 color="#1D4ED8", bbox=dict(boxstyle="round,pad=0.2", facecolor="#DBEAFE", edgecolor="none"))

    fig.suptitle("Adım 2: CSV → Partitioned Parquet Dönüşüm Kazanımları", fontsize=14.5, fontweight="bold", y=1.02)
    plt.tight_layout()
    return save_fig(fig, "01_eda_csv_vs_parquet.png")


def plot_2_monthly_volume(m2: dict) -> str:
    df_m = pd.DataFrame(m2["monthly_summary"])
    df_m["expected_hours"] = df_m["year_month"].map(EXPECTED_HOURS)
    df_m["missing_hours"] = df_m["expected_hours"] - df_m["unique_hours"]
    df_m["rows_m"] = df_m["rows"] / 1e6

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(12.5, 7.5), sharex=True)
    bar_colors = ["#DC2626" if m == "2024-12" else "#2563EB" for m in df_m["year_month"]]
    bars = ax1.bar(df_m["year_month"], df_m["rows_m"], color=bar_colors, width=0.62)
    ax1.set_title("12 Aylık Kayıt Hacmi (Milyon Satır) ve Eksik Saat Analizi")
    ax1.set_ylabel("Satır Sayısı (Milyon)")
    ax1.set_ylim(0, 2.05)
    ax1.grid(axis="y", linestyle="--", alpha=0.4)
    for b, v in zip(bars, df_m["rows_m"]):
        ax1.text(b.get_x() + b.get_width() / 2, v + 0.04, f"{v:.2f}M", ha="center", fontsize=9, fontweight="bold")

    ax2.bar(df_m["year_month"], df_m["unique_hours"], color="#10B981", width=0.62, label="Mevcut Saat")
    ax2.bar(df_m["year_month"], df_m["missing_hours"], bottom=df_m["unique_hours"], color="#F97316", width=0.62, label="Eksik Saat")
    ax2.set_ylabel("Saat Sayısı")
    ax2.set_xlabel("Ay (year_month)")
    ax2.set_ylim(0, 820)
    ax2.grid(axis="y", linestyle="--", alpha=0.4)
    ax2.legend(loc="upper right")
    for idx, row in df_m.iterrows():
        if row["missing_hours"] > 0:
            ax2.text(idx, row["expected_hours"] + 14, f"-{int(row['missing_hours'])}s", ha="center", fontsize=9, fontweight="bold", color="#C2410C")

    plt.xticks(rotation=30)
    plt.tight_layout()
    return save_fig(fig, "02_eda_monthly_volume_hours.png")


def plot_3_hourly_curves(pdf_hourly: pd.DataFrame) -> str:
    wk = pdf_hourly[pdf_hourly["is_weekend"] == False].sort_values("hour")
    we = pdf_hourly[pdf_hourly["is_weekend"] == True].sort_values("hour")

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(12.5, 7.5), sharex=True)

    # Pik saat golgelendirme
    for ax in (ax1, ax2):
        ax.axvspan(6.5, 9.5, color="#FEF3C7", alpha=0.6, label="Sabah Pik (07–09)" if ax is ax1 else None)
        ax.axvspan(16.5, 19.5, color="#FEE2E2", alpha=0.6, label="Akşam Pik (17–19)" if ax is ax1 else None)
        ax.grid(True, linestyle="--", alpha=0.35)

    ax1.plot(wk["hour"], wk["avg_speed"], marker="o", lw=2.5, color="#1D4ED8", label="Hafta İçi")
    ax1.plot(we["hour"], we["avg_speed"], marker="s", lw=2.5, color="#059669", linestyle="--", label="Hafta Sonu")
    ax1.set_title("24 Saatlik İstanbul Trafik Profili — Hafta İçi vs. Hafta Sonu (19,89M Satır)")
    ax1.set_ylabel("Ortalama Hız (km/s)")
    ax1.legend(loc="upper right", ncol=2)

    ax2.plot(wk["hour"], wk["avg_vehicles"], marker="o", lw=2.5, color="#1D4ED8", label="Hafta İçi")
    ax2.plot(we["hour"], we["avg_vehicles"], marker="s", lw=2.5, color="#059669", linestyle="--", label="Hafta Sonu")
    ax2.set_ylabel("Hücre Başına Ort. Araç Sayısı")
    ax2.set_xlabel("Günün Saati (00 – 23)")
    ax2.set_xticks(range(24))
    ax2.legend(loc="upper left")

    plt.tight_layout()
    return save_fig(fig, "03_eda_hourly_weekday_vs_weekend.png")


def plot_4_dow_hour_heatmap(pdf_hm: pd.DataFrame) -> str:
    day_order = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"]
    name_map = {1: "Pazartesi", 2: "Salı", 3: "Çarşamba", 4: "Perşembe", 5: "Cuma", 6: "Cumartesi", 7: "Pazar"}
    pdf_hm["gun"] = pdf_hm["day_of_week"].map(name_map)
    piv = pdf_hm.pivot(index="gun", columns="hour", values="avg_speed").reindex(day_order)

    fig, ax = plt.subplots(figsize=(14, 5.2))
    sns.heatmap(
        piv, annot=True, fmt=".0f", cmap="RdYlGn", linewidths=0.4, linecolor="white",
        cbar_kws={"label": "Ortalama Hız (km/s)"}, ax=ax, annot_kws={"size": 8.5}
    )
    ax.set_title("Haftanın Günü × Saat (7×24) Ortalama Trafik Hızı Isı Matrisi (km/s)")
    ax.set_xlabel("Saat")
    ax.set_ylabel("")
    plt.tight_layout()
    return save_fig(fig, "04_eda_dow_hour_heatmap.png")


def plot_5_season_timeslot(m3: dict) -> str:
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(13.5, 5.2))

    # Mevsimler
    s_order = ["Kis", "Ilkbahar", "Yaz", "Sonbahar"]
    s_labels = ["Kış", "İlkbahar", "Yaz", "Sonbahar"]
    df_s = pd.DataFrame(m3["by_season"]).set_index("season").reindex(s_order)
    x1 = np.arange(len(s_order))
    b1 = ax1.bar(x1, df_s["avg_speed"], color=["#3B82F6", "#10B981", "#F59E0B", "#EA580C"], width=0.55)
    ax1.set_title("Mevsimlere Göre Ortalama Hız ve Araç Hacmi")
    ax1.set_xticks(x1)
    ax1.set_xticklabels(s_labels)
    ax1.set_ylabel("Ortalama Hız (km/s)")
    ax1.set_ylim(52, 59)
    ax1.grid(axis="y", linestyle="--", alpha=0.4)
    for b, sp, vh in zip(b1, df_s["avg_speed"], df_s["avg_vehicles"]):
        ax1.text(b.get_x() + b.get_width() / 2, sp + 0.15, f"{sp:.2f} km/s\n({vh:.0f} araç)", ha="center", fontsize=9, fontweight="bold")

    # Zaman dilimleri
    ts_order = ["Gece (00-05)", "Sabah Pik (06-09)", "Gunduz (10-15)", "Aksam Pik (16-20)", "Aksam (21-23)"]
    ts_labels = ["Gece\n(00-05)", "Sabah Pik\n(06-09)", "Gündüz\n(10-15)", "Akşam Pik\n(16-20)", "Akşam\n(21-23)"]
    df_ts = pd.DataFrame(m3["by_time_slot"]).set_index("time_slot").reindex(ts_order)
    x2 = np.arange(len(ts_order))
    ts_colors = ["#1E3A8A", "#F59E0B", "#3B82F6", "#DC2626", "#6366F1"]
    b2 = ax2.bar(x2, df_ts["avg_speed"], color=ts_colors, width=0.58)
    ax2.set_title("Zaman Dilimlerine Göre Ortalama Hız ve Araç Hacmi")
    ax2.set_xticks(x2)
    ax2.set_xticklabels(ts_labels)
    ax2.set_ylabel("Ortalama Hız (km/s)")
    ax2.set_ylim(50, 62.5)
    ax2.grid(axis="y", linestyle="--", alpha=0.4)
    for b, sp, vh in zip(b2, df_ts["avg_speed"], df_ts["avg_vehicles"]):
        ax2.text(b.get_x() + b.get_width() / 2, sp + 0.25, f"{sp:.2f}\n({vh:.0f} araç)", ha="center", fontsize=8.8, fontweight="bold")

    plt.tight_layout()
    return save_fig(fig, "05_eda_season_timeslot.png")


def plot_6_istanbul_map(pdf_geo: pd.DataFrame) -> str:
    with open(GEOJSON_PATH, encoding="utf-8") as f:
        gj = json.load(f)

    fig, ax = plt.subplots(figsize=(13.5, 8))
    ax.set_facecolor("#F0F9FF")

    # Ilce sinirlari arkaplani
    for feat in gj["features"]:
        geom = shape(feat["geometry"])
        polys = [geom] if geom.geom_type == "Polygon" else list(geom.geoms)
        for poly in polys:
            xs, ys = poly.exterior.xy
            ax.fill(xs, ys, facecolor="#F8FAFC", edgecolor="#94A3B8", linewidth=0.6, zorder=1)

    sc = ax.scatter(
        pdf_geo["LONGITUDE"], pdf_geo["LATITUDE"],
        c=pdf_geo["avg_speed"], cmap="RdYlGn", vmin=20, vmax=95,
        s=14, alpha=0.88, edgecolors="none", zorder=2
    )
    cbar = plt.colorbar(sc, ax=ax, shrink=0.78, pad=0.02)
    cbar.set_label("12 Aylık Ortalama Hız (km/s)", fontsize=10.5)

    ax.set_title("İstanbul Uzamsal Trafik Hızı Dağılımı (2.463 Geohash Ölçüm Noktası, 12 Ay)")
    ax.set_xlabel("Boylam (Longitude)")
    ax.set_ylabel("Enlem (Latitude)")
    ax.set_xlim(27.93, 29.68)
    ax.set_ylim(40.74, 41.37)
    ax.set_aspect("equal", adjustable="box")
    ax.grid(True, linestyle=":", alpha=0.35)
    plt.tight_layout()
    return save_fig(fig, "06_eda_istanbul_spatial_map.png")


def plot_7_top15_districts(m4: dict) -> str:
    df_d = pd.DataFrame(m4["all_districts"])
    df_d = df_d[df_d["DISTRICT"] != "Il Siniri Disi"].copy()

    slow15 = df_d.sort_values("avg_speed", ascending=True).head(15).iloc[::-1]
    busy15 = df_d.sort_values("avg_vehicles", ascending=False).head(15).iloc[::-1]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14.5, 6.8))
    side_palette = {"Avrupa": "#2563EB", "Anadolu": "#EA580C"}

    c1 = [side_palette[s] for s in slow15["SIDE"]]
    b1 = ax1.barh(slow15["DISTRICT"], slow15["avg_speed"], color=c1, height=0.7)
    ax1.set_title("En Yavaş 15 İlçe (12 Aylık Ort. Hız)")
    ax1.set_xlabel("Ortalama Hız (km/s)")
    ax1.set_xlim(0, 48)
    ax1.grid(axis="x", linestyle="--", alpha=0.4)
    for b, v in zip(b1, slow15["avg_speed"]):
        ax1.text(v + 0.6, b.get_y() + b.get_height() / 2, f"{v:.1f} km/s", va="center", fontsize=8.8, fontweight="bold")

    c2 = [side_palette[s] for s in busy15["SIDE"]]
    b2 = ax2.barh(busy15["DISTRICT"], busy15["avg_vehicles"], color=c2, height=0.7)
    ax2.set_title("Hücre Başına En Yoğun 15 İlçe (Ort. Araç)")
    ax2.set_xlabel("Ortalama Araç Sayısı / Geohash-Saat")
    ax2.set_xlim(0, 275)
    ax2.grid(axis="x", linestyle="--", alpha=0.4)
    for b, v in zip(b2, busy15["avg_vehicles"]):
        ax2.text(v + 3, b.get_y() + b.get_height() / 2, f"{v:.1f}", va="center", fontsize=8.8, fontweight="bold")

    from matplotlib.patches import Patch
    legend_handles = [Patch(facecolor="#2563EB", label="Avrupa Yakası"), Patch(facecolor="#EA580C", label="Anadolu Yakası")]
    ax2.legend(handles=legend_handles, loc="lower right", frameon=True)

    plt.tight_layout()
    return save_fig(fig, "07_eda_top15_districts.png")


def plot_8_fundamental_diagram(pdf_fd: pd.DataFrame) -> str:
    pdf_fd = pdf_fd.sort_values("bin_id")
    fig, ax1 = plt.subplots(figsize=(12, 5.4))

    x = np.arange(len(pdf_fd))
    ax1.plot(x, pdf_fd["avg_speed"], marker="o", lw=2.6, color="#DC2626", label="Ortalama Hız (km/s)")
    ax1.fill_between(x, pdf_fd["p25_speed"], pdf_fd["p75_speed"], color="#FCA5A5", alpha=0.35, label="Çeyrekler Arası (P25–P75)")
    ax1.set_xticks(x)
    ax1.set_xticklabels(pdf_fd["veh_bin"], rotation=20)
    ax1.set_xlabel("Hücre Başına Saatlik Araç Sayısı Aralığı")
    ax1.set_ylabel("Hız (km/s)", color="#991B1B")
    ax1.set_title("Temel Trafik Diyagramı: Araç Yoğunluğu vs. Hız Dağılımı (19,89M Satır)")
    ax1.grid(True, linestyle="--", alpha=0.35)

    ax2 = ax1.twinx()
    ax2.bar(x, pdf_fd["rows"] / 1e6, alpha=0.22, color="#2563EB", width=0.55, label="Gözlem Sayısı (Milyon)")
    ax2.set_ylabel("Kayıt Sayısı (Milyon)", color="#1E40AF")

    lines1, labels1 = ax1.get_legend_handles_labels()
    lines2, labels2 = ax2.get_legend_handles_labels()
    ax1.legend(lines1 + lines2, labels1 + labels2, loc="upper right")

    plt.tight_layout()
    return save_fig(fig, "08_eda_fundamental_diagram.png")


def main():
    t0 = time.perf_counter()
    spark = get_spark("Step5_EDA_Plots", memory="4g")

    m2 = json.loads(STEP2_METRICS.read_text(encoding="utf-8"))
    m3 = json.loads(STEP3_METRICS.read_text(encoding="utf-8"))
    m4 = json.loads(STEP4_METRICS.read_text(encoding="utf-8"))

    df = spark.read.parquet(str(ENRICHED_PARQUET))

    # 1. Saatlik hafta ici vs hafta sonu
    pdf_hourly = (
        df.groupBy("is_weekend", "hour")
        .agg(
            F.round(F.avg("AVERAGE_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
        )
        .toPandas()
    )

    # 2. 7x24 isi matrisi
    pdf_hm = (
        df.groupBy("day_of_week", "hour")
        .agg(F.round(F.avg("AVERAGE_SPEED"), 2).alias("avg_speed"))
        .toPandas()
    )

    # 3. Geohash bazli 12 aylik ort hiz (harita icin)
    pdf_geo = (
        df.groupBy("GEOHASH")
        .agg(
            F.avg("LATITUDE").alias("LATITUDE"),
            F.avg("LONGITUDE").alias("LONGITUDE"),
            F.round(F.avg("AVERAGE_SPEED"), 2).alias("avg_speed"),
            F.round(F.avg("NUMBER_OF_VEHICLES"), 2).alias("avg_vehicles"),
        )
        .toPandas()
    )

    # 4. Temel trafik diyagrami (arac sayisi dilimleri)
    v = F.col("NUMBER_OF_VEHICLES")
    bin_id = (
        F.when(v <= 10, 1).when(v <= 25, 2).when(v <= 50, 3)
        .when(v <= 100, 4).when(v <= 150, 5).when(v <= 200, 6)
        .when(v <= 300, 7).when(v <= 450, 8).otherwise(9)
    )
    bin_lbl = (
        F.when(v <= 10, "1-10").when(v <= 25, "11-25").when(v <= 50, "26-50")
        .when(v <= 100, "51-100").when(v <= 150, "101-150").when(v <= 200, "151-200")
        .when(v <= 300, "201-300").when(v <= 450, "301-450").otherwise("450+")
    )
    pdf_fd = (
        df.withColumn("bin_id", bin_id).withColumn("veh_bin", bin_lbl)
        .groupBy("bin_id", "veh_bin")
        .agg(
            F.count("*").alias("rows"),
            F.round(F.avg("AVERAGE_SPEED"), 2).alias("avg_speed"),
            F.expr("percentile_approx(AVERAGE_SPEED, 0.25)").alias("p25_speed"),
            F.expr("percentile_approx(AVERAGE_SPEED, 0.75)").alias("p75_speed"),
        )
        .orderBy("bin_id")
        .toPandas()
    )

    spark_agg_sec = round(time.perf_counter() - t0, 2)
    spark.stop()

    t1 = time.perf_counter()
    figs = [
        plot_1_csv_vs_parquet(m2),
        plot_2_monthly_volume(m2),
        plot_3_hourly_curves(pdf_hourly),
        plot_4_dow_hour_heatmap(pdf_hm),
        plot_5_season_timeslot(m3),
        plot_6_istanbul_map(pdf_geo),
        plot_7_top15_districts(m4),
        plot_8_fundamental_diagram(pdf_fd),
    ]
    plot_sec = round(time.perf_counter() - t1, 2)

    # Pik saat ozeti (hafta ici en dusuk hiz saati ve en yuksek arac saati)
    wk = pdf_hourly[pdf_hourly["is_weekend"] == False]
    slowest_wk_row = wk.loc[wk["avg_speed"].idxmin()].to_dict()
    busiest_wk_row = wk.loc[wk["avg_vehicles"].idxmax()].to_dict()

    summary = {
        "spark_eda_agg_sec": spark_agg_sec,
        "plotting_8_figs_sec": plot_sec,
        "generated_figures": figs,
        "weekday_peak_highlights": {
            "slowest_hour": {"hour": int(slowest_wk_row["hour"]), "avg_speed": float(slowest_wk_row["avg_speed"]), "avg_vehicles": float(slowest_wk_row["avg_vehicles"])},
            "busiest_hour": {"hour": int(busiest_wk_row["hour"]), "avg_speed": float(busiest_wk_row["avg_speed"]), "avg_vehicles": float(busiest_wk_row["avg_vehicles"])},
        },
        "fundamental_diagram_bins": pdf_fd.to_dict(orient="records"),
    }
    OUT_METRICS.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    print("\n=== STEP 5 EDA METRICS ===")
    print(json.dumps(summary, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
