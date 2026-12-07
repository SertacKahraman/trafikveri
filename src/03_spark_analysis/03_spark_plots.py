"""
Ogrenci 3 / Adim 3: 300 DPI Aydinlik Temali Sunum Grafikleri

Girdiler:
  - report/03_step1_temporal_spatial.json
  - report/03_step2_window_bottleneck.json
Ciktilar (report/figures/):
  1. 03_heatmap_day_hour.png
  2. 03_top10_districts_bottlenecks.png
  3. 03_rolling7d_anomalies.png
  4. 03_side_holiday_school_compare.png
"""
import json
import time
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns

STEP1_JSON = Path("report/03_step1_temporal_spatial.json")
STEP2_JSON = Path("report/03_step2_window_bottleneck.json")
FIG_DIR = Path("report/figures")

DAY_LABELS_TR = {
    1: "Pazartesi",
    2: "Salı",
    3: "Çarşamba",
    4: "Perşembe",
    5: "Cuma",
    6: "Cumartesi",
    7: "Pazar",
}
HOLIDAY_LABELS_TR = {
    "Normal": "Normal\nHafta İçi",
    "Kurban Bayrami": "Kurban\nBayramı",
    "15 Temmuz": "15 Temmuz",
    "30 Agustos": "30 Ağustos",
    "29 Ekim": "29 Ekim",
}

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "axes.edgecolor": "#CBD5E1",
    "axes.linewidth": 0.8,
    "axes.titlesize": 12.5,
    "axes.titleweight": "bold",
    "axes.labelsize": 10.5,
    "xtick.labelsize": 9.2,
    "ytick.labelsize": 9.2,
    "figure.facecolor": "white",
    "axes.facecolor": "white",
})


def save_fig(fig, name: str) -> Path:
    FIG_DIR.mkdir(parents=True, exist_ok=True)
    out = FIG_DIR / name
    fig.savefig(out, dpi=300, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    return out


def plot_1_heatmap_day_hour(m1: dict) -> Path:
    df = pd.DataFrame(m1["day_hour_matrix"])
    df["day_label"] = df["day_of_week"].map(DAY_LABELS_TR)
    day_order = [DAY_LABELS_TR[i] for i in range(1, 8)]

    piv_spd = df.pivot(index="day_label", columns="hour", values="avg_speed").reindex(day_order)
    piv_veh = df.pivot(index="day_label", columns="hour", values="avg_vehicles").reindex(day_order)

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(15.5, 9.2), sharex=True)

    sns.heatmap(
        piv_spd,
        ax=ax1,
        cmap="RdYlGn",
        annot=True,
        fmt=".1f",
        annot_kws={"size": 7.6},
        linewidths=0.4,
        linecolor="#F1F5F9",
        cbar_kws={"label": "Ortalama Hız (km/s)", "pad": 0.015},
    )
    slowest = m1["day_hour_highlights"]["slowest_cell"]
    slow_day_tr = DAY_LABELS_TR[slowest["day_of_week"]]
    ax1.set_title(
        f"7×24 Gün × Saat Ortalama Hız Isı Haritası — En Yavaş: {slow_day_tr} {slowest['hour']:02d}:00 ({slowest['avg_speed']:.2f} km/s)",
        pad=10,
    )
    ax1.set_ylabel("Haftanın Günü")
    ax1.set_xlabel("")
    ax1.tick_params(axis="y", rotation=0)

    sns.heatmap(
        piv_veh,
        ax=ax2,
        cmap="YlOrRd",
        annot=True,
        fmt=".0f",
        annot_kws={"size": 7.6},
        linewidths=0.4,
        linecolor="#F1F5F9",
        cbar_kws={"label": "Ort. Araç Sayısı / Hücre", "pad": 0.015},
    )
    busiest = m1["day_hour_highlights"]["busiest_cell"]
    busy_day_tr = DAY_LABELS_TR[busiest["day_of_week"]]
    ax2.set_title(
        f"7×24 Gün × Saat Ortalama Araç Yoğunluğu Isı Haritası — En Yoğun: {busy_day_tr} {busiest['hour']:02d}:00 ({busiest['avg_vehicles']:.1f} araç/hücre)",
        pad=10,
    )
    ax2.set_ylabel("Haftanın Günü")
    ax2.set_xlabel("Günün Saati (00–23)")
    ax2.set_xticklabels([f"{h:02d}" for h in range(24)], rotation=0)
    ax2.tick_params(axis="y", rotation=0)

    fig.suptitle(
        "İstanbul Trafiği 7×24 Zamansal Örüntüsü (Haz–Kas 2024 · Kısmi Kesinti Saatleri Hariç, 10,03 M Satır)",
        fontsize=14,
        fontweight="bold",
        y=0.995,
    )
    plt.tight_layout(rect=[0, 0, 1, 0.975])
    return save_fig(fig, "03_heatmap_day_hour.png")


