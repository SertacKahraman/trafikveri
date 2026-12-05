import json
import time
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

STEP1 = Path("report/02_step1_structural_metrics.json")
STEP2 = Path("report/02_step2_missing_metrics.json")
STEP3 = Path("report/02_step3_anomaly_metrics.json")
STEP4 = Path("report/02_step4_cleaning_metrics.json")
TEMPORAL_STEP3 = Path("report/01_step3_temporal_metrics.json")
FIG_DIR = Path("report/figures")
OUT_METRICS = Path("report/02_step5_plots_metrics.json")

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


def save_fig(fig, name: str) -> str:
    FIG_DIR.mkdir(parents=True, exist_ok=True)
    p = FIG_DIR / name
    fig.savefig(p, dpi=300, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    return str(p)


def plot_1_missing_timeline(m2: dict) -> str:
    df_d = pd.DataFrame(m2["daily_coverage"])
    df_d["dt"] = pd.to_datetime(df_d["date"])

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(13.5, 6.8), sharex=True, gridspec_kw={"height_ratios": [1.2, 1]})

    colors = ["#DC2626" if m >= 24 else ("#F97316" if m > 0 else "#CBD5E1") for m in df_d["missing_hours"]]
    ax1.bar(df_d["dt"], df_d["missing_hours"], color=colors, width=0.9)
    ax1.set_title("6 Aylık Sistemik Saat Kesintileri Zaman Çizelgesi (Haz–Kas 2024 — Toplam 95 Eksik Saat / %2,16)")
    ax1.set_ylabel("Eksik Saat / Gün")
    ax1.set_ylim(0, 28)
    ax1.grid(axis="y", linestyle="--", alpha=0.4)

    ax1.annotate("14 Haz\n(24s kesinti)", xy=(pd.Timestamp("2024-06-14"), 24),
                 xytext=(pd.Timestamp("2024-06-03"), 25.2),
                 arrowprops=dict(arrowstyle="->", color="#991B1B"), fontsize=9, fontweight="bold", color="#991B1B")
    ax1.annotate("25–26 Haz\n(48s kesinti)", xy=(pd.Timestamp("2024-06-25"), 24),
                 xytext=(pd.Timestamp("2024-07-02"), 23.5),
                 arrowprops=dict(arrowstyle="->", color="#991B1B"), fontsize=9, fontweight="bold", color="#991B1B")
    ax1.annotate("7–10 Ağu Akşamları\n(23s kesinti)", xy=(pd.Timestamp("2024-08-09"), 7),
                 xytext=(pd.Timestamp("2024-08-18"), 15),
                 arrowprops=dict(arrowstyle="->", color="#C2410C"), fontsize=9, fontweight="bold", color="#C2410C")

    ax2.plot(df_d["dt"], df_d["avg_active_geohashes"], color="#2563EB", lw=1.6)
    ax2.fill_between(df_d["dt"], df_d["avg_active_geohashes"], alpha=0.15, color="#2563EB")
    ax2.set_ylabel("Günlük Ort. Aktif Geohash")
    ax2.set_xlabel("Tarih")
    ax2.set_ylim(0, 2600)
    ax2.grid(True, linestyle="--", alpha=0.35)
    ax2.xaxis.set_major_locator(mdates.MonthLocator())
    ax2.xaxis.set_major_formatter(mdates.DateFormatter("%Y-%m"))

    plt.tight_layout()
    return save_fig(fig, "02_dq_missing_timeline.png")


def plot_2_missing_hour_district(m2: dict) -> str:
    df_h = pd.DataFrame(m2["missing_by_hour"])
    df_d = pd.DataFrame(m2["all_districts_missing"])
    df_d = df_d[df_d["DISTRICT"] != "Il Siniri Disi"]
    top12 = df_d.head(12).iloc[::-1]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14.5, 5.8))

    h_colors = ["#DC2626" if p >= 5.0 else ("#F59E0B" if p >= 3.0 else "#2563EB") for p in df_h["missing_pct"]]
    ax1.bar(df_h["hour"], df_h["missing_pct"], color=h_colors, width=0.72)
    ax1.set_title("Saate Göre Örtük Eksik Kayıt Oranı (MNAR Kanıtı)")
    ax1.set_xlabel("Günün Saati (00–23)")
    ax1.set_ylabel("Eksik Hücre Oranı (%)")
    ax1.set_xticks(range(0, 24, 2))
    ax1.set_ylim(0, 8.8)
    ax1.grid(axis="y", linestyle="--", alpha=0.4)
    ax1.annotate("Gece 03:00\n%7,55 (3,5×)", xy=(3, 7.55), xytext=(6.5, 7.6),
                 arrowprops=dict(arrowstyle="->", color="#991B1B"), fontsize=9.5, fontweight="bold", color="#991B1B")
    ax1.annotate("Gündüz 14:00\n%2,11", xy=(14, 2.11), xytext=(14.5, 4.3),
                 arrowprops=dict(arrowstyle="->", color="#1E40AF"), fontsize=9.5, fontweight="bold", color="#1E40AF")

    bars = ax2.barh(top12["DISTRICT"], top12["missing_pct"], color="#EA580C", height=0.68)
    ax2.set_title("Örtük Eksik Oranı En Yüksek 12 İlçe (Kırsal/Ormanlık)")
    ax2.set_xlabel("Eksik Hücre Oranı (%)")
    ax2.set_xlim(0, 13.8)
    ax2.grid(axis="x", linestyle="--", alpha=0.4)
    for b, v in zip(bars, top12["missing_pct"]):
        ax2.text(v + 0.18, b.get_y() + b.get_height() / 2, f"%{v:.2f}", va="center", fontsize=8.8, fontweight="bold")

    plt.tight_layout()
    return save_fig(fig, "02_dq_missing_by_hour_district.png")


