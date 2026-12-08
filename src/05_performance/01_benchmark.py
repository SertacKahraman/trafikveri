"""
Ogrenci 5 / Adim 1: Veri hacmine gore performans olcumu (pandas vs PySpark, CSV vs Parquet)
Girdi : data/processed/cleaned_traffic.parquet (year_month bolumlu), data/reference/geohash_lookup.parquet
Boyut : 1 ay (2024-07, 1.744.125 kayit), 3 ay (2024-07..09, 5.116.527), tum veri (10.048.041)
Isler : oku | groupby (hucre x hafta ici/sonu x saat ortalamasi) | join (hucre -> ilce tablosu, ilce ozeti)
        window (hucre bazinda lag + 24 saatlik kayan ortalama) | uctan_uca (bir okuma + uc is)
Olcum : iki gosterge: SURE (duvar saati) ve TEPE BELLEK (surec + Spark JVM, MiB).
        - Her olcum (motor x boyut x format x is) AYRI BIR SURECTE calisir: bellek ve JVM durumu bir isten
          digerine tasinmaz, sonuc is sirasindan bagimsizdir.
        - Olcumler sabit tohumla karistirilmis sirada calisir (yavaslama tek bir boyut/formata yigilmasin).
        - Her olcumden once makinenin bosta olmasi beklenir; her surec kisa bir CPU kalibrasyonu olcer.
          Oturum basinda ve sonunda kalibrasyon tekrarlanir: makine yavaslarsa raporda uyari cikar.
        - Windows'ta guc kisitlamasi (EcoQoS) kapatilir ve oncelik yukseltilir (surec + Spark JVM).
        - 0. tur isinmadir (ilk_tur_sn olarak saklanir); kalan turlarin medyani raporlanir.
        - A/B: Spark'ta yalniz shuffle bolum sayisi degistirilerek (varsayilan 200) tum veride groupby, window
          ve uctan_uca ayrica olculur; tur sayisi ve surec duzeni ayni kalir.
Cikti : report/05_benchmark.json (ara dosyalar: data/processed/benchmark/)
Kullanim (aktif kokunden, Java 17 ile):
  python src/05_performance/01_benchmark.py --plan                                   # yalniz olcum planini yazar
  python src/05_performance/01_benchmark.py                                          # hazirla + tum olcumler
  python src/05_performance/01_benchmark.py --tekrar 1 --tekrar-spark 1 --boyut 1_ay --ab-shuffle 0 \\
         --rapor ../deneme.json                                                      # hizli deneme
  python src/05_performance/01_benchmark.py --devam                                  # yarim kalan oturumu surdur
Hata  : bir olcum hata verirse oturum durmaz; rapor "hatalar" listesinde gosterir. 02_sunum_verisi.py eksik raporla
        sunum verisini yazmaz.
"""
import argparse
import gc
import hashlib
import json
import os
import platform
import random
import shutil
import statistics
import subprocess
import sys
import threading
import time
from datetime import datetime
from pathlib import Path

import psutil

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

IN_PARQUET = Path("data/processed/cleaned_traffic.parquet")
LOOKUP = Path("data/reference/geohash_lookup.parquet")
BENCH_DIR = Path("data/processed/benchmark")
SONUC_DIR = BENCH_DIR / "_olcumler"
OUT_JSON = Path("report/05_benchmark.json")

SPARK_MEMORY = "8g"
# Tek makinede varsayilan 200 shuffle bolumu gereksiz kucuk gorevler uretir; is parcacigi sayisina esitlenir
SPARK_SHUFFLE = psutil.cpu_count(logical=True)
KOLONLAR = ["GEOHASH", "DATE_TIME", "NUMBER_OF_VEHICLES", "CLEAN_AVG_SPEED"]
BOYUTLAR = {  # ad: (year_month listesi, beklenen kayit; None = tum veri)
    "1_ay": (["2024-07"], 1_744_125),
    "3_ay": (["2024-07", "2024-08", "2024-09"], 5_116_527),
    "tum": (None, 10_048_041),
}
FORMATLAR = ["csv", "parquet"]
ISLER = ["oku", "groupby", "join", "window", "uctan_uca"]
AB_ISLER = ["groupby", "window", "uctan_uca"]  # shuffle iceren isler
CSV_TS = "yyyy-MM-dd HH:mm:ss"  # CSV'de zaman Istanbul yerel saatiyle, saat dilimi eki olmadan yazilir
MIB = 2**20
ORNEKLEME_SN = 0.025
BOSTA_ESIK_PCT = 10.0  # olcumden once sistem CPU kullanimi bunun altina inmeli
BOSTA_EN_FAZLA_SN = 60
KALIBRASYON_ESIK_PCT = 10.0  # oturum basi/sonu kalibrasyon farki bunu asarsa uyari
SAPMA_ESIK_PCT = 10.0  # tek bir turun medyandan sapmasi bunu asarsa uyari


def dosya_yolu(boyut, fmt):
    return BENCH_DIR / boyut / f"veri.{fmt}"