def plot_2_top10_districts_bottlenecks(m1: dict, m2: dict) -> Path:
    slow10 = pd.DataFrame(m1["top10_slowest_districts"]).iloc[::-1]
    bot10 = pd.DataFrame(m2["bottleneck_districts_evening"][:10]).iloc[::-1]

    side_palette = {"Avrupa": "#2563EB", "Anadolu": "#D97706"}

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(15.5, 6.4))

    # Sol: En yavas 10 ilce (6 aylik ortalama hiz)
    c1 = [side_palette.get(s, "#64748B") for s in slow10["SIDE"]]
    bars1 = ax1.barh(slow10["DISTRICT"], slow10["avg_speed"], color=c1, edgecolor="none", height=0.68)
    ax1.set_title("En Yavaş 10 İlçe (6 Aylık Ortalama Hız)", pad=10)
    ax1.set_xlabel("Ortalama Hız (km/s)")
    ax1.set_xlim(0, slow10["avg_speed"].max() * 1.24)
    ax1.grid(axis="x", linestyle="--", alpha=0.4)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    for bar, (_, row) in zip(bars1, slow10.iterrows()):
        ax1.text(
            bar.get_width() + 0.5,
            bar.get_y() + bar.get_height() / 2,
            f"{row['avg_speed']:.1f} km/s  ({row['avg_vehicles']:.0f} araç)",
            va="center",
            fontsize=8.8,
            color="#1E293B",
            fontweight="bold",
        )

    # Sag: Aksam pik (17-19) en yuksek Congestion Index'li 10 darbogaz ilce
    c2 = [side_palette.get(s, "#64748B") for s in bot10["SIDE"]]
    bars2 = ax2.barh(bot10["DISTRICT"], bot10["avg_congestion_pct"], color=c2, edgecolor="none", height=0.68)
    ax2.set_title("En Kritik 10 Darboğaz İlçe (Akşam Pik 17–19 Yoğunluk İndeksi)", pad=10)
    ax2.set_xlabel("Yoğunluk İndeksi — Serbest Akışa Göre Hız Kaybı (%)")
    ax2.set_xlim(0, bot10["avg_congestion_pct"].max() * 1.32)
    ax2.grid(axis="x", linestyle="--", alpha=0.4)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    for bar, (_, row) in zip(bars2, bot10.iterrows()):
        ax2.text(
            bar.get_width() + 0.6,
            bar.get_y() + bar.get_height() / 2,
            f"%{row['avg_congestion_pct']:.1f}  ({row['avg_free_flow_speed']:.0f}→{row['avg_speed']:.0f} km/s)",
            va="center",
            fontsize=8.6,
            color="#1E293B",
            fontweight="bold",
        )

    from matplotlib.patches import Patch
    handles = [Patch(facecolor="#2563EB", label="Avrupa Yakası"), Patch(facecolor="#D97706", label="Anadolu Yakası")]
    fig.legend(handles=handles, loc="upper center", bbox_to_anchor=(0.5, 0.945), ncol=2, frameon=False, fontsize=10)
    fig.suptitle(
        "İstanbul'un En Yavaş ve En Kritik Darboğaz İlçeleri (PySpark GroupBy & Window dense_rank)",
        fontsize=13.8,
        fontweight="bold",
        y=0.995,
    )
    plt.tight_layout(rect=[0, 0, 1, 0.91])
    return save_fig(fig, "03_top10_districts_bottlenecks.png")