def plot_3_speed_anomalies(m3: dict) -> str:
    th = m3["speed_anomaly_thresholds"]
    top10 = pd.DataFrame(m3["top10_anomaly_districts_max_gt_200"]).iloc[::-1]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14.5, 5.8))

    labels = ["MAX > 130", "Spread > 120", "MAX > 150", "Spread > 150", "MAX > 180", "MAX > 200", "AVG > 130"]
    keys = ["max_gt_130", "spread_gt_120", "max_gt_150", "spread_gt_150", "max_gt_180", "max_gt_200", "avg_gt_130"]
    pcts = [th[k]["pct"] for k in keys]
    cnts = [th[k]["count"] for k in keys]
    c1 = ["#64748B", "#64748B", "#F59E0B", "#F59E0B", "#EA580C", "#DC2626", "#991B1B"]

    bars1 = ax1.barh(labels[::-1], pcts[::-1], color=c1[::-1], height=0.62)
    ax1.set_title("GPS Hız Sıçraması ve Spread Eşik Oranları (10,24M Satır)")
    ax1.set_xlabel("Toplam Kayıt İçindeki Oran (%)")
    ax1.set_xlim(0, 31)
    ax1.grid(axis="x", linestyle="--", alpha=0.4)
    for b, p, c in zip(bars1, pcts[::-1], cnts[::-1]):
        ax1.text(p + 0.4, b.get_y() + b.get_height() / 2, f"%{p:.2f} ({c:,})", va="center", fontsize=8.5, fontweight="bold")

    bars2 = ax2.barh(top10["DISTRICT"], top10["max_gt_200_pct"], color="#DC2626", height=0.65)
    ax2.set_title("MAX > 200 km/s GPS Sıçrama Oranı En Yüksek 10 İlçe")
    ax2.set_xlabel("MAX > 200 km/s Oranı (%)")
    ax2.set_xlim(0, 0.70)
    ax2.grid(axis="x", linestyle="--", alpha=0.4)
    for b, p, c in zip(bars2, top10["max_gt_200_pct"], top10["max_gt_200_cnt"]):
        ax2.text(p + 0.012, b.get_y() + b.get_height() / 2, f"%{p:.2f} ({int(c):,})", va="center", fontsize=8.5, fontweight="bold")

    plt.tight_layout()
    return save_fig(fig, "02_dq_speed_anomalies.png")


