"""
Sunum sitesi için gerçek ağaç örnekleri: web/public/data/model/agaclar.json (sitedeki LightGBM, site_modeli.py)
içinden 1. ve 4. ağacın ilk 3 katı -> web/src/content/agac_ornek.json
Model log1p ölçeğinde öğrenir. 1. ağaç ilk tahmini verir: yaprak değeri expm1 ile "araç"a çevrilir.
Sonraki ağaçlar mevcut tahmini düzeltir: yaprak değeri exp(v)-1 ile "yüzde düzeltme"ye çevrilir.
Kesilen dalların altında kaç yaprak olduğu ve yaprak değer aralığı yazılır.
"""
import json
import numpy as np

KAT = 3
NO = (0, 3)  # 0: ilk tahmin (araç), 3 (4. ağaç): düzeltme (%)
d = json.load(open("web/public/data/model/agaclar.json", encoding="utf-8"))
ad = d["girdiler"]


def uret(no):
    a = d["agaclar"][no]
    cevir = (lambda v: float(np.expm1(v))) if no == 0 else (lambda v: float(np.expm1(v) * 100))

    def yapraklar(n):
        return [a["v"][-n - 1]] if n < 0 else yapraklar(a["l"][n]) + yapraklar(a["r"][n])

    def kur(n, kat):
        if n < 0:
            return {"yaprak": round(cevir(a["v"][-n - 1]), 1)}
        if kat == KAT:
            v = [cevir(x) for x in yapraklar(n)]
            return {"alt": len(v), "en_az": round(min(v), 1), "en_cok": round(max(v), 1)}
        return {"girdi": ad[a["f"][n]], "esik": round(a["t"][n], 2), "sol": kur(a["l"][n], kat + 1), "sag": kur(a["r"][n], kat + 1)}

    return {"sira": no + 1, "tur": "ilk" if no == 0 else "duzeltme", "yaprak_sayisi": len(a["v"]), "kok": kur(0, 0)}


out = {"kaynak": "agaclar.json (site modeli)", "agac_sayisi": len(d["agaclar"]), "egitim": d["egitim"], "agaclar": [uret(n) for n in NO]}
json.dump(out, open("web/src/content/agac_ornek.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(json.dumps(out["agaclar"][1], ensure_ascii=False)[:1500])
