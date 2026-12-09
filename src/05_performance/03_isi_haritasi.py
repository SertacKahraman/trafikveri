"""
Ogrenci 5 / Adim 3: 7x24 gun x saat isi haritasi verisi (PySpark), pandas ile capraz kontrol.

Girdi : data/processed/cleaned_traffic.parquet (temiz veri, Haziran-Kasim 2024)
Cikti : report/05_isi_haritasi.json      (tam rapor: matris, one cikan hucreler, akis analizi, kontrol)
        web/src/content/ogrenci5_isi.json (slaytlarin okudugu kisa surum)

Her hucre = (haftanin gunu, saat) icin tum geohash-saat satirlarinin ortalamasi:
  s = ortalama hiz (CLEAN_AVG_SPEED, km/s), v = satir basina ortalama arac (NUMBER_OF_VEHICLES),
  t = toplam arac, n = satir sayisi,
  k = ortalama (arac / hiz): yogunluk gostergesi (akis = yogunluk x hiz => yogunluk = akis / hiz; 4. slayttaki harita).
      Satir satir bolunup ortalanir; temiz veride hiz en az 1 km/s oldugu icin tek satir ortalamayi bozamaz.
Kismi kesinti saatleri (is_partial_hour) VERI_GUNLUGU sozlesmesine gore analiz disidir: o saatlerde verinin
bir kismi gelmedigi icin hucre basina arac sayisi yapay olarak dusuk gorunur.

Akis analizi (3. slayt): en yogun saat (en cok arac) ile en yavas saat ayni degil. Hafta ici bu iki saat karsilastirilir:
  v = ort. arac (akis), s = ort. hiz, k = ort. (arac / hiz) (yogunluk gostergesi, akis = yogunluk x hiz),
  p = hizi ESIK km/s altinda kalan satir payi; ayrica hafta ici en isle UST_N hucrede (ort. araca gore) ayni olculer.
  profil = hafta ici her saatin ort. araci ve hizi (24 nokta).

Ayni toplama pandas ile de yapilir; satir sayilari ve arac toplamlari birebir, ortalamalar 1e-9 icinde ayni
olmazsa hicbir sey yazilmaz.
Calistirma (repo kokunden, JAVA_HOME = Java 17): python src/05_performance/03_isi_haritasi.py
"""
import json
import sys
from datetime import datetime
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

GIRDI = Path("data/processed/cleaned_traffic.parquet")
RAPOR = Path("report/05_isi_haritasi.json")
ICERIK = Path("web/src/content/ogrenci5_isi.json")

GUNLER = {1: "Pazartesi", 2: "Sali", 3: "Carsamba", 4: "Persembe", 5: "Cuma", 6: "Cumartesi", 7: "Pazar"}
SUTUNLAR = ["day_of_week", "day_name", "hour", "CLEAN_AVG_SPEED", "NUMBER_OF_VEHICLES", "is_partial_hour"]
ESIK = 30    # km/s: "tikanik" sayilan hiz siniri
UST_N = 200  # en isle hucre sayisi


def akis_saatleri(matris):
    """Sabah = en yogun hucrenin saati, aksam = en yavas hucrenin saati; ikisi de hafta ici olmali."""
    yogun = max(matris, key=lambda c: c["v"])
    yavas = min(matris, key=lambda c: c["s"])
    assert yogun["d"] <= 5 and yavas["d"] <= 5 and yogun["h"] != yavas["h"], "en yogun / en yavas hucre beklenen yapida degil"
    return yogun["h"], yavas["h"]


def spark_akis(df, saatler):
    from pyspark.sql import functions as F

    hi = df.filter(~F.col("is_partial_hour") & (F.col("day_of_week") <= 5))
    hiz, arac = F.col("CLEAN_AVG_SPEED"), F.col("NUMBER_OF_VEHICLES")
    olcu = [F.avg(arac).alias("v"), F.avg(hiz).alias("s"), F.avg(arac / hiz).alias("k"),
            F.avg((hiz < ESIK).cast("double")).alias("p"), F.count("*").alias("n")]
    profil = hi.groupBy("hour").agg(F.avg(arac).alias("v"), F.avg(hiz).alias("s")).collect()
    iki = hi.filter(F.col("hour").isin(*saatler))
    saat = iki.groupBy("hour").agg(*olcu).collect()
    ust = (hi.groupBy("GEOHASH").agg(F.avg(arac).alias("gv"))
           .orderBy(F.desc("gv"), F.asc("GEOHASH")).limit(UST_N).select("GEOHASH"))
    ust_saat = iki.join(ust, "GEOHASH").groupBy("hour").agg(*olcu).collect()
    sozluk = lambda rows: {r["hour"]: {k: r[k] for k in ("v", "s", "k", "p", "n")} for r in rows}
    return {"profil": {r["hour"]: {"v": r["v"], "s": r["s"]} for r in profil},
            "saat": sozluk(saat), "ust": sozluk(ust_saat), "ust_hucre": sorted(r["GEOHASH"] for r in ust.collect())}