def plot_3_rolling7d_anomalies(m2: dict) -> Path:
    df = pd.DataFrame(m2["daily_rolling_city"])
    df["dt"] = pd.to_datetime(df["date"])

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(15.0, 8.2), sharex=True)

    # Shaded event spans
    events = [
        ("2024-06-15", "2024-06-23", "#FEE2E2", "Kurban Bayramı"),
        ("2024-11-11", "2024-11-15", "#FEF3C7", "Kasım Ara Tatili"),
    ]
    for start, end, color, _ in events:
        ax1.axvspan(pd.Timestamp(start), pd.Timestamp(end), color=color, alpha=0.55, zorder=0)
        ax2.axvspan(pd.Timestamp(start), pd.Timestamp(end), color=color, alpha=0.55, zorder=0)

    # Panel 1: Ortalama Arac Sayisi + 7 Gunluk Kayan Ortalama
    ax1.plot(df["dt"], df["avg_vehicles"], color="#93C5FD", lw=1.2, alpha=0.9, label="Günlük Ortalama Araç / Hücre")
    ax1.plot(df["dt"], df["roll7d_avg_vehicles"], color="#1D4ED8", lw=2.5, label="7 Günlük Kayan Ortalama (rowsBetween(-6, 0))")

    # Anomali ve kritik gun noktalari
    markers = [
        ("2024-06-16", "Kurban Bayramı\n(16 Haz)", (0, -34), "#DC2626"),
        ("2024-07-15", "15 Temmuz", (-18, -32), "#DC2626"),
        ("2024-08-30", "30 Ağustos", (-22, -32), "#DC2626"),
        ("2024-09-09", "Okul Açılışı\n(9 Eyl)", (-8, 22), "#059669"),
        ("2024-10-29", "29 Ekim", (-18, -32), "#DC2626"),
        ("2024-11-11", "Ara Tatil\n(11–15 Kas)", (8, 14), "#D97706"),
    ]
    for dstr, label, offset, col in markers:
        sub = df[df["date"] == dstr]
        if not sub.empty:
            x = sub["dt"].iloc[0]
            y = sub["avg_vehicles"].iloc[0]
            ax1.scatter([x], [y], color=col, s=55, zorder=5, edgecolor="white", linewidth=0.9)
            ax1.annotate(
                f"{label}\n({y:.0f})",
                xy=(x, y),
                xytext=offset,
                textcoords="offset points",
                fontsize=8.3,
                fontweight="bold",
                color=col,
                ha="center",
                arrowprops=dict(arrowstyle="->", color=col, lw=1.0),
            )

    ax1.set_title("Günlük Araç Yoğunluğu ve 7 Günlük Kayan Pencere Trendi (Anomali Günler İşaretli)", pad=8)
    ax1.set_ylabel("Ort. Araç Sayısı / Hücre")
    ax1.set_ylim(40, df["avg_vehicles"].max() * 1.26)
    ax1.grid(True, linestyle="--", alpha=0.35)
    ax1.legend(loc="upper left", frameon=True, facecolor="white", framealpha=0.95)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)

    # Panel 2: Ortalama Hiz + 7 Gunluk Kayan Ortalama
    ax2.plot(df["dt"], df["avg_speed"], color="#FCA5A5", lw=1.2, alpha=0.9, label="Günlük Ortalama Hız (km/s)")
    ax2.plot(df["dt"], df["roll7d_avg_speed"], color="#B91C1C", lw=2.5, label="7 Günlük Kayan Ortalama (Hız)")

    for dstr, label, offset, col in [
        ("2024-06-16", "Kurban Bayramı", (10, 18), "#DC2626"),
        ("2024-09-09", "Okul Açılışı", (-10, -28), "#059669"),
        ("2024-10-29", "29 Ekim", (-12, 18), "#DC2626"),
    ]:
        sub = df[df["date"] == dstr]
        if not sub.empty:
            x = sub["dt"].iloc[0]
            y = sub["avg_speed"].iloc[0]
            ax2.scatter([x], [y], color=col, s=50, zorder=5, edgecolor="white", linewidth=0.9)
            ax2.annotate(
                f"{label} ({y:.1f} km/s)",
                xy=(x, y),
                xytext=offset,
                textcoords="offset points",
                fontsize=8.3,
                fontweight="bold",
                color=col,
                ha="center",
                arrowprops=dict(arrowstyle="->", color=col, lw=1.0),
            )

    ax2.set_title("Günlük Ortalama Hız ve 7 Günlük Kayan Pencere Trendi", pad=8)
    ax2.set_ylabel("Ortalama Hız (km/s)")
    ax2.set_xlabel("Tarih (Haziran – Kasım 2024)")
    ax2.grid(True, linestyle="--", alpha=0.35)
    ax2.legend(loc="upper right", frameon=True, facecolor="white", framealpha=0.9)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    ax2.xaxis.set_major_locator(mdates.MonthLocator())
    ax2.xaxis.set_major_formatter(mdates.DateFormatter("%Y-%m"))

    fig.suptitle(
        "PySpark 7 Günlük Kayan Pencere Analizi: Bayram, Tatil ve Okul Açılışı Anomalileri",
        fontsize=14,
        fontweight="bold",
        y=0.995,
    )
    plt.tight_layout(rect=[0, 0, 1, 0.97])
    return save_fig(fig, "03_rolling7d_anomalies.png")