def plot_4_low_sample_noise(m3: dict) -> str:
    df_ls = pd.DataFrame(m3["low_sample_noise_by_vehicle_bucket"]).sort_values("veh_bucket_id")
    x = np.arange(len(df_ls))

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14.5, 5.5))

    c1 = ["#DC2626", "#F97316", "#F59E0B", "#3B82F6", "#2563EB", "#10B981", "#059669"]
    bars = ax1.bar(x, df_ls["mae_from_cell_hour_mean"], color=c1, width=0.6)
    ax1.set_title("Araç Sayısına Göre Hız Gürültüsü (Hücre-Saat Sapması)")
    ax1.set_xticks(x)
    ax1.set_xticklabels(df_ls["veh_bucket"], rotation=20)
    ax1.set_ylabel("Ortalama Mutlak Sapma — MAE (km/s)")
    ax1.set_ylim(0, 13.2)
    ax1.grid(axis="y", linestyle="--", alpha=0.4)
    for b, v in zip(bars, df_ls["mae_from_cell_hour_mean"]):
        ax1.text(b.get_x() + b.get_width() / 2, v + 0.25, f"{v:.2f}", ha="center", fontsize=9, fontweight="bold")
    ax1.annotate("3,7× daha gürültülü!", xy=(0, 11.24), xytext=(1.8, 11.2),
                 arrowprops=dict(arrowstyle="->", color="#991B1B", lw=1.6),
                 fontsize=9.5, fontweight="bold", color="#991B1B",
                 bbox=dict(boxstyle="round,pad=0.3", facecolor="#FEE2E2", edgecolor="#DC2626"))

    w = 0.36
    ax2.bar(x - w / 2, df_ls["avg_gt_130_pct"], w, color="#DC2626", label="AVG > 130 km/s (%)")
    ax2.bar(x + w / 2, df_ls["avg_lt_10_pct"], w, color="#7C3AED", label="AVG < 10 km/s (%)")
    ax2.set_title("Düşük Örneklemde Uç Hız Oranlarının Patlaması")
    ax2.set_xticks(x)
    ax2.set_xticklabels(df_ls["veh_bucket"], rotation=20)
    ax2.set_ylabel("Uç Değer Oranı (%)")
    ax2.set_ylim(0, 1.6)
    ax2.grid(axis="y", linestyle="--", alpha=0.4)
    ax2.legend(frameon=True)

    plt.tight_layout()
    return save_fig(fig, "02_dq_low_sample_noise.png")


def plot_5_before_after_imputation(m4: dict) -> str:
    bms = m4["imputation_benchmarks"]
    sc_keys = ["mcar_random_2pct", "block_outage_48h", "mnar_night_rural"]
    sc_labels = ["Rastgele %2\n(MCAR)", "48s Blok Kesinti\n(15–16 Eki)", "Gece 00–05 &\nKırsal (MNAR)"]

    spd_a = [bms[k]["speed_a_mae"] for k in sc_keys]
    spd_b = [bms[k]["speed_b_mae"] for k in sc_keys]
    spd_imp = [bms[k]["speed_mae_improvement_pct"] for k in sc_keys]

    veh_a = [bms[k]["veh_a_mae"] for k in sc_keys]
    veh_b = [bms[k]["veh_b_mae"] for k in sc_keys]
    veh_imp = [bms[k]["veh_mae_improvement_pct"] for k in sc_keys]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14.5, 5.6))
    x = np.arange(len(sc_keys))
    w = 0.34

    ax1.bar(x - w / 2, spd_a, w, color="#94A3B8", label="Yöntem A: Basit Geohash Ort.")
    ax1.bar(x + w / 2, spd_b, w, color="#2563EB", label="Yöntem B: Geohash + HaftaSonu + Tatil + Saat")
    ax1.set_title("3 Senaryolu Imputation Testi — Hız MAE (km/s)")
    ax1.set_xticks(x)
    ax1.set_xticklabels(sc_labels)
    ax1.set_ylabel("Ortalama Mutlak Hata — MAE (km/s)")
    ax1.set_ylim(0, 9.6)
    ax1.grid(axis="y", linestyle="--", alpha=0.4)
    ax1.legend(loc="upper left", fontsize=8.5)
    for i in range(len(x)):
        ax1.text(x[i] - w / 2, spd_a[i] + 0.15, f"{spd_a[i]:.2f}", ha="center", fontsize=9, fontweight="bold")
        ax1.text(x[i] + w / 2, spd_b[i] + 0.15, f"{spd_b[i]:.2f}", ha="center", fontsize=9, fontweight="bold", color="#1D4ED8")
        ax1.text(x[i], max(spd_a[i], spd_b[i]) + 0.78, f"-{spd_imp[i]:.1f}%", ha="center", fontsize=9, fontweight="bold",
                 color="#065F46", bbox=dict(boxstyle="round,pad=0.2", facecolor="#D1FAE5", edgecolor="#10B981"))

    ax2.bar(x - w / 2, veh_a, w, color="#94A3B8", label="Yöntem A: Basit Geohash Ort.")
    ax2.bar(x + w / 2, veh_b, w, color="#10B981", label="Yöntem B: Geohash + HaftaSonu + Tatil + Saat")
    ax2.set_title("3 Senaryolu Imputation Testi — Araç Sayısı MAE")
    ax2.set_xticks(x)
    ax2.set_xticklabels(sc_labels)
    ax2.set_ylabel("Ortalama Mutlak Hata — MAE (Araç)")
    ax2.set_ylim(0, 74)
    ax2.grid(axis="y", linestyle="--", alpha=0.4)
    ax2.legend(loc="upper right", fontsize=8.5)
    for i in range(len(x)):
        ax2.text(x[i] - w / 2, veh_a[i] + 1.1, f"{veh_a[i]:.1f}", ha="center", fontsize=9, fontweight="bold")
        ax2.text(x[i] + w / 2, veh_b[i] + 1.1, f"{veh_b[i]:.1f}", ha="center", fontsize=9, fontweight="bold", color="#065F46")
        ax2.text(x[i], max(veh_a[i], veh_b[i]) + 5.5, f"-{veh_imp[i]:.1f}%", ha="center", fontsize=9, fontweight="bold",
                 color="#065F46", bbox=dict(boxstyle="round,pad=0.2", facecolor="#D1FAE5", edgecolor="#10B981"))

    fig.suptitle("Eksik Doldurma (Imputation) 3 Senaryolu Doğrulama (Sentetik Satır Eklenmedi)", fontsize=13.5, fontweight="bold", y=1.02)
    plt.tight_layout()
    return save_fig(fig, "02_dq_before_after_cleaning.png")


