# Proje 9: Şehir Trafik ve GPS Büyük Veri Analizi (İstanbul İBB)

İstanbul Büyükşehir Belediyesi (İBB) Açık Veri Portalı'ndan alınan 6 aylık saatlik trafik yoğunluk verisi (**10,24 milyon kayıt**) üzerinde uçtan uca Büyük Veri Analitiği hattı: **veri hazırlama, kalite denetimi, dağıtık PySpark yoğunluk/darboğaz analizi, makine öğrenmesi ile 1 saat sonrası trafik tahmini, hacim bazlı performans benchmark'ı ve çevrimdışı etkileşimli web sunum uygulaması**.

---

## 1. Proje Amacı ve Araştırma Sorusu

* **Problem Tanımı:** İstanbul geneline yayılmış saatlik GPS ve trafik kayıtlarından yoğunluk, hız ve uzamsal-zamansal hareket örüntülerinin büyük veri araçlarıyla çıkarılması.
* **Araştırma Sorusu:** *Büyük GPS verisinden hangi yolların ve bölgelerin ne zaman yoğunlaşacağı öngörülebilir mi?*

---

## 2. Veri Kaynağı, Kapsam ve Kısıtlar

* **Kaynak:** İBB Açık Veri Portalı — [Hourly Traffic Density Data Set](https://data.ibb.gov.tr/dataset/hourly-traffic-density-data-set) (CKAN API üzerinden `scripts/download_ibb_traffic.ps1` ile indirilir).
* **Tarih Aralığı:** **Haziran – Kasım 2024** (6 ardışık ay; Yaz ve Sonbahar olmak üzere 2 tam mevsim, `4.392` beklenen saat, `4.297` aktif saat, `95` sistemik kesinti saati / `%2,16`).
* **Veri Hacmi ve Aşamalar:**
  * **Ham CSV (`data/raw/YYYY-MM_ibb_trafik.csv`):** `10.240.540` satır · 6 aylık dosya · `775,10 MB` (MiB) · **8 sütun**
  * **Temel Parquet (`data/processed/base_traffic.parquet`):** `10.240.540` satır · Snappy sıkıştırmalı, `year_month` bölümlü · `67,87 MB` · **9 sütun**
  * **Zenginleştirilmiş Parquet (`data/processed/enriched_temporal.parquet`):** `10.240.540` satır · `72,17 MB` · **21 sütun**
  * **Temizlenmiş Parquet (`data/processed/cleaned_traffic.parquet`):** `10.048.041` satır (`192.499` il dışı satır hariç, `0` sentetik satır) · `122,26 MB` · **32 sütun**
  * **Kısmi Kesinti Hariç Güvenilir Analiz Kümesi:** `10.031.881` satır (`is_partial_hour == True` olan 9 gizli kısmi kesinti saati / `16.160` satır hariç)
  * **Modelleme Paneli (`data/processed/model_panel.parquet`):** Tam saat ızgarası (`GEOHASH × 4.392 saat`) + zaman-doğru lag/rolling özellikleri · **33 sütun**
* **Sütun Yapısı:**
  * *Ham 8 sütun:* `DATE_TIME`, `LATITUDE`, `LONGITUDE`, `GEOHASH`, `MINIMUM_SPEED`, `MAXIMUM_SPEED`, `AVERAGE_SPEED`, `NUMBER_OF_VEHICLES`
  * *Türetilen 12 zamansal sütun:* `year`, `month`, `day`, `hour`, `day_of_week`, `day_name`, `is_weekend`, `season`, `time_slot`, `is_holiday`, `holiday_name`, `is_school_open` (+ partition sütunu `year_month`)
  * *Uzamsal 4 sütun (`data/reference/geohash_lookup.parquet`):* `GEOHASH_5`, `DISTRICT`, `SIDE`, `MATCH_TYPE`
  * *Kalite ve temizlik 7 sütunu:* `CLEAN_MIN_SPEED`, `CLEAN_MAX_SPEED`, `CLEAN_AVG_SPEED`, `is_speed_clipped`, `is_low_sample`, `is_partial_hour`, `quality_tier`
* **Veri Kısıtları (KVKK & Toplulaştırma):**
  * Veri seti gizlilik/KVKK gereği tekil araç veya plaka bazlı ham GPS yörüngesi (trajectory) değildir; GPS/sensör verilerinden üretilmiş **6-karakterli Geohash** (İstanbul enleminde `~0,92 km doğu–batı × 0,61 km kuzey–güney`) bazlı saatlik toplulaştırılmış özet veridir.
  * **38 / 39 ilçe** kapsanır; Adalar ilçesinde motorlu araç trafiği kapalı olduğundan ölçüm noktası bulunmaz.
  * Büyük ham ve işlenmiş veri dosyaları (`data/raw/`, `data/processed/`), sanal ortam (`.venv/`) ve yerel Windows Hadoop ikilileri (`tools/hadoop/`) GitHub boyut sınırı nedeniyle `.gitignore` ile hariç tutulmuştur.

---

## 3. Sistem Mimarisi

```mermaid
flowchart LR
    A["İBB Açık Veri Portalı<br/>(CKAN API)"] -->|scripts/download_ibb_traffic.ps1| B["Ham CSV<br/>data/raw/ (6 ay, 775 MB)"]
    B -->|Öğrenci 1: src/01_prep_eda/| C["Partitioned Parquet + Zaman + İlçe<br/>base_traffic & enriched_temporal<br/>data/reference/geohash_lookup.*"]
    C -->|Öğrenci 2: src/02_data_quality/| D["Kalite Denetimi & Temizleme<br/>cleaned_traffic.parquet<br/>(10,05M satır, 32 sütun)"]
    D -->|Öğrenci 3: src/03_spark_analysis/| E["PySpark GroupBy & Window<br/>Yoğunluk, Darboğaz & 7g Trend<br/>report/03_*.json"]
    D -->|Öğrenci 4: src/04_modeling/| F["Tam Izgara Panel & ML<br/>LightGBM, XGBoost, Spark GBT<br/>report/04_*.json & web/public/data/model/"]
    D -->|Öğrenci 5: src/05_performance/| G["Hacim Benchmark & Isı Haritası<br/>pandas vs PySpark × CSV vs Parquet<br/>report/05_*.json"]
    E --> H["Offline Web Sunum Sitesi<br/>web/ (React 19 + Vite 8 + Tailwind v4)<br/>44 Etkileşimli Slayt"]
    F --> H
    G --> H
    C --> H
    D --> H
```

---

## 4. Klasör Yapısı ve Ekip Katkıları

### Klasör Ağacı

```text
trafikveri/
├── README.md                          # Proje ana dokümantasyonu
├── VERI_GUNLUGU.md                    # Ayrıntılı teknik karar ve işlem günlüğü (Adım 1–21)
├── requirements.txt                   # Sabitlenmiş Python paket sürümleri (Python 3.12)
├── scripts/
│   └── download_ibb_traffic.ps1       # İBB CKAN API'den 6 aylık ham CSV indirme otomasyonu
├── data/
│   ├── reference/                     # Repoda takip edilen referans dosyaları
│   │   ├── geohash_lookup.csv
│   │   ├── geohash_lookup.parquet
│   │   └── istanbul_districts.geojson # İstanbul 39 ilçe sınır poligonları
│   ├── raw/                           # (.gitignore) 6 aylık ham CSV'ler (yerelde indirilir)
│   └── processed/                     # (.gitignore) Parquet çıktıları & benchmark dosyaları
├── src/
│   ├── spark_session.py               # Ortak Windows-uyumlu PySpark oturum fabrikası
│   ├── partial_hours.py               # Gizli kısmi kesinti saatlerini tespit modülü
│   ├── 01_prep_eda/                   # Öğrenci 1: CSV→Parquet, zamansal/uzamsal zenginleştirme, EDA
│   ├── 02_data_quality/               # Öğrenci 2: Denetim, MNAR/kesinti, GPS anomali, temizleme
│   ├── 03_spark_analysis/             # Öğrenci 3: PySpark GroupBy, Window darboğaz & trend analizi
│   ├── 04_modeling/                   # Öğrenci 4: Panel, yürüyen doğrulama ML modelleri & canlı ağaç dışa aktarımı
│   └── 05_performance/                # Öğrenci 5: pandas vs PySpark benchmark & 7×24 ısı haritası
├── report/
│   ├── 01_*.json, 02_*.json, 03_*.json, 04_*.*, 05_*.json  # Tüm modüllerin metrik çıktıları
│   └── figures/                       # 19 adet 300 DPI statik PNG grafik
└── web/                               # Çevrimdışı etkileşimli sunum uygulaması (React + Vite)
    ├── README.md, package.json, vite.config.js
    ├── scripts/build_map_data.py      # Giriş trafik haritası ikili verisini üreten betik
    ├── public/data/                   # Harita ikili verisi, yollar ve tarayıcı içi ağaç modeli
    └── src/
        ├── App.jsx, index.css, lib/ (agacModel.js, theme.js)
        ├── components/                # Panels.jsx, TrafficMap.jsx, Ogrenci1..5.jsx, ModeliCalistir.jsx, GeohashGorsel.jsx
        └── content/                   # team.js, panels.js, ogrenci1..5 JSON veri dosyaları
```

### Ekip ve Modül Eşleştirmesi (`web/src/content/team.js`)

| Rol | Ad Soyad | Öğrenci No | Sorumlu Klasör & Başlıca Dosyalar | Rapor & Web Çıktıları |
| :--- | :--- | :---: | :--- | :--- |
| **Öğrenci 1** | Sertaç Kahraman | `233311083` | `src/01_prep_eda/` (`01_csv_to_parquet.py`, `02_temporal_features.py`, `03_spatial_enrichment.py`, `04_eda_plots.py`), `scripts/download_ibb_traffic.ps1`, `src/spark_session.py`, `data/reference/` | `report/01_*.json`, 8 adet `*_eda_*.png`, `web/src/components/Ogrenci1.jsx` (**6 slayt**), `ogrenci1.json` |
| **Öğrenci 2** | Sertaç Kahraman | `233311083` | `src/02_data_quality/` (`01_structural_spatial_audit.py`, `02_missing_panel_analysis.py`, `03_gps_anomaly_noise.py`, `04_clean_and_impute.py`, `05_dq_plots.py`), `src/partial_hours.py` | `report/02_*.json`, 6 adet `02_dq_*.png`, `web/src/components/Ogrenci2.jsx` (**5 slayt**), `ogrenci2.json` |
| **Öğrenci 3** | Ahmet Çalışıcı | `233311042` | `src/03_spark_analysis/` (`01_temporal_spatial_agg.py`, `02_window_bottleneck_corridor.py`, `03_spark_plots.py`, `04_live_query_demo.py`) | `report/03_*.json`, 4 adet `03_*.png` (`03_hourly_daily_profile.png` vb.), `web/src/components/Ogrenci3.jsx` (**8 slayt**), `ogrenci3.json` |
| **Öğrenci 4** | Hamza Başkan | `233311134` | `src/04_modeling/` (`01_build_panel.py`, `02_train_models.py`, `03_spark_gbt.py`, `model.py`, `deney_*.py` [7 deney], `site_modeli.py`, `site_icerik.py`, `site_yollar.py`, `kasim_*.py/.mjs`) | `report/04_*`, `web/public/data/model/`, `web/public/data/yollar.json`, `web/src/components/Ogrenci4.jsx` (**11 slayt**), `ModeliCalistir.jsx`, `GeohashGorsel.jsx`, `web/src/lib/agacModel.js` |
| **Öğrenci 5** | Buğra Can Salar | `223311146` | `src/05_performance/` (`01_benchmark.py`, `02_sunum_verisi.py`, `03_isi_haritasi.py`) + Öğrenci 1–2 veri doğrulama ve düzeltmeleri (`VERI_GUNLUGU.md` Adım 13–21) | `report/05_benchmark.json`, `report/05_isi_haritasi.json`, `web/src/components/Ogrenci5.jsx` (**9 slayt**), `ogrenci5.json`, `ogrenci5_isi.json` |

*(Web sunumunda ayrıca **4 slaytlık Giriş** — etkileşimli `TrafficMap.jsx` dahil — ve **1 Teşekkürler** slaydıyla birlikte toplam **44 slayt** bulunur.)*

---

## 5. Kurulum ve Çalıştırma

### Gereksinimler

* **Python 3.12** ve **Java 17 LTS** (`pyspark==4.3.0` için zorunludur; Java 8 ile çalışmaz)
* **Node.js `20.19+` veya `22.12+`** ve **npm** (`web/` arayüzü için; bkz. `web/README.md`)
* Başlıca Python kütüphaneleri (`requirements.txt`): `pyspark==4.3.0`, `pyarrow==26.0.1`, `pandas==2.3.3`, `numpy==2.5.5`, `matplotlib==3.11.2`, `seaborn==0.13.2`, `shapely==2.2.0`, `lightgbm==4.7.0`, `scikit-learn==1.9.1`, `xgboost==3.4.1`, `psutil==7.2.2`
* Başlıca Web paketleri (`web/package.json`): `react`, `react-dom`, `framer-motion`, `tailwindcss`, `@tailwindcss/vite`, `vite`, `@fontsource-variable/inter`, `@fontsource/jetbrains-mono`

### A. Python & PySpark Ortamı ve Temiz Verinin Üretilmesi (Windows PowerShell)

```powershell
# 1. Sanal ortam ve bağımlılıklar
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# 2. Java 17 ortam değişkeni (Windows'ta parantezli PATH sorununu önlemek için kısa PATH)
$env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-17.0.12.7-hotspot"
$env:PATH = "$env:JAVA_HOME\bin;C:\Windows\system32;C:\Windows;C:\Windows\System32\WindowsPowerShell\v1.0\"

# 3. Windows için Hadoop winutils.exe ve hadoop.dll (src/spark_session.py otomatik tanır)
New-Item -ItemType Directory -Force -Path "tools\hadoop\bin" | Out-Null
curl.exe -fL -sS -o "tools\hadoop\bin\winutils.exe" "https://raw.githubusercontent.com/cdarlint/winutils/master/hadoop-3.3.6/bin/winutils.exe"
curl.exe -fL -sS -o "tools\hadoop\bin\hadoop.dll" "https://raw.githubusercontent.com/cdarlint/winutils/master/hadoop-3.3.6/bin/hadoop.dll"

# 4. 6 aylık ham İBB CSV verisini (775 MB) indir ve temiz Parquet üret
powershell -ExecutionPolicy Bypass -File scripts\download_ibb_traffic.ps1
.\.venv\Scripts\python.exe src\01_prep_eda\01_csv_to_parquet.py
.\.venv\Scripts\python.exe src\01_prep_eda\02_temporal_features.py
.\.venv\Scripts\python.exe src\02_data_quality\04_clean_and_impute.py
```

### B. Analiz, Modelleme ve Benchmark Modüllerini Çalıştırma

```powershell
# Öğrenci 1 (Uzamsal eşleştirme & EDA grafikleri)
.\.venv\Scripts\python.exe src\01_prep_eda\03_spatial_enrichment.py
.\.venv\Scripts\python.exe src\01_prep_eda\04_eda_plots.py

# Öğrenci 2 (Denetim, kesinti/MNAR, anomali & kalite grafikleri)
.\.venv\Scripts\python.exe src\02_data_quality\01_structural_spatial_audit.py
.\.venv\Scripts\python.exe src\02_data_quality\02_missing_panel_analysis.py
.\.venv\Scripts\python.exe src\02_data_quality\03_gps_anomaly_noise.py
.\.venv\Scripts\python.exe src\02_data_quality\05_dq_plots.py

# Öğrenci 3 (PySpark GroupBy, Window darboğaz, grafikler & CLI sorgu)
.\.venv\Scripts\python.exe src\03_spark_analysis\01_temporal_spatial_agg.py
.\.venv\Scripts\python.exe src\03_spark_analysis\02_window_bottleneck_corridor.py
.\.venv\Scripts\python.exe src\03_spark_analysis\03_spark_plots.py
.\.venv\Scripts\python.exe src\03_spark_analysis\04_live_query_demo.py --months 2024-11 --hours 8 --top 10

# Öğrenci 4 (Model paneli, yürüyen deneyler, Spark GBT & site modeli)
.\.venv\Scripts\python.exe src\04_modeling\01_build_panel.py
.\.venv\Scripts\python.exe src\04_modeling\deney_ileriye_kayan.py
.\.venv\Scripts\python.exe src\04_modeling\deney_model_kiyasi.py
.\.venv\Scripts\python.exe src\04_modeling\03_spark_gbt.py
.\.venv\Scripts\python.exe src\04_modeling\site_modeli.py

# Öğrenci 5 (Hacim performans benchmark'ı, sunum verisi & 7×24 ısı haritası)
.\.venv\Scripts\python.exe src\05_performance\01_benchmark.py
.\.venv\Scripts\python.exe src\05_performance\02_sunum_verisi.py
.\.venv\Scripts\python.exe src\05_performance\03_isi_haritasi.py
```

### C. Çevrimdışı Web Sunum Uygulamasını Başlatma (`web/`)

Web sunum verileri (`web/src/content/*.json` ve `web/public/data/`) repoda hazır olduğu için Python hattını çalıştırmadan doğrudan başlatılabilir:

```bash
cd web
npm install
npm run dev       # Geliştirme sunucusu: http://localhost:5173
```

Üretim derlemesi ve önizleme için:

```bash
cd web
npm run build
npm run preview   # Önizleme sunucusu: http://localhost:4173
```

---

## 6. Öne Çıkan Bulgular ve Performans Özeti

### Depolama ve Format Kazanımı (Öğrenci 1 — `report/01_step2_metrics.json`)

| Metrik | Ham CSV (6 Dosya) | Partitioned Parquet (Snappy) | Kazanım |
| :--- | :---: | :---: | :---: |
| **Disk Boyutu (10,24M satır)** | `775,10 MB` | **`67,87 MB`** | **`-%91,24` (`11,42×` küçük)** |
| **Kolon Agregasyonu (`groupBy GEOHASH`)** | `3,15 sn` | **`1,21 sn`** | **`2,60×` hızlı** |
| **Tek Ay Filtresi (`2024-11`, 1,71M satır)** | `2,09 sn` | **`0,18 sn`** | **`11,61×` hızlı** *(partition pruning)* |

### Veri Kalitesi Bulguları (Öğrenci 2 — `report/02_step*.json`)

* Standart şema kontrolleri `NULL = 0`, tekrar `0`, mantık hatası `0` verse de derin denetim **4 kritik kalite sorunu** ortaya çıkardı:
  1. **Sistemik ve kısmi kesintiler:** `95 / 4.392` tam kesinti saati (`%2,16`: 14 Haz 24s, 25–26 Haz 48s, 7–10 Ağu akşamları 23s) + veri akışı yarım kalan **9 gizli kısmi kesinti saati** (`16.160` satır, `is_partial_hour`).
  2. **Örtük hücre boşlukları (MNAR):** Aktif saatlerde `338.674` boş hücre-saat (`%3,20`); gece `03:00`'te `%7,55` (gündüz `14:00`: `%2,11`) ve kırsal ilçelerde (Şile `%11,71` vs. Bahçelievler `%0,020`) yoğunlaştığı kanıtlandı.
  3. **GPS hız sıçramaları & düşük örneklem:** `MAXIMUM_SPEED` tavanı `255 km/s`, `AVERAGE_SPEED` tavanı `207 km/s`; `143.298` kayıt kırpıldı (`CLEAN_MAX <= 180`, `CLEAN_AVG <= 130`, `CLEAN_MIN >= 1`). `1 araç` ölçümlerinin hücre-saat sapması (`11,24 km/s`), `51–100 araç` grubunun (`3,03 km/s`) **3,7 katı**.
  4. **İl sınırı dışı taşma:** `47` Geohash (`192.499` satır, `%1,88`, Kocaeli/Tekirdağ otoyol uzantıları) ana analizden ayrıldı; temiz veride **`%90,59` `HIGH` kalite** elde edildi (`0` sentetik satır).
* 3 senaryolu imputation yöntem kıyaslamasında (MCAR %2 / 48s Blok / Gece–Kırsal MNAR) uzamsal-zamansal doldurma, basit hücre ortalamasına göre Hız MAE'sini **`-%29,2` ile `-%46,1`**, Araç MAE'sini **`-%65,0` ile `-%84,8`** düşürdü.

### PySpark Yoğunluk, Darboğaz ve Trend Bulguları (Öğrenci 3 — `report/03_step*.json`)

* **Ölçek ve Süre:** `10.031.881` satır üzerinde 12+ agregasyon **`16,07 sn`** (toplam `34,68 sn`), serbest akış/window/darboğaz hesabı **`29,53 sn`** (toplam `44,89 sn`).
* **Zaman Örüntüleri:** En yavaş zaman dilimi **Cuma 18:00 (`51,32 km/s`)**, en yüksek araç akışı **Perşembe 07:00 (`182,08` araç/hücre)**, en akıcı dilim **Pazar 04:00 (`62,08 km/s`)**.
* **Yaka ve İlçe Farkı:** Anadolu yakası Avrupa'ya göre hücre başına **`%22,4` daha yoğun** (`121,28` vs. `99,05` araç) ve **`2,21 km/s` daha yavaş** (`55,11` vs. `57,32 km/s`). En yavaş 3 ilçe: **Gaziosmanpaşa (`26,61 km/s`)**, **Güngören (`27,24`)**, **Şişli (`30,16`)**.
* **Takvim Etkisi:** Normal hafta içine (`119,67` araç) göre **Kurban Bayramı `-%38,97`** (`+4,16 km/s`), **29 Ekim `-%27,49`**, **15 Temmuz `-%25,34`**, **30 Ağustos `-%22,61`**. Tatilsiz iş günlerinde okul açıkken **`+%2,51` araç artışı** (`-0,52 km/s`).
* **Serbest Akış & Darboğazlar:** Şehir geneli ortalama gece serbest akış hızı (02–05 P85) **`66,34 km/s`**, ortalama yoğunluk indeksi **`%17,53`**. Hafta içi en kritik darboğaz ilçeler sabah pikte **Avcılar (`%35,65`)**, akşam pikte **Beşiktaş (`%48,76`, `53,0 → 25,5 km/s`)** ve **Şişli (`%44,70`)**; hücre düzeyinde akşam zirvesi **`sxk9u2` (Beşiktaş, `%73,00`)**.

### Makine Öğrenmesi: 1 Saat Sonrası Trafik Tahmini (Öğrenci 4 — `report/04_*.json`, `web/src/content/model_kiyasi.json`, `spark.json`)

5 aylık ileriye kayan (walk-forward: Temmuz–Kasım) değerlendirmede 8 girdi (`hour`, `day_of_week`, `is_holiday`, `is_school_open`, `lag_1h`, `lag_24h`, `lag_168h`, `profile_veh`) ile 1 saat sonrası araç yoğunluğu tahmini:

| Model | 5 Ay Ort. MAE (araç) | Ort. WAPE (%) | Ort. R² | Ort. Eğitim Süresi |
| :--- | :---: | :---: | :---: | :---: |
| Basit: 1 saat önceki değer | `22,33` | `%20,54` | `0,886` | `0,0 sn` |
| Basit: hücrenin olağan ortalaması | `17,25` | `%15,91` | `0,944` | `0,0 sn` |
| Doğrusal Regresyon | `15,42` | `%14,20` | `0,960` | `0,8 sn` |
| Tek Karar Ağacı | `12,46` | `%11,48` | `0,973` | `17,7 sn` |
| **LightGBM** *(web canlı demo modeli)* | **`12,07`** | **`%11,12`** | **`0,971`** | **`13,2 sn`** |
| **XGBoost** | **`12,01`** | **`%11,06`** | **`0,971`** | `17,8 sn` |
| **Rastgele Orman (%20 örnek)** | **`11,93`** | **`%10,99`** | **`0,975`** | `20,8 sn` |

* LightGBM, 5 test ayının tamamında olağan ortalama baseline'ını **`%18,6` – `%35,5`** (ortalama **`%29,9`**) daha az hatayla geçti.
* **Dağıtık Spark Ölçekleme (Kasım testi, 1,19M eğitim / 1,65M test):** `XGBoost (Spark)` `MAE 12,95` (`15,1 sn`), `Spark MLlib GBT` `MAE 13,82` (`88,9 sn`).
* Komşu hücre lag'ları modele anlamlı katkı sağlamadığı (`%0,01–%0,03` önem) için yalın 8-girdili model seçildi ve ağaçlar tarayıcıda canlı çalıştırılmak üzere `web/public/data/model/agaclar.json` olarak dışa aktarıldı.

### Hacim Bazlı Performans Benchmark'ı ve Isı Haritası (Öğrenci 5 — `report/05_benchmark.json`, `report/05_isi_haritasi.json`)

3 veri boyutunda (**1 ay:** `1,74M`, **3 ay:** `5,12M`, **tüm veri:** `10,05M` satır) ayrı süreçlerde, ısınma turu atılarak yapılan **60 ölçüm** (Intel Core i5-14600K, 31,7 GB RAM, PySpark 4.3.0 `shuffle.partitions=20`, pandas 2.3.3; tüm 45/45 kontrol değeri birebir eşleşti):

| Tüm Veri (`10,05M` satır) | Okuma Medyanı | Uçtan Uca Medyan | Tepe Bellek (Uçtan Uca) |
| :--- | :---: | :---: | :---: |
| **pandas + Parquet** | **`0,52 sn`** | **`4,50 sn`** | `1,89 GB` *(window tepe: `2,36 GB`)* |
| **PySpark + Parquet** | `0,64 sn` | `5,84 sn` | `5,22 GB` |
| **PySpark + CSV** | `1,36 sn` | `5,87 sn` | `5,89 GB` |
| **pandas + CSV** | `2,58 sn` | `6,63 sn` | `1,96 GB` |

* **Temel Performans Çıkarımları:**
  * Format etkisi motordan büyük: pandas'ta Parquet okuması CSV'den **`4,9×` hızlı** (`2,58 → 0,52 sn`).
  * CSV'de uçtan uca Spark, 1 ayda gerideyken (`1,70` vs `1,19 sn`), 3 ayda başa baş (`3,38` vs `3,42 sn`) ve tüm veride öne geçer (`5,87` vs `6,63 sn`); Spark oturum açılışı `6,08 sn`.
  * **Spark Shuffle A/B Testi (`200 → 20` bölüm):** Varsayılan `200` bölüm yerel makinede her işte yavaş; `20` bölüme çekmek CSV'de **`2,4×–5,8×`** (uçtan uca `26,55 → 5,87 sn`), Parquet'te **`1,3×–1,5×`** hızlanma sağladı.
  * `src/05_performance/03_isi_haritasi.py` ile 7×24 hız, araç ve trafik yoğunluğu (`araç/hız`) ısı haritası PySpark ile üretilip pandas ile çapraz doğrulandı (en büyük fark `1,24e-14`).

---

## İlgili Dokümanlar

* Ayrıntılı metodoloji, tüm düzeltme adımları ve `lag` sözleşmesi: [VERI_GUNLUGU.md](VERI_GUNLUGU.md)
* Web uygulaması geliştirme ve ekran görüntüleri rehberi: [web/README.md](web/README.md)
