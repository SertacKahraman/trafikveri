# 10 Aralık 2026 oturumu: CatBoost, şehir sapması, Graph WaveNet, Poisson tabanı

Hepsi ileriye kayan (Haz→Tem, Haz–Tem→Ağu, …, Haz–Eki→Kas), 8 girdi, aynı test satırları (8.467.590), profil yalnız eğitim aylarından,
erken durdurma = eğitimin son 7 günü. Sonuçlar: `04_deney_catboost.json`, `04_deney_sehir_sapma.json`, `04_deney_graph_wavenet.json`.
Betikler: `src/04_modeling/deney_catboost.py`, `deney_sehir_sapma.py`, `graph_wavenet.py` (kullanım: `python graph_wavenet.py 2024-11 cikti.json`, repo kökünden),
`deney_ileriye_kayan_tahmin.py` (tahminleri kaydeder), `poisson_taban.py`.
Python: `.venv` (catboost 1.2.10 ve torch 2.11.0+cu128 bu oturumda kuruldu, `requirements.txt`'e EKLENMEDİ).

## MAE (araç)
| Model | Tem | Ağu | Eyl | Eki | Kas | 5 ay ort. |
| --- | --- | --- | --- | --- | --- | --- |
| Olağan ortalama | 17,54 | 15,61 | 15,32 | 17,86 | 19,93 | 17,25 |
| LightGBM, 8 girdi | 14,29 | 10,59 | 11,05 | 11,59 | 12,85 | 12,08 |
| CatBoost | 13,65 | 10,93 | 11,83 | 11,79 | 13,30 | 12,30 |
| CatBoost kategorik (hour, day_of_week, is_holiday, is_school_open) | 13,50 | 11,08 | 11,82 | 11,80 | 13,43 | 12,33 |
| LightGBM + şehir sapması (9. girdi) | 11,71 | 10,26 | 11,22 | 11,70 | 11,56 | 11,29 |
| Graph WaveNet | 11,31 | 9,75 | 10,72 | 11,18 | 11,60 | **10,91** |
| Poisson tabanı (tahmin) | 6,92 | 7,06 | 7,16 | 7,22 | 7,04 | 7,08 |

## Doğruluk % (= 100 − WAPE)
| Model | Tem | Ağu | Eyl | Eki | Kas | 5 ay |
| --- | --- | --- | --- | --- | --- | --- |
| Olağan ortalama | 84,1 | 85,1 | 86,2 | 84,5 | 80,7 | 84,1 |
| LightGBM, 8 girdi | 87,0 | 89,9 | 90,0 | 89,9 | 87,5 | 88,9 |
| CatBoost | 87,6 | 89,6 | 89,3 | 89,7 | 87,1 | 88,7 |
| CatBoost kategorik | 87,7 | 89,4 | 89,3 | 89,7 | 87,0 | 88,6 |
| LightGBM + şehir sapması | 89,4 | 90,2 | 89,8 | 89,8 | 88,8 | 89,6 |
| Graph WaveNet | 89,7 | 90,7 | 90,3 | 90,3 | 88,8 | **90,0** |
| Poisson tabanı | 93,7 | 93,3 | 93,5 | 93,7 | 93,2 | 93,5 |
(5 ay = satır sayısıyla ağırlıklı ortalama; toplam|hata|/toplam gerçek yöntemiyle ±0,1 puan oynayabilir.)

## Eğitim süreleri
LightGBM 3–30 sn/ay (toplam 86 sn), CatBoost 15–133 sn (toplam 391 sn), CatBoost kategorik 112–616 sn (toplam 1.751 sn), Graph WaveNet GPU (RTX 5060 Ti) ay başına 3–18 dk (11–20 epoch, erken durdurma sabrı 4, en çok 30 epoch).

## Yorum
- Graph WaveNet 5 ayın 4'ünde en iyi; Kasım'da şehir sapmalı LightGBM ile eşit. LightGBM'e göre −1,17 araç (%9,7).
- Şehir sapması = bir önceki saatin şehir geneli (Σ gerçek / Σ olağan ortalama). Tek bir girdi, 12,08 → 11,29 (−0,79). Graf bunun üzerine −0,38 ekliyor. Kazancın ~2/3'ü şehir geneli bilgiden, ~1/3 hücreler arası öğrenmeden. Eylül/Ekim'de şehir sapması LightGBM'i +0,1–0,2 kötüleştiriyor (gürültü sınırı).
- CatBoost LightGBM'i geçmedi (Temmuz hariç: yalnız 1 ay eğitim); kategorik işleme fayda sağlamadı, 4,5 kat yavaş.
- Poisson tabanı: hatanın ~%59'u kaçınılmaz olabilir (varsayım: sayım Poisson; aşırı yayılım medyan 1,46 → gerçek taban daha yüksek olabilir). Küçük hücrelerde (0–10 araç) hatanın %90'ı, 400+ araçlık hücrelerde %37'si.
- Tek koşu (tohum tekrarı yok), hiperparametre ayarı yok; ölçüm gürültüsü ±0,2–0,3.

## Graph WaveNet mimarisi (sadeleştirilmiş)
Girdi: son 24 saat × 2.359 hücre × 7 kanal (log araç, log olağan ortalama, saat sin/cos, gün/7, tatil, okul açık). 4 blok, genişletilmiş nedensel evrişim (dilation 1,2,4,8, kernel 2, geçitli tanh×sigmoid),
her blokta graf evrişimi: sabit komşuluk (geohash 8 komşu, hücre başına 5,58) + öğrenilen komşuluk (düğüm gömmesi 10 boyut, softmax(relu(E1 E2))), 2 adım. Atlama bağlantıları + okuma katmanı
(hedef saatin olağan ortalaması, geçen hafta aynı saat, takvim). Çıktı: log1p(olağan ortalama)'ya eklenen sapma. Kayıp L1 (log ölçeği, yalnız gözlenmiş saatler). 97.805 parametre.
Geohash komşuluğu: floor(( enlem+90)/(180/2^15)) ızgara indeksi (round kullanırsan 0 komşu çıkar, bu oturumda hata oldu).

## Tuzaklar
- `DATE_TIME` UTC gibi geliyor, yerel saat = +3. Saat/gün grafiği çizerken kaydır.
- 1–21/22+ bölmesinden çıkan dosyalar (`model_test_predictions.parquet` vb.) sunum rakamı için KULLANILMAZ; sunum yöntemi ileriye kayan.
- Dev sunucusu (`npx vite --port 5173`) bu oturumda başlatıldı.

## Web (commit edilmemiş, dal ogrenci4/son-duzeltmeler)
Slayt 9 (Soru1) ve slayt 10 (Soru2): model adının üzerine gelince `KodVeAgac.jsx` içindeki kod kartı açılıyor (KODLAR, deney_model_kiyasi.py'den sadeleştirilmiş kod);
slayt 10'da "Ağaçların içi: gerçek iki ağaç" kartı (`content/agac_ornek.json`, üreten betik `src/04_modeling/agac_ornek.py`: sitedeki LightGBM'in 1. ve 4. ağacı, ilk 3 kat).
Playwright'ta slayt 9 hover çalıştı; slayt 10 hover kartları OTOMATİK TEST EDİLMEDİ (zaman aşımı), Chrome'da elle bakılacak. XGBoost kod kartında bir satır sağdan kesiliyor (tree_method), düzeltilecek.
Başka dosyalar: `web/src/components/KodVeAgac.jsx` (yeni), `Ogrenci4.jsx` (ModelAdi, importlar, slayt 10'a link), `ModeliCalistir.jsx` (önceki oturumdan 1 satır).

## Bekleyen
- Hamza slaytların nasıl olacağını anlatacak (CatBoost/şehir sapması/Graph WaveNet/Poisson tabanı slaytı için).
- Karar: 9. girdi olarak şehir sapması modele eklensin mi (site_modeli.py, tüm betikler, Ogrenci4.jsx sayıları değişir).
- Hocaya gidecek PDF'ler masaüstünde: "Trafik Modeli - Hocaya Sorular.pdf" (2 s), "Trafik Modeli - Gorseller.pdf" (2 s), "BVA Proje Sunumu (Trafik).pdf" (43 s). Bu sonuçlar henüz onlarda YOK.
