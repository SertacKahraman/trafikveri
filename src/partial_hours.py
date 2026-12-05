"""Gizli kismi kesinti (partial hour) tespiti.

Bazi saatlerde satirlar vardir ama veri akisi yarim kalmistir: hucre sayisi ya da toplam arac
hacmi normalin cok altindadir. Bu satirlar NULL/aralik/mantik kontrollerinden gectigi icin
yalnizca saat duzeyinde yakalanabilir.

Kurallar (resmi tatil saatleri haric; tatildeki dusus gercek trafiktir):
  1. collapse: toplam arac hacmi, ayni (haftanin gunu, saat) medyaninin %25'inden az
               VEYA hucre sayisi ayni saat medyaninin %50'sinden az.
  2. edge:     bir kesinti ya da collapse saatine bitisik (+-1 saat) ve hacim orani %50'den az
               (veri akisinin kesintiye girerken / cikarken yarim kalan saati).
"""
from collections import defaultdict
from datetime import datetime, timedelta
from statistics import median

from pyspark.sql import DataFrame
from pyspark.sql import functions as F

START = datetime(2024, 6, 1, 0, 0)
END = datetime(2024, 11, 30, 23, 0)
TS_FORMAT = "%Y-%m-%d %H:%M"

VOL_RATIO_COLLAPSE = 0.25
CELL_RATIO_COLLAPSE = 0.50
VOL_RATIO_EDGE = 0.50


def hourly_profile(df: DataFrame) -> dict:
    """{datetime: (hucre, toplam_arac, is_holiday)}. Saat Spark tarafinda metne cevrilir, driver TZ'sinden bagimsizdir."""
    rows = (
        df.groupBy(F.date_format("DATE_TIME", "yyyy-MM-dd HH:mm").alias("ts"))
        .agg(
            F.count("*").alias("cells"),
            F.sum("NUMBER_OF_VEHICLES").alias("vehicles"),
            F.max(F.col("is_holiday").cast("int")).alias("is_holiday"),
        )
        .collect()
    )
    return {
        datetime.strptime(r["ts"], TS_FORMAT): (int(r["cells"]), int(r["vehicles"]), bool(r["is_holiday"]))
        for r in rows
    }


def detect_partial_hours(profile: dict) -> list[dict]:
    """Saf Python: hourly_profile ciktisindan kismi kesinti saatlerini dondurur (zaman sirali)."""
    vols, cells = defaultdict(list), defaultdict(list)
    for dt, (c, v, _) in profile.items():
        vols[(dt.weekday(), dt.hour)].append(v)
        cells[dt.hour].append(c)
    med_vol = {k: median(v) for k, v in vols.items()}
    med_cell = {k: median(v) for k, v in cells.items()}

    stats = {}
    for dt, (c, v, hol) in profile.items():
        stats[dt] = (v / med_vol[(dt.weekday(), dt.hour)], c / med_cell[dt.hour], hol)

    collapse = {
        dt for dt, (vr, cr, hol) in stats.items()
        if not hol and (vr < VOL_RATIO_COLLAPSE or cr < CELL_RATIO_COLLAPSE)
    }
    missing = set()
    cur = START
    while cur <= END:
        if cur not in profile:
            missing.add(cur)
        cur += timedelta(hours=1)
    bad = collapse | missing
    one = timedelta(hours=1)
    edge = {
        dt for dt, (vr, _, hol) in stats.items()
        if not hol and dt not in collapse and vr < VOL_RATIO_EDGE and ((dt - one) in bad or (dt + one) in bad)
    }

    out = []
    for dt in sorted(collapse | edge):
        c, v, _ = profile[dt]
        vr, cr, _ = stats[dt]
        out.append({
            "date_time": dt.strftime(TS_FORMAT),
            "rule": "collapse" if dt in collapse else "edge",
            "cells": c,
            "vehicles": v,
            "vol_ratio": round(vr, 3),
            "cell_ratio": round(cr, 3),
        })
    return out
