# Ayrıntılı deney kaydı: 10 Aralık 2026 (CatBoost, şehir sapması, Graph WaveNet, Poisson tabanı)

Amaç: bu oturumdaki bütün ölçümleri, koşulları ve kodları öyle kaydetmek ki **hiçbirini yeniden koşmaya gerek kalmasın**.
Her sayı aşağıdaki betiklerle üretildi; sonuç dosyaları `report/04_deney_*.json` ve `data/processed/ik_tahmin_ileriye_kayan.parquet`.
Kısa özet: `report/04_ozet_10aralik_graph_wavenet_catboost.md`. Bu dosya ayrıntıdır.

---------------------------------------------------------------------------------------------------

## 1. Veri

- Kaynak: İBB Açık Veri "Hourly Traffic Density", Haziran–Kasım 2024. Her satır = 1 geohash-6 hücresi (≈0,92 × 0,61 km) × 1 saat.
- Panel: `data/processed/model_panel.parquet` (`src/04_modeling/01_build_panel.py`, 9 Aralık'ta yeniden kuruldu): **2.359 hücre × 4.392 saat = 10.360.728 satır**,
  tam saat ızgarası (eksik saatler dahil, `is_missing` bayrağı). Gözlenen 9.982.785, eksik 377.943.
- Hedef `y` = `NUMBER_OF_VEHICLES` (saatte geçen araç). Ortalama ≈108,8, medyan 60 (sağa çarpık). Hücre-saatlerin %12,6'sı <10 araç, %44,6'sı <50, %16,5'i ≥200.
- Dışarıda bırakılanlar: 95 şehir geneli kesinti saati, 9 kısmi kesinti saati, 4 ani düşüş saati (kural: tatil dışı, hücre başı ort. < %55 × min(önceki, sonraki saat)), %50'den az kapsayan 56 hücre.
  Eksik değerler DOLDURULMADI (MNAR politikası); yalnız özellik üretiminde doldurma var (aşağıda).
- **ZAMAN DİLİMİ TUZAĞI:** pandas'ta `DATE_TIME` UTC gibi görünüyor; yerel saat = +3 saat. `hour` sütunu yerel doğru. Grafikte saat/gün çizerken +3 ekle.
  `ay` sütunu bütün betiklerde `DATE_TIME.strftime("%Y-%m")` (UTC) ile türetildi → her ayın ilk 3 yerel saati bir önceki aya sayılıyor (küçük kayma, hiçbir yerde düzeltilmedi, TÜM modeller aynı kaymayı paylaşıyor, kıyas bozulmuyor).
  Bu yüzden test saati sayıları: Tem 744, Ağu 744, Eyl 720, Eki 744, **Kas 717**.

## 2. Ortak test düzeneği (bütün modeller için AYNI)

**İleriye kayan değerlendirme, genişleyen pencere (walk-forward), 5 deneme:**

| Deneme | Eğitim ayları | Test ayı | Test satırı (gözlenmiş hücre-saat) |
| --- | --- | --- | --- |
| 1 | Haziran | Temmuz | 1.736.258 |
| 2 | Haz–Tem | Ağustos | 1.679.042 |
| 3 | Haz–Ağu | Eylül | 1.677.944 |
| 4 | Haz–Eyl | Ekim | 1.722.597 |
| 5 | Haz–Eki | Kasım | 1.651.749 |
| | | **Toplam** | **8.467.590** |

Her model için test satırı sayısı birebir bu (kontrol: Graph WaveNet betiği dahil, olağan ortalamanın MAE'si her ayda aynı çıktı, örn. Kasım 19,928).

- **Test satırları:** test ayında `is_missing == False` olan tüm hücre-saatler. Gerçek değeri olmayan satır hiçbir modelde ölçülmüyor.
- **Sızıntı önlemi:** her denemede **profil (olağan ortalama) ve eksik saat doldurması yalnız o denemenin eğitim aylarından** hesaplanıyor. Test ayının hiçbir değeri eğitime/profile girmez.
  Gecikme özellikleri (1, 24, 168 saat önceki) test ayının kendi geçmiş saatlerinden gelir; bu gerçek kullanımda da bilinir (tahmin yapılan saatten öncesi), sızıntı değil.
- **Profil (`profile_veh`, olağan ortalama):** eğitim aylarında, `is_holiday == 0` ve gözlenmiş satırlardan, (hücre × `is_weekend` × `hour`) ortalaması. Eksik gruplar hücrenin eğitim ortalamasıyla (`geo_mean`) doldurulur.
- **Girdideki eksik saat:** `yf = y.fillna(profile_veh)` (hücre-saat ölçülmemişse o saatin olağan ortalaması). Gecikmeler (`lag_1h, lag_2h, lag_3h, lag_24h, lag_168h`) `yf` üzerinden hücre içinde kaydırılarak üretilir (`ozellik_uret`, `deney_ileriye_kayan.py`).
- **8 girdi** (OZ, 6 Aralık kararı): `hour, day_of_week, is_holiday, is_school_open, lag_1h, lag_24h, lag_168h, profile_veh`.
  `day_of_week` ISO sayı 1–7 (1=Pzt … 7=Paz, yerel tarihten), `hour` 0–23, `is_holiday`/`is_school_open` 0/1. Tarih/ay modele girmez.
- **Hedef:** `log1p(y)`; tahmin `expm1(...)`, alttan 0'a kırpılır. Tahmin ufku 1 saat.
- **Erken durdurma / doğrulama:** eğitimin SON 7 günü doğrulama, geri kalanı eğitim. LightGBM/CatBoost: `egitim["DATE_TIME"] >= egitim["DATE_TIME"].max().normalize() - 6 gün`.
  (Graph WaveNet: eğitim saat indekslerinin son 168 saati; fark ≈ 1 gün altında, kıyası bozmaz ama aynı değil.) Erken durdurma sabrı 30 ağaç (GWN: 4 epoch).
- **Metrikler:** MAE = ort(|tahmin − gerçek|) (araç). WAPE = Σ|hata| / Σgerçek × 100. **"Doğruluk" = 100 − WAPE** (benim tanımım; hocaya "doğruluk" yerine WAPE demek daha güvenli).
  "5 ay ortalaması" = aylık değerlerin **satır sayısıyla ağırlıklı** ortalaması (Σ|hata|/Σgerçek yöntemiyle ±0,1 puan oynayabilir).
- **Ölçüm gürültüsü:** aynı modeli aynı veriyle iki kez eğitmek ya da bir sütunu karıştırmak MAE'yi ±0,2–0,3 araç oynatıyor. Bu farktan küçük kıyaslar anlamlı değil.

## 3. Modeller (hepsi aynı düzenekte)

### 3.1 Olağan ortalama (baz)
`tahmin = profile_veh`. Kod: `deney_ileriye_kayan.py` içindeki `ozellik_uret` (profil). Sonuç 5 ay MAE 17,25, WAPE %15,90.

### 3.2 LightGBM (referans, slayttaki model)
`LGBMRegressor(n_estimators=800, learning_rate=0.1, num_leaves=127, min_child_samples=200, subsample=0.8, subsample_freq=1, colsample_bytree=0.8, random_state=42, verbose=-1)`,
`fit(eval_X, eval_y)` (log1p), `early_stopping(30)`. Kod: `src/04_modeling/deney_ileriye_kayan.py` (`PARAM`, `egit`). Kullanılan ağaç sayısı: Tem 97, Ağu 316, Eyl 94, Eki 192, Kas 168.
Tahminleri kaydeden kopya: `deney_ileriye_kayan_tahmin.py` → `data/processed/ik_tahmin_ileriye_kayan.parquet` (8.467.590 satır; kolonlar GEOHASH, DT (UTC), ay, y, pred, profil). **NOT: yalnız LightGBM tahmini; Graph WaveNet ve CatBoost tahminleri SAKLANMADI.**
LightGBM 8 girdi sonuçları `report/04_deney_ileriye_kayan.json` ile birebir uyuşuyor (kontrol edildi).

### 3.3 CatBoost
`CatBoostRegressor(iterations=800, learning_rate=0.1, depth=8, loss_function="RMSE", random_seed=42, early_stopping_rounds=30, verbose=False, thread_count=-1)`; log1p hedef; `eval_set` = aynı doğrulama.
İki varyant: (a) sayısal 8 girdi; (b) **kategorik**: `hour, day_of_week, is_holiday, is_school_open` string'e çevrilip `cat_features` ile (NaN → "-1"). Kod: `src/04_modeling/deney_catboost.py` → `report/04_deney_catboost.json`.
Ağaç sayıları: sayısal Tem 366, Ağu 793, Eyl 125, Eki 467, Kas 330; kategorik 451, 800 (üst sınıra dayandı), 123, 509, 421.
Süre (sn): sayısal 14,5/78,1/33,6/132,7/132,2 (toplam 391); kategorik 111,6/402,2/158,1/462,9/616,0 (toplam 1.751); LightGBM aynı koşuda 2,4/10,0/12,9/28,8/31,7 (toplam 86). CPU, 20 çekirdek.
Sonuç: LightGBM'i geçmedi (yalnız Temmuz'da, 1 aylık eğitimle, 13,65/13,50 vs 14,29).

### 3.4 LightGBM + şehir sapması (9. girdi, kontrol deneyi)
`sehir_sapma(t) = Σ_hücre yf(t−1) / Σ_hücre profile_veh(t−1)` (bir önceki saatin şehir geneli gerçek/olağan oranı; `yf` eksikleri profille doldurulmuş hali; `shift(1)` zaman ekseninde pozisyonel).
Kod: `src/04_modeling/deney_sehir_sapma.py` (`sehir_ekle`) → `report/04_deney_sehir_sapma.json`. Diğer her şey 3.2 ile aynı.
**Bu deney Graph WaveNet'in kazancının ne kadarının şehir geneli bilgiden geldiğini ayırmak için yapıldı.** Modele EKLENMEDİ (slayt/site hâlâ 8 girdi).

### 3.5 Graph WaveNet (hocanın seçtiği; sadeleştirilmiş)
Kod: `src/04_modeling/graph_wavenet.py` (PyTorch). Komut (repo kökünden, .venv): `.venv/Scripts/python.exe -X utf8 src/04_modeling/graph_wavenet.py 2024-11 cikti.json`.
- **Girdi:** son **L=24 saat** × 2.359 hücre × 7 kanal: `log1p(yf)`, `log1p(profil)`, `sin/cos(saat)`, `day_of_week/7`, `is_holiday`, `is_school_open`. Eksik saat `yf` ile profile doldurulur (LightGBM ile aynı).
- **Okuma katmanına eklenen** hedef saat bilgisi (7 kanal): `log1p(profil(t))`, `log1p(y(t−168))` (geçen hafta aynı saat), saat sin/cos, gün, tatil, okul açık.
- **Çıktı:** tüm hücreler için bir sonraki saat; ağ `log1p(profil(t))`'ye eklenen sapmayı öğrenir (`pred_log = plog + net`), `expm1` ile araç.
- **Graf:** (1) sabit komşuluk = geohash 8 komşu + kendisi, satır normalize, **hücre başına 5,58 komşu** (önceki komşu deneyimizle aynı sayı); (2) **öğrenilen komşuluk** `softmax(relu(E1 @ E2))`, E1: N×10, E2: 10×N.
  Graf evrişimi: her blokta her destek için 2 adım (x, A·x, A²·x) birleştirilip 1×1 evrişim (`A[m,n]` satır-normalize, einsum `'bcnl,mn->bcml'`).
- **Zaman:** 4 blok, genişletilmiş nedensel evrişim, çekirdek 2, dilation (1,2,4,8), geçitli (tanh × sigmoid), kanal C=32, artık bağlantı, atlama bağlantısı (her blokun son zaman adımı, 64 kanal), dropout 0,2, okuma: 1×1 Conv(64+7→64)–ReLU–Conv(64→1).
- **Parametre:** 97.805.
- **Eğitim:** AdamW lr 2e-3, weight decay 1e-4, ReduceLROnPlateau (factor 0,5, patience 1), gradyan kırpma 5, batch 16 saat (her örnek bütün şehrin bir anı), en çok 30 epoch, erken durdurma sabrı 4 (iyileşme eşiği 1e-3, doğrulama MAE araç), kayıp **L1 (log ölçeği), yalnız gözlenmiş hedef saatlerde**, tohum 42 (torch+numpy), TF32 açık.
  Eğitim indeksleri: eğitim ayları ∩ saat≥168; son 168 saat doğrulama.
- **Donanım:** RTX 5060 Ti 16 GB, torch 2.11.0+cu128. Epoch süresi 9 sn (Temmuz) … 70 sn (Kasım).
- **Kıyas adaleti:** profil, doldurma, test satırları, doğrulama mantığı LightGBM ile aynı. Farklar: GWN **her saat bütün hücrelerin son 24 saatini görür** (LightGBM yalnız kendi hücresinin 1/24/168 saatini); GWN hiperparametreleri AYARLANMADI; tek koşu.

Fold bazında eğitim kaydı:

| Test ayı | Eğitim saati | Doğrulama | Test saati | Epoch (en iyi) | En iyi doğrulama MAE | Toplam süre | **Test MAE** | **WAPE** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Temmuz | 387 | 168 | 744 | 15 (11) | 10,843 | 175 sn | 11,311 | %10,27 |
| Ağustos | 1.131 | 168 | 744 | 13 (9) | 8,834 | 360 sn | 9,746 | %9,29 |
| Eylül | 1.875 | 168 | 720 | 19 (15) | 8,990 | 763 sn | 10,719 | %9,69 |
| Ekim | 2.595 | 168 | 744 | 20 (16) | 10,409 | 1.069 sn | 11,180 | %9,73 |
| Kasım | 3.339 | 168 | 717 | 11 (7) | 12,189 | 832 sn | 11,595 | %11,25 |

(Kasım ilk koşuldu, yanlış graflı bir koşu iptal edildi, sonra yeniden koşuldu. Süreler CPU/GPU başka işle paylaşıldığında oynar.)

### 3.6 Poisson tabanı (kaçınılmaz hata tahmini)
Fikir: hücrenin gerçek ortalaması λ bilinse bile saatlik sayım şansa göre oynar; Poisson'da std = √λ. Mükemmel modelin ortalama mutlak hatası `E|X−λ| = 2·e^(−λ)·λ^(k+1)/k!`, k = floor(λ) (≈0,8·√λ).
**λ yerine modelin (LightGBM) tahmini kullanıldı** (gerçek λ bilinmiyor). Kod: `src/04_modeling/poisson_taban.py` (log-gamma ile). Girdi: `ik_tahmin_ileriye_kayan.parquet`.
- Genel: taban MAE **7,08**, WAPE **%6,51**, doğruluk ≈%93,5; model MAE 12,08 → hatanın **%58,6'sı** "kaçınılmaz olabilir"; iyileştirilebilir pay ≈5,0 araç ≈4,6 WAPE puanı.
- Aylık taban MAE: Tem 6,92, Ağu 7,06, Eyl 7,16, Eki 7,22, Kas 7,04 (kaçınılmaz pay %48, %67, %65, %62, %55).
- Hücre büyüklüğüne (modelin tahminine) göre:

| Bant (araç/saat) | Satır | Model MAE | Taban MAE | Kaçınılmaz pay | Model WAPE | Taban WAPE |
| --- | --- | --- | --- | --- | --- | --- |
| 0–10 | 1.093.088 | 1,95 | 1,75 | %90 | %35,1 | %31,6 |
| 10–50 | 2.672.256 | 5,09 | 4,07 | %80 | %18,5 | %14,8 |
| 50–200 | 3.295.016 | 12,25 | 8,05 | %66 | %11,7 | %7,7 |
| 200–400 | 1.019.661 | 26,08 | 13,17 | %51 | %9,5 | %4,8 |
| 400+ | 387.569 | 50,67 | 18,62 | %37 | %9,1 | %3,3 |

- **VARSAYIM VE UYARI:** sayımlar Poisson değilse taban yanlış. Aşırı yayılım (varyans/ortalama; Poisson'da 1) aynı hücre × ay × gün tipi (hafta içi/sonu) × saat grubunda (≥8 gözlem) ölçüldü:
  **medyan 1,46** (ilk hesap, 1–21/22+ test dosyasının ~9 test günü, `model_test_predictions.parquet`) ve **medyan 2,00** (ileriye kayan tahmin dosyası, tüm ay, ~22–30 gün; `poisson_taban.py` sonu).
  İkisi de 1'in üstünde; değer grup penceresine göre değişiyor çünkü oran **gerçek (öngörülebilir) günler arası farkı da içeriyor** (tatiller, trend, gün tipi). Yani bu ölçü gürültüyü tek başına ayırmıyor.
  Gerçek gürültü büyük olasılıkla Poisson'dan fazla → gerçek taban 7,08'in ÜSTÜNDE olabilir, "hatanın %59'u kaçınılmaz" ifadesi iyimser. Hocaya "yaklaşık, varsayımlı alt sınır" diye söyle.
  Taban GWN ve CatBoost tahminleri için hesaplanmadı (tahminleri saklanmadı); LightGBM tahmini kullanıldığı için tüm modellere genel bir referans.

## 4. Sonuçlar (hepsi ileriye kayan, 8.467.590 test satırı)

**MAE (araç):**

| Model | Tem | Ağu | Eyl | Eki | Kas | 5 ay |
| --- | --- | --- | --- | --- | --- | --- |
| Olağan ortalama | 17,54 | 15,61 | 15,32 | 17,86 | 19,93 | 17,25 |
| LightGBM 8 girdi | 14,29 | 10,59 | 11,05 | 11,59 | 12,85 | 12,08 |
| CatBoost | 13,65 | 10,93 | 11,83 | 11,79 | 13,30 | 12,30 |
| CatBoost kategorik | 13,50 | 11,08 | 11,82 | 11,80 | 13,43 | 12,33 |
| LightGBM + şehir sapması | 11,71 | 10,26 | 11,22 | 11,70 | 11,56 | 11,29 |
| **Graph WaveNet** | **11,31** | **9,75** | **10,72** | **11,18** | 11,60 | **10,91** |
| Poisson tabanı (tahmin) | 6,92 | 7,06 | 7,16 | 7,22 | 7,04 | 7,08 |

**WAPE (%):**

| Model | Tem | Ağu | Eyl | Eki | Kas | 5 ay |
| --- | --- | --- | --- | --- | --- | --- |
| Olağan ortalama | 15,93 | 14,88 | 13,85 | 15,54 | 19,34 | 15,90 |
| LightGBM 8 girdi | 12,97 | 10,09 | 9,99 | 10,09 | 12,47 | 11,12 |
| CatBoost | 12,39 | 10,42 | 10,70 | 10,26 | 12,90 | 11,33 |
| CatBoost kategorik | 12,26 | 10,56 | 10,69 | 10,27 | 13,03 | 11,36 |
| LightGBM + şehir sapması | 10,63 | 9,78 | 10,15 | 10,19 | 11,22 | 10,39 |
| Graph WaveNet | 10,27 | 9,29 | 9,69 | 9,73 | 11,25 | 10,04 |
| Poisson tabanı | 6,28 | 6,73 | 6,48 | 6,28 | 6,83 | 6,51 |

**Doğruluk = 100 − WAPE (5 ay):** olağan 84,1 · LightGBM 88,9 · CatBoost 88,7 · CatBoost kat. 88,6 · +şehir 89,6 · Graph WaveNet 90,0 · Poisson tavanı 93,5.

**Yorum (ölçülenlere bağlı, genelleme yapma):**
1. Graph WaveNet 5 ayın 4'ünde en iyi; Kasım'da şehir sapmalı LightGBM ile eşit (11,60 vs 11,56). LightGBM'e göre −1,17 araç (%9,7).
2. LightGBM'e tek bir şehir sapması girdisi: −0,79 araç. Graf bunun üzerine −0,38. Kazancın ≈2/3'ü şehir geneli bilgiden, ≈1/3 hücreler arası öğrenmeden (tek koşu, belirsiz).
3. Şehir sapması Eylül/Ekim'de LightGBM'i +0,17/+0,11 kötüleştirdi (gürültü sınırı); kazanç şehir geneli değişimin olduğu aylarda (Temmuz bayram, Kasım 18'inden sonra ≈%20 düşüş).
4. CatBoost LightGBM'i geçmedi; kategorik işleme fayda sağlamadı, 4,5 kat yavaş.
5. Tavana göre: olağan ortalamadan Poisson tavanına 9,4 doğruluk puanı; LightGBM %51'ini, +şehir %59'unu, Graph WaveNet %63'ünü kapattı.
6. Temmuz'un zayıflığı: yalnız 1 ay (Haziran) eğitim; Graph WaveNet ve CatBoost'un Temmuz'daki üstünlüğü LightGBM'in az veriyle zorlanmasından da gelebilir.

## 5. Dikkat edilecek yerler (sınırlamalar)

1. **Tek koşu, tohum tekrarı yok.** Gürültü ±0,2–0,3 araç. Graf kazancı (0,38 araç) bunun ~1,5–2 katı; doğrulanmadı.
2. **Graph WaveNet'in hiperparametreleri ayarlanmadı** (L, C, dilation, lr, epoch). LightGBM'e de ayar yapılmadı → kıyas "varsayılan çabayla", en iyi hâlleri değil.
3. **Doğrulama penceresi küçük farkla** farklı (LightGBM ≈7 takvim günü, GWN 168 saat).
4. **GWN her saat bütün hücreleri görür** (eğitim ve kullanımda tüm şehir verisi gerekir); LightGBM yalnız kendi hücresini. Bu bir model özelliği, hata değil, ama kıyas ederken söyle.
5. **Tahmin ufku 1 saat.** Komşu/graf kazancı uzun ufukta farklı olabilir (denenmedi). Saatlik çözünürlükte komşu hücre bilgisi yayılmıyor: hücre ≈0,6×0,9 km, araç ≈1 dk'da geçer (önceki komşu deneyi: kazanç ≈0).
6. **Poisson tabanı varsayımlı.** Aşırı yayılım 1,46–2,00; taban 7,08'in üstünde olabilir. λ yerine model tahmini kullanıldı. GWN/CatBoost tahminleri saklanmadığı için onlar için ayrıca hesaplanmadı.
7. **"Doğruluk" = 100 − WAPE** gayriresmi; WAPE hacim ağırlıklı, büyük hücreleri öne çıkarır. Küçük hücrelerde (0–10 araç) WAPE %35.
8. **UTC kayması:** ay sınırı ilk 3 yerel saat kayık; saat/gün grafiği için +3 şart.
9. **Eski bölme dosyaları KULLANILMAZ:** `model_test_predictions.parquet` (1–21/22+) 13 girdili eski modelden, MAE 10,68; sunum yöntemi ileriye kayan.
10. **Şehir sapması modele eklenmedi;** site/slayt/`site_modeli.py` hâlâ 8 girdi. Eklenirse tüm betikler + site_modeli + Ogrenci4.jsx sayıları değişir (Kurallar.md: karar tüm betiklere işlenmeli).
11. **CatBoost ve torch `.venv`'e kuruldu, `requirements.txt`'e eklenmedi.** Ekip aynı ortamı kurarsa eksik kalır.
12. **Geohash komşuluğu:** merkezi ızgara indeksine çevirirken `floor` kullan (`round` kullanılınca 0 komşu çıktı; bu oturumda hata yaptım, düzelttim).
13. Graph WaveNet makaledeki orijinalin **sadeleştirilmiş** hâli (tek ufuk, küçük C, olağan ortalama ve takvim girdili).

## 6. Bu oturumda YANLIŞ çıkan / KULLANILMAYACAK sayılar

- **MAE 10,7 / taban 7,0 / "%65 kaçınılmaz"**: yanlış dosyadan (1–21/22+ bölmesi, eski model). Doğrusu: MAE 12,08, taban 7,08, %59.
- **Aşırı yayılım 1,46:** "Hocaya Sorular" PDF'indeki bu sayı eski dosyadan; ileriye kayan tahminde 2,00. PDF'te 1,46 yazıyor (güncellenmedi).
- **Eski harita (`06_eda_istanbul_spatial_map.png`):** hız gösteriyor ve "km/s" yazıyor (km/sa olmalı); araç sayısı için yeni harita çizildi.
- **İlk GWN koşusu** (0 komşulu, yanlış graf) iptal edildi, sonuçları kayda girmedi.
- **İlk günlük ritim grafiği** UTC saatlerle çizilmişti (zirve 04'te görünüyordu); yerel saatle düzeltildi (zirve 07 ve 17–18).
- **Tahmin "Kasım'ı önce koştum":** yöntem değişmedi, yalnız GWN çalıştırma sırası (Kasım ilk) hataydı; fold'lar aynı protokol.

## 7. Dosya ve komut haritası (repo kökü `C:\dev\trafikveri`, hepsi `.venv/Scripts/python.exe -X utf8` ile)

| Ne | Dosya | Çıktı |
| --- | --- | --- |
| LightGBM ileriye kayan (rapor) | `src/04_modeling/deney_ileriye_kayan.py` | `report/04_deney_ileriye_kayan.json` |
| Aynısı, tahminleri kaydeden | `src/04_modeling/deney_ileriye_kayan_tahmin.py` | `data/processed/ik_tahmin_ileriye_kayan.parquet` (125 MB, gitignore) |
| CatBoost (2 varyant) + LightGBM referansı | `src/04_modeling/deney_catboost.py` | `report/04_deney_catboost.json` |
| LightGBM + şehir sapması | `src/04_modeling/deney_sehir_sapma.py` | `report/04_deney_sehir_sapma.json` |
| Graph WaveNet | `src/04_modeling/graph_wavenet.py <test_ay> <cikti.json>` | `report/04_deney_graph_wavenet.json` (5 ay birleşik) |
| Poisson tabanı + aşırı yayılım | `src/04_modeling/poisson_taban.py` | ekrana |
| Ağaç görseli verisi | `src/04_modeling/agac_ornek.py` | `web/src/content/agac_ornek.json` |
| Hocaya grafikler | `src/05_performance/hoca_pdf/grafikler.py <klasör>` | fig1/fig2/g_*.png |
| PDF üretimi | `hoca_pdf/rapor_pdf.py`, `gorsel_pdf.py` (reportlab, sistem python'u) | masaüstü PDF'ler |

Süreler: LightGBM 5 ay ≈86 sn; CatBoost sayısal ≈6,5 dk, kategorik ≈29 dk (CPU); Graph WaveNet 5 ay ≈53 dk (GPU); Poisson tabanı ≈1 dk.
Not: `deney_catboost.py`, `deney_sehir_sapma.py`, `deney_ileriye_kayan_tahmin.py`, `graph_wavenet.py` oturum sırasında oluşturuldu; ilk üçü `deney_ileriye_kayan.py`'nin başını (özellik üretimi) birebir içerir. `poisson_taban.py` ve `grafikler.py` kaydedildikten sonra bir kez çalıştırıldı (doğrulandı).
Ortam: Python 3.13 `.venv`, lightgbm 4.7.0, **catboost 1.2.10**, **torch 2.11.0+cu128**, scipy; PDF için sistem python'unda reportlab 4.5.1, Arial TTF (Windows). Dev sunucusu: `cd web; npx vite --port 5173`.

## 8. Web değişiklikleri (commit EDİLMEDİ, dal `ogrenci4/son-duzeltmeler`)

- `web/src/components/KodVeAgac.jsx` (yeni): `KODLAR` (7 model için `deney_model_kiyasi.py`'den sadeleştirilmiş kod + 1 cümle açıklama), `KodKarti`, `AgacKarti` (SVG ağaç çizimi: sitedeki LightGBM'in 1. ağacı = ilk tahmin (araç) ve 4. ağacı = düzeltme (%); ilk 3 kat; kesik çizgili kutu = kesilen alt dallar; yaprak değerleri 1. ağaç için `expm1(v)`, düzeltme ağaçları için `(exp(v)−1)·100 %`).
- `Ogrenci4.jsx`: `ModelAdi` bileşeni (varsa `Atif` hover kartı), `MaeCubuk` (slayt 9) ve `Soru2` satırları (slayt 10) bu bileşeni kullanır; slayt 10'a "Ağaçların içi: gerçek iki ağaç" bağlantısı.
- Mevcut `Atif` (`GeohashGorsel.jsx`) hover kartı sistemi yeniden kullanıldı.
- **Doğrulanan:** vite build geçti; slayt 9 hover kartı (XGBoost) Playwright ile ekranda göründü. **Doğrulanmayan:** slayt 10'daki kartlar (otomatik test zaman aşımı), Chrome'da elle bakılacak. Bilinen sorun: XGBoost kodunda `tree_method="hist"` satırı sağdan kesiliyor (satırı bölmek gerek).
- origin/main'de ekipten 2 commit (Öğrenci 5 ısı haritası `1a7d043`, Öğrenci 3 CLI kartı `384defd`) var; Öğrenci 4 dosyalarıyla çakışma yok (temiz main kopyasına bizim dosyalar eklenip derlendi, geçti). `Panels.jsx` değişikliği yalnız Öğrenci 5 etiketi.

## 9. Masaüstü PDF'ler ve içerikleri

- `Trafik Modeli - Hocaya Sorular.pdf` (2 s): proje/veri özeti, model/doğrulama, sonuç tablosu (LightGBM vs diğerleri, **Graph WaveNet/CatBoost/şehir sapması YOK**), Poisson tabanı (aşırı yayılım **1,46** yazıyor), denenenler, 7 soru.
- `Trafik Modeli - Gorseller.pdf` (2 s): harita, günün ritmi (yerel saat), tahmin-gerçek hexbin, sxkbg8 haftası, doğruluk merdiveni (84,1 / 88,9 / 93,5).
- `BVA Proje Sunumu (Trafik).pdf` (43 s): sitenin ekran görüntüleri (sürüm: ogrenci4/son-duzeltmeler çalışma kopyası, hover'sız).
- `BVA-9 Hamza Başkan kısmı.pdf` (22 s): grup sunumunun (BVA-9.GRUpyeni.pptx) 1–22 slaytı.
Yeni sonuçlar (CatBoost, Graph WaveNet, şehir sapması) bu PDF'lerin HİÇBİRİNDE yok.

## 10. Açık işler

1. Hamza slaytta bu sonuçların yerini yeni oturumda anlatacak.
2. Karar: şehir sapması 9. girdi olsun mu.
3. Hocaya gidecek belgeyi yeni sonuçlarla ve aşırı yayılım 2,00 düzeltmesiyle güncelle.
4. Graph WaveNet için tohum tekrarı/ayar yapılırsa tek koşu uyarısı kalkar; Poisson tabanını GWN tahminiyle de hesaplamak için tahminleri kaydetmek gerekir.
5. Slayt 10 hover kartlarına Chrome'da bak, XGBoost kod satırı kesilmesini düzelt.
6. Teslim: 11 Aralık.
