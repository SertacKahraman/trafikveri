# Veri Günlüğü ve Teknik Karar Notları

Bu dosya, **Proje 9: Şehir Trafik ve GPS Büyük Veri Analizi** kapsamında veri seti üzerinde yapılan tüm indirme, inceleme, temizleme ve dönüştürme işlemlerini, alınan mimari kararları ve slayt/raporda vurgulanacak bulguları kayıt altına almak için tutulmaktadır.

---

## 1. Proje Kapsamı ve Araştırma Sorusu

* **Problem:** GPS ve trafik kayıtlarından yoğunluk, hız ve hareket örüntülerinin çıkarılması.
* **Araştırma Sorusu:** *Büyük GPS verisinden hangi yolların ne zaman yoğunlaşacağı öngörülebilir mi?*
* **Veri Kaynağı:** İBB Açık Veri Portalı — [Hourly Traffic Density Data Set](https://data.ibb.gov.tr/dataset/hourly-traffic-density-data-set)
* **Veri Niteliği (Önemli Akademik Not):** Veri seti tekil araç bazlı ham GPS yörüngesi (trajectory) değil; GPS/sensör verilerinden üretilmiş **6-karakterli Geohash (İstanbul enleminde ~0,92 km doğu–batı × 0,61 km kuzey–güney; ekvatordaki ~1,2 × 0,6 km değeri burada geçerli değil) bazlı saatlik özet trafik verisidir**. Bu nedenle "hareket örüntüsü", bireysel rota yerine **koridor ve saat dilimi bazlı yoğunluk yayılımı** olarak ele alınacaktır.

---

## 2. Veri Seçimi ve Depolama Kararları (6 Aylık Kapsam: Haziran – Kasım 2024)

### Neden Haziran – Kasım 2024 (6 Ardışık Ay)?
* **Yüksek veri bütünlüğü:** Seçilen 6 aylık dönemde Temmuz, Eylül, Ekim ve Kasım 2024 **%100 tam saatli (`0` eksik saat)**; 6 aydaki toplam eksik saat oranı yalnızca **95 / 4.392 saat (%2,16)** seviyesindedir.
* **2 tam mevsim kapsamı:** **Yaz** (Haziran–Temmuz–Ağustos) ve **Sonbahar** (Eylül–Ekim–Kasım) dönemleri eksiksiz kapsanarak yaz tatili ile okul/iş sezonu geçişi doğrudan karşılaştırılabilir.
* **Büyük veri ölçeği:** **10.240.540 satır** ve **775,10 MB** ham CSV hacmi (812.753.062 bayt; bu günlükteki MB değerleri 1 MB = 1.048.576 bayt, yani MiB cinsindendir) ile yerel PySpark üzerinde paralel işleme, Parquet sıkıştırma ve hacim bazlı benchmark analizleri net biçimde gözlemlenir.

### Neden Tek Dev CSV Değil, Ayrı Aylık CSV'ler?
* Ham veriler sıkıştırılmadan ve birleştirilmeden `data/raw/YYYY-MM_ibb_trafik.csv` şeklinde **6 ayrı dosya** olarak tutulmuştur.
* **Gerekçeler:**
  1. Spark klasördeki tüm dosyaları paralel okur (`spark.read.csv("data/raw/*.csv", header=True, quote='"')`).
  2. Öğrenci 5'in hacim benchmark'ı için ay bazlı alt kümeler veriyi yeniden bölmeden seçilebilir (gerçekleşen ölçek **1 ay / 3 ay / tüm veri**: Adım 21).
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
| **Toplam** | **6 Aylık Dosya** | **Haz 2024 – Kas 2024** | **775,10 MB (0,76 GB)**¹ | **Şema 6 dosyada birebir aynı** |

**Ortak Sütun Şeması (8 Sütun):**
`DATE_TIME`, `LATITUDE`, `LONGITUDE`, `GEOHASH`, `MINIMUM_SPEED`, `MAXIMUM_SPEED`, `AVERAGE_SPEED`, `NUMBER_OF_VEHICLES`

¹ *Bu günlükteki tüm disk boyutları 1 MB = 1.048.576 bayt (MiB) ile hesaplanmıştır: 812.753.062 bayt = 775,10 MiB (ondalık birimle 812,75 MB).*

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

> **Ölçüm koşulları:** Her sorgu **tek kez** ölçülmüştür ve CSV dosyaları Parquet yazımı için hemen önce okunduğundan işletim sistemi önbelleğinde **sıcaktır**. Bu yüzden CSV süreleri iyimser, hızlanma oranları ise temkinli (alt sınır) okunmalıdır; diskten soğuk okumada CSV'nin farkı daha büyük çıkması beklenir. Tekrarlı (medyan) ölçümler Öğrenci 5'in 1 ay / 3 ay / tüm veri benchmark'ında yapıldı (Adım 21); orada da ısınma turu atıldığı için önbellek sıcaktır.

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
Çıktı: `data/processed/enriched_temporal.parquet` (**21 sütun**, 10.240.540 satır, 6 partition `2024-06`..`2024-11`, 0 null).

* **Türetilen 12 Sütun:** `year`, `month`, `day`, `hour`, `day_of_week` (ISO 1=Pazartesi..7=Pazar), `day_name`, `is_weekend`, `season`, `time_slot`, **`is_holiday`**, **`holiday_name`** (Kurban Bayramı 15–23 Haz, 15 Temmuz, 30 Ağustos, 29 Ekim), **`is_school_open`** (1–14 Haziran 2023-2024 eğitim yılının son iki haftası; 9 Eylül 2024-2025 açılışı, 11–15 Kasım ara tatil hariç).
* **İşlem Süresi & Boyut:** 12 sütun ekleme + Parquet yazma **11,30 sn** (+ özet sorgular 5,80 sn); disk boyutu `67,87 MB → 72,17 MB` (**+4,30 MB**).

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
* **Yaz vs. Sonbahar:** **Yaz (`57,12 km/s`, `105,26 araç`)** → **Sonbahar (`56,29 km/s`, `108,47 araç`)**.
* **Hafta İçi Resmi Tatil Etkisi:** Normal hafta içi (`119,10 araç`, `55,98 km/s`) ile kıyaslandığında **Kurban Bayramı (`72,96 araç` / -%38,7, `60,11 km/s`)**, **29 Ekim (`86,53` / -%27,3)**, **15 Temmuz (`89,18` / -%25,1)** ve **30 Ağustos (`92,49` / -%22,3)** günlerinde trafik belirgin biçimde düşmektedir.
* **Okul Etkisi (Tatilsiz Hafta İçi):** Okul kapalı (**56 gün**, `117,63 araç`, `56,25 km/s`) → Okul açık (**63 gün**, `120,40 araç`, `55,74 km/s`): okul açıkken **+%2,4 araç** ve **-0,51 km/s** hız. *(Önceki tanım 1–14 Haziran okul günlerini "kapalı" sayıyordu ve 65 / 54 gün ile `119,30 → 118,87 araç` gibi ters yönlü bir sonuç veriyordu; bkz. §12 Adım 15.)*

---

## 7. Adım 4 Ölçümleri: Geohash → İlçe / Yaka Uzamsal Eşleştirme (Sunum Verileri)

Script: `src/01_prep_eda/03_spatial_enrichment.py` | Ham metrik JSON: `report/01_step4_spatial_metrics.json`  
Çıktılar: `data/reference/geohash_lookup.parquet` ve `data/reference/geohash_lookup.csv` (2.462 benzersiz Geohash, 199 üst `GEOHASH_5` bölgesi).

* **Performans Süreleri:** Benzersiz Geohash çıkarımı **5,20 sn** → `shapely` spatial join **0,26 sn** → PySpark **Broadcast Join** ile 10,24 M satır üzerinde Yaka/İlçe agregasyonu **5,39 sn**.
* **Eşleştirme Dağılımı:**
  * Tam poligon içi (`exact`): **2.289 (%93,0)**
  * Kıyı yolu / Boğaz köprüsü (`<= 3 km` en yakın ilçe): **126 (%5,1)**
  * İstanbul il sınırı dışı (`> 3 km`, Kocaeli/Tekirdağ otoyol uzantıları): **47 (%1,9 — 192.499 satır, ort. 67,26 km/s)** *(Öğrenci 2 için uzamsal sınır bulgusu)*
  * Mesafe, nokta ve poligonlar noktanın enlemindeki yerel km düzlemine çevrilerek ölçülür. *(Önceki sürüm derece cinsinden mesafeyi tek bir `cos(enlem)` çarpanıyla km'ye çeviriyordu; kuzey–güney bileşeni ~%25 küçük ölçülüyordu ve 3 km'den uzak 5 Geohash (Silivri 3, Tuzla 2; 21.471 satır) ilçeye atanıyordu. Bkz. §12 Adım 16.)*
* **38/39 İlçe Kapsamı:** Sadece **Adalar** ilçesinde ölçüm noktası yoktur *(motorlu araç trafiği kapalı olduğu için — verinin gerçek dünya tutarlılığını kanıtlar)*.

### Yaka Bazlı Özet (6 Ay, 10,24 M Satır)
| Yaka | Geohash Sayısı | Satır Sayısı | Ort. Hız (km/s) | Ort. Araç |
| :--- | :---: | :---: | :---: | :---: |
| **Avrupa** | 1.514 | 6.298.969 | 57,32 | 98,93 |
| **Anadolu** | 901 | 3.749.072 | 55,12 | 121,14 |
| **İl Dışı Sınır (>3 km)** | 47 | 192.499 | 67,26 | 89,82 |

### En Yavaş 5 ve En Yoğun (Araç) 5 İlçe
* **En düşük ortalama hız (şehir içi yoğunluk):** Gaziosmanpaşa (`26,61 km/s`), Güngören (`27,24`), Şişli (`30,16`), Kadıköy (`30,70`), Beyoğlu (`31,82`).
* **En yüksek ortalama hız (otoyol/çevre yolu ağırlıklı):** Çatalca (`81,93 km/s`), Çekmeköy (`81,52`), Silivri (`80,99`), Şile (`78,07`), Büyükçekmece (`70,81`).
* **Hücre başına en yüksek araç sayısı:** Sultanbeyli (`238,66`), Bağcılar (`199,48`), Bayrampaşa (`185,45`), Bahçelievler (`183,58`), Esenyurt (`181,43`).

---

## 8. Adım 5 Ölçümleri: Uzamsal-Zamansal EDA ve Sunum Grafikleri (Öğrenci 1 Kapanış)

Script: `src/01_prep_eda/04_eda_plots.py` | Ham metrik JSON: `report/01_step5_eda_metrics.json`  
* **Performans:** 10,24 M satır üzerinden 4 tam-veri PySpark agregasyonu **24,36 sn** + 8 adet 300 DPI PNG grafik üretimi **5,07 sn**.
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

## 9. Öğrenci 2 — Veri Kalite Analizi ve Temizleme (6 Aylık Kapsam)

### 9.1. Adım 1: Yapısal Tutarlılık ve Uzamsal Sınır Denetimi
Script: `src/02_data_quality/01_structural_spatial_audit.py` | Ham metrik JSON: `report/02_step1_structural_metrics.json`  
* **İşlem Süresi:** 10.240.540 satır tam denetimi **34,63 sn** (PySpark).
* **Yapısal Bütünlük:** `NULL` = **0**, yinelenen `(DATE_TIME, GEOHASH)` = **0**, negatif hız = **0**, `MIN > MAX` veya `AVG` aralık dışı = **0**, `VEHICLES <= 0` = **0**, bozuk Geohash uzunluğu = **0**.
* **İlk Sinyal — Uç Hız Tavanları:** `MINIMUM_SPEED == 0` (**8 kayıt**), `MAXIMUM_SPEED` tavanı **255 km/s** *(8-bit üst sınır / GPS sıçrama sinyali)*, `AVERAGE_SPEED` tavanı **207 km/s** (Haziran 2024).
* **Uzamsal Sınır Denetimi:**
  * Tam poligon içi (`exact`): **2.289** Geohash — `9.539.743` satır (**%93,16**)
  * Kıyı yolu / Boğaz köprüsü (`<= 3 km`): **126** Geohash — `508.298` satır (**%4,96**)
  * **İstanbul il sınırı dışı (`> 3 km`, en uzak `9,74 km`):** **47** Geohash — `192.499` satır (**%1,88**, ort. hız `67,26 km/s` — batıda Tekirdağ/Çorlu `lon ~27.97`, doğuda Kocaeli/Gebze `lon ~29.43` otoyol taşmaları).

### 9.2. Adım 2: Örtük Eksik Kayıt ve Sistemik Kesinti Analizi
Script: `src/02_data_quality/02_missing_panel_analysis.py` | Ham metrik JSON: `report/02_step2_missing_metrics.json` (183 günlük kapsam + 24 saat + 38 ilçe eksiklik verileri dahil)  
* **İşlem Süresi:** **23,32 sn** (PySpark).
* **Sistemik Saat Kesintileri (`95 / 4.392` saat = `%2,16` — 6 kesinti bloğu):**
  * **Haziran 2024 (72 saat):** `14 Haziran` tam gün (24s) + `25–26 Haziran` iki tam gün (48s).
  * **Ağustos 2024 (23 saat):** `7, 8, 9, 10 Ağustos` akşam saatleri (`17:00–23:00` aralığında sırasıyla 6, 4, 7, 6 saat).
  * **Temmuz, Eylül, Ekim, Kasım 2024:** **0 sistemik kesinti**.
* **Zaman-Mekân Izgara Tamlığı (`GEOHASH × Saat`):**
  * Aktif 4.297 saat bazında: `338.674` örtük eksik hücre-saat (**%3,20**).
  * Tam takvim (4.392 saat) bazında: `572.564` toplam eksik hücre-saat (**%5,30**).
  * 2.462 hücrenin **2.028'i (%82,4) ≥%99 dolu** (medyan `4.295 / 4.297`); 58 hücre <%50 kapsamda.
* **Eksiklerin Yapısal Nedeni (MNAR Kanıtı):**
  * En yüksek eksik saatler **03:00 (`%7,55`)**, **04:00 (`%6,95`)**, **02:00 (`%6,46`)** iken gündüz **14:00 (`%2,11`)** ve **11:00 (`%2,11`)**'in 3,5 katıdır.
  * En yüksek eksik ilçeler arasında kırsal/ormanlık **Şile (`%11,71`)**, **Sarıyer (`%7,80`)** ve **Arnavutköy (`%5,01`)** öne çıkarken (sıralamada Beylikdüzü `%6,66` ve Sultanbeyli `%5,81` de Arnavutköy'ün üstündedir) yoğun merkezler **Bahçelievler (`%0,020`)**, **Gaziosmanpaşa (`%0,026`)**, **Şişli (`%0,028`)** %99,97+ doludur. *(Örtük eksikler gece kırsal hücrelerden araç geçmemesinden kaynaklı MNAR yapıdadır.)*
* **Gizli Kısmi Kesintiler (Satır Var, Veri Yarım):** Bazı saatlerde satırlar mevcut ama veri akışı yarım kalmış; araç sayısı ya da hücre sayısı çökmüş. Bu satırlar NULL/aralık/mantık kontrollerinden geçtiği için yalnızca saat düzeyinde yakalanabilir. Tespit kuralı `src/partial_hours.py` içindedir (resmi tatil saatleri hariç, çünkü tatildeki düşüş gerçek trafiktir):
  * **collapse:** toplam araç hacmi aynı (haftanın günü, saat) medyanının %25'inden az **veya** hücre sayısı aynı saat medyanının %50'sinden az.
  * **edge:** bir kesinti ya da collapse saatine bitişik (±1 saat) ve hacim oranı %50'den az (akışın kesintiye girerken/çıkarken yarım kalan saati).
  * **Sonuç: 9 saat** (7 collapse + 2 edge), il içinde **16.160 satır**:

| Saat | Kural | Hücre | Toplam araç | Hacim / normal |
| :-- | :-: | :-: | :-: | :-: |
| 2024-08-07 17:00 | collapse | 2.360 | 96.339 | %23,7 *(18:00 kesintisinin girişi)* |
| 2024-10-10 09:00 | edge | 2.371 | 156.845 | %42,6 |
| 2024-10-10 10:00 | collapse | **35** | 275 | %0,1 *(fiilen 96. kesinti saati)* |
| 2024-11-03 05:00 | collapse | 1.475 | 6.320 | %6,8 |
| 2024-11-06 12:00 | collapse | 2.307 | 52.433 | %14,7 |
| 2024-11-06 13:00 | edge | 2.374 | 109.608 | %31,6 |
| 2024-11-11 21:00 | collapse | 1.535 | 4.936 | %2,1 |
| 2024-11-26 22:00 | collapse | 2.256 | 40.533 | %18,7 |
| 2024-11-30 02:00 | collapse | 1.750 | 8.187 | %9,2 |

  *Kanıt: aynı hücreler kendileriyle karşılaştırıldığında da düşüş görülür. Örn. 11-11 21:00'da en yoğun hücre (Pendik `sxkbgk`) bir saat önce 809, bir saat sonra 472, bir hafta önce 588 araç taşırken o saatte 20 araç gösterir. Hız sütunu bu saatlerde normal göründüğü için hız tabanlı kontroller sorunu yakalamaz. Tatil hariç tutulmasaydı Kurban Bayramı'nın ilk sabahı (17 Haziran 06:00) yanlışlıkla bayraklanırdı.*

### 9.3. Adım 3: GPS Hız Sıçraması, Aykırı Değer ve Düşük Örneklem Gürültüsü
Script: `src/02_data_quality/03_gps_anomaly_noise.py` | Ham metrik JSON: `report/02_step3_anomaly_metrics.json`  
* **İşlem Süresi:** **33,76 sn** (10,24 M satır + `Window(GEOHASH, hour)` sapma hesabı).
* **GPS Hız Sıçramaları ve Spread Anomalileri:**
  * `MAXIMUM_SPEED > 150`: **1.136.240 (%11,10)** | `> 180`: **141.135 (%1,38)** | `> 200`: **17.450 (%0,17)** | `> 220`: **2.532 (%0,025)**
  * `AVERAGE_SPEED > 130`: **2.609 (%0,025)** | `> 150`: **342 (%0,003)**
  * Aşırı hız aralığı (`MAX - MIN > 120`): **1.239.863 (%12,11)** | `> 150`: **177.434 (%1,73)** (ortalama spread: `79,39 km/s`).
  * `MAX > 200` anomalilerinin en yoğun olduğu ilçeler Kuzey Marmara / TEM otoyol geçişleri: **Çatalca (`%0,55`)**, **Çekmeköy (`%0,47`)**, **Arnavutköy (`%0,41`)**, **Beykoz (`%0,38`)**.
* **Düşük Örneklem Gürültüsü (İstatistiksel Kanıt):**
  * `1 araç` (`185.580` satır, `%1,81`): Hücrenin kendi saatlik ortalamasından sapma (MAE) = **`11,24 km/s`**, `AVG > 130` oranı **`%0,899`**, `AVG < 10` oranı **`%1,360`**.
  * `2–5 araç` (`618.555` satır, `%6,04`): Sapma (MAE) = **`7,05 km/s`**, `AVG > 130` oranı `%0,131`.
  * `51–100 araç` (`2.055.053` satır, `%20,07`): Sapma (MAE) = **`3,03 km/s`** (**3,7× daha kararlı**), `AVG > 130` oranı **`%0,000`**.
  * Toplam düşük örneklemli kayıt (`<= 5` araç): **804.135 satır (%7,85)** — `AVG > 130` uç değerlerinin neredeyse tamamı bu gruptan kaynaklanmaktadır.

### 9.4. Adım 4: Temizleme, Kalite Bayraklama ve 3 Senaryolu Imputation Doğrulaması
Script: `src/02_data_quality/04_clean_and_impute.py` | Ham metrik JSON: `report/02_step4_cleaning_metrics.json`  
Çıktı: `data/processed/cleaned_traffic.parquet` (**10.048.041 satır**, **32 sütun**, 6 partition `2024-06`..`2024-11`, **122,26 MB**, temizleme + yazma süresi **40,65 sn**, **0 sentetik satır**).

> **Önemli Metodoloji: Doldurmama Kararı ve İki Ayrı Gerekçesi:** `cleaned_traffic.parquet` içine **sentetik doldurulmuş satır YAZILMAMIŞTIR** (`synthetic_rows_added = 0`). İki tür boşluk vardır ve gerekçeleri farklıdır:
>
> | Boşluk | Büyüklük | Neden oluşur | Karar |
> | :--- | :---: | :--- | :--- |
> | **(a) Sistemik kesinti saatleri** | **95 saat** (14 Haz 24s, 25–26 Haz 48s, 7–10 Ağu akşamları 23s) + §9.2'deki **9 gizli kısmi kesinti saati** | Tüm şehir aynı anda ölçüm dışı kalmıştır: veri toplama kesintisidir, **MNAR değildir**. | Doldurulmaz. 72 saatlik tam gün bloklarını 2.400 hücre için ortalamayla doldurmak veri uydurmak olur. Boşluk olarak bırakılır (kısmi saatler `is_partial_hour` ile bayraklanır), modellemede maskelenir. |
> | **(b) Hücre boşlukları** | **338.674 hücre-saat** (aktif saatlerin %3,20'si) | Gece/kırsal hücrelerden araç geçmemiştir (**MNAR**, §9.2). | Doldurulmaz. Araç yokken hız tanımsızdır; ortalamayla doldurmak gece ve kırsal trafiği olduğundan yoğun gösterir. |
>
> Aşağıdaki 3 senaryolu imputation testi **yalnızca bir yöntem karşılaştırmasıdır**: tahminler hiçbir dosyaya yazılmaz ve `cleaned_traffic.parquet`'i değiştirmez.

* **Uygulanan Temizleme Kuralları:**
  1. İstanbul il sınırı dışı (`SIDE == 'Il Disi'`) **192.499 satır (%1,88)** ana analiz setinden çıkarıldı.
  2. GPS hız sıçraması kırpma (winsorization): `CLEAN_MAX_SPEED <= 180 km/s`, `CLEAN_AVG_SPEED <= 130 km/s`, `CLEAN_MIN_SPEED >= 1 km/s` (ham sütunlar korunarak `143.298` kayıt kırpıldı).
  3. Kalite bayrakları eklendi: `is_speed_clipped`, `is_low_sample` (`veh <= 5`), `is_partial_hour` (§9.2'deki 9 gizli kısmi kesinti saati), `quality_tier`. `PARTIAL_HOUR` katmanı diğer katmanlardan önce gelir; bu satırlar tutulur ama imputation testinde ve modellemede hedef/lag kaynağı olarak kullanılmaz.

#### Temizlik Öncesi vs. Sonrası Karşılaştırma
| Metrik | Temizlik Öncesi (Ham) | Temizlik Sonrası (`cleaned_traffic`) |
| :--- | :---: | :---: |
| **Satır Sayısı** | 10.240.540 | **10.048.041** *(il dışı -%1,88, sentetik satır: 0)* |
| **`AVERAGE_SPEED` (Ort / Max)** | 56,70 / **207 km/s** | 56,50 / **130 km/s** |
| **`MAXIMUM_SPEED` (Ort / Max)** | 102,21 / **255 km/s** | 101,87 / **180 km/s** |
| **`MINIMUM_SPEED` (Min)** | 0 km/s | **1 km/s** |
| **`HIGH` Kalite Oranı** | — | **%90,59** (`9.102.404` satır, ort. hız `55,59 km/s`) |
| **`LOW_SAMPLE` (`veh <= 5`)** | — | %7,83 (`786.279` satır) |
| **`CLIPPED`** | — | %1,40 (`140.576` satır) |
| **`PARTIAL_HOUR` (gizli kısmi kesinti)** | — | **%0,16** (`16.160` satır) |
| **`LOW_SAMPLE_AND_CLIPPED`** | — | %0,03 (`2.622` satır) |

#### 3 Senaryolu × 2 Hedefli Imputation Doğrulama Testi (49,88 sn)
*(Yöntem A: Basit `GEOHASH` Ortalaması vs. Yöntem B: `(GEOHASH, is_weekend, is_holiday, hour)` Uzamsal-Zamansal Ortalama. `is_partial_hour` satırları eğitim ve testten çıkarılır. Test yalnızca karşılaştırmadır; tahminler hiçbir yere yazılmaz.)*

| Senaryo | Test Satırı | Hız MAE (A → B) | Hız İyileşme | Araç MAE (A → B) | Araç İyileşme |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **1. Rastgele %2 (MCAR — İyimser)** | 201.880 | `5,79 → 3,72 km/s` | **-%35,71** | `45,73 → 16,00` | **-%65,01** |
| **2. 48s Blok Kesinti (15–16 Eki)** | 112.241 | `6,16 → 3,32 km/s` | **-%46,11** | `59,11 → 16,81` | **-%71,56** |
| **3. Gece 00–05 & Kırsal (MNAR)** | 11.230 | `7,66 → 5,42 km/s` | **-%29,21** | `36,20 → 5,50` | **-%84,81** |

### 9.5. Adım 5: Veri Kalitesi Sunum Grafikleri (`report/figures/02_dq_*.png`)
Script: `src/02_data_quality/05_dq_plots.py` (`1,73 sn`) | Metrik: `report/02_step5_plots_metrics.json`
1. `02_dq_missing_timeline.png` — 6 aylık sistemik saat kesintileri zaman çizelgesi (14 Haz 24s, 25–26 Haz 48s, 7–10 Ağu 23s)
2. `02_dq_missing_by_hour_district.png` — Saate (03:00 %7,55 vs 14:00 %2,11) ve ilçeye (Şile %11,71) göre örtük eksik oranları
3. `02_dq_speed_anomalies.png` — GPS hız sıçrama/spread eşik oranları ve `MAX > 200` en yüksek 10 ilçe
4. `02_dq_low_sample_noise.png` — Araç sayısına göre hücre-saat sapması (`1 araç: 11,24` vs `51–100: 3,03 km/s`) ve uç hız patlaması
5. `02_dq_before_after_cleaning.png` — 3 senaryolu (MCAR / 48s Blok / Gece-Kırsal MNAR) Hız & Araç MAE imputation karşılaştırması
6. `02_dq_holiday_school_impact.png` — Kurban Bayramı (`-%38,7`), 29 Ekim, 15 Temmuz ve 30 Ağustos hafta içi trafik etkisi

---

## 10. Görselleştirme Stratejisi ve GitHub Çalışma Planı

### Rapor/Slayt vs. Web Uygulaması (Öğrenci 5) Ayrımı
* **Rapor ve Slaytlar (Word/PDF/PPTX):** Her öğrencinin ürettiği yüksek çözünürlüklü (300 DPI) statik PNG grafikleri (`report/figures/`) kullanılır.
* **Web Sunum Sitesi (`web/`):** Statik PNG fotoğraflar yerine, her öğrencinin ürettiği hafif özet veri dosyalarından (`report/*.json` → `web/src/content/*.json`) beslenen **etkileşimli slaytlar (React + Vite + Tailwind)** kullanılır; her öğrencinin kendi paneli vardır. Site 10,24 M satırı canlı taramaz: özetler önceden hesaplandığı için çevrimdışı ve anında çalışır. Öğrenci 5 paneli performans karşılaştırmasıdır (Adım 21).

### 5 Öğrenci GitHub Commit Planı
Her öğrenci kendi modülünü tamamladıktan sonra GitHub'a **kendi ayrı commit'ini** atarak ilerler:
1. **Commit 1 — Öğrenci 1:** `src/spark_session.py`, `scripts/download_ibb_traffic.ps1`, `src/01_prep_eda/`, `data/reference/`, `report/01_*.json`, `report/figures/01_eda_*.png`, `requirements.txt`, `VERI_GUNLUGU.md`
2. **Commit 2 — Öğrenci 2:** `src/02_data_quality/`, kalite raporu metrikleri (`report/02_*.json`), kalite grafikleri (`report/figures/02_dq_*.png`), `VERI_GUNLUGU.md` güncellemesi
3. **Commit 3 — Öğrenci 3:** `src/03_spark_analysis/`, yoğunluk/darboğaz özet çıktıları (`data/outputs/03_*.parquet`, `report/03_*.json`), grafikler, `VERI_GUNLUGU.md` güncellemesi
4. **Commit 4 — Öğrenci 4:** `src/04_modeling/`, model metrikleri ve tahmin özetleri (`data/outputs/04_*.parquet`, `report/04_*.json`), grafikler, `VERI_GUNLUGU.md` güncellemesi
5. **Commit 5 — Öğrenci 5:** `src/05_performance/` (1 ay / 3 ay / tüm veri performans benchmark'ı ve sunum verisi), benchmark sonuçları (`report/05_benchmark.json`), sunum paneli (`web/src/components/Ogrenci5.jsx`, `web/src/content/ogrenci5.json`), `VERI_GUNLUGU.md` final güncellemesi

> **GitHub Boyut Notu (`.gitignore`):** `data/raw/*.csv` (775 MB), `data/processed/*.parquet` (~262 MB: base 67,87 + enriched 72,17 + cleaned 122,26 MB), `.venv/` ve `tools/hadoop/` GitHub'ın 100 MB dosya limitini aşacağı için `.gitignore` ile hariç tutulmuştur. Repoya yalnızca kodlar, hafif referans/özet dosyaları, metrik JSON'ları ve dokümantasyon commit edilir.

### Yeni Ekip Üyeleri (Öğrenci 3, 4, 5) ve AI Asistanları İçin İlk Kurulum Notu
Bu repoyu yeni bir bilgisayarda `git clone` / `git pull` yaptıktan sonra `data/reference/` ve `report/*.json` dosyaları hazırdır; ancak **`data/processed/cleaned_traffic.parquet` (`122 MB`)** `.gitignore` nedeniyle repoda bulunmaz. Çalışmaya başlamadan önce aşağıdaki kurulum adımlarını sırayla çalıştırarak veriyi yerel bilgisayarınızda otomatik üretin (~2 dk):

```powershell
# 1. Sanal ortam ve paketler (Python 3.12 + Java 17 LTS gereklidir; surumler requirements.txt'te sabit)
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
$env:JAVA_HOME = "C:\...\jdk-17..."   # JDK 17 klasoru (Java 8 ile pyspark 4 calismaz)
# PATH'te "Program Files (x86)" gibi parantezli klasorler varsa spark-submit.cmd sessizce cikar ve
# pyspark sonsuza kadar bekler; pipeline'i bu oturumda kisa bir PATH ile calistirin:
$env:PATH = "$env:JAVA_HOME\bin;C:\Windows\system32;C:\Windows;C:\Windows\System32\WindowsPowerShell\v1.0\"

# 2. Windows icin Spark winutils.exe + hadoop.dll (tools/hadoop/bin/)
New-Item -ItemType Directory -Force -Path "tools\hadoop\bin" | Out-Null
curl.exe -fL -sS -o "tools\hadoop\bin\winutils.exe" "https://raw.githubusercontent.com/cdarlint/winutils/master/hadoop-3.3.6/bin/winutils.exe"
curl.exe -fL -sS -o "tools\hadoop\bin\hadoop.dll" "https://raw.githubusercontent.com/cdarlint/winutils/master/hadoop-3.3.6/bin/hadoop.dll"

# 3. 6 aylik ham veriyi (Haz-Kas 2024, 775 MB) indir ve cleaned_traffic.parquet uret
powershell -ExecutionPolicy Bypass -File scripts\download_ibb_traffic.ps1
.\.venv\Scripts\python.exe src\01_prep_eda\01_csv_to_parquet.py
.\.venv\Scripts\python.exe src\01_prep_eda\02_temporal_features.py
.\.venv\Scripts\python.exe src\02_data_quality\04_clean_and_impute.py
```

Bu komutlar tamamlandığında **Öğrenci 3 ve 4** doğrudan `spark.read.parquet("data/processed/cleaned_traffic.parquet")` (`10.048.041` satır, **32 sütun**, 6 partition `2024-06`–`2024-11`) ile çalışmaya başlayabilir.

### Öğrenci 4 (Modelleme) İçin Kritik Zaman Serisi & `lag` Sözleşmesi
`cleaned_traffic.parquet` yalnızca gerçek gözlemleri içerir (95 sistemik kesinti saati ve 338.674 MNAR gece/kırsal hücre boşluğu için sentetik satır eklenmemiştir; gerekçeler §9.4). Bu nedenle Öğrenci 4 gecikme (`lag`) özellikleri üretirken **doğrudan satır sırasına göre `lag(1)` almamalıdır** (aksi halde 14 Haziran 24s / 25–26 Haziran 48s kesintilerinde `lag(1)` 1–3 gün öncesini getirir!).

**Ölçülen etki (temiz veri, 10.048.041 satır, aynı `GEOHASH` içinde bir önceki gözleme bakılarak):**

| Durum | Önceki gözlemi tam 1 saat önce **olmayan** satır | Bunlardan önceki gözlemi **24 saatten eski** olan |
| :--- | :---: | :---: |
| Tüm satırlar | **119.703** (%1,19) | **5.921** |
| `is_partial_hour` satırları çıkarıldıktan sonra (önerilen kullanım) | **128.777** (%1,28) | **5.922** |

Naif `lag(1)` bu satırlarda yanlış saatin değerini getirir. Aşağıdaki zaman farkı kontrolü bu satırlarda `lag_1h_*` değerini `NULL` yapar.

**Zorunlu PySpark Kontrolü (Zaman Farkı Doğrulamalı `lag` veya Tam Saat Izgarası):**
```python
from pyspark.sql import Window, functions as F

w = Window.partitionBy("GEOHASH").orderBy("DATE_TIME")
ts = F.unix_timestamp("DATE_TIME")

df_feat = (
    df.withColumn("prev_ts", F.lag(ts, 1).over(w))
      .withColumn("lag_1h_speed", F.when(ts - F.col("prev_ts") == 3600, F.lag("CLEAN_AVG_SPEED", 1).over(w)))
)
```
*(Alternatif: `GEOHASH × 4.392 saat` tam iskelet ızgarası kurulup `left join` sonrası `lag(1)`, `lag(24)`, `lag(168)` hesaplanmalı ve eğitim yalnızca gözlenen satırlarla yapılmalıdır. Ayrıca yeni eklenen `is_holiday` ve `is_school_open` özellikleri modele doğrudan dahil edilmelidir.)*

**Kısmi kesinti saatleri:** `is_partial_hour == True` olan satırlar (9 saat, 16.160 satır) eğitim/test hedefi olarak kullanılmaz ve `lag`/rolling kaynağı olarak da alınmaz. Bu satırları `lag`'den önce tamamen çıkarmak, yukarıdaki zaman farkı kontrolü sayesinde onları kesinti saati gibi davrandırır.

---

## 11. 5 Öğrenci İş Bölümü Özeti

1. **Öğrenci 1 (Veri Hazırlama & EDA):** 6 aylık CSV → Partitioned Parquet dönüşümü, zamansal özellikler, Geohash → İlçe/Yaka lookup tablosu, uzamsal-zamansal EDA.
2. **Öğrenci 2 (Veri Kalitesi):** 6 aylık örtük eksik ızgara analizi (Haziran/Ağustos kesintileri dahil), GPS hız anomalileri, düşük örneklem analizi, temizleme/imputation pipeline'ı (`cleaned_traffic.parquet`).
3. **Öğrenci 3 (Spark Yoğunluk Analizi):** Serbest akış hızına göre Yoğunluk İndeksi, ilçe/yaka/zaman dilimi darboğazları, pik saat ve koridor yayılım analizleri.
4. **Öğrenci 4 (Tahmin Modeli):** Zaman bazlı train/test ayrımı, lag/rolling/komşu özellikleri ile hız/yoğunluk/seyahat süresi tahmin modelleri (`RMSE`, `MAE`, `R²`).
5. **Öğrenci 5 (Performans Benchmark'ı):** 1 ay / 3 ay / tüm veri üzerinde Pandas vs. PySpark ve CSV vs. Parquet süre ve tepe bellek karşılaştırması (okuma, ısı haritası agregasyonu (groupby), join, window, uçtan uca), Spark shuffle ayarının A/B ölçümü ve web sunum paneli.

---

## 12. İşlem Geçmişi (Log)

* **Adım 1 — Ham Veri Toplama & Standardizasyon:** İBB CKAN API üzerinden `scripts/download_ibb_traffic.ps1` ile **Haziran – Kasım 2024 (6 ay, 775,10 MB)** ham CSV verileri `data/raw/YYYY-MM_ibb_trafik.csv` formatında toplandı; şema tutarlılığı ve Temmuz 2024 tırnak formatı değişikliği doğrulandı.
* **Adım 2 — Ortam & Klasör İskeleti:** Proje klasörleri, `.venv` (`pyspark 4.3.0`, `pyarrow`, `pandas`, `matplotlib`, `seaborn`, `shapely`), Windows `tools/hadoop/bin/` ve ortak `src/spark_session.py` kuruldu.
* **Adım 3 — CSV → Partitioned Parquet Dönüşümü & Benchmark:** `src/01_prep_eda/01_csv_to_parquet.py` ile 10.240.540 satır 14,29 sn'de 6 partition (`2024-06`–`2024-11`) olarak `base_traffic.parquet` içine yazıldı. Boyut 775,10 MB → 67,87 MB (%91,24 / 11,42× küçülme); tek ay filtresinde (`2024-11`) 11,61×, kolon agregasyonunda 2,60× hızlanma ölçüldü.
* **Adım 4 — Zamansal Özellik Türetme:** `src/01_prep_eda/02_temporal_features.py` ile 9 zamansal sütun 12,18 sn'de eklendi (`enriched_temporal.parquet`, 70,13 MB, 0 null, 6 partition). Yaz (`57,12 km/s`) → Sonbahar (`56,29 km/s`) geçişi ölçüldü. *(İlk sürümün ölçümü. Adım 12 ile sütun sayısı 12 oldu; güncel süre ve boyut §6'dadır.)*
* **Adım 5 — Uzamsal Eşleştirme:** İstanbul 39 ilçe GeoJSON ile `src/01_prep_eda/03_spatial_enrichment.py` çalıştırıldı. 2.462 Geohash 0,27 sn'de eşleştirildi (2.289 tam, 131 kıyı/köprü, 42 il dışı sınır; Adalar hariç 38 ilçe). PySpark Broadcast Join (4,00 sn) ile 10,24 M satırın Yaka/İlçe özetleri çıkarıldı ve `geohash_lookup.parquet/.csv` güncellendi. *(İlk sürümün ölçümü. Adım 16 km düzeltmesiyle 2.289 / 126 / 47 oldu; bkz. §7.)*
* **Adım 6 — Uzamsal-Zamansal EDA ve 8 Sunum Grafiği (Öğrenci 1 TAMAMLANDI):** `src/01_prep_eda/04_eda_plots.py` ile 10,24 M satır üzerinden 26,82 sn Spark agregasyonu + 3,78 sn çizimle 8 adet 300 DPI PNG grafik `report/figures/` klasörüne üretildi. Hafta içi en yavaş saat 18:00 (`52,10 km/s`), en yoğun araç saati 07:00 (`178,41 araç`) olarak tespit edildi.
* **Adım 7 — Yapısal Tutarlılık ve Uzamsal Sınır Denetimi (Öğrenci 2 / Adım 1):** `src/02_data_quality/01_structural_spatial_audit.py` ile 10,24 M satır 30,99 sn'de denetlendi (`02_step1_structural_metrics.json`). Doğrudan `NULL`, tekrar ve mantık hatası `0`; `MINIMUM_SPEED == 0` 8 kayıt, `MAXIMUM_SPEED` tavanı `255 km/s`, `AVERAGE_SPEED` tavanı `207 km/s` ve il sınırı dışı `42` Geohash (`171.028` satır, en uzak `8,75 km`) tespit edildi. *(İlk sürümün ölçümü. Adım 16 ile 47 Geohash, 192.499 satır, en uzak 9,74 km oldu; bkz. §9.1.)*
* **Adım 8 — Örtük Eksik Kayıt ve Kesinti Analizi (Öğrenci 2 / Adım 2):** `src/02_data_quality/02_missing_panel_analysis.py` (24,09 sn) ile 95 eksik saatin 6 kesinti bloğu (14 Haz 24s, 25–26 Haz 48s, 7–10 Ağu akşamları 23s) ve aktif saatlerde `338.674` (%3,20) örtük ızgara boşluğu çıkarıldı (`02_step2_missing_metrics.json`). Eksiklerin gece 02–04 (%6,5–7,6) ve kırsal ilçelerde (Şile %11,71 vs. Bahçelievler %0,02) yoğunlaştığı (MNAR) kanıtlandı.
* **Adım 9 — GPS Hız Sıçraması ve Düşük Örneklem Gürültüsü (Öğrenci 2 / Adım 3):** `src/02_data_quality/03_gps_anomaly_noise.py` (32,48 sn) ile `MAX > 200` (`17.450` kayıt), `AVG > 130` (`2.609` kayıt) ve `<= 5` araçlık `804.135` (%7,85) düşük örneklemli kayıt analiz edildi (`02_step3_anomaly_metrics.json`). `1 araç` grubunun hücre-saat sapmasının (`11,24 km/s`), `51–100 araç` grubunun (`3,03 km/s`) **3,7 katı** olduğu kanıtlandı.
* **Adım 10 — Temizleme, Bayraklama ve Imputation Doğrulaması (Öğrenci 2 / Adım 4):** `src/02_data_quality/04_clean_and_impute.py` (38,95 sn) ile `data/processed/cleaned_traffic.parquet` (10.069.512 satır, 28 sütun, 119,03 MB, 6 partition) üretildi (`02_step4_cleaning_metrics.json`). %90,71 `HIGH` kalite oranı elde edildi; %2 maskeleme testinde (`202.144` satır) uzamsal-zamansal doldurma, basit ortalamaya göre MAE'yi **%34,49** (`5,79 → 3,79 km/s`), RMSE'yi **%28,02** (`8,39 → 6,04 km/s`) düşürdü. *(İlk sürümün ölçümü. Adım 12–16 ile sütun sayısı, boyut, süre ve imputation sonuçları değişti; güncel değerler §9.4'tedir.)*
* **Adım 11 — Veri Kalitesi Sunum Grafikleri (Öğrenci 2 / Adım 5 — TAMAMLANDI):** `src/02_data_quality/05_dq_plots.py` (2,74 sn) ile 6 adet 300 DPI PNG grafik (`report/figures/02_dq_*.png`) üretildi.
* **Adım 12 — Model Öncesi Teknik İnceleme Düzeltmeleri (Öğrenci 1 & 2 Final):** `02_temporal_features.py`'ye `is_holiday`, `holiday_name`, `is_school_open` eklendi (Kurban Bayramı'nda hafta içi araç hacmi -%38,7); `04_clean_and_impute.py` 31 sütunlu `cleaned_traffic.parquet` (0 sentetik satır, MNAR politikası) ve 3 senaryolu (MCAR / 48s Blok / Gece-Kırsal) × 2 hedefli (Hız + Araç) imputation testiyle yenilendi; `02_dq_before_after_cleaning.png` güncellendi, `02_dq_holiday_school_impact.png` eklendi ve Öğrenci 4 için `lag` zaman farkı sözleşmesi belgelendi.
* **Adım 13 — Gizli Kısmi Kesinti Tespiti (Öğrenci 5 doğrulamasından):** Ham CSV'lerin bağımsız (pandas) yeniden işlenmesiyle, satırı olan ama veri akışı yarım kalmış 9 saat bulundu (§9.2). Ortak kural `src/partial_hours.py` olarak eklendi; `02_missing_panel_analysis.py` bu saatleri `partial_outage_hours` başlığıyla JSON'a yazar, `04_clean_and_impute.py` `is_partial_hour` sütununu ve `PARTIAL_HOUR` kalite katmanını ekler (32 sütun) ve bu satırları imputation testinden çıkarır. Saat tespiti Spark tarafında metne çevrilerek yapılır, driver saat diliminden etkilenmez. **Spark ile yeniden çalıştırma bekliyor:** `02_step2` ve `02_step4` JSON'ları, Parquet boyutu, süreler ve MCAR senaryosu sayıları bu çalıştırmayla güncellenecek. Bu günlükteki satır ve katman sayıları pandas ile hesaplandı.
* **Adım 14 — Doldurmama Gerekçesinin Düzeltilmesi (Öğrenci 5 doğrulamasından):** Doldurmama kararı aynı kaldı (`synthetic_rows_added = 0`), ama gerekçesi yanlış yazılmıştı: 95 eksik saat de "MNAR" diye açıklanıyordu. Bu saatler tüm şehrin aynı anda ölçüm dışı kaldığı **sistemik kesintilerdir**; MNAR yalnızca 338.674 hücre boşluğu için geçerlidir. `04_clean_and_impute.py` içindeki `imputation_policy` metin yerine `systemic_outage_hours` / `cell_gaps` / `imputation_test` alanlı bir nesne oldu (§9.4 kutusu da iki gerekçeye bölündü). 3 senaryolu testin yalnızca yöntem karşılaştırması olduğu ve tahminlerin dosyaya yazılmadığı açıkça belirtildi. Öğrenci 4 `lag` sözleşmesine naif `lag(1)`'in bozulduğu satır sayıları eklendi (119.747 / 5.931; kısmi saatler çıkarılınca 128.840 / 5.932; pandas ile ham CSV'lerden hesaplandı). Hiçbir veri sayısı değişmedi; JSON'daki yeni alan yapısı bir sonraki Spark çalıştırmasıyla yazılacak.
* **Adım 15 — `is_school_open` Haziran Düzeltmesi (Öğrenci 5 doğrulamasından):** 2023-2024 eğitim yılı **14 Haziran 2024 Cuma** bittiği halde `02_temporal_features.py` 9 Eylül'den önceki tüm günleri "okul kapalı" sayıyordu; 3–14 Haziran'daki 9 okul günü yanlış etiketliydi ve okul açıkken trafik *daha az* görünüyordu. Tanıma `DATE <= 2024-06-14` eklendi. Tatilsiz hafta içi karşılaştırması Spark ile ham CSV'ler üzerinde doğrulandı: eski tanım kayıtlı sonuçları birebir verdi (65 / 54 gün, `56,14 → 55,78 km/s`); yeni tanım 56 kapalı / 63 açık gün, `117,63 → 120,40 araç` (**+%2,4**), `56,25 → 55,74 km/s`. Bu sütun `enriched_temporal.parquet` ve `cleaned_traffic.parquet`'e geçtiği için **Spark ile yeniden çalıştırma bekliyor:** `01_step3_temporal_metrics.json` (`by_school_open_weekday_non_holiday`) bu çalıştırmayla güncellenecek. Diğer hiçbir script `is_school_open`'ı hesaba katmadığı için başka metrik değişmez; yalnızca sütun içeriği düzelir.
* **Adım 16 — İlçe Eşleştirmesinde km Hesabı Düzeltmesi (Öğrenci 5 doğrulamasından):** `03_spatial_enrichment.py` en yakın ilçe mesafesini derece cinsinden ölçüp tek bir `111,32 × cos(enlem)` çarpanıyla km'ye çeviriyordu; bu yalnızca doğu–batı yönü için doğrudur, kuzey–güney bileşeni ~%25 küçük çıkıyordu ve "3 km eşiği" gerçekte 3 km değildi. Artık nokta ve poligonlar noktanın enlemindeki yerel km düzlemine (WGS84 derece–km serisi) çevrilip `shapely` ile ölçülüyor (`distance_km`, `NEAREST_MAX_KM = 3.0`). Sonuç: `exact 2.289 / nearest 126 / outside 47` (önce 131 / 42). 3 km'den uzak 5 Geohash il dışına alındı: `sx7ck9`, `sx7ckc`, `sx7fv7` (Silivri) ve `sxkbm7`, `sxkbmk` (Tuzla), toplam **21.471 satır**. İl dışı satır **171.028 → 192.499** (%1,88), temiz veri **10.069.512 → 10.048.041** satır. Düzeltilmiş fonksiyonlar 2.462 Geohash'in tamamında çalıştırıldı, yalnızca bu 5 hücre değişti; yaka tablosu Spark ile ham CSV'ler üzerinden yeniden hesaplandı (§7), kısmi saat satırları (16.160) ve `lag` sayıları (§10) pandas ile güncellendi. **Spark ile yeniden çalıştırma bekliyor:** `geohash_lookup.parquet/.csv` (yeni `NEAREST_KM` değerleri), `01_step4` / `02_step1` / `02_step4` JSON'ları, ilçe tabloları, kalite katmanı dağılımı ve imputation sayıları bu çalıştırmayla güncellenecek.
* **Adım 17 — Saat Dilimine Bağımlılığın Giderilmesi (Öğrenci 5 doğrulamasından):** `02_missing_panel_analysis.py` saat listesini `collect()` ile `datetime` olarak alıyordu; PySpark bu değerleri sürücü bilgisayarın işletim sistemi saat dilimine çevirdiği için, saat dilimi İstanbul olmayan bir makinede 95 eksik saatlik liste kayıyordu. Spark ile ölçüldü: aynı veriyle UTC'deki bir sürücüde eski yöntem **98 eksik saat** (ilki `2024-06-13 21:00`) ve dönem dışında 3 saat üretiyor; İstanbul saatinde 95. Artık saat listesi `src/partial_hours.py` içindeki `hourly_profile()` ile alınıyor: saatler Spark tarafında (`spark.sql.session.timeZone = Europe/Istanbul`) metne çevrilip toplanır, sonuç her makinede **95 saat** (ilki `2024-06-14 00:00`). Aynı profil kısmi kesinti tespitinde de kullanıldığı için bu adım saat bazlı agregasyonu iki yerine bir kez yapar. Veri sayıları değişmedi.
* **Adım 18 — Gereksinimlerin Sabitlenmesi (Öğrenci 5 doğrulamasından):** `requirements.txt` sürüm içermiyordu ve kullanılmayan `requests` paketini listeliyordu. Paketler test edilmiş sürümlere sabitlendi (`pyspark==4.3.0`, `pyarrow==26.0.1`, `pandas==2.3.3`, `numpy==2.5.5`, `matplotlib==3.11.2`, `seaborn==0.13.2`, `shapely==2.2.0`; pyspark 4.3 pandas 3'ü henüz desteklemediği için pandas 2.x) ve `requests` çıkarıldı. Dosyada yalnızca Python 3.12 / Java 17 notu ile kurulum notuna ve `web/README.md`'ye (npm, Node.js `^20.19.0 || >=22.12.0`; sürümler `web/package-lock.json`'da sabit) yönlendirme bulunur. Doğrulama: boş bir Python 3.12 venv'e `pip install -r requirements.txt` sorunsuz kuruldu ve tüm importlar çalıştı; `web/` için `npm ci` + `npm run build` hatasız tamamlandı; kurulum notundaki `winutils` (hadoop-3.3.6) ile Spark Parquet yazma/okuma testi geçti. Windows'ta PATH'teki parantezli klasörlerin (`Program Files (x86)`) `spark-submit.cmd`'yi sessizce durdurup pyspark'ı sonsuz beklemeye soktuğu bulundu; kurulum notuna `JAVA_HOME` ve kısa PATH satırları eklendi. `web/README.md` Node sürümü `20.19+ / 22.12+` olarak düzeltildi.
* **Adım 19 — CSV vs. Parquet Benchmark Koşullarının Belgelenmesi (Öğrenci 5 doğrulamasından):** `01_csv_to_parquet.py` CSV sorgularını Parquet yazımının hemen ardından ve tek ölçümle çalıştırıyor; CSV dosyaları işletim sistemi önbelleğinde sıcak olduğundan CSV süreleri iyimser çıkıyor. Ölçüm yöntemi değiştirilmedi (kayıtlı sonuçlar geçerli kalır); koşullar script içinde yorum olarak ve §5'te "Ölçüm koşulları" notu olarak belirtildi. Hızlanma oranları alt sınır olarak okunmalıdır. Soğuk önbellekli, tekrarlı ölçümler Öğrenci 5 benchmark'ına bırakıldı.
* **Adım 20 — Düzeltmeler Sonrası Tam Spark Yeniden Çalıştırması ve Günlük Güncellemesi (Öğrenci 5):** Adım 13–19 düzeltmelerinden sonra 9 script sırayla yeniden çalıştırıldı (PySpark 4.3.0, Java 17, `write_engine = PySpark`). Spark çıktıları pandas doğrulamalarıyla birebir eşleşti: eşleştirme `2.289 / 126 / 47`, il dışı `192.499` satır, temiz veri `10.048.041` satır (32 sütun, 122,26 MB), 9 kısmi kesinti saati (`16.463` ham / `16.160` il içi satır), 95 sistemik kesinti saati, okul karşılaştırması 56 / 63 gün. `report/*.json` (01_step2 hariç), `data/reference/geohash_lookup.*` ve 5 grafik (`02_dq_before_after_cleaning`, `02_dq_missing_by_hour_district`, `02_dq_speed_anomalies`, `06_eda_istanbul_spatial_map`, `07_eda_top15_districts`) yenilendi. §6–§9 ve kurulum notlarındaki süre, boyut, kalite katmanı (`HIGH` %90,59), imputation (MCAR hız MAE -%35,71) ve ilçe değerleri bu çalıştırmadan alındı; süreler bu makinenin ölçümüdür. **CSV vs. Parquet benchmark'ı (`01_step2_metrics.json` ve `01_eda_csv_vs_parquet.png`) bilinçli olarak yenilenmedi:** Adım 1 kodu değişmediği için orijinal ölçüm korunur (§5, Adım 19 notu).
* **Adım 21 — Hacme Göre Performans Benchmark'ı ve Sunum Paneli (Öğrenci 5):** `src/05_performance/01_benchmark.py` temiz veriden (`cleaned_traffic.parquet`) üç boyut üretir: **1 ay** (2024-07, 1.744.125 satır), **3 ay** (Temmuz–Eylül, 5.116.527) ve **tüm veri** (10.048.041). Her boyut tek dosya CSV ve Parquet (snappy) olarak `data/processed/benchmark/` altına yazılır (planlanan 1 / 2 / 4 / 6 ay yerine 1 / 3 / 6 ay). Aynı beş iş (okuma; groupby: hücre × hafta içi/sonu × saat ortalaması; join: hücre → ilçe özeti; window: `lag` + 24 saatlik kayan ortalama; uçtan uca: bir okuma + üç iş) pandas 2.3.3 ve PySpark 4.3.0 (`local[*]`, sürücü belleği 8g, `spark.sql.shuffle.partitions = 20` = iş parçacığı sayısı, AQE açık) ile ölçüldü: 3 × 2 × 2 × 5 = **60 ölçüm**. İki gösterge: **süre** (`time.perf_counter()`, ısınma turu atılır; medyan: pandas 5, Spark 10 tur) ve **tepe bellek** (`psutil` ile süreç + Spark JVM RSS toplamı, 25 ms örnekleme, MiB; slaytlarda ondalık GB). Her ölçüm **ayrı bir süreçte** çalışır, böylece bellek ve JVM durumu işten işe taşınmaz. Ölçümler sabit tohumla (5) karıştırılmış sırada ve sistem CPU'su %10'un altına inince başlar. Windows güç kısıtlaması (EcoQoS) kapatılır ve öncelik yükseltilir; her süreç ve oturum başı/sonu kısa bir CPU kalibrasyonu ölçer. Her iş küçük kontrol değerleri döndürür; tüm kombinasyonlar pandas + CSV ile **aynı sonucu** verdi (51/51). Ayrıca tüm veride groupby, window ve uçtan uca, yalnız shuffle bölüm sayısı değiştirilerek (Spark varsayılanı 200 → 20) **A/B** olarak ölçüldü. Sonuçlar (2026-12-08, Intel Core i5-14600K, 35,8 dk, kalibrasyon farkı -%0,3): tüm veride uçtan uca en hızlı kurulum pandas + Parquet (`4,50 sn`; pandas + CSV `6,63`, Spark + CSV `5,87`, Spark + Parquet `5,84 sn`). pandas'ta Parquet okuması CSV'den **4,9×** hızlı. CSV'de uçtan uca Spark 1 ayda geride (`1,70` / `1,19 sn`), 3 ayda başa baş (`3,38` / `3,42 sn`), tüm veride önde (`5,87` / `6,63 sn`). Parquet'te tüm veride groupby, join ve window'da Spark daha hızlı, uçtan uca pandas önde. Spark açılışı `6,08 sn`. Tüm veride tepe bellek pandas'ta en fazla `2,36 GB`, Spark'ta `5,89 GB`. A/B'de 200 bölüm her işte yavaş; kazanç CSV'de **2,4×–5,8×**, Parquet'te **1,3×–1,5×**. Medyanlar önceki oturumla pandas'ta %0,3, Spark'ta %0,6 içinde tekrarlandı. 28 Spark ölçümünde tek bir tur medyandan %10'dan fazla saptı (çoğu ısınmadan sonraki ilk tur); medyanlar bundan etkilenmez ve rapor bunu `uyarilar` alanında yazar. Tüm veride Spark'ın uçtan uca CSV–Parquet farkı küçüktür: bu oturumda `5,87` / `5,84 sn`, önceki iki oturumda Parquet %7–10 daha yavaş. Çıktılar: `report/05_benchmark.json` (her ölçümün turları ve kontrol değerleri; ortam kaydı: işlemci, güç planı, git commit, betik SHA-256, Java sürümü); `src/05_performance/02_sunum_verisi.py` ile üretilen `web/src/content/ogrenci5.json` (eksik bir raporla yazılmaz); 6 slaytlık `web/src/components/Ogrenci5.jsx` paneli. Çalıştırma: aktif kökünden, Java 17 ve kısa PATH ile (İlk Kurulum Notu, Adım 18) `python src/05_performance/01_benchmark.py`. `--plan` ölçüm yapmadan planı yazar, `--devam` yarım kalan oturumu sürdürür. Hata veren bir ölçüm oturumu durdurmaz, raporda listelenir. `requirements.txt`'ye `psutil==7.2.2` eklendi. **Betik kimliği:** `report/05_benchmark.json` commit `b447b83`'teki `01_benchmark.py` ile üretildi (`betik_sha256 = 31b1495c43f7c931`); sonradan yapılan, yalnız sonuç dosyası adlandırmasını değiştiren `--devam` düzeltmesi (ölçüm mantığı aynı) betiğin özetini değiştirdi, bu yüzden rapordaki özet güncel betikle eşleşmez; sonraki tam çalıştırmada güncellenecek.