# ---------------------------------------------------------------- ortam: guc kisitlamasi, kalibrasyon, bosta bekleme
def guc_kisitlamasini_kapat(pid):
    """Windows 11 arka plan sureclerini verimli cekirdeklere ve dusuk saat hizina itebilir (EcoQoS).
    Surec icin bu kisitlamayi kapatir ve onceligi yukseltir. Windows disinda None doner."""
    if os.name != "nt":
        return None
    import ctypes
    from ctypes import wintypes

    class GucKisitlama(ctypes.Structure):  # PROCESS_POWER_THROTTLING_STATE
        _fields_ = [("Version", wintypes.ULONG), ("ControlMask", wintypes.ULONG), ("StateMask", wintypes.ULONG)]

    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    k32.OpenProcess.restype = wintypes.HANDLE
    k32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    k32.SetProcessInformation.restype = wintypes.BOOL
    k32.SetProcessInformation.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
    k32.CloseHandle.argtypes = [wintypes.HANDLE]
    h = k32.OpenProcess(0x0200 | 0x1000, False, pid)  # PROCESS_SET_INFORMATION | PROCESS_QUERY_LIMITED_INFORMATION
    if not h:
        return False
    try:
        durum = GucKisitlama(1, 0x1, 0x0)  # surum 1, EXECUTION_SPEED denetlenir, durum 0 = kisitlama yok
        ok = bool(k32.SetProcessInformation(h, 4, ctypes.byref(durum), ctypes.sizeof(durum)))  # ProcessPowerThrottling
    finally:
        k32.CloseHandle(h)
    try:
        psutil.Process(pid).nice(psutil.HIGH_PRIORITY_CLASS)
    except psutil.Error:
        ok = False
    return ok


def kalibrasyon(tur=3):
    """Sabit, tek is parcacikli CPU isi (sn, medyan). Ayni makinede oturumlar/surecler arasi hiz farkini gosterir."""
    def bir_tur():
        t0 = time.perf_counter()
        s = 0
        for i in range(7_000_000):  # ~0,3 sn
            s += i * i % 7
        return time.perf_counter() - t0

    return round(statistics.median(bir_tur() for _ in range(tur)), 4)


def bosta_bekle():
    """Sistem CPU kullanimi esigin altina inene kadar bekler (en fazla BOSTA_EN_FAZLA_SN)."""
    t0 = time.perf_counter()
    while True:
        yuk = psutil.cpu_percent(interval=1.0)
        gecen = time.perf_counter() - t0
        if yuk < BOSTA_ESIK_PCT or gecen >= BOSTA_EN_FAZLA_SN:
            return round(yuk, 1), round(gecen, 1)


def islemci_adi():
    try:
        if os.name == "nt":
            import winreg

            with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"HARDWARE\DESCRIPTION\System\CentralProcessor\0") as k:
                return winreg.QueryValueEx(k, "ProcessorNameString")[0].strip()
        for satir in Path("/proc/cpuinfo").read_text().splitlines():
            if satir.startswith("model name"):
                return satir.split(":", 1)[1].strip()
    except OSError:
        pass
    return platform.processor()


def guc_plani():
    if os.name != "nt":
        return None
    try:
        r = subprocess.run(["powercfg", "/getactivescheme"], capture_output=True, text=True, errors="replace", timeout=10)
        s = r.stdout.strip()
        return s[s.find("(") + 1:s.rfind(")")] if "(" in s else s
    except (OSError, subprocess.SubprocessError):
        return None


