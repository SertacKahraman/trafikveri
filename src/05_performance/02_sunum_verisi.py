"""
Ogrenci 5 / Adim 2: Sunum (web) verisini olcum sonuclarindan uretir. Spark ve veri dosyasi gerekmez.
Girdi : report/05_benchmark.json (01_benchmark.py ciktisi)
Cikti : web/src/content/ogrenci5.json (sure ve tepe bellek ozetleri, Spark shuffle A/B, olcum ortami)
Bellek degerleri MiB'dir (2^20 bayt).
"""
import json
import statistics
from pathlib import Path

BENCH_JSON = Path("report/05_benchmark.json")
OUT_CONTENT = Path("web/src/content/ogrenci5.json")

# Slaytlar tam matrisi okur: eksik bir olcum sunumu bos ekrana dusurur, bu yuzden eksik raporla hicbir sey yazilmaz
BOYUTLAR = ["1_ay", "3_ay", "tum"]
MOTORLAR = ["pandas", "spark"]
FORMATLAR = ["csv", "parquet"]
ISLER = ["oku", "groupby", "join", "window", "uctan_uca"]
AB_ISLER = ["groupby", "window", "uctan_uca"]


def eksikleri_bul(rapor):
    var = {(r["boyut"], r["motor"], r["format"], r["is"]) for r in rapor["sonuclar"]}
    eksik = [f"{b}/{m}/{f}/{i}" for b in BOYUTLAR for m in MOTORLAR for f in FORMATLAR for i in ISLER if (b, m, f, i) not in var]
    ab = {(r["format"], r["is"]) for r in rapor["ab_shuffle"]}
    eksik += [f"ab_shuffle/{f}/{i}" for f in FORMATLAR for i in AB_ISLER if (f, i) not in ab]
    eksik += [f"boyutlar/{b}" for b in BOYUTLAR if b not in rapor["metadata"]["boyutlar"]]
    return eksik


def satir(r):
    return {
        "boyut": r["boyut"], "motor": r["motor"], "format": r["format"], "is": r["is"],
        "medyan": r["medyan_sn"], "min": r["min_sn"], "max": r["max_sn"], "ilk": r["ilk_tur_sn"],
        "sapma_pct": r["sapma_pct"], "tepe_mb": r["tepe_bellek_mib"], "taban_mb": r["taban_bellek_mib"],
        "islem": r.get("islem_sn"),
    }


def main():
    rapor = json.loads(BENCH_JSON.read_text(encoding="utf-8"))
    m = rapor["metadata"]
    eksik = eksikleri_bul(rapor)
    if eksik:
        raise SystemExit(f"{BENCH_JSON} eksik ({len(eksik)}): {eksik[:8]}{' ...' if len(eksik) > 8 else ''}\n"
                         f"{OUT_CONTENT} degistirilmedi. Tam olcum: python src/05_performance/01_benchmark.py")
    sonuclar = [satir(r) for r in rapor["sonuclar"]]
    ana = {(r["boyut"], r["format"], r["is"]): r["medyan_sn"] for r in rapor["sonuclar"] if r["motor"] == "spark"}
    ab = [{"format": r["format"], "is": r["is"], "shuffle": r["shuffle"], "medyan": r["medyan_sn"],
           "ayarli_medyan": ana[(r["boyut"], r["format"], r["is"])]} for r in rapor["ab_shuffle"]]
    ana_tut = [t for t in rapor["tutarlilik"] if t["motor"] == "pandas" or t["shuffle"] == m["spark_shuffle_bolumu"]]

    icerik = {
        "kaynak": "report/05_benchmark.json (src/05_performance/01_benchmark.py)",
        "olcum_tarihi": m["olcum_tarihi"],
        "toplam_sure_sn": rapor["toplam_sure_sn"],
        "makine": m["makine"],
        "ortam": {"guc_plani": m["ortam"]["guc_plani"], "kalibrasyon": m["kalibrasyon"], "surec_duzeni": m["surec_duzeni"],
                  "bellek_ornekleme_ms": m["bellek_ornekleme_ms"]},
        "surumler": m["surumler"],
        "spark": {"bellek": m["spark_surucu_bellegi"], "shuffle": m["spark_shuffle_bolumu"], "aqe": m["spark_aqe"],
                  "acilis_sn": m["spark_acilis_sn"]},
        "tekrar": m["tekrar"],
        "boyutlar": m["boyutlar"],
        "sonuclar": sonuclar,
        "ab_shuffle": ab,
        "pandas_en_buyuk_sapma_pct": max((r["sapma_pct"] for r in rapor["sonuclar"] if r["motor"] == "pandas"), default=None),
        "spark_en_buyuk_sapma_pct": max((r["sapma_pct"] for r in rapor["sonuclar"] if r["motor"] == "spark"), default=None),
        "spark_acilis_yayilim_sn": [min(m["spark_acilis_turlari_sn"]), statistics.median(m["spark_acilis_turlari_sn"]),
                                    max(m["spark_acilis_turlari_sn"])] if m["spark_acilis_turlari_sn"] else None,
        # slaytlardaki "x/45" yalniz 60'lik ana matris icindir; A/B olcumlerinin kontrolu ayrica
        "tutarlilik": {"ayni": sum(t["pandas_csv_ile_ayni"] for t in ana_tut), "toplam": len(ana_tut)},
        "ab_tutarli": all(t["pandas_csv_ile_ayni"] for t in rapor["tutarlilik"] if t not in ana_tut),
        "uyari_sayisi": len(rapor["uyarilar"]),
    }
    OUT_CONTENT.write_text(json.dumps(icerik, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{OUT_CONTENT} {OUT_CONTENT.stat().st_size / 1024:.0f} KB | {len(sonuclar)} olcum + {len(ab)} A/B"
          + (f" | {len(rapor['uyarilar'])} uyari (raporda)" if rapor["uyarilar"] else ""))


if __name__ == "__main__":
    main()
