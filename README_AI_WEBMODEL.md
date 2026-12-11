# README_AI_WEBMODEL: Sunum sitesini ve modelini başka bilgisayarda çalıştırma

> Bu dosya, **projeyi yeni bir bilgisayara alan kişinin yapay zekâ asistanı** için yazıldı.
> Amaç: Öğrenci 4 slaytlarındaki "Modeli çalıştır" sayfasının (LightGBM + Graph WaveNet) o bilgisayarda
> sorunsuz açılması. Önce "Hızlı yol"u uygula, sorun çıkarsa "Hata ayıklama"ya bak.
> Diğer öğrencilerin dosyalarına, `README.md`'ye ve `data/` klasörüne **dokunma**.

Ayrıntılı gereksinim listesi: `web/requirements-sunum.txt`.

---

## 1. Bilmen gereken üç şey

1. **Site tamamen statiktir ve çevrimdışı çalışır.** Sunucu, veritabanı, Python ya da GPU gerekmez.
   Hesap tarayıcıda yapılır.
2. **`dist/index.html` dosyasına çift tıklayarak açma. Çalışmaz.** Tarayıcı `file://` adresinden JavaScript
   modüllerini ve model dosyalarını güvenlik gereği engeller (CORS, origin "null"). Site mutlaka bir
   **yerel HTTP sunucusu** üzerinden (`http://localhost:...`) açılmalıdır.
3. **`web/dist/` klasörü git'te yoktur** (`web/.gitignore` içinde `dist/`). Depoyu klonlayan kişi önce
   siteyi **derlemek** (`npm run build`) ya da hazır bir `dist` klasörünü başka yoldan almak zorundadır.

---

## 2. Hızlı yol (önerilen)

Gereken: **Node.js 20.19+ veya 22.12+** (vite 8 bunu ister) ve npm. Python gerekmez.

```bash
cd web
npm ci                 # package-lock.json'a göre kurar (internet yalnızca burada gerekir)
npm run build          # web/dist/ üretir
npm run preview        # http://localhost:4173
```

Tarayıcıda şu adresi aç, doğrudan model sayfasına gider:

```
http://localhost:4173/#ogrenci-4/5
```

(Adres kuralı: `#ogrenci-4/<sıfırdan başlayan slayt numarası>`. Slayt 6 = "Canlı deneme" = `/5`.)

### Python varsa alternatif (derlenmiş `dist` klasörü elindeyse)

```bash
cd web/dist
python -m http.server 8000
# tarayıcı: http://localhost:8000/#ogrenci-4/5
```

### Geliştirme modu (içeriği değiştirecekse)

```bash
cd web
npm ci
npm run dev            # http://localhost:5173
```

---

## 3. Model nasıl çalışıyor (neye bakacağını bil)

| Model | Sitede nerede | Nasıl çalışır |
|---|---|---|
| **LightGBM** | `web/public/data/model/agaclar.json` (89 ağaç, eşik ve yaprak değerleri) | Tarayıcı, `web/src/lib/agacModel.js` içindeki saf JavaScript ile ağaçları gezer ve toplar. **Canlı hesaplanır**, Python/LightGBM kurulumu gerekmez. Hesap milisaniyeler sürer, ekrandaki bekleme animasyonu anlatım için yavaşlatılmıştır. |
| **Graph WaveNet** | `web/public/data/model/gwn.bin` | **Önceden hesaplanmış tahmin tablosu** (Ekim ayı, 744 saat × 2.359 hücre, Uint16). Tarayıcıda sinir ağı çalışmaz; tablodan okunur. Ağırlıklar (`report/04_gwn_agirlik_2024-10.pt`) siteye konmamıştır. |