def plot_6_holiday_school_impact(mt3: dict) -> str:
    df_h = pd.DataFrame(mt3["by_holiday_weekday"])
    lbl_map = {
        "Kurban Bayrami": "Kurban Bayramı\n(5 iş günü)",
        "29 Ekim": "29 Ekim\n(1 gün)",
        "15 Temmuz": "15 Temmuz\n(1 gün)",
        "30 Agustos": "30 Ağustos\n(1 gün)",
        "Normal": "Normal Hafta İçi\n(119 gün)",
    }
    order = ["Kurban Bayrami", "29 Ekim", "15 Temmuz", "30 Agustos", "Normal"]
    df_h = df_h.set_index("holiday_name").reindex(order).reset_index()
    normal_veh = float(df_h.loc[df_h["holiday_name"] == "Normal", "avg_vehicles"].iloc[0])

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14.5, 5.5))
    x = np.arange(len(df_h))
    colors = ["#DC2626", "#F97316", "#F59E0B", "#EAB308", "#2563EB"]

    b1 = ax1.bar(x, df_h["avg_vehicles"], color=colors, width=0.56)
    ax1.set_title("Hafta İçi Resmi Tatillerde Araç Hacmi Düşüşü")
    ax1.set_xticks(x)
    ax1.set_xticklabels([lbl_map[k] for k in df_h["holiday_name"]], fontsize=8.8)
    ax1.set_ylabel("Hücre Başına Ort. Araç Sayısı")
    ax1.set_ylim(0, 140)
    ax1.grid(axis="y", linestyle="--", alpha=0.4)
    for b, v, nm in zip(b1, df_h["avg_vehicles"], df_h["holiday_name"]):
        if nm == "Normal":
            txt = f"{v:.1f}"
        else:
            diff_pct = (v - normal_veh) / normal_veh * 100
            txt = f"{v:.1f}\n({diff_pct:.1f}%)"
        ax1.text(b.get_x() + b.get_width() / 2, v + 2.5, txt, ha="center", fontsize=8.8, fontweight="bold")

    b2 = ax2.bar(x, df_h["avg_speed"], color=colors, width=0.56)
    ax2.set_title("Hafta İçi Resmi Tatillerde Ortalama Hız Artışı")
    ax2.set_xticks(x)
    ax2.set_xticklabels([lbl_map[k] for k in df_h["holiday_name"]], fontsize=8.8)
    ax2.set_ylabel("Ortalama Hız (km/s)")
    ax2.set_ylim(53, 62)
    ax2.grid(axis="y", linestyle="--", alpha=0.4)
    for b, v in zip(b2, df_h["avg_speed"]):
        ax2.text(b.get_x() + b.get_width() / 2, v + 0.18, f"{v:.2f} km/s", ha="center", fontsize=9, fontweight="bold")

    plt.tight_layout()
    return save_fig(fig, "02_dq_holiday_school_impact.png")


def main():
    t0 = time.perf_counter()
    m2 = json.loads(STEP2.read_text(encoding="utf-8"))
    m3 = json.loads(STEP3.read_text(encoding="utf-8"))
    m4 = json.loads(STEP4.read_text(encoding="utf-8"))
    mt3 = json.loads(TEMPORAL_STEP3.read_text(encoding="utf-8"))

    figs = [
        plot_1_missing_timeline(m2),
        plot_2_missing_hour_district(m2),
        plot_3_speed_anomalies(m3),
        plot_4_low_sample_noise(m3),
        plot_5_before_after_imputation(m4),
        plot_6_holiday_school_impact(mt3),
    ]
    elapsed = round(time.perf_counter() - t0, 2)
    out = {"plotting_6_figs_sec": elapsed, "generated_figures": figs}
    OUT_METRICS.write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(out, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