def pandas_akis(saatler):
    df = pd.read_parquet(GIRDI, columns=["GEOHASH", "day_of_week", "hour", "CLEAN_AVG_SPEED", "NUMBER_OF_VEHICLES", "is_partial_hour"])
    hi = df[~df["is_partial_hour"] & (df["day_of_week"] <= 5)].copy()
    assert hi["CLEAN_AVG_SPEED"].notna().all() and (hi["CLEAN_AVG_SPEED"] > 0).all(), "hiz bos ya da sifir"
    hi["k"] = hi["NUMBER_OF_VEHICLES"] / hi["CLEAN_AVG_SPEED"]
    hi["p"] = (hi["CLEAN_AVG_SPEED"] < ESIK).astype(float)
    ag = dict(v=("NUMBER_OF_VEHICLES", "mean"), s=("CLEAN_AVG_SPEED", "mean"), k=("k", "mean"), p=("p", "mean"), n=("p", "size"))
    profil = hi.groupby("hour").agg(v=("NUMBER_OF_VEHICLES", "mean"), s=("CLEAN_AVG_SPEED", "mean"))
    iki = hi[hi["hour"].isin(saatler)]
    gv = hi.groupby("GEOHASH")["NUMBER_OF_VEHICLES"].mean().reset_index(name="gv")
    ust = gv.sort_values(["gv", "GEOHASH"], ascending=[False, True]).head(UST_N)["GEOHASH"]
    sozluk = lambda g: {int(h): {k: float(r[k]) for k in ("v", "s", "k", "p")} | {"n": int(r["n"])} for h, r in g.iterrows()}
    return {"profil": {int(h): {"v": float(r["v"]), "s": float(r["s"])} for h, r in profil.iterrows()},
            "saat": sozluk(iki.groupby("hour").agg(**ag)), "ust": sozluk(iki[iki["GEOHASH"].isin(ust)].groupby("hour").agg(**ag)),
            "ust_hucre": sorted(ust)}


def akis_kontrol(sp, pdm):
    """Akis analizi: Spark ve pandas ayni hucreleri ve ayni degerleri uretmeli."""
    assert sp["ust_hucre"] == pdm["ust_hucre"] and len(sp["ust_hucre"]) == UST_N, "en isle hucre listesi farkli"
    assert sorted(sp["profil"]) == sorted(pdm["profil"]) == list(range(24)), "profil 24 saat degil"
    en_buyuk = 0.0
    for blok in ("profil", "saat", "ust"):
        assert sorted(sp[blok]) == sorted(pdm[blok]), f"{blok}: saatler farkli"
        for h, d in sp[blok].items():
            for k, x in d.items():
                if k == "n":
                    assert x == pdm[blok][h]["n"], f"{blok} {h}: satir sayisi farkli"
                    continue
                fark = abs(x - pdm[blok][h][k])
                assert fark < 1e-9, f"{blok} {h} {k}: Spark {x} / pandas {pdm[blok][h][k]}"
                en_buyuk = max(en_buyuk, fark)
    return en_buyuk