def git_yolu():
    """git.exe; olcum dar bir PATH ile baslatilsa da bilinen kurulum yerlerine bakar."""
    adaylar = [shutil.which("git")]
    for kok in [os.environ.get("ProgramW6432"), os.environ.get("ProgramFiles"), os.environ.get("ProgramFiles(x86)"),
                os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs")]:
        if kok:
            adaylar += [os.path.join(kok, "Git", "cmd", "git.exe"), os.path.join(kok, "Git", "bin", "git.exe")]
    return next((a for a in adaylar if a and os.path.isfile(a)), None)


def git_dosyadan(betik):
    """git bulunamazsa commit'i .git klasorunden okur (HEAD -> ref -> packed-refs).
    Okunamayan / bozuk bir .git hicbir zaman hata firlatmaz: None doner (rapor bu adim yuzunden kaybolmasin)."""
    try:
        return _git_dosyadan(betik)
    except (OSError, ValueError, IndexError):
        return None


def _git_dosyadan(betik):
    for d in betik.parents:
        g = d / ".git"
        if g.is_file():  # worktree / submodule: "gitdir: <yol>"
            g = (d / g.read_text(encoding="utf-8").split(":", 1)[1].strip()).resolve()
            if not g.is_dir():
                return None  # kirik baglanti: ust klasordeki baska bir deponun commit'i yazilmasin
        if not g.is_dir():
            continue
        head = (g / "HEAD").read_text(encoding="utf-8").strip()
        if not head.startswith("ref:"):
            return head[:7]
        ref = head[4:].strip()
        klasorler = [g]
        if (g / "commondir").is_file():  # worktree: dallar ortak klasorde
            klasorler.append((g / (g / "commondir").read_text(encoding="utf-8").strip()).resolve())
        for k in klasorler:
            if (k / ref).is_file():
                return (k / ref).read_text(encoding="utf-8").strip()[:7]
            if (k / "packed-refs").is_file():
                for satir in (k / "packed-refs").read_text(encoding="utf-8").splitlines():
                    if satir.endswith(" " + ref):
                        return satir.split()[0][:7]
        return None
    return None


def git_bilgisi():
    """commit + bu betigin git durumu. Bilinemeyen deger None kalir (False = 'temiz' demek degildir)."""
    betik = Path(__file__).resolve()
    git_exe = git_yolu()

    def git(*a):
        try:
            r = subprocess.run([git_exe, *a], capture_output=True, text=True, timeout=10, cwd=betik.parent)
        except (OSError, subprocess.SubprocessError):
            return None
        return r.stdout.strip() if r.returncode == 0 else None

    commit = git("rev-parse", "--short", "HEAD") if git_exe else None
    durum = git("status", "--porcelain", "--", str(betik)) if git_exe else None
    kaynak = "git" if commit else None
    if commit is None:
        commit = git_dosyadan(betik)
        kaynak = ".git klasoru" if commit else None
    if durum is None:
        betik_durumu = None
    elif durum == "":
        betik_durumu = "commitli"
    elif durum.startswith("??"):
        betik_durumu = "izlenmiyor"
    else:
        betik_durumu = "degismis"
    return {"commit": commit, "kirli": None if durum is None else durum != "",
            "betik_durumu": betik_durumu, "kaynak": kaynak}


# ---------------------------------------------------------------- olcum araclari
class BellekIzleyici:
    """Arka planda surecin + alt sureclerinin (Spark JVM) RSS toplamini ornekler, tepe degeri tutar."""

    def __init__(self):
        self.kok = psutil.Process()
        self._surecleri_yenile()
        self.tepe = self._rss()
        self._dur = threading.Event()
        self._is = threading.Thread(target=self._dongu, daemon=True)
        self._is.start()

    def _surecleri_yenile(self):
        self.surecler = [self.kok] + self.kok.children(recursive=True)

    def _rss(self):
        toplam = 0
        for p in self.surecler:
            try:
                toplam += p.memory_info().rss
            except psutil.Error:
                pass
        return toplam

    def _dongu(self):
        n = 0
        while not self._dur.is_set():
            self.tepe = max(self.tepe, self._rss())
            n += 1
            if n % 40 == 0:  # ~1 sn'de bir alt surec listesi tazelenir
                self._surecleri_yenile()
            time.sleep(ORNEKLEME_SN)

    def durdur(self):
        self._dur.set()
        self._is.join()
        self.tepe = max(self.tepe, self._rss())
        return self.tepe / MIB


def anlik_bellek_mib():
    kok = psutil.Process()
    toplam = 0
    for p in [kok] + kok.children(recursive=True):
        try:
            toplam += p.memory_info().rss
        except psutil.Error:
            pass
    return toplam / MIB


def os_tepe_bellek_mib():
    """Windows'un tuttugu tepe calisma kumesi (surec + alt surecler; isinma turu dahil). Diger sistemlerde None."""
    if os.name != "nt":
        return None
    kok = psutil.Process()
    toplam = 0
    for p in [kok] + kok.children(recursive=True):
        try:
            toplam += p.memory_info().peak_wset
        except (psutil.Error, AttributeError):
            pass
    return round(toplam / MIB, 1)


def olc(is_fn, tekrar, tur_oncesi=None):
    """0. tur isinma; her turda sure ve o turun tepe bellegi."""
    turlar, kontrol = [], None
    for _ in range(tekrar + 1):
        gc.collect()
        if tur_oncesi:
            tur_oncesi()
        izleyici = BellekIzleyici()
        t0 = time.perf_counter()
        kontrol = is_fn()
        sure = time.perf_counter() - t0
        tepe = izleyici.durdur()
        turlar.append({"sure_sn": round(sure, 4), "tepe_mib": round(tepe, 1)})
    return turlar, kontrol


def ozetle(turlar):
    olcum = turlar[1:]
    sureler = [t["sure_sn"] for t in olcum]
    medyan = statistics.median(sureler)
    return {
        "ilk_tur_sn": turlar[0]["sure_sn"],
        "medyan_sn": round(medyan, 4),
        "min_sn": min(sureler),
        "max_sn": max(sureler),
        "sapma_pct": round(100 * max(abs(s - medyan) for s in sureler) / medyan, 2),
        "tepe_bellek_mib": max(t["tepe_mib"] for t in olcum),
    }


# ---------------------------------------------------------------- pandas isleri
def yerel_saat(s):
    """Parquet zamanlari UTC gelir; Istanbul yerel saatine (saat dilimsiz) cevrilir. CSV zaten yereldir."""
    if s.dt.tz is None:
        s = s.dt.tz_localize("UTC")
    return s.dt.tz_convert("Europe/Istanbul").dt.tz_localize(None)


def pandas_isleri(dosya, fmt):
    import pandas as pd

    def oku():
        if fmt == "csv":
            return pd.read_csv(dosya, usecols=KOLONLAR, parse_dates=["DATE_TIME"], date_format="%Y-%m-%d %H:%M:%S")
        df = pd.read_parquet(dosya, columns=KOLONLAR)
        df["DATE_TIME"] = yerel_saat(df["DATE_TIME"])
        return df

    def groupby(df):
        g = df.assign(hafta_sonu=df["DATE_TIME"].dt.dayofweek >= 5, saat=df["DATE_TIME"].dt.hour)
        r = g.groupby(["GEOHASH", "hafta_sonu", "saat"], sort=False).agg(
            hiz=("CLEAN_AVG_SPEED", "mean"), arac=("NUMBER_OF_VEHICLES", "mean"))
        return {"grup": len(r), "hiz_toplam": round(float(r["hiz"].sum()), 2)}

    def join(df):
        lk = pd.read_parquet(LOOKUP, columns=["GEOHASH", "DISTRICT"])
        r = df.merge(lk, on="GEOHASH").groupby("DISTRICT", sort=False).agg(
            arac=("NUMBER_OF_VEHICLES", "sum"), hiz=("CLEAN_AVG_SPEED", "mean"))
        return {"grup": len(r), "arac_toplam": int(r["arac"].sum())}

    def window(df):
        s = df.sort_values(["GEOHASH", "DATE_TIME"], kind="stable")
        onceki = s.groupby("GEOHASH", sort=False)["NUMBER_OF_VEHICLES"].shift(1)
        kayan = s.groupby("GEOHASH", sort=False).rolling("24h", on="DATE_TIME")["NUMBER_OF_VEHICLES"].mean()
        return {"lag_toplam": int(onceki.sum()), "kayan_toplam": round(float(kayan.sum()), 1)}

    def oku_is():
        df = oku()
        return {"satir": len(df), "arac_toplam": int(df["NUMBER_OF_VEHICLES"].sum())}

    def uctan_uca():
        df = oku()
        return {"groupby": groupby(df), "join": join(df), "window": window(df)}

    return {
        "oku": oku_is,
        "groupby": lambda: groupby(oku()),
        "join": lambda: join(oku()),
        "window": lambda: window(oku()),
        "uctan_uca": uctan_uca,
    }


# ---------------------------------------------------------------- Spark isleri
def spark_isleri(spark, dosya, fmt):
    from pyspark.sql import Window, functions as F, types as T

    sema = T.StructType([
        T.StructField("GEOHASH", T.StringType()),
        T.StructField("DATE_TIME", T.TimestampType()),
        T.StructField("NUMBER_OF_VEHICLES", T.IntegerType()),
        T.StructField("CLEAN_AVG_SPEED", T.IntegerType()),
    ])

    def oku():
        if fmt == "csv":
            return spark.read.csv(str(dosya), header=True, schema=sema, timestampFormat=CSV_TS)
        return spark.read.parquet(str(dosya)).select(*KOLONLAR)

    def groupby(df):
        r = (
            df.withColumn("hafta_sonu", F.dayofweek("DATE_TIME").isin(1, 7))
            .withColumn("saat", F.hour("DATE_TIME"))
            .groupBy("GEOHASH", "hafta_sonu", "saat")
            .agg(F.avg("CLEAN_AVG_SPEED").alias("hiz"), F.avg("NUMBER_OF_VEHICLES").alias("arac"))
        )
        s = r.agg(F.count("*").alias("grup"), F.sum("hiz").alias("hiz_toplam")).first()
        return {"grup": s["grup"], "hiz_toplam": round(float(s["hiz_toplam"]), 2)}

    def join(df):
        lk = spark.read.parquet(str(LOOKUP)).select("GEOHASH", "DISTRICT")
        r = df.join(lk, "GEOHASH").groupBy("DISTRICT").agg(
            F.sum("NUMBER_OF_VEHICLES").alias("arac"), F.avg("CLEAN_AVG_SPEED").alias("hiz"))
        s = r.agg(F.count("*").alias("grup"), F.sum("arac").alias("arac_toplam")).first()
        return {"grup": s["grup"], "arac_toplam": int(s["arac_toplam"])}

    def window(df):
        w = Window.partitionBy("GEOHASH").orderBy("DATE_TIME")
        w24 = Window.partitionBy("GEOHASH").orderBy(F.col("DATE_TIME").cast("long")).rangeBetween(-86399, 0)
        r = df.select(
            F.lag("NUMBER_OF_VEHICLES", 1).over(w).alias("onceki"),
            F.avg("NUMBER_OF_VEHICLES").over(w24).alias("kayan"),
        )
        s = r.agg(F.sum("onceki").alias("lag_toplam"), F.sum("kayan").alias("kayan_toplam")).first()
        return {"lag_toplam": int(s["lag_toplam"]), "kayan_toplam": round(float(s["kayan_toplam"]), 1)}

    def oku_is():
        # count(*) Parquet'te yalniz ust veriyi okur; dort kolonun da gercekten okunmasi icin hepsine dokunulur
        s = oku().agg(
            F.count("*").alias("satir"), F.sum("NUMBER_OF_VEHICLES").alias("arac_toplam"),
            F.max("GEOHASH"), F.max("DATE_TIME"), F.max("CLEAN_AVG_SPEED"),
        ).first()
        return {"satir": s["satir"], "arac_toplam": int(s["arac_toplam"])}

    def uctan_uca():
        df = oku().cache()  # bir kez okunup uc iste yeniden kullanilir (pandas'taki bellek ici df'in karsiligi)
        try:
            return {"groupby": groupby(df), "join": join(df), "window": window(df)}
        finally:
            df.unpersist(blocking=True)

    return {
        "oku": oku_is,
        "groupby": lambda: groupby(oku()),
        "join": lambda: join(oku()),
        "window": lambda: window(oku()),
        "uctan_uca": uctan_uca,
    }


# ---------------------------------------------------------------- isci surecler
def isci_hazirla(yeniden):
    from pyspark.sql import functions as F
    from spark_session import get_spark

    spark = get_spark("Ogr5_Benchmark_Hazirla", memory=SPARK_MEMORY)
    spark.conf.set("spark.sql.parquet.outputTimestampType", "TIMESTAMP_MICROS")
    tum = spark.read.parquet(str(IN_PARQUET))
    hazirlik = {}
    for boyut, (aylar, beklenen) in BOYUTLAR.items():
        df = (tum if aylar is None else tum.filter(F.col("year_month").isin(aylar))).select(*KOLONLAR)
        n = df.count()
        if n != beklenen:
            raise SystemExit(f"{boyut}: {n:,} kayit, beklenen {beklenen:,}")
        for fmt in FORMATLAR:
            hedef = dosya_yolu(boyut, fmt)
            if yeniden or not hedef.exists():
                gecici = hedef.parent / f"_{fmt}_yaziliyor"
                yazici = df.coalesce(1).write.mode("overwrite")
                if fmt == "csv":
                    yazici.option("header", True).option("timestampFormat", CSV_TS).csv(str(gecici))
                else:
                    yazici.option("compression", "snappy").option("parquet.block.size", 16 * MIB).parquet(str(gecici))
                parca = next(gecici.glob("part-*"))
                hedef.unlink(missing_ok=True)
                shutil.move(str(parca), str(hedef))
                shutil.rmtree(gecici)
            hazirlik[f"{boyut}/{fmt}"] = {"kayit": n}
        print(f"  hazir: {boyut} ({n:,} kayit)")
    spark.stop()
    (BENCH_DIR / "_hazirlik.json").write_text(json.dumps(hazirlik, indent=2), encoding="utf-8")


def isci_olc(g, cikti):
    """Tek bir olcum (motor, boyut, format, is, shuffle). Her olcum icin ayri surec calisir."""
    guc_ok = [guc_kisitlamasini_kapat(os.getpid())]
    kal = kalibrasyon()
    ek, tur_oncesi = {}, None
    dosya = dosya_yolu(g["boyut"], g["format"])
    if g["motor"] == "spark":
        t0 = time.perf_counter()
        from spark_session import get_spark

        spark = get_spark("Ogr5_Benchmark", memory=SPARK_MEMORY)
        spark.conf.set("spark.sql.shuffle.partitions", str(g["shuffle"]))
        spark.range(1).count()  # JVM ve yurutucu tamamen ayaga kalksin
        ek["acilis_sn"] = round(time.perf_counter() - t0, 3)
        guc_ok += [guc_kisitlamasini_kapat(p.pid) for p in psutil.Process().children(recursive=True)]
        jvm = spark.sparkContext._jvm
        ek["spark_surumu"] = spark.version
        ek["java_surumu"] = jvm.java.lang.System.getProperty("java.version")
        ek["aqe"] = {"adaptive": spark.conf.get("spark.sql.adaptive.enabled"),
                     "coalesce": spark.conf.get("spark.sql.adaptive.coalescePartitions.enabled", "true")}
        isler = spark_isleri(spark, dosya, g["format"])
        tur_oncesi = jvm.java.lang.System.gc  # turlar birbirinin cop nesnelerini tasimasin
    else:
        import pandas  # noqa: F401  (kutuphane bellegi taban degerine dahil olsun)

        isler = pandas_isleri(dosya, g["format"])
    taban = anlik_bellek_mib()
    turlar, kontrol = olc(isler[g["is"]], g["tekrar"], tur_oncesi)
    sonuc = {
        **g,
        "kayit": BOYUTLAR[g["boyut"]][1],
        **ozetle(turlar),
        "taban_bellek_mib": round(taban, 1),
        "tepe_os_mib": os_tepe_bellek_mib(),
        "kalibrasyon_sn": kal,
        "guc_kisitlamasi_kapali": None if guc_ok[0] is None else all(guc_ok),
        "pid": os.getpid(),
        "turlar": turlar,
        "kontrol": kontrol,
        **ek,
    }
    sonuc["artis_bellek_mib"] = round(sonuc["tepe_bellek_mib"] - sonuc["taban_bellek_mib"], 1)
    if g["motor"] == "spark":
        spark.stop()
    Path(cikti).write_text(json.dumps(sonuc, ensure_ascii=False), encoding="utf-8")


# ---------------------------------------------------------------- plan ve birlestirme
def plan_olustur(a):
    gorevler = []
    for motor in a.motor:
        for boyut in a.boyut:
            for fmt in FORMATLAR:
                for is_adi in ISLER:
                    gorevler.append({"motor": motor, "boyut": boyut, "format": fmt, "is": is_adi,
                                     "shuffle": SPARK_SHUFFLE if motor == "spark" else None,
                                     "tekrar": a.tekrar_spark if motor == "spark" else a.tekrar, "grup": "ana"})
    if a.ab_shuffle and "spark" in a.motor and "tum" in a.boyut and a.ab_shuffle != SPARK_SHUFFLE:
        for fmt in FORMATLAR:
            for is_adi in AB_ISLER:
                gorevler.append({"motor": "spark", "boyut": "tum", "format": fmt, "is": is_adi, "shuffle": a.ab_shuffle,
                                 "tekrar": a.tekrar_spark, "grup": "ab_shuffle"})
    random.Random(a.tohum).shuffle(gorevler)
    return gorevler


def gorev_adi(g):
    return f"{g['motor']}_{g['boyut']}_{g['format']}_{g['is']}" + (f"_s{g['shuffle']}" if g["shuffle"] else "")


def esit(a, b):
    """Kontrol degerleri motorlar/formatlar arasinda ayni mi (ondalikta bagil 1e-6 tolerans)."""
    if isinstance(a, dict):
        return a.keys() == b.keys() and all(esit(a[k], b[k]) for k in a)
    return abs(a - b) <= 1e-6 * max(1.0, abs(a), abs(b))


def birlestir(ana, ab):
    anahtar = {(r["boyut"], r["motor"], r["format"], r["is"]): r for r in ana}
    for r in ana:
        # Yalniz pandas: pandas her iste dort kolonu da okur. Spark ise yalniz gereken kolonlari okudugu icin
        # (is - oku) farki Spark'ta islem suresini vermez.
        oku = anahtar.get((r["boyut"], r["motor"], r["format"], "oku"))
        if r["motor"] == "pandas" and r["is"] in ("groupby", "join", "window") and oku:
            r["islem_sn"] = round(max(0.0, r["medyan_sn"] - oku["medyan_sn"]), 4)
    tutarlilik = []
    for r in ana + ab:
        if (r["motor"], r["format"]) == ("pandas", "csv"):
            continue
        ref = anahtar.get((r["boyut"], "pandas", "csv", r["is"]))
        if ref:
            tutarlilik.append({"boyut": r["boyut"], "motor": r["motor"], "format": r["format"], "is": r["is"],
                               "shuffle": r["shuffle"], "pandas_csv_ile_ayni": esit(r["kontrol"], ref["kontrol"])})
    return tutarlilik


def uyarilari_topla(ana, ab, tutarlilik, kal):
    tumu = ana + ab
    uyarilar = []
    if kal["fark_pct"] is not None and abs(kal["fark_pct"]) > KALIBRASYON_ESIK_PCT:
        uyarilar.append(f"Oturum basi/sonu kalibrasyon farki %{kal['fark_pct']}: makine olcum sirasinda hiz degistirdi.")
    ort = statistics.median(r["kalibrasyon_sn"] for r in tumu) if tumu else 0
    yavas = [gorev_adi(r) for r in tumu if r["kalibrasyon_sn"] > 1.2 * ort]
    if yavas:
        uyarilar.append(f"{len(yavas)} olcum surecinde CPU kalibrasyonu medyandan %20+ yavas: {yavas}")
    dolu = [gorev_adi(r) for r in tumu if r["sistem_cpu_once_pct"] >= BOSTA_ESIK_PCT]
    if dolu:
        uyarilar.append(f"{len(dolu)} olcumden once makine bosta degildi (CPU >= %{BOSTA_ESIK_PCT}): {dolu}")
    kisitli = [gorev_adi(r) for r in tumu if r["guc_kisitlamasi_kapali"] is False]
    if kisitli:
        uyarilar.append(f"{len(kisitli)} olcumde Windows guc kisitlamasi kapatilamadi: {kisitli}")
    dalgali = [f"{gorev_adi(r)} %{r['sapma_pct']}" for r in tumu if r["sapma_pct"] > SAPMA_ESIK_PCT]
    if dalgali:
        uyarilar.append(f"{len(dalgali)} olcumde bir tur medyandan %{SAPMA_ESIK_PCT}+ sapti: {dalgali}")
    hatali = [t for t in tutarlilik if not t["pandas_csv_ile_ayni"]]
    if hatali:
        uyarilar.append(f"{len(hatali)} olcumun kontrol degerleri pandas + CSV ile ayni degil: {hatali}")
    return uyarilar


def rapor_olustur(a, ana, ab, kal, hazirlik, toplam_sn):
    """Isci sonuclarindan raporu kurar: siralama, islem_sn, tutarlilik, ortam kaydi ve uyarilar."""
    def sirala(rs):
        return sorted(rs, key=lambda r: (list(BOYUTLAR).index(r["boyut"]), r["motor"], r["format"], ISLER.index(r["is"])))

    ana, ab = sirala(ana), sirala(ab)
    tutarlilik = birlestir(ana, ab)
    spark_ek = [r for r in ana + ab if r["motor"] == "spark"]
    acilislar = [r["acilis_sn"] for r in spark_ek]
    import pandas
    import pyarrow

    pil = psutil.sensors_battery()
    rapor = {
        "metadata": {
            "olcum_tarihi": datetime.now().strftime("%Y-%m-%d %H:%M"),
            "makine": {
                "islemci": platform.processor(),
                "islemci_adi": islemci_adi(),
                "cekirdek": psutil.cpu_count(logical=False),
                "is_parcacigi": psutil.cpu_count(logical=True),
                "ram_gb": round(psutil.virtual_memory().total / 2**30, 1),
                "isletim_sistemi": platform.platform(),
            },
            "ortam": {
                "guc_plani": guc_plani(),
                "prize_bagli": None if pil is None else pil.power_plugged,
                "git": git_bilgisi(),
                "betik_sha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest()[:16],
            },
            "surumler": {"python": platform.python_version(), "pandas": pandas.__version__, "pyarrow": pyarrow.__version__,
                         "spark": spark_ek[0]["spark_surumu"] if spark_ek else None,
                         "java": spark_ek[0]["java_surumu"] if spark_ek else None},
            "spark_surucu_bellegi": SPARK_MEMORY,
            "spark_shuffle_bolumu": SPARK_SHUFFLE,
            "spark_aqe": spark_ek[0]["aqe"] if spark_ek else None,
            "spark_acilis_sn": round(statistics.median(acilislar), 3) if acilislar else None,
            "spark_acilis_turlari_sn": acilislar,
            "tekrar": {"pandas": a.tekrar, "spark": a.tekrar_spark},
            "boyutlar": {b: {"ay": BOYUTLAR[b][0] or "tumu", "kayit": BOYUTLAR[b][1]} for b in a.boyut},
            "isler": ISLER,
            "ab_shuffle": a.ab_shuffle if ab else None,
            "surec_duzeni": "her olcum ayri surec",
            "sira_tohumu": a.tohum,
            "bellek_birimi": "MiB",
            "bellek_ornekleme_ms": int(ORNEKLEME_SN * 1000),
            "bosta_esik_pct": BOSTA_ESIK_PCT,
            "kalibrasyon": kal,
            "yontem": ("Iki gosterge: sure ve tepe bellek. Her olcum ayri surecte (is sirasi bellegi etkilemez), sabit tohumla "
                       "karisik sirada, makine bosta iken. 0. tur isinma (ilk_tur_sn); medyan, min, max, sapma_pct ve "
                       "tepe_bellek_mib kalan turlardan. tepe_bellek_mib = surec + Spark JVM RSS toplaminin tepe degeri "
                       f"({int(ORNEKLEME_SN * 1000)} ms ornekleme); taban_bellek_mib = is baslamadan once; tepe_os_mib = Windows'un "
                       "tepe calisma kumesi (isinma dahil). islem_sn = medyan(is) - medyan(oku), yalniz pandas. "
                       "ab_shuffle: Spark, tum veri, yalniz shuffle bolum sayisi farkli."),
        },
        "hazirlik": hazirlik,
        "sonuclar": ana,
        "ab_shuffle": ab,
        "tutarlilik": tutarlilik,
        "uyarilar": uyarilari_topla(ana, ab, tutarlilik, kal),
        "toplam_sure_sn": toplam_sn,
    }
    return rapor


def alt_surec(*argumanlar):
    subprocess.run([sys.executable, "-u", __file__, *argumanlar], check=True)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--tekrar", type=int, default=5, help="pandas: isinma disindaki tur sayisi (en az 1)")
    p.add_argument("--tekrar-spark", type=int, default=10, help="Spark: tur sayisi (sureleri daha dalgali oldugu icin daha fazla)")
    p.add_argument("--boyut", nargs="+", choices=list(BOYUTLAR), default=list(BOYUTLAR))
    p.add_argument("--motor", nargs="+", choices=["pandas", "spark"], default=["pandas", "spark"])
    p.add_argument("--ab-shuffle", type=int, default=200, help="Spark A/B icin ikinci shuffle bolum sayisi (0 = A/B yok)")
    p.add_argument("--tohum", type=int, default=5, help="olcum sirasini karistirma tohumu")
    p.add_argument("--rapor", default=str(OUT_JSON), help="rapor dosyasi (deneme calismalari icin baska yol verin)")
    p.add_argument("--yeniden", action="store_true", help="benchmark dosyalarini yeniden yaz")
    p.add_argument("--plan", action="store_true", help="olcum planini yaz ve cik (hicbir sey olcmez)")
    p.add_argument("--devam", action="store_true",
                   help="yarim kalan oturumu surdur: data/processed/benchmark/_olcumler'de sonucu olan olcumleri yeniden yapma")
    p.add_argument("--isci", choices=["hazirla", "olc"], help=argparse.SUPPRESS)
    p.add_argument("--gorev", help=argparse.SUPPRESS)
    p.add_argument("--cikti", help=argparse.SUPPRESS)
    a = p.parse_args()
    if a.tekrar < 1 or a.tekrar_spark < 1:
        p.error("--tekrar ve --tekrar-spark en az 1 olmali")

    if a.isci == "hazirla":
        return isci_hazirla(a.yeniden)
    if a.isci == "olc":
        return isci_olc(json.loads(Path(a.gorev).read_text(encoding="utf-8")), a.cikti)

    gorevler = plan_olustur(a)
    if a.plan:
        for i, g in enumerate(gorevler):
            print(f"{i + 1:3d}. {gorev_adi(g):40s} tekrar {g['tekrar']:2d}  ({g['grup']})")
        print(f"{len(gorevler)} olcum, her biri ayri surecte | shuffle {SPARK_SHUFFLE}"
              + (f", A/B {a.ab_shuffle}" if any(g["grup"] == "ab_shuffle" for g in gorevler) else "") + f" | tohum {a.tohum}")
        return

    t0 = time.perf_counter()
    guc_kisitlamasini_kapat(os.getpid())
    BENCH_DIR.mkdir(parents=True, exist_ok=True)
    if not a.devam:
        shutil.rmtree(SONUC_DIR, ignore_errors=True)
    SONUC_DIR.mkdir(parents=True, exist_ok=True)
    print("1/4 Benchmark dosyalari hazirlaniyor")
    alt_surec("--isci", "hazirla", *(["--yeniden"] if a.yeniden else []))

    print("2/4 Oturum basi kalibrasyonu")
    kal_bas = kalibrasyon(tur=5)

    print(f"3/4 Olcumler ({len(gorevler)} olcum, her biri ayri surecte, karisik sirada)")
    ana, ab, hatalar, onceki = [], [], [], 0
    for sira, g in enumerate(gorevler):
        ad = gorev_adi(g)
        gorev_dosyasi, cikti = SONUC_DIR / f"{ad}.gorev.json", SONUC_DIR / f"{ad}.json"
        isci_ciktisi = SONUC_DIR / f"{ad}.json.tmp"
        if a.devam and cikti.exists():  # onceki oturumda tamamlanmis (sira ve bosta bilgisi dosyada)
            r = json.loads(cikti.read_text(encoding="utf-8"))
            onceki += 1
            durum = "onceki oturumdan"
        else:
            yuk, bekleme = bosta_bekle()
            gorev_dosyasi.write_text(json.dumps(g), encoding="utf-8")
            try:
                alt_surec("--isci", "olc", "--gorev", str(gorev_dosyasi), "--cikti", str(isci_ciktisi))
            except subprocess.CalledProcessError as e:  # bir olcumun hatasi oturumu durdurmaz; raporda listelenir
                hatalar.append({"olcum": ad, "cikis_kodu": e.returncode})
                print(f"  [{sira + 1:2d}/{len(gorevler)}] {ad:40s} HATA (cikis kodu {e.returncode}); devam ediliyor")
                continue
            r = json.loads(isci_ciktisi.read_text(encoding="utf-8"))
            r.update(sira=sira, sistem_cpu_once_pct=yuk, bosta_bekleme_sn=bekleme)
            cikti.write_text(json.dumps(r, ensure_ascii=False), encoding="utf-8")
            isci_ciktisi.unlink()
            durum = f"kalibrasyon {r['kalibrasyon_sn']:.3f} sn"
        (ab if g["grup"] == "ab_shuffle" else ana).append(r)
        print(f"  [{sira + 1:2d}/{len(gorevler)}] {ad:40s} medyan {r['medyan_sn']:8.3f} sn  "
              f"tepe {r['tepe_bellek_mib']:8.1f} MiB  {durum}")

    print("4/4 Oturum sonu kalibrasyonu ve birlestirme")
    kal_son = kalibrasyon(tur=5)
    kal = {"baslangic_sn": kal_bas, "bitis_sn": kal_son, "fark_pct": round(100 * (kal_son - kal_bas) / kal_bas, 1)}
    hazirlik = json.loads((BENCH_DIR / "_hazirlik.json").read_text(encoding="utf-8"))
    rapor = rapor_olustur(a, ana, ab, kal, hazirlik, round(time.perf_counter() - t0, 1))
    rapor["metadata"]["onceki_oturumdan_olcum"] = onceki
    rapor["hatalar"] = hatalar
    if hatalar:
        rapor["uyarilar"].insert(0, f"{len(hatalar)} olcum hata verdi ve raporda yok: {[h['olcum'] for h in hatalar]} "
                                    "(--devam ile yalniz eksikler olculebilir)")
    if onceki:
        rapor["uyarilar"].append(f"{onceki} olcum onceki bir oturumdan alindi (--devam); oturum kalibrasyonu bu olcumleri kapsamaz.")
    Path(a.rapor).write_text(json.dumps(rapor, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Yazildi: {a.rapor} | {len(ana)} olcum + {len(ab)} A/B | {rapor['toplam_sure_sn']} sn")
    for u in rapor["uyarilar"]:
        print("  UYARI:", u)


if __name__ == "__main__":
    main()
