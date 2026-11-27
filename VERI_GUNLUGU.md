# Veri Günlüğü ve Teknik Karar Notları

Bu dosya, **Proje 9: Şehir Trafik ve GPS Büyük Veri Analizi** kapsamında veri seti üzerinde yapılan tüm indirme, inceleme, temizleme ve dönüştürme işlemlerini, alınan mimari kararları ve slayt/raporda vurgulanacak bulguları kayıt altına almak için tutulmaktadır.

---

## 1. Proje Kapsamı ve Araştırma Sorusu

* **Problem:** GPS ve trafik kayıtlarından yoğunluk, hız ve hareket örüntülerinin çıkarılması.
* **Araştırma Sorusu:** *Büyük GPS verisinden hangi yolların ne zaman yoğunlaşacağı öngörülebilir mi?*
* **Veri Kaynağı:** İBB Açık Veri Portalı — [Hourly Traffic Density Data Set](https://data.ibb.gov.tr/dataset/hourly-traffic-density-data-set)
* **Veri Niteliği (Önemli Akademik Not):** Veri seti tekil araç bazlı ham GPS yörüngesi (trajectory) değil; GPS/sensör verilerinden üretilmiş **6-karakterli Geohash (~1,2 km × 0,6 km) bazlı saatlik özet trafik verisidir**. Bu nedenle "hareket örüntüsü", bireysel rota yerine **koridor ve saat dilimi bazlı yoğunluk yayılımı** olarak ele alınacaktır.

---

## 2. Veri Seçimi ve Depolama Kararları

### Neden Tüm Yıllar (2020–2025) Değil, Son 12 Ay?
* **2020–2021 COVID-19 sapması:** Pandemi ve sokağa çıkma yasakları nedeniyle trafik örüntüleri anormal düşük; tahmin modelinde dağılım kaymasına (distribution shift) yol açar.
* **Eski yıllardaki şema/format riskleri:** 2020–2022 dosyalarında sütun sırası/format değişiklikleri görülebiliyor.
* **Altın nokta (12 ardışık ay):** Şubat 2024 – Ocak 2025 aralığı (portalda yayınlanan en güncel 12 ay) hem **4 mevsimi tam kapsar**, hem **~1,44 GB (~20M+ satır)** ile Spark vs. Pandas farkını net gösterir, hem de 1 → 3 → 6 → 12 ay ölçekleme benchmark'ına uygundur.

### Neden Tek Dev CSV Değil, Ayrı Aylık CSV'ler?
* Ham veriler sıkıştırılmadan ve birleştirilmeden `data/raw/YYYY-MM_ibb_trafik.csv` şeklinde **12 ayrı dosya** olarak tutulmuştur.
* **Gerekçeler:**
  1. Spark klasördeki tüm dosyaları paralel okur (`spark.read.csv("data/raw/*.csv", header=True, quote='"')`).
  2. Öğrenci 5'in **1 / 3 / 6 / 12 ay** hacim benchmark'ı veriyi yeniden bölmeden doğrudan çalıştırılabilir.
  3. **CSV → Parquet** dönüşümü ve boyut/hız kazanımı sunumda ayrı bir mimari aşama olarak gösterilecektir.

---

## 3. Ham Veri Envanteri (`data/raw/`)

İndirme otomasyonu: `scripts/download_ibb_traffic.ps1` (İBB CKAN API üzerinden doğrudan çekildi ve `YYYY-MM_ibb_trafik.csv` formatında standartlaştırıldı).

| # | Dosya Adı | Dönem | Boyut (MB) | Format / Gözlem Notu |
| :-: | :--- | :--- | :-: | :--- |
| 1 | `2024-02_ibb_trafik.csv` | Şubat 2024 | 113,2 | Tırnaksız CSV |
| 2 | `2024-03_ibb_trafik.csv` | Mart 2024 | 123,6 | Tırnaksız CSV |
| 3 | `2024-04_ibb_trafik.csv` | Nisan 2024 | 114,3 | Tırnaksız CSV |
| 4 | `2024-05_ibb_trafik.csv` | Mayıs 2024 | 117,7 | Tırnaksız CSV |
| 5 | `2024-06_ibb_trafik.csv` | Haziran 2024 | 109,5 | Tırnaksız CSV |
| 6 | `2024-07_ibb_trafik.csv` | Temmuz 2024 | 136,1 | Çift tırnaklı (`DATE_TIME`, `LAT`, `LON`) |
| 7 | `2024-08_ibb_trafik.csv` | Ağustos 2024 | 131,7 | Çift tırnaklı |
| 8 | `2024-09_ibb_trafik.csv` | Eylül 2024 | 131,4 | Çift tırnaklı |
| 9 | `2024-10_ibb_trafik.csv` | Ekim 2024 | 135,5 | Çift tırnaklı |
| 10 | `2024-11_ibb_trafik.csv` | Kasım 2024 | 130,8 | Çift tırnaklı |
| 11 | `2024-12_ibb_trafik.csv` | Aralık 2024 | **96,9** | Çift tırnaklı — **~%28 boyut düşüşü (eksik gün/saat şüphesi!)** |
| 12 | `2025-01_ibb_trafik.csv` | Ocak 2025 | 134,9 | Çift tırnaklı (ilk incelenen örnek dosya) |
| **Toplam** | **12 Aylık Dosya** | **Şub 2024 – Oca 2025** | **1.475,6 MB (1,44 GB)** | **Şema 12 dosyada birebir aynı** |

**Ortak Sütun Şeması (8 Sütun):**
`DATE_TIME`, `LATITUDE`, `LONGITUDE`, `GEOHASH`, `MINIMUM_SPEED`, `MAXIMUM_SPEED`, `AVERAGE_SPEED`, `NUMBER_OF_VEHICLES`

---

## 4. İlk İnceleme Bulguları (Slaytlarda Vurgulanacaklar)

### A. Format ve Şema Bulguları (Öğrenci 1 için)
* 12 dosyanın tamamında sütun sırası ve isimleri tutarlıdır (enlem/boylam yer değişikliği yoktur).
* **Temmuz 2024 Format Değişikliği:** `202402`–`202406` dosyaları tırnaksızken, `202407` itibarıyla İBB dışa aktarım formatı değişmiş ve `DATE_TIME`, `LATITUDE`, `LONGITUDE` alanları çift tırnak içine alınmıştır. Spark tarafında `quote='"'` ile standartlaştırılacaktır.
* Veride doğrudan ilçe/yol adı sütunu yoktur; 2.458 benzersiz `GEOHASH` noktası İstanbul ilçe sınırları (GeoJSON) ile eşleştirilerek `geohash_lookup` referans tablosu oluşturulacaktır.

### B. Veri Kalitesi Bulguları — Ocak 2025 Tam Taraması (Öğrenci 2 için)
`2025-01_ibb_trafik.csv` üzerinde yapılan ilk tam profilleme sonuçları:
* **Satır sayısı:** 1.763.963 | **Bozuk satır:** 0 | **Doğrudan `NULL`:** 0 | **Yinelenen `(DATE_TIME, GEOHASH)`:** 0
* **Benzersiz zaman:** 31 gün × 24 saat = 744 saat | **Benzersiz Geohash:** 2.458 (tümü 6 karakterli, her biri sabit tek koordinata eşleşiyor)
* **Koordinat aralığı:** Enlem `[40.7675, 41.3443]`, Boylam `[27.9657, 29.6356]` (İstanbul dışı: 0)
* **Örtük Eksik Kayıtlar (Zaman-Mekân Izgara Boşluğu):**
  * Tam ızgara: `2.458 × 744 = 1.828.752` hücre-saat olmalıydı.
  * **64.789 eksik saat-hücre (%3,54)** tespit edildi. 2.458 hücrenin yalnızca 1.694'ünde 744/744 tam kapsam var (en az 1 saatlik kayda sahip hücre mevcut).
* **Aralık 2024 Boyut Anomalisi:** `2024-12_ibb_trafik.csv` yalnızca 96,9 MB (diğer tırnaklı aylar ~131–136 MB). Eksik gün veya saat blokları Öğrenci 2 tarafından 12 aylık analizde incelenecek.
* **GPS Hız Sıçramaları ve Aykırı Değerler (Ocak 2025):**
  * Ortalama hız: `56,18 km/s` (`[2, 192]`), `MINIMUM_SPEED == 0`: 1 kayıt, mantık hatası (`min > max` veya `avg` aralık dışı): 0.
  * `MAXIMUM_SPEED > 130 km/s`: **378.626 kayıt**
  * `MAXIMUM_SPEED > 150 km/s`: **146.673 kayıt**
  * `MAXIMUM_SPEED > 200 km/s` (250'ye kadar): **1.402 kayıt**
  * `AVERAGE_SPEED > 130 km/s` (192'ye kadar): **399 kayıt**
* **Düşük Örneklem Gürültüsü (Ocak 2025):**
  * `NUMBER_OF_VEHICLES == 1`: **38.610 kayıt**
  * `NUMBER_OF_VEHICLES <= 5`: **162.114 kayıt** (tekil/az araçlı ölçümlerde ortalama hız aşırı oynak).

---

## 5. Adım 2 Ölçümleri: CSV → Partitioned Parquet Dönüşümü & Benchmark (Sunum Verileri)

Script: `src/01_prep_eda/01_csv_to_parquet.py` | Ham metrik JSON: `report/01_step2_metrics.json`  
Çıktı: `data/processed/base_traffic.parquet` (`year_month` bazlı Hive-partitioned, Snappy sıkıştırmalı, native PySpark 4.3.0 ile yazıldı).

### Disk Boyutu ve Dönüşüm Performansı
| Metrik | Ham CSV (12 Dosya) | Partitioned Parquet (Snappy) | Kazanım |
| :--- | :---: | :---: | :---: |
| **Toplam Satır** | 19.887.283 | 19.887.283 | %100 veri korundu |
| **Disk Boyutu** | 1.475,59 MB (1,44 GB) | **137,95 MB** | **%90,65 küçülme (10,7× daha küçük)** |
| **Dönüşüm Süresi** | — | **17,11 sn** | 12 çekirdek paralel PySpark |

### PySpark Sorgu Performansı (CSV vs. Parquet)
| Sorgu Türü | CSV Süresi (sn) | Parquet Süresi (sn) | Hızlanma | Teknik Neden |
| :--- | :---: | :---: | :---: | :--- |
| **Tam Tarama (`count()`)** | 1,07 sn | 0,59 sn | **1,81×** | Parquet metadata / footer okuma |
| **Kolon Bazlı Agregasyon (`groupBy GEOHASH`)** | 5,05 sn | 1,54 sn | **3,28×** | Columnar pruning (sadece 3 sütun okunur) |
| **Tek Ay Filtresi (`2025-01`, 1,76 M satır)** | 3,94 sn | **0,20 sn** | **19,70×** | Partition pruning (`year_month=2025-01`) |

### 12 Aylık Özet Tablo (Eksik Saat Tespiti Dahil)
| Ay (`year_month`) | Satır Sayısı | Mevcut Saat / Beklenen Saat | Eksik Saat | Benzersiz Geohash | Ort. Hız (km/s) | Ort. Araç |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `2024-02` | 1.597.848 | 673 / 696 | 23 | 2.458 | 55,96 | 113,50 |
| `2024-03` | 1.745.209 | 733 / 744 | 11 | 2.457 | 56,38 | 112,80 |
| `2024-04` | 1.613.448 | 711 / 720 | 9 | 2.458 | 57,42 | 105,54 |
| `2024-05` | 1.659.879 | 696 / 744 | **48** | 2.459 | 56,47 | 130,50 |
| `2024-06` | 1.546.301 | 648 / 720 | **72** | 2.457 | 57,60 | 101,74 |
| `2024-07` | 1.777.494 | 744 / 744 | 0 | 2.459 | 56,82 | 109,36 |
| `2024-08` | 1.720.457 | 721 / 744 | 23 | 2.457 | 57,01 | 104,17 |
| `2024-09` | 1.716.507 | 720 / 720 | 0 | 2.460 | 56,57 | 109,81 |
| `2024-10` | 1.769.643 | 744 / 744 | 0 | 2.458 | 56,41 | 113,86 |
| `2024-11` | 1.710.138 | 720 / 720 | 0 | 2.458 | 55,89 | 101,55 |
| `2024-12` | 1.266.396 | **533 / 744** | **211 (~8,8 gün!)** | 2.457 | 55,30 | 99,95 |
| `2025-01` | 1.763.963 | 744 / 744 | 0 | 2.458 | 56,18 | 88,96 |
| **Toplam** | **19.887.283** | **8.387 / 8.784** | **397 saat (%4,52)** | — | — | — |

---

## 6. Adım 3 Ölçümleri: Zamansal Özellik Türetme (Sunum Verileri)

Script: `src/01_prep_eda/02_temporal_features.py` | Ham metrik JSON: `report/01_step3_temporal_metrics.json`  
Çıktı: `data/processed/enriched_temporal.parquet` (18 sütun, 19.887.283 satır, 0 null).

* **Türetilen 9 Sütun:** `year`, `month`, `day`, `hour`, `day_of_week` (ISO 1=Pazartesi..7=Pazar), `day_name`, `is_weekend`, `season`, `time_slot`.
* **İşlem Süresi & Boyut:** 9 sütun ekleme + Parquet yazma **17,75 sn**; 4 özet sorgu toplam **4,87 sn**. Disk boyutu `137,95 MB → 149,48 MB` (+11,53 MB, Parquet sözlük sıkıştırması sayesinde çok düşük artış).

### Zaman Dilimi Bazlı Özet (12 Ay, 19,89 M Satır)
| Zaman Dilimi | Satır Sayısı | Ort. Hız (km/s) | Ort. Araç |
| :--- | :---: | :---: | :---: |
| **Akşam Pik (16–20)** | 4.154.245 | **54,21** *(en yavaş)* | 132,39 |
| **Gündüz (10–15)** | 5.079.574 | 54,55 | 133,08 |
| **Sabah Pik (06–09)** | 3.358.676 | 57,01 | **141,41** *(en yoğun araç)* |
| **Akşam (21–23)** | 2.439.421 | 57,22 | 89,76 |
| **Gece (00–05)** | 4.855.367 | **59,85** *(en akıcı)* | 45,99 |

### Hafta İçi vs. Hafta Sonu, Gün ve Mevsim Öne Çıkanları
* **Hafta içi vs. Hafta sonu:** Hafta içi `55,98 km/s` / `117,50 araç` vs. Hafta sonu `57,89 km/s` / `83,01 araç` (**%29,4 daha az araç**).
* **En sıkışık / en akıcı günler:** En yavaş gün **Cuma (`55,68 km/s`, `119,68 araç`)** ve **Perşembe (`55,83 km/s`, `120,67 araç`)**; en akıcı gün **Pazar (`59,13 km/s`, `67,53 araç`)**.
* **Mevsimsel etki:** En yavaş **Kış (`55,86 km/s`)**, en hızlı **Yaz (`57,12 km/s`)**; en yüksek ortalama araç sayısı **İlkbahar (`116,32`)**.

---

## 7. Adım 4 Ölçümleri: Geohash → İlçe / Yaka Uzamsal Eşleştirme (Sunum Verileri)

Script: `src/01_prep_eda/03_spatial_enrichment.py` | Ham metrik JSON: `report/01_step4_spatial_metrics.json`  
Çıktılar: `data/reference/geohash_lookup.parquet` ve `data/reference/geohash_lookup.csv` (2.463 benzersiz Geohash, 199 üst `GEOHASH_5` bölgesi).

* **Performans Süreleri:** Benzersiz Geohash çıkarımı **5,73 sn** → `shapely` spatial join **0,18 sn** → PySpark **Broadcast Join** ile 19,89 M satır üzerinde Yaka/İlçe agregasyonu **6,34 sn**.
* **Eşleştirme Dağılımı:**
  * Tam poligon içi (`exact`): **2.290 (%93,0)**
  * Kıyı yolu / Boğaz köprüsü (`<= 3 km` en yakın ilçe): **131 (%5,3)**
  * İstanbul il sınırı dışı (`> 3 km`, Kocaeli/Tekirdağ otoyol uzantıları): **42 (%1,7 — 332.390 satır, ort. 66,85 km/s)** *(Öğrenci 2 için uzamsal sınır bulgusu!)*
* **38/39 İlçe Kapsamı:** Sadece **Adalar** ilçesinde ölçüm noktası yoktur *(motorlu araç trafiği kapalı olduğu için — verinin gerçek dünya tutarlılığını kanıtlar)*.

### Yaka Bazlı Özet (12 Ay, 19,89 M Satır)
| Yaka | Geohash Sayısı | Satır Sayısı | Ort. Hız (km/s) | Ort. Araç |
| :--- | :---: | :---: | :---: | :---: |
| **Avrupa** | 1.518 | 12.263.188 | 57,17 | 100,03 |
| **Anadolu** | 903 | 7.291.705 | 54,95 | 121,74 |
| **İl Dışı Sınır (>3 km)** | 42 | 332.390 | 66,85 | 86,73 |

### En Yavaş 5 ve En Yoğun (Araç) 5 İlçe
* **En düşük ortalama hız (şehir içi yoğunluk):** Gaziosmanpaşa (`26,47 km/s`), Güngören (`26,94`), Şişli (`30,06`), Kadıköy (`30,42`), Bahçelievler (`31,67`).
* **En yüksek ortalama hız (otoyol/çevre yolu ağırlıklı):** Çatalca (`81,59 km/s`), Çekmeköy (`81,10`), Silivri (`80,75`), Şile (`77,88`), Büyükçekmece (`71,11`).
* **Hücre başına en yüksek araç sayısı:** Sultanbeyli (`237,23`), Bağcılar (`203,44`), Bahçelievler (`188,43`), Bayrampaşa (`187,89`), Esenyurt (`183,94`).

---

## 8. Adım 5 Ölçümleri: Uzamsal-Zamansal EDA ve Sunum Grafikleri (Öğrenci 1 Kapanış)

Script: `src/01_prep_eda/04_eda_plots.py` | Ham metrik JSON: `report/01_step5_eda_metrics.json`  
* **Performans:** 19,89 M satır üzerinden 4 tam-veri PySpark agregasyonu **21,34 sn** + 8 adet 300 DPI PNG grafik üretimi **3,68 sn**.
* **Hafta İçi Pik Saat Bulguları:**
  * En yavaş saat: **18:00** (`51,98 km/s`, `162,59 araç`)
  * En yüksek araç akışı: **07:00** (`180,21 araç`, `56,43 km/s`)
* **Temel Trafik Diyagramı (Yol Kapasitesi / Simpson Paradoksu Etkisi):** `201–300` araç diliminde hızın `59,76 km/s` seviyesinde yüksek kalması bu dilimin çok şeritli otoyolları (TEM/E5) yansıtmasındandır; ancak **`450+` araç/saat** eşiğinde otoyollar dahi doygunluğa ulaşıp ortalama hız **`47,35 km/s`**'e keskin biçimde düşmektedir.

### Üretilen 8 Sunum Grafiği (`report/figures/`)
1. `01_eda_csv_vs_parquet.png` — Disk boyutu (`-90,65%`) ve PySpark sorgu hızlanma grafiği (`1,81×`, `3,28×`, `19,7×`)
2. `02_eda_monthly_volume_hours.png` — 12 aylık satır hacmi ve eksik saatler (Aralık 2024: `-211 saat`)
3. `03_eda_hourly_weekday_vs_weekend.png` — 24 saatlik hız & araç sayısı eğrileri (Hafta içi vs. Hafta sonu)
4. `04_eda_dow_hour_heatmap.png` — Haftanın günü × saat (7×24) ortalama hız ısı matrisi
5. `05_eda_season_timeslot.png` — Mevsimsel ve zaman dilimi bazlı hız & araç karşılaştırması
6. `06_eda_istanbul_spatial_map.png` — 39 ilçe sınırları üzerinde 2.463 Geohash noktasının 12 aylık ortalama hız haritası
7. `07_eda_top15_districts.png` — En yavaş 15 ilçe ve hücre başına en yoğun 15 ilçe (Avrupa/Anadolu renk kodlu)
8. `08_eda_fundamental_diagram.png` — Araç sayısı dilimlerine göre hız dağılımı (ortalama + P25–P75 bandı)

---

## 9. Görselleştirme Stratejisi ve GitHub Çalışma Planı

### Rapor/Slayt vs. Web Uygulaması (Öğrenci 5) Ayrımı
* **Rapor ve Slaytlar (Word/PDF/PPTX):** Her öğrencinin ürettiği yüksek çözünürlüklü (300 DPI) statik PNG grafikleri (`report/figures/`) kullanılır.
* **Web Uygulaması / Dashboard (Öğrenci 5):** Statik PNG fotoğraflar yerine, her öğrencinin ürettiği hafif özet veri dosyalarından (`report/*.json`, `data/reference/*.parquet`, `data/outputs/*.parquet`) beslenen **etkileşimli grafikler (Plotly / PyDeck / Streamlit)** kullanılır. Böylece web uygulaması 19,89 M satırı canlı taramadan milisaniyeler içinde filtreleme, zoom ve tooltip destekli çalışır.

### 5 Öğrenci GitHub Commit Planı
Her öğrenci kendi modülünü tamamladıktan sonra GitHub'a **kendi ayrı commit'ini** atarak ilerler (Git geçmişinde her öğrencinin katkısı net ve izlenebilir olur):
1. **Commit 1 — Öğrenci 1:** `src/spark_session.py`, `scripts/download_ibb_traffic.ps1`, `src/01_prep_eda/`, `data/reference/`, `report/01_*.json`, `report/figures/01_eda_*.png`, `requirements.txt`, `VERI_GUNLUGU.md`
2. **Commit 2 — Öğrenci 2:** `src/02_data_quality/`, kalite raporu metrikleri (`report/02_*.json`), kalite grafikleri (`report/figures/02_dq_*.png`), `VERI_GUNLUGU.md` güncellemesi
3. **Commit 3 — Öğrenci 3:** `src/03_spark_analysis/`, yoğunluk/darboğaz özet çıktıları (`data/outputs/03_*.parquet`, `report/03_*.json`), grafikler, `VERI_GUNLUGU.md` güncellemesi
4. **Commit 4 — Öğrenci 4:** `src/04_modeling/`, model metrikleri ve tahmin özetleri (`data/outputs/04_*.parquet`, `report/04_*.json`), grafikler, `VERI_GUNLUGU.md` güncellemesi
5. **Commit 5 — Öğrenci 5:** `src/05_dashboard_bench/` (etkileşimli web uygulaması + 1/3/6/12 ay performans benchmark'ı), benchmark sonuçları (`report/05_*.json`), `VERI_GUNLUGU.md` final güncellemesi

> **GitHub Boyut Notu (`.gitignore`):** `data/raw/*.csv` (1,44 GB), `data/processed/*.parquet` (~150 MB), `.venv/` ve `tools/hadoop/` GitHub'ın 100 MB dosya limitini aşacağı için `.gitignore` ile hariç tutulmalıdır. Repoya yalnızca kodlar, hafif referans/özet dosyaları, metrik JSON'ları ve dokümantasyon commit edilir.

---

## 10. 5 Öğrenci İş Bölümü Özeti

1. **Öğrenci 1 (Veri Hazırlama & EDA):** 12 CSV → Partitioned Parquet dönüşümü, zamansal özellikler, Geohash → İlçe/Yaka lookup tablosu, uzamsal-zamansal EDA.
2. **Öğrenci 2 (Veri Kalitesi):** 12 aylık örtük eksik ızgara analizi (özellikle Aralık 2024), GPS hız anomalileri, düşük örneklem analizi, temizleme/imputation pipeline'ı (`cleaned_traffic.parquet`).
3. **Öğrenci 3 (Spark Yoğunluk Analizi):** Serbest akış hızına göre Yoğunluk İndeksi, ilçe/yaka/zaman dilimi darboğazları, pik saat ve koridor yayılım analizleri.
4. **Öğrenci 4 (Tahmin Modeli):** Zaman bazlı train/test ayrımı, lag/rolling/komşu özellikleri ile hız/yoğunluk/seyahat süresi tahmin modelleri (`RMSE`, `MAE`, `R²`).
5. **Öğrenci 5 (Dashboard & Benchmark):** Etkileşimli ısı haritası/dashboard (Streamlit) + 1 / 3 / 6 / 12 ay ve CSV vs. Parquet / Pandas vs. PySpark performans karşılaştırması.

---

## 11. İşlem Geçmişi (Log)

* **Adım 1 — İlk Veri Uygunluk Analizi:** `traffic_density_202501.csv` (134,9 MB, 1.763.963 satır) profili çıkarıldı; proje gereksinimlerine uygunluğu ve geliştirme noktaları belirlendi.
* **Adım 2 — 12 Aylık Ham Veri Toplama:** İBB CKAN API üzerinden `scripts/download_ibb_traffic.ps1` ile Şubat 2024 – Ocak 2025 arası 12 aylık ham CSV (`1,44 GB`) `data/raw/` klasörüne indirildi.
* **Adım 3 — 12 Dosya Şema Doğrulaması:** Tüm 12 dosyanın başlık ve örnek satırları karşılaştırıldı; şema tutarlılığı doğrulandı, Temmuz 2024 tırnak format farkı ve Aralık 2024 boyut düşüşü kayıt altına alındı.
* **Adım 4 — Dosya İsim Standardizasyonu:** `data/raw/` içindeki tüm 12 dosya `traffic_density_YYYYMM.csv` → `YYYY-MM_ibb_trafik.csv` formatına dönüştürüldü (`2024-02_ibb_trafik.csv` – `2025-01_ibb_trafik.csv`) ve indirme scripti güncellendi.
* **Adım 5 — Ortam ve Klasör İskeleti Kurulumu (Öğrenci 1 / Adım 1):** Proje klasörleri (`data/reference`, `data/processed`, `data/outputs`, `src/01_prep_eda`, `report/figures`) oluşturuldu; Python 3.14.7 + OpenJDK 17 LTS üzerinde `.venv` sanal ortamı kurularak `pyspark 4.3.0`, `pyarrow 26.0.1`, `pandas 3.1.1`, `matplotlib`, `seaborn`, `shapely`, `requests` paketleri yüklendi (`requirements.txt`). Windows uyumluluğu için `tools/hadoop/bin/` (`winutils.exe`, `hadoop.dll`) ve ortak `src/spark_session.py` eklendi.
* **Adım 6 — CSV → Partitioned Parquet Dönüşümü & Benchmark (Öğrenci 1 / Adım 2):** `src/01_prep_eda/01_csv_to_parquet.py` ile 19.887.283 satır 17,11 sn'de `data/processed/base_traffic.parquet` içine yazıldı. Boyut 1.475,59 MB → 137,95 MB (%90,65 / 10,7× küçülme); tek ay filtresinde 19,7×, kolon bazlı agregasyonda 3,28× hızlanma ölçüldü. 12 ayda toplam 397 eksik saat tespit edildi (özellikle Aralık 2024'te 211 saat).
* **Adım 7 — Zamansal Özellik Türetme (Öğrenci 1 / Adım 3):** `src/01_prep_eda/02_temporal_features.py` ile 9 zamansal sütun 17,75 sn'de türetilerek `data/processed/enriched_temporal.parquet` (149,48 MB, 0 null) oluşturuldu. En yavaş dilim Akşam Pik (`54,21 km/s`), en yoğun araç akışı Sabah Pik (`141,41`), en sıkışık gün Cuma (`55,68 km/s`), en akıcı gün Pazar (`59,13 km/s`) olarak ölçüldü.
* **Adım 8 — Uzamsal Eşleştirme (Öğrenci 1 / Adım 4):** İstanbul 39 ilçe GeoJSON (`data/reference/istanbul_districts.geojson`) ile `src/01_prep_eda/03_spatial_enrichment.py` çalıştırıldı. 2.463 Geohash 0,18 sn'de eşleştirildi (2.290 tam, 131 kıyı/köprü, 42 il dışı sınır); Adalar hariç 38 ilçe kapsandı. PySpark Broadcast Join (6,34 sn) ile 19,89 M satırın Yaka/İlçe özetleri çıkarıldı ve `geohash_lookup.parquet/.csv` kaydedildi.
* **Adım 9 — Uzamsal-Zamansal EDA ve 8 Sunum Grafiği (Öğrenci 1 / Adım 5 — TAMAMLANDI):** `src/01_prep_eda/04_eda_plots.py` ile 19,89 M satır üzerinden 21,34 sn Spark agregasyonu + 3,68 sn çizimle 8 adet 300 DPI PNG grafik `report/figures/` klasörüne üretildi. Hafta içi en yavaş saat 18:00 (`51,98 km/s`), en yoğun araç saati 07:00 (`180,21 araç`) olarak tespit edildi. **Öğrenci 1'in tüm görevleri tamamlandı.**
