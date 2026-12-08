"""
kasim_tahmin_tablosu.mjs çıktısını görselleştirir: hangi hata aralığında kaç hücre-saat var.
Çalıştırma (repo kökünden): python src/04_modeling/kasim_hata_grafigi.py
Çıktı: report/04_kasim_hata_dagilimi.png
"""
import matplotlib
import pandas as pd

matplotlib.use("Agg")
import matplotlib.pyplot as plt

d = pd.read_csv("data/processed/kasim_tum_tahminler.csv", encoding="utf-8-sig",
                usecols=["gercek", "mutlak_fark", "yuzde_araligi", "arac_araligi"])
d = d[d["yuzde_araligi"] != "ölçüm yok"]
SINIR = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400, 500, 600, 700, 800]
alt = [0] + SINIR
YUZDE = [f"%{a}-{b}" for a, b in zip(alt, SINIR)] + ["%800+"]
ARAC = [f"{a}-{b} araç" for a, b in zip(alt, SINIR)] + ["800+ araç"]

y_say = d["yuzde_araligi"].value_counts().reindex(YUZDE, fill_value=0)
a_say = d["arac_araligi"].value_counts().reindex(ARAC, fill_value=0)
y_med = d.groupby("yuzde_araligi")["gercek"].median().reindex(YUZDE)  # o aralıktaki tipik hücre büyüklüğü
toplam = len(d)

fig, ax = plt.subplots(3, 1, figsize=(14, 15))


def cubuk(a, sayac, etiketler, baslik, renk):
    x = range(len(sayac))
    b = a.bar(x, sayac.values, color=renk)
    a.set_xticks(list(x), [e.replace(" araç", "") for e in etiketler], rotation=45, ha="right")
    a.set_yscale("log")
    a.set_ylim(1, sayac.max() * 8)
    a.set_ylabel("hücre-saat sayısı (log ölçek)")
    a.set_title(baslik, loc="left", fontsize=13, fontweight="bold")
    birik = 0
    for r, v in zip(b, sayac.values):
        birik += v
        a.text(r.get_x() + r.get_width() / 2, max(v, 1) * 1.15,
               f"{v:,}".replace(",", ".") + f"\n%{v / toplam * 100:.1f}\n(Σ %{birik / toplam * 100:.1f})",
               ha="center", va="bottom", fontsize=7.5)
    a.grid(axis="y", alpha=0.3)


renk_y = ["#2e7d32"] * 3 + ["#9e9d24"] * 3 + ["#ef6c00"] * 4 + ["#c62828"] * 8
cubuk(ax[0], y_say, YUZDE, f"Yüzde hata: |tahmin − gerçek| / gerçek   ({toplam:,} hücre-saat, Kasım 2024)".replace(",", "."), renk_y)
ax[0].set_xlabel("yüzde hata aralığı")
cubuk(ax[1], a_say, ARAC, "Araç farkı: |tahmin − gerçek|", renk_y)
ax[1].set_xlabel("araç farkı aralığı")

x = range(len(YUZDE))
ax[2].bar(x, y_med.values, color=renk_y)
for i, v in enumerate(y_med.values):
    if pd.notna(v):
        ax[2].text(i, v + 2, f"{v:.0f}", ha="center", fontsize=8)
ax[2].set_xticks(list(x), YUZDE, rotation=45, ha="right")
ax[2].set_ylabel("gerçek değerin medyanı (araç/saat)")
ax[2].set_title("Her yüzde aralığındaki tipik hücre: büyük yüzde hatalar küçük sayılarda mı?", loc="left",
                fontsize=13, fontweight="bold")
ax[2].grid(axis="y", alpha=0.3)

plt.tight_layout()
plt.savefig("report/04_kasim_hata_dagilimi.png", dpi=110)
print("medyan gerçek, yüzde aralığına göre:", y_med.round(0).to_dict())