def plot_4_side_holiday_school_compare(m1: dict) -> Path:
    df_side = pd.DataFrame(m1["by_side"])
    df_hol = pd.DataFrame(m1["by_holiday_weekday"])
    df_sch = pd.DataFrame(m1["by_school_weekday_non_holiday"])

    # Holiday ordering: Normal first, then descending avg_vehicles
    hol_order = ["Normal", "30 Agustos", "15 Temmuz", "29 Ekim", "Kurban Bayrami"]
    df_hol = df_hol.set_index("holiday_name").reindex([h for h in hol_order if h in set(df_hol["holiday_name"])]).reset_index()

    fig, axes = plt.subplots(1, 3, figsize=(16.5, 5.6), gridspec_kw={"width_ratios": [1.0, 1.65, 1.0]})

    # --- Panel 1: Avrupa vs Anadolu ---
    ax = axes[0]
    x = np.arange(len(df_side))
    w = 0.36
    b1 = ax.bar(x - w / 2, df_side["avg_vehicles"], width=w, color="#2563EB", label="Ort. Araç / Hücre")
    ax_r = ax.twinx()
    b2 = ax_r.bar(x + w / 2, df_side["avg_speed"], width=w, color="#F59E0B", label="Ort. Hız (km/s)")
    ax.set_xticks(x)
    ax.set_xticklabels(df_side["SIDE"], fontweight="bold")
    ax.set_ylabel("Ort. Araç / Hücre", color="#1D4ED8")
    ax_r.set_ylabel("Ort. Hız (km/s)", color="#B45309")
    ax.set_ylim(0, df_side["avg_vehicles"].max() * 1.25)
    ax_r.set_ylim(45, 65)
    ax.set_title("Avrupa vs. Anadolu Yakası", pad=10)
    ax.grid(axis="y", linestyle="--", alpha=0.35)
    for bar in b1:
        ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + 2, f"{bar.get_height():.1f}",
                ha="center", va="bottom", fontsize=9, fontweight="bold", color="#1D4ED8")
    for bar in b2:
        ax_r.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + 0.4, f"{bar.get_height():.1f}",
                  ha="center", va="bottom", fontsize=9, fontweight="bold", color="#B45309")
    h1, l1 = ax.get_legend_handles_labels()
    h2, l2 = ax_r.get_legend_handles_labels()
    ax.legend(h1 + h2, l1 + l2, loc="upper left", fontsize=8.3, frameon=True, facecolor="white")

    # --- Panel 2: Resmi Tatiller vs Normal Hafta Ici ---
    ax = axes[1]
    colors_hol = ["#1E293B" if h == "Normal" else "#DC2626" for h in df_hol["holiday_name"]]
    labels_hol = [HOLIDAY_LABELS_TR.get(h, h) for h in df_hol["holiday_name"]]
    bars = ax.bar(labels_hol, df_hol["avg_vehicles"], color=colors_hol, width=0.58)
    ax.set_title("Hafta İçi Resmi Tatiller vs. Normal Gün", pad=10)
    ax.set_ylabel("Ort. Araç / Hücre")
    ax.set_ylim(0, df_hol["avg_vehicles"].max() * 1.26)
    ax.grid(axis="y", linestyle="--", alpha=0.35)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    for bar, (_, row) in zip(bars, df_hol.iterrows()):
        diff_str = f"\n({row['veh_diff_vs_normal_pct']:+.1f}%)" if row["holiday_name"] != "Normal" else "\n(Baz)"
        ax.text(
            bar.get_x() + bar.get_width() / 2,
            bar.get_height() + 2.2,
            f"{row['avg_vehicles']:.1f}{diff_str}",
            ha="center",
            va="bottom",
            fontsize=8.6,
            fontweight="bold",
            color="#991B1B" if row["holiday_name"] != "Normal" else "#0F172A",
        )
        ax.text(
            bar.get_x() + bar.get_width() / 2,
            bar.get_height() * 0.5,
            f"{row['avg_speed']:.1f}\nkm/s",
            ha="center",
            va="center",
            fontsize=8.4,
            fontweight="bold",
            color="white",
        )

    # --- Panel 3: Okul Acik vs Okul Kapali (Tatilsiz Hafta Ici) ---
    ax = axes[2]
    sch_labels = [
        f"Okul Kapalı\n({int(r['unique_days'])} gün)" if not r["is_school_open"] else f"Okul Açık\n({int(r['unique_days'])} gün)"
        for _, r in df_sch.iterrows()
    ]
    x = np.arange(len(df_sch))
    w = 0.36
    b1 = ax.bar(x - w / 2, df_sch["avg_vehicles"], width=w, color="#059669", label="Ort. Araç / Hücre")
    ax_r = ax.twinx()
    b2 = ax_r.bar(x + w / 2, df_sch["avg_speed"], width=w, color="#7C3AED", label="Ort. Hız (km/s)")
    ax.set_xticks(x)
    ax.set_xticklabels(sch_labels, fontweight="bold")
    ax.set_ylabel("Ort. Araç / Hücre", color="#047857")
    ax_r.set_ylabel("Ort. Hız (km/s)", color="#6D28D9")
    ax.set_ylim(0, df_sch["avg_vehicles"].max() * 1.25)
    ax_r.set_ylim(45, 65)
    imp = m1["school_impact"]
    ax.set_title(
        f"Okul Etkisi (Tatilsiz H.İçi: {imp['veh_diff_open_vs_closed_pct']:+.1f}% araç)",
        pad=10,
    )
    ax.grid(axis="y", linestyle="--", alpha=0.35)
    for bar in b1:
        ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + 2, f"{bar.get_height():.1f}",
                ha="center", va="bottom", fontsize=9, fontweight="bold", color="#047857")
    for bar in b2:
        ax_r.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + 0.4, f"{bar.get_height():.1f}",
                  ha="center", va="bottom", fontsize=9, fontweight="bold", color="#6D28D9")
    h1, l1 = ax.get_legend_handles_labels()
    h2, l2 = ax_r.get_legend_handles_labels()
    ax.legend(h1 + h2, l1 + l2, loc="upper left", fontsize=8.3, frameon=True, facecolor="white")

    fig.suptitle(
        "Yaka, Resmi Tatil ve Okul Dönemi Trafik Karşılaştırması (PySpark GroupBy · 10,03 M Satır)",
        fontsize=14,
        fontweight="bold",
        y=1.01,
    )
    plt.tight_layout()
    return save_fig(fig, "03_side_holiday_school_compare.png")


def main():
    t0 = time.perf_counter()
    m1 = json.loads(STEP1_JSON.read_text(encoding="utf-8"))
    m2 = json.loads(STEP2_JSON.read_text(encoding="utf-8"))

    figs = [
        plot_1_heatmap_day_hour(m1),
        plot_2_top10_districts_bottlenecks(m1, m2),
        plot_3_rolling7d_anomalies(m2),
        plot_4_side_holiday_school_compare(m1),
    ]
    elapsed = round(time.perf_counter() - t0, 2)
    print(f"=== OGRENCI 3 / ADIM 3 TAMAMLANDI ({elapsed} sn) ===")
    for p in figs:
        size_kb = p.stat().st_size / 1024
        print(f"  - {p.as_posix()} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