Sayfanın ihtiyaç duyduğu dosyalar (hepsi `web/public/data/model/` altında ve git'te takipli olmalı):

| Dosya | Boyut | Ne |
|---|---|---|
| `agaclar.json` | ~0,6 MB | LightGBM ağaçları |
| `hucreler.json` | ~0,1 MB | Hücre listesi ve takvim (Ekim + Kasım, 1.632 saat) |
| `y.bin` | ~7,7 MB | Gerçek araç sayıları (Uint16) |
| `profil.bin` | ~0,45 MB | Hücrenin olağan ortalaması (Float32) |
| `gwn.bin` | ~7,7 MB | Graph WaveNet tahminleri |

Haritalı hücre seçimi ayrıca `web/public/data/trafik_harita_meta.json` dosyasını kullanır.

Doğruluk: sitenin JavaScript hesabı, eğitimde Python'un ürettiği tahminlerle 216 satırda karşılaştırıldı;
en büyük fark 0,00005 araç (yuvarlama).

---

## 4. Çalıştığını doğrulama listesi

Sırayla, hepsi tamam olmalı:

1. Tarayıcıda `http://localhost:4173/#ogrenci-4/5` açılır, sayfa başlığı **"Modeli çalıştır"**, sağ üstte **"slayt 6/10"** yazar.
2. Kısa süre "Model yükleniyor…" görünür, sonra düğme **"Önce haritadan hücre seç"** olur.
3. Haritadan bir hücre seç → düğme **"▶ Bu hücreyi tahmin et"** olur. Bas; sonuç kutusunda tahmin ve gerçek sayı görünür.
4. **"Graph WaveNet"** sekmesine geç → "Graph WaveNet yükleniyor…" sonra yine "tahmin et". Sonuç kutusunda WaveNet / LightGBM / O.O. / Gerçek dört değer görünür.
5. F12 → Console: **kırmızı hata olmamalı**. Network: `agaclar.json`, `hucreler.json`, `y.bin`, `profil.bin`, `gwn.bin` hepsi **200** dönmeli.
6. Kanıt (isteğe bağlı): Network'ü temizle, tahmin et. LightGBM modunda **yeni istek çıkmaz** (hesap tarayıcıda). İnterneti kapat, yine çalışır.

Örnek referans değerler (Kadıköy `sxk9n2`, 7 Ekim 08:00): LightGBM 626, Graph WaveNet 669, olağan ortalama 647, gerçek 637.

---

## 5. Hata ayıklama

| Belirti | Neden | Çözüm |
|---|---|---|
| Sayfa tamamen boş/beyaz, konsolda "CORS" / "origin null" | `index.html` dosyaya çift tıklayarak (`file://`) açıldı | Bir HTTP sunucusundan aç (bölüm 2) |
| `npm ci` / `vite` "Unsupported engine" ya da build hatası | Node çok eski | Node 20.19+ veya 22.12+ kur (`node -v` ile kontrol) |
| `npm run preview` "port 4173 is already in use" | Port dolu (`--strictPort` açık) | Eski preview'u kapat ya da `npx vite preview --port 4174` |
| `web/dist` yok | Derleme yapılmadı, `dist` git'te yok | `npm run build` |
| "Model yüklenemedi" | `data/model/*.json/bin` dosyalarından biri eksik/bozuk (404) | `git status`, `git lfs` kullanılmıyor; dosyalar normal git dosyası. `web/public/data/model/` altında 5 dosya (bölüm 3) olmalı, boyutları tabloyla aynı olmalı |
| "Graph WaveNet tahminleri yüklenemedi" | `gwn.bin` eksik | Aynı klasörde `gwn.bin` (7.699.776 bayt) olmalı |
| Slayt 6'da hücre seçince boş/`–` sonuç | Graph WaveNet yalnız **Ekim** günlerini bilir; LightGBM Ekim + Kasım gösterir | Beklenen davranış |
| Sayfa taşıyor / metin kesiliyor | Ekran çözünürlüğü küçük (1366×768 vb.) | Tarayıcıda `F` (tam ekran), 1600×900 ve üstü önerilir |
| Türkçe karakter bozuk (Windows PowerShell) | Konsol kodlaması | Yalnız konsol görünümüdür, sitede etkisi yok |

---

## 6. Yapma

- `web/dist/index.html`'i `file://` ile açmaya çalışma.
- `web/public/data/model/` dosyalarını yeniden üretmeye çalışma. Üretim için ham veri (`data/processed/`, git'te yok) ve eğitim ortamı gerekir; sunum için gerekmez.
- Başkasının panelinde (Öğrenci 1, 2, 3, 5) ya da kök `README.md` içinde değişiklik yapma.
- `npm install` yerine `npm ci` kullan (kilit dosyasına sadık kalır).

---

## 7. (İsteğe bağlı) Modeli yeniden üretmek

Sunum için gerekmez. Yalnız yeniden eğitim gerekirse:

- Gerekir: `data/processed/model_panel.parquet` (git'te yok, `src/04_modeling/` öncesi adımlarla üretilir),
  Python 3.13, `lightgbm`, `xgboost`, `catboost`, `scikit-learn`, `pandas`, `pyarrow`, `numpy`.
- Graph WaveNet için ayrıca NVIDIA GPU + `torch` (CUDA) gerekir; çıktı üretimi:
  `python src/04_modeling/graph_wavenet.py 2024-10 report/04_gwn_site_ekim.json web/public/data/model`
- LightGBM site dosyaları: `src/04_modeling/site_modeli.py`.
- Her koşuda ağırlıklar eğitimden hemen sonra `report/04_gwn_agirlik_<ay>.pt` olarak kaydedilir.

---

## 8. Öğrenci 4 slayt sırası (hash numarasıyla)

| Hash | Slayt |
|---|---|
| `#ogrenci-4/0` | 1 · Makine öğrenmesi (amaç) |
| `/1` | 2 · Literatürdeki bölme yöntemleri |
| `/2` | 3 · Modeli nasıl sınıyoruz (ileriye kayan) |
| `/3` | 4 · Girdilerin katkısı |
| `/4` | 5 · Deneyip elediğimiz |
| `/5` | 6 · **Canlı deney (Modeli çalıştır)** |
| `/6` | 7 · Hatayı nasıl ölçüyoruz |
| `/7` | 8 · Sonuçlar |
| `/8` | 9 · Soru 1: ML gerekli mi? |
| `/9` | 10 · Soru 2: Hangi karar ağacı modeli? |
