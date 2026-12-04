# Veri Günlüğü ve Teknik Karar Notları

Bu dosya, **Proje 9: Şehir Trafik ve GPS Büyük Veri Analizi** kapsamında veri seti üzerinde yapılan tüm indirme, inceleme, temizleme ve dönüştürme işlemlerini, alınan mimari kararları ve slayt/raporda vurgulanacak bulguları kayıt altına almak için tutulmaktadır.

---

## 1. Proje Kapsamı ve Araştırma Sorusu

* **Problem:** GPS ve trafik kayıtlarından yoğunluk, hız ve hareket örüntülerinin çıkarılması.
* **Araştırma Sorusu:** *Büyük GPS verisinden hangi yolların ne zaman yoğunlaşacağı öngörülebilir mi?*
* **Veri Kaynağı:** İBB Açık Veri Portalı — [Hourly Traffic Density Data Set](https://data.ibb.gov.tr/dataset/hourly-traffic-density-data-set)
* **Veri Niteliği (Önemli Akademik Not):** Veri seti tekil araç bazlı ham GPS yörüngesi (trajectory) değil; GPS/sensör verilerinden üretilmiş **6-karakterli Geohash (~1,2 km × 0,6 km) bazlı saatlik özet trafik verisidir**. Bu nedenle "hareket örüntüsü", bireysel rota yerine **koridor ve saat dilimi bazlı yoğunluk yayılımı** olarak ele alınacaktır.

---

## 2. Veri Seçimi ve Depolama Kararları (6 Aylık Kapsam: Haziran – Kasım 2024)

### Neden Haziran – Kasım 2024 (6 Ardışık Ay)?
* **Yüksek veri bütünlüğü:** Seçilen 6 aylık dönemde Temmuz, Eylül, Ekim ve Kasım 2024 **%100 tam saatli (`0` eksik saat)**; 6 aydaki toplam eksik saat oranı yalnızca **95 / 4.392 saat (%2,16)** seviyesindedir.
* **2 tam mevsim kapsamı:** **Yaz** (Haziran–Temmuz–Ağustos) ve **Sonbahar** (Eylül–Ekim–Kasım) dönemleri eksiksiz kapsanarak yaz tatili ile okul/iş sezonu geçişi doğrudan karşılaştırılabilir.
* **Büyük veri ölçeği:** **10.240.540 satır** ve **775,10 MB** ham CSV hacmi ile yerel PySpark üzerinde paralel işleme, Parquet sıkıştırma ve hacim bazlı benchmark analizleri net biçimde gözlemlenir.

### Neden Tek Dev CSV Değil, Ayrı Aylık CSV'ler?
* Ham veriler sıkıştırılmadan ve birleştirilmeden `data/raw/YYYY-MM_ibb_trafik.csv` şeklinde **6 ayrı dosya** olarak tutulmuştur.
* **Gerekçeler:**
  1. Spark klasördeki tüm dosyaları paralel okur (`spark.read.csv("data/raw/*.csv", header=True, quote='"')`).
  2. Öğrenci 5'in **1 / 2 / 4 / 6 ay** hacim benchmark'ı veriyi yeniden bölmeden doğrudan çalıştırılabilir.
  3. **CSV → Parquet** dönüşümü ve boyut/hız kazanımı sunumda ayrı bir mimari aşama olarak gösterilecektir.

---

## 3. Ham Veri Envanteri (`data/raw/`)

İndirme otomasyonu: `scripts/download_ibb_traffic.ps1` (İBB CKAN API üzerinden doğrudan çekildi ve `YYYY-MM_ibb_trafik.csv` formatında standartlaştırıldı).

| # | Dosya Adı | Dönem | Boyut (MB) | Format / Gözlem Notu |
| :-: | :--- | :--- | :-: | :--- |
| 1 | `2024-06_ibb_trafik.csv` | Haziran 2024 | 109,53 | Tırnaksız CSV (`648/720` saat) |
| 2 | `2024-07_ibb_trafik.csv` | Temmuz 2024 | 136,10 | Çift tırnaklı (`744/744` tam saat) |
| 3 | `2024-08_ibb_trafik.csv` | Ağustos 2024 | 131,71 | Çift tırnaklı (`721/744` saat) |
| 4 | `2024-09_ibb_trafik.csv` | Eylül 2024 | 131,42 | Çift tırnaklı (`720/720` tam saat) |
| 5 | `2024-10_ibb_trafik.csv` | Ekim 2024 | 135,50 | Çift tırnaklı (`744/744` tam saat) |
| 6 | `2024-11_ibb_trafik.csv` | Kasım 2024 | 130,85 | Çift tırnaklı (`720/720` tam saat) |
| **Toplam** | **6 Aylık Dosya** | **Haz 2024 – Kas 2024** | **775,10 MB (0,76 GB)** | **Şema 6 dosyada birebir aynı** |

**Ortak Sütun Şeması (8 Sütun):**
`DATE_TIME`, `LATITUDE`, `LONGITUDE`, `GEOHASH`, `MINIMUM_SPEED`, `MAXIMUM_SPEED`, `AVERAGE_SPEED`, `NUMBER_OF_VEHICLES`

---

## 4. Format ve Şema Bulguları (Slaytlarda Vurgulanacaklar)

* 6 dosyanın tamamında sütun sırası ve isimleri birebir tutarlıdır (enlem/boylam yer değişikliği yoktur).
* **Temmuz 2024 Format Değişikliği:** `2024-06` dosyası tırnaksızken, `2024-07` itibarıyla İBB dışa aktarım formatı değişmiş ve `DATE_TIME`, `LATITUDE`, `LONGITUDE` alanları çift tırnak içine alınmıştır. PySpark tarafında `quote='"'` ile standartlaştırılmıştır.
* Veride doğrudan ilçe/yol adı sütunu yoktur; 2.462 benzersiz `GEOHASH` noktası İstanbul 39 ilçe sınırları (GeoJSON) ile eşleştirilerek `geohash_lookup` referans tablosu üretilmiştir.

---

## 5. Adım 2 Ölçümleri: CSV → Partitioned Parquet Dönüşümü & Benchmark (Sunum Verileri)

Script: `src/01_prep_eda/01_csv_to_parquet.py` | Ham metrik JSON: `report/01_step2_metrics.json`  
Çıktı: `data/processed/base_traffic.parquet` (`year_month=2024-06` .. `2024-11`, Snappy sıkıştırmalı, native PySpark 4.3.0 ile yazıldı).

### Disk Boyutu ve Dönüşüm Performansı
| Metrik | Ham CSV (6 Dosya) | Partitioned Parquet (Snappy) | Kazanım |
| :--- | :---: | :---: | :---: |
| **Toplam Satır** | 10.240.540 | 10.240.540 | %100 veri korundu |
| **Disk Boyutu** | 775,10 MB (0,76 GB) | **67,87 MB** | **%91,24 küçülme (11,42× daha küçük)** |
| **Dönüşüm Süresi** | — | **14,29 sn** | 12 çekirdek paralel PySpark |

### PySpark Sorgu Performansı (CSV vs. Parquet)
| Sorgu Türü | CSV Süresi (sn) | Parquet Süresi (sn) | Hızlanma | Teknik Neden |
| :--- | :---: | :---: | :---: | :--- |
| **Tam Tarama (`count()`)** | 0,74 sn | 0,48 sn | **1,54×** | Parquet metadata / footer okuma |
| **Kolon Bazlı Agregasyon (`groupBy GEOHASH`)** | 3,15 sn | 1,21 sn | **2,60×** | Columnar pruning (sadece 3 sütun okunur) |
| **Tek Ay Filtresi (`2024-11`, 1,71 M satır)** | 2,09 sn | **0,18 sn** | **11,61×** | Partition pruning (`year_month=2024-11`) |

### 6 Aylık Özet Tablo (Haziran – Kasım 2024)
| Ay (`year_month`) | Satır Sayısı | Mevcut Saat / Beklenen Saat | Eksik Saat | Benzersiz Geohash | Ort. Hız (km/s) | Ort. Araç |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `2024-06` | 1.546.301 | 648 / 720 | **72** | 2.457 | 57,60 | 101,74 |
| `2024-07` | 1.777.494 | 744 / 744 | 0 | 2.459 | 56,82 | 109,36 |
| `2024-08` | 1.720.457 | 721 / 744 | **23** | 2.457 | 57,01 | 104,17 |
| `2024-09` | 1.716.507 | 720 / 720 | 0 | 2.460 | 56,57 | 109,81 |
| `2024-10` | 1.769.643 | 744 / 744 | 0 | 2.458 | 56,41 | 113,86 |
| `2024-11` | 1.710.138 | 720 / 720 | 0 | 2.458 | 55,89 | 101,55 |
| **Toplam** | **10.240.540** | **4.297 / 4.392** | **95 saat (%2,16)** | — | — | — |

---

## 6. Adım 3 Ölçümleri: Zamansal Özellik Türetme (Sunum Verileri)

Script: `src/01_prep_eda/02_temporal_features.py` | Ham metrik JSON: `report/01_step3_temporal_metrics.json`  
Çıktı: `data/processed/enriched_temporal.parquet` (18 sütun, 10.240.540 satır, 6 partition `2024-06`..`2024-11`, 0 null).

* **Türetilen 9 Sütun:** `year`, `month`, `day`, `hour`, `day_of_week` (ISO 1=Pazartesi..7=Pazar), `day_name`, `is_weekend`, `season`, `time_slot`.
* **İşlem Süresi & Boyut:** 9 sütun ekleme + Parquet yazma **12,18 sn**; 4 özet sorgu toplam **3,66 sn**. Disk boyutu `67,87 MB → 70,13 MB` (**+2,26 MB**).

### Zaman Dilimi Bazlı Özet (6 Ay, 10,24 M Satır)
| Zaman Dilimi | Satır Sayısı | Ort. Hız (km/s) | Ort. Araç |
| :--- | :---: | :---: | :---: |
| **Akşam Pik (16–20)** | 2.139.507 | **54,28** *(en yavaş)* | 131,09 |
| **Gündüz (10–15)** | 2.600.018 | 54,72 | 131,23 |
| **Akşam (21–23)** | 1.263.136 | 57,04 | 89,79 |
| **Sabah Pik (06–09)** | 1.729.289 | 57,43 | **140,00** *(en yoğun araç)* |
| **Gece (00–05)** | 2.508.590 | **60,14** *(en akıcı)* | 46,81 |

### Hafta İçi vs. Hafta Sonu, Gün ve Mevsim Öne Çıkanları
* **Hafta içi vs. Hafta sonu:** Hafta içi `56,18 km/s` / `116,58 araç` vs. Hafta sonu `57,94 km/s` / `83,68 araç` (**%28,2 daha az araç**).
* **En sıkışık / en akıcı günler:** En yavaş gün **Cuma (`55,94 km/s`)** ve **Perşembe (`55,95 km/s`, `119,90 araç`)**; en akıcı gün **Pazar (`59,12 km/s`, `68,60 araç`)**.
* **Yaz vs. Sonbahar (Okul Açılışı Etkisi):** **Yaz (`57,12 km/s`, `105,26 araç`)** → **Sonbahar (`56,29 km/s`, `108,47 araç`)**.

---

## 7. Adım 4 Ölçümleri: Geohash → İlçe / Yaka Uzamsal Eşleştirme (Sunum Verileri)

Script: `src/01_prep_eda/03_spatial_enrichment.py` | Ham metrik JSON: `report/01_step4_spatial_metrics.json`  
Çıktılar: `data/reference/geohash_lookup.parquet` ve `data/reference/geohash_lookup.csv` (2.462 benzersiz Geohash, 199 üst `GEOHASH_5` bölgesi).

* **Performans Süreleri:** Benzersiz Geohash çıkarımı **4,99 sn** → `shapely` spatial join **0,27 sn** → PySpark **Broadcast Join** ile 10,24 M satır üzerinde Yaka/İlçe agregasyonu **4,00 sn**.
* **Eşleştirme Dağılımı:**
  * Tam poligon içi (`exact`): **2.289 (%93,0)**
  * Kıyı yolu / Boğaz köprüsü (`<= 3 km` en yakın ilçe): **131 (%5,3)**
  * İstanbul il sınırı dışı (`> 3 km`, Kocaeli/Tekirdağ otoyol uzantıları): **42 (%1,7 — 171.028 satır, ort. 66,84 km/s)** *(Öğrenci 2 için uzamsal sınır bulgusu)*
* **38/39 İlçe Kapsamı:** Sadece **Adalar** ilçesinde ölçüm noktası yoktur *(motorlu araç trafiği kapalı olduğu için — verinin gerçek dünya tutarlılığını kanıtlar)*.

### Yaka Bazlı Özet (6 Ay, 10,24 M Satır)
| Yaka | Geohash Sayısı | Satır Sayısı | Ort. Hız (km/s) | Ort. Araç |
| :--- | :---: | :---: | :---: | :---: |
| **Avrupa** | 1.517 | 6.311.848 | 57,32 | 98,80 |
| **Anadolu** | 903 | 3.757.664 | 55,19 | 121,34 |
| **İl Dışı Sınır (>3 km)** | 42 | 171.028 | 66,84 | 87,86 |

### En Yavaş 5 ve En Yoğun (Araç) 5 İlçe
* **En düşük ortalama hız (şehir içi yoğunluk):** Gaziosmanpaşa (`26,61 km/s`), Güngören (`27,24`), Şişli (`30,16`), Kadıköy (`30,70`), Beyoğlu (`31,82`).
* **En yüksek ortalama hız (otoyol/çevre yolu ağırlıklı):** Çatalca (`81,93 km/s`), Çekmeköy (`81,52`), Silivri (`80,70`), Şile (`78,07`), Büyükçekmece (`70,81`).
* **Hücre başına en yüksek araç sayısı:** Sultanbeyli (`238,66`), Bağcılar (`199,48`), Bayrampaşa (`185,45`), Bahçelievler (`183,58`), Esenyurt (`181,43`).

---

## 8. Adım 5 Ölçümleri: Uzamsal-Zamansal EDA ve Sunum Grafikleri (Öğrenci 1 Kapanış)

Script: `src/01_prep_eda/04_eda_plots.py` | Ham metrik JSON: `report/01_step5_eda_metrics.json`  
* **Performans:** 10,24 M satır üzerinden 4 tam-veri PySpark agregasyonu **26,82 sn** + 8 adet 300 DPI PNG grafik üretimi **3,78 sn**.
* **Hafta İçi Pik Saat Bulguları:**
  * En yavaş saat: **18:00** (`52,10 km/s`, `159,59 araç`)
  * En yüksek araç akışı: **07:00** (`178,41 araç`, `56,96 km/s`)
* **Temel Trafik Diyagramı (Yol Kapasitesi / Simpson Paradoksu Etkisi):** `201–300` araç diliminde hızın `60,42 km/s` seviyesinde yüksek kalması bu dilimin çok şeritli otoyolları (TEM/E5) yansıtmasındandır; ancak **`450+` araç/saat** eşiğinde otoyollar dahi doygunluğa ulaşıp ortalama hız **`47,28 km/s`**'e keskin biçimde düşmektedir.

### Üretilen 8 Sunum Grafiği (`report/figures/`)
1. `01_eda_csv_vs_parquet.png` — Disk boyutu (`-91,24%`, `11,42×`) ve PySpark sorgu hızlanma grafiği (`1,54×`, `2,60×`, `11,61×`)
2. `02_eda_monthly_volume_hours.png` — 6 aylık satır hacmi ve eksik saatler (Haziran: `-72s`, Ağustos: `-23s`, diğer 4 ay tam)
3. `03_eda_hourly_weekday_vs_weekend.png` — 24 saatlik hız & araç sayısı eğrileri (Hafta içi vs. Hafta sonu)
4. `04_eda_dow_hour_heatmap.png` — Haftanın günü × saat (7×24) ortalama hız ısı matrisi
5. `05_eda_season_timeslot.png` — Yaz vs. Sonbahar ve zaman dilimi bazlı hız & araç karşılaştırması
6. `06_eda_istanbul_spatial_map.png` — 39 ilçe sınırları üzerinde 2.462 Geohash noktasının 6 aylık ortalama hız haritası
7. `07_eda_top15_districts.png` — En yavaş 15 ilçe ve hücre başına en yoğun 15 ilçe (Avrupa/Anadolu renk kodlu)
8. `08_eda_fundamental_diagram.png` — Araç sayısı dilimlerine göre hız dağılımı (ortalama + P25–P75 bandı)

---

## 9. Görselleştirme Stratejisi ve GitHub Çalışma Planı

### Rapor/Slayt vs. Web Uygulaması (Öğrenci 5) Ayrımı
* **Rapor ve Slaytlar (Word/PDF/PPTX):** Her öğrencinin ürettiği yüksek çözünürlüklü (300 DPI) statik PNG grafikleri (`report/figures/`) kullanılır.
* **Web Uygulaması / Dashboard (Öğrenci 5):** Statik PNG fotoğraflar yerine, her öğrencinin ürettiği hafif özet veri dosyalarından (`report/*.json`, `data/reference/*.parquet`, `data/outputs/*.parquet`) beslenen **etkileşimli grafikler (Plotly / PyDeck / Streamlit)** kullanılır. Böylece web uygulaması 10,24 M satırı canlı taramadan milisaniyeler içinde filtreleme, zoom ve tooltip destekli çalışır.

### 5 Öğrenci GitHub Commit Planı
Her öğrenci kendi modülünü tamamladıktan sonra GitHub'a **kendi ayrı commit'ini** atarak ilerler:
1. **Commit 1 — Öğrenci 1:** `src/spark_session.py`, `scripts/download_ibb_traffic.ps1`, `src/01_prep_eda/`, `data/reference/`, `report/01_*.json`, `report/figures/01_eda_*.png`, `requirements.txt`, `VERI_GUNLUGU.md`
2. **Commit 2 — Öğrenci 2:** `src/02_data_quality/`, kalite raporu metrikleri (`report/02_*.json`), kalite grafikleri (`report/figures/02_dq_*.png`), `VERI_GUNLUGU.md` güncellemesi
3. **Commit 3 — Öğrenci 3:** `src/03_spark_analysis/`, yoğunluk/darboğaz özet çıktıları (`data/outputs/03_*.parquet`, `report/03_*.json`), grafikler, `VERI_GUNLUGU.md` güncellemesi
4. **Commit 4 — Öğrenci 4:** `src/04_modeling/`, model metrikleri ve tahmin özetleri (`data/outputs/04_*.parquet`, `report/04_*.json`), grafikler, `VERI_GUNLUGU.md` güncellemesi
5. **Commit 5 — Öğrenci 5:** `src/05_dashboard_bench/` (etkileşimli web uygulaması + 1/2/4/6 ay performans benchmark'ı), benchmark sonuçları (`report/05_*.json`), `VERI_GUNLUGU.md` final güncellemesi

> **GitHub Boyut Notu (`.gitignore`):** `data/raw/*.csv` (775 MB), `data/processed/*.parquet` (~138 MB), `.venv/` ve `tools/hadoop/` GitHub'ın 100 MB dosya limitini aşacağı için `.gitignore` ile hariç tutulmuştur. Repoya yalnızca kodlar, hafif referans/özet dosyaları, metrik JSON'ları ve dokümantasyon commit edilir.

---

## 10. 5 Öğrenci İş Bölümü Özeti

1. **Öğrenci 1 (Veri Hazırlama & EDA):** 6 aylık CSV → Partitioned Parquet dönüşümü, zamansal özellikler, Geohash → İlçe/Yaka lookup tablosu, uzamsal-zamansal EDA.
2. **Öğrenci 2 (Veri Kalitesi):** 6 aylık örtük eksik ızgara analizi (Haziran/Ağustos kesintileri dahil), GPS hız anomalileri, düşük örneklem analizi, temizleme/imputation pipeline'ı (`cleaned_traffic.parquet`).
3. **Öğrenci 3 (Spark Yoğunluk Analizi):** Serbest akış hızına göre Yoğunluk İndeksi, ilçe/yaka/zaman dilimi darboğazları, pik saat ve koridor yayılım analizleri.
4. **Öğrenci 4 (Tahmin Modeli):** Zaman bazlı train/test ayrımı, lag/rolling/komşu özellikleri ile hız/yoğunluk/seyahat süresi tahmin modelleri (`RMSE`, `MAE`, `R²`).
5. **Öğrenci 5 (Dashboard & Benchmark):** Etkileşimli ısı haritası/dashboard (Streamlit) + 1 / 2 / 4 / 6 ay ve CSV vs. Parquet / Pandas vs. PySpark performans karşılaştırması.

---

## 11. İşlem Geçmişi (Log)

* **Adım 1 — Ham Veri Toplama & Standardizasyon:** İBB CKAN API üzerinden `scripts/download_ibb_traffic.ps1` ile **Haziran – Kasım 2024 (6 ay, 775,10 MB)** ham CSV verileri `data/raw/YYYY-MM_ibb_trafik.csv` formatında toplandı; şema tutarlılığı ve Temmuz 2024 tırnak formatı değişikliği doğrulandı.
* **Adım 2 — Ortam & Klasör İskeleti:** Proje klasörleri, `.venv` (`pyspark 4.3.0`, `pyarrow`, `pandas`, `matplotlib`, `seaborn`, `shapely`), Windows `tools/hadoop/bin/` ve ortak `src/spark_session.py` kuruldu.
* **Adım 3 — CSV → Partitioned Parquet Dönüşümü & Benchmark:** `src/01_prep_eda/01_csv_to_parquet.py` ile 10.240.540 satır 14,29 sn'de 6 partition (`2024-06`–`2024-11`) olarak `base_traffic.parquet` içine yazıldı. Boyut 775,10 MB → 67,87 MB (%91,24 / 11,42× küçülme); tek ay filtresinde (`2024-11`) 11,61×, kolon agregasyonunda 2,60× hızlanma ölçüldü.
* **Adım 4 — Zamansal Özellik Türetme:** `src/01_prep_eda/02_temporal_features.py` ile 9 zamansal sütun 12,18 sn'de eklendi (`enriched_temporal.parquet`, 70,13 MB, 0 null, 6 partition). Yaz (`57,12 km/s`) → Sonbahar (`56,29 km/s`) geçişi ölçüldü.
* **Adım 5 — Uzamsal Eşleştirme:** İstanbul 39 ilçe GeoJSON ile `src/01_prep_eda/03_spatial_enrichment.py` çalıştırıldı. 2.462 Geohash 0,27 sn'de eşleştirildi (2.289 tam, 131 kıyı/köprü, 42 il dışı sınır; Adalar hariç 38 ilçe). PySpark Broadcast Join (4,00 sn) ile 10,24 M satırın Yaka/İlçe özetleri çıkarıldı ve `geohash_lookup.parquet/.csv` güncellendi.
* **Adım 6 — Uzamsal-Zamansal EDA ve 8 Sunum Grafiği (Öğrenci 1 TAMAMLANDI):** `src/01_prep_eda/04_eda_plots.py` ile 10,24 M satır üzerinden 26,82 sn Spark agregasyonu + 3,78 sn çizimle 8 adet 300 DPI PNG grafik `report/figures/` klasörüne üretildi. Hafta içi en yavaş saat 18:00 (`52,10 km/s`), en yoğun araç saati 07:00 (`178,41 araç`) olarak tespit edildi.