def spark_matrisi():
    from pyspark.sql import functions as F

    from spark_session import get_spark

    spark = get_spark("Ogr5_Isi_Haritasi", memory="4g")
    try:
        df = spark.read.parquet(str(GIRDI)).select("DATE_TIME", "GEOHASH", *SUTUNLAR)
        toplam = df.count()
        kismi = df.filter("is_partial_hour")
        kismi_satir = kismi.count()
        kismi_saat = kismi.select("DATE_TIME").distinct().count()
        satirlar = (
            df.filter(~F.col("is_partial_hour"))
            .groupBy("day_of_week", "day_name", "hour")
            .agg(
                F.count("*").alias("n"),
                F.avg("CLEAN_AVG_SPEED").alias("s"),
                F.avg("NUMBER_OF_VEHICLES").alias("v"),
                F.sum("NUMBER_OF_VEHICLES").alias("t"),
                F.avg(F.col("NUMBER_OF_VEHICLES") / F.col("CLEAN_AVG_SPEED")).alias("k"),
            )
            .collect()
        )
        matris = sorted(
            ({"d": r["day_of_week"], "gun": r["day_name"], "h": r["hour"], "n": r["n"], "s": r["s"], "v": r["v"], "t": r["t"], "k": r["k"]}
             for r in satirlar),
            key=lambda x: (x["d"], x["h"]),
        )
        akis = spark_akis(df, akis_saatleri(matris))
        surum = spark.version
    finally:
        spark.stop()
    return matris, akis, toplam, kismi_satir, kismi_saat, surum


def pandas_matrisi():
    df = pd.read_parquet(GIRDI, columns=SUTUNLAR)
    df = df[~df["is_partial_hour"]].copy()
    assert df["CLEAN_AVG_SPEED"].notna().all() and (df["CLEAN_AVG_SPEED"] > 0).all(), "hiz bos ya da sifir"
    df["k"] = df["NUMBER_OF_VEHICLES"] / df["CLEAN_AVG_SPEED"]
    g = df.groupby(["day_of_week", "hour"]).agg(
        n=("NUMBER_OF_VEHICLES", "size"), s=("CLEAN_AVG_SPEED", "mean"),
        v=("NUMBER_OF_VEHICLES", "mean"), t=("NUMBER_OF_VEHICLES", "sum"), k=("k", "mean"))
    return {(int(d), int(h)): r for (d, h), r in g.iterrows()}


def kontrol(matris, pdm):
    """Spark ve pandas ayni hucreleri ve ayni degerleri uretmeli; ilk farkta durur."""
    assert len(matris) == 168 == len(pdm), f"hucre sayisi: Spark {len(matris)}, pandas {len(pdm)} (beklenen 7x24=168)"
    en_buyuk = 0.0
    for c in matris:
        assert GUNLER[c["d"]] == c["gun"], f"gun kodu beklenenden farkli: {c['d']} -> {c['gun']}"
        p = pdm[(c["d"], c["h"])]
        assert c["n"] == int(p["n"]) and c["t"] == int(p["t"]), f"{c['gun']} {c['h']}: satir/toplam farkli"
        for k in ("s", "v", "k"):
            fark = abs(c[k] - float(p[k]))
            assert fark < 1e-9, f"{c['gun']} {c['h']} {k}: Spark {c[k]} / pandas {p[k]}"
            en_buyuk = max(en_buyuk, fark)
    return en_buyuk


def ozet(c):
    return {"d": c["d"], "h": c["h"], "s": round(c["s"], 2), "v": round(c["v"], 1), "k": round(c["k"], 2)}


def main():
    matris, akis, toplam, kismi_satir, kismi_saat, surum = spark_matrisi()
    fark = kontrol(matris, pandas_matrisi())
    sabah, aksam = akis_saatleri(matris)
    akis_fark = akis_kontrol(akis, pandas_akis((sabah, aksam)))
    analiz = sum(c["n"] for c in matris)
    assert analiz + kismi_satir == toplam, "analiz edilen + haric tutulan satirlar toplami tutmuyor"

    yogunluk = sorted(matris, key=lambda c: c["v"], reverse=True)
    yavaslik = sorted(matris, key=lambda c: c["s"])
    one_cikan = {
        "en_yavas": ozet(yavaslik[0]),
        "en_yavas_2": ozet(yavaslik[1]),
        "en_akici": ozet(max(matris, key=lambda c: c["s"])),
        "en_yogun": ozet(yogunluk[0]),
        "en_yogun_2": ozet(yogunluk[1]),
        "en_sakin": ozet(yogunluk[-1]),
        "en_dolu": ozet(max(matris, key=lambda c: c["k"])),
        "en_bos": ozet(min(matris, key=lambda c: c["k"])),
    }
    yuv = lambda d: {"v": round(d["v"], 1), "s": round(d["s"], 2), "k": round(d["k"], 2), "p": round(d["p"], 3)}
    akis_kisa = {
        "sabah": sabah, "aksam": aksam, "esik": ESIK, "ust_n": UST_N,
        "profil": [{"h": h, "v": round(akis["profil"][h]["v"], 1), "s": round(akis["profil"][h]["s"], 2)} for h in range(24)],
        "saat": {"sabah": yuv(akis["saat"][sabah]), "aksam": yuv(akis["saat"][aksam])},
        "ust": {"sabah": yuv(akis["ust"][sabah]), "aksam": yuv(akis["ust"][aksam])},
    }
    kisa = [{"d": c["d"], "h": c["h"], "s": round(c["s"], 2), "v": round(c["v"], 1), "t": int(c["t"]), "k": round(c["k"], 2)} for c in matris]

    icerik = {"satir": analiz, "haric_satir": kismi_satir, "haric_saat": kismi_saat, "matris": kisa, "one_cikan": one_cikan, "akis": akis_kisa}
    rapor = {
        "metadata": {
            "betik": "src/05_performance/03_isi_haritasi.py", "girdi": str(GIRDI).replace("\\", "/"),
            "olusturma": datetime.now().isoformat(timespec="seconds"), "spark": surum, "pandas": pd.__version__,
            "toplam_satir": toplam, "analiz_satir": analiz, "haric_kismi_kesinti_satir": kismi_satir,
            "haric_kismi_kesinti_saat": kismi_saat,
            "tanim": "hucre = (haftanin gunu 1=Pazartesi, saat); s = ort. CLEAN_AVG_SPEED, v = satir basina ort. arac, t = toplam arac, "
                     "k = ort. (NUMBER_OF_VEHICLES / CLEAN_AVG_SPEED), yogunluk gostergesi",
        },
        "kontrol": {"pandas_ayni": True, "en_buyuk_ortalama_farki": fark, "akis_en_buyuk_fark": akis_fark},
        "one_cikan": one_cikan,
        "akis": {
            "tanim": f"hafta ici (Pzt-Cum), kismi kesinti haric; sabah = en yogun hucrenin saati, aksam = en yavas hucrenin saati; "
                     f"v = ort. arac, s = ort. hiz, k = ort. (arac / hiz), p = hizi {ESIK} km/s altindaki satir payi, n = satir; "
                     f"ust = hafta ici ort. araci en yuksek {UST_N} hucre",
            "sabah": sabah, "aksam": aksam, "esik": ESIK, "ust_n": UST_N,
            "profil": [{"h": h, **akis["profil"][h]} for h in range(24)],
            "saat": {"sabah": akis["saat"][sabah], "aksam": akis["saat"][aksam]},
            "ust": {"sabah": akis["ust"][sabah], "aksam": akis["ust"][aksam]},
            "ust_hucre": akis["ust_hucre"],
        },
        "matris": [{**c, "s": round(c["s"], 4), "v": round(c["v"], 4), "k": round(c["k"], 4)} for c in matris],
    }
    RAPOR.write_text(json.dumps(rapor, indent=2, ensure_ascii=False), encoding="utf-8")
    ICERIK.write_text(json.dumps(icerik, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    e = one_cikan
    print(f"{analiz:,} satir ({kismi_satir:,} kismi kesinti satiri / {kismi_saat} saat haric) | pandas kontrolu: en buyuk fark {fark:.1e}")
    print(f"en yavas {GUNLER[e['en_yavas']['d']]} {e['en_yavas']['h']:02d}:00 {e['en_yavas']['s']} km/s | "
          f"en yogun {GUNLER[e['en_yogun']['d']]} {e['en_yogun']['h']:02d}:00 {e['en_yogun']['v']} arac")
    print(f"en dolu (arac / hiz) {GUNLER[e['en_dolu']['d']]} {e['en_dolu']['h']:02d}:00 k {e['en_dolu']['k']} | "
          f"en bos {GUNLER[e['en_bos']['d']]} {e['en_bos']['h']:02d}:00 k {e['en_bos']['k']}")
    a = akis_kisa
    print(f"akis (hafta ici, pandas farki {akis_fark:.1e}): {sabah:02d}:00 v {a['saat']['sabah']['v']} s {a['saat']['sabah']['s']} | "
          f"{aksam:02d}:00 v {a['saat']['aksam']['v']} s {a['saat']['aksam']['s']}")
    print("Yazildi:", RAPOR, ICERIK)


if __name__ == "__main__":
    main()
