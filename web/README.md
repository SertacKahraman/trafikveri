# Web: Büyük Veri Analitiği sunum sitesi (kalıp)

Slayt mantığıyla çalışan, tamamen offline bir sunum sitesi. Her öğrencinin paneli ayrı slaytlara bölünmüştür;
içerik kalıp hâlindedir (yer tutucular `[köşeli parantez]` içinde). Kendi verini ve sonuçlarını doldurarak kullan.

## Ekran görüntüleri (kurmadan önce bakın)

Sitenin şu anki hâli: Giriş panelindeki trafik haritası ve Öğrenci 4 (ML: trafik tahmini) paneli, 1600×900 ekranda.
Büyütmek için resme tıklayın. 11–13. sayfalar eski bölmeyle ölçülmüş **ön sonuç**; yeniden ölçülecek.

<table>
<tr><td width="50%"><a href="docs/ekran/00-harita.png"><img src="docs/ekran/00-harita.png" alt="Giriş · Veri haritada: İstanbul trafiği gün gün"></a><br><sub>Giriş · Veri haritada: İstanbul trafiği gün gün</sub></td><td width="50%"><a href="docs/ekran/ogrenci4-01.png"><img src="docs/ekran/ogrenci4-01.png" alt="1 · Bir saat sonra trafik ne olacak?"></a><br><sub>1 · Bir saat sonra trafik ne olacak?</sub></td></tr>
<tr><td width="50%"><a href="docs/ekran/ogrenci4-02.png"><img src="docs/ekran/ogrenci4-02.png" alt="2 · Veri ay ay saklanıyor, biz de ay ay sınıyoruz"></a><br><sub>2 · Veri ay ay saklanıyor, biz de ay ay sınıyoruz</sub></td><td width="50%"><a href="docs/ekran/ogrenci4-03.png"><img src="docs/ekran/ogrenci4-03.png" alt="3 · İleriye kayan değerlendirme"></a><br><sub>3 · İleriye kayan değerlendirme</sub></td></tr>
<tr><td width="50%"><a href="docs/ekran/ogrenci4-04.png"><img src="docs/ekran/ogrenci4-04.png" alt="4 · Neden bu yöntem?"></a><br><sub>4 · Neden bu yöntem?</sub></td><td width="50%"><a href="docs/ekran/ogrenci4-05.png"><img src="docs/ekran/ogrenci4-05.png" alt="5 · Hangi girdi ne kadar işe yarıyor?"></a><br><sub>5 · Hangi girdi ne kadar işe yarıyor?</sub></td></tr>
<tr><td width="50%"><a href="docs/ekran/ogrenci4-06.png"><img src="docs/ekran/ogrenci4-06.png" alt="6 · Modeli neyle eğitiyoruz?"></a><br><sub>6 · Modeli neyle eğitiyoruz?</sub></td><td width="50%"><a href="docs/ekran/ogrenci4-07.png"><img src="docs/ekran/ogrenci4-07.png" alt="7 · Modeli neyle eğitmiyoruz? Komşu hücreler"></a><br><sub>7 · Modeli neyle eğitmiyoruz? Komşu hücreler</sub></td></tr>
<tr><td width="50%"><a href="docs/ekran/ogrenci4-08.png"><img src="docs/ekran/ogrenci4-08.png" alt="8 · Modelimiz testte ne kadar tutturdu?"></a><br><sub>8 · Modelimiz testte ne kadar tutturdu?</sub></td><td width="50%"><a href="docs/ekran/ogrenci4-09.png"><img src="docs/ekran/ogrenci4-09.png" alt="9 · Modeli çalıştır (canlı, tarayıcıda)"></a><br><sub>9 · Modeli çalıştır (canlı, tarayıcıda)</sub></td></tr>
<tr><td width="50%"><a href="docs/ekran/ogrenci4-10.png"><img src="docs/ekran/ogrenci4-10.png" alt="10 · Neden bu model? Üç soru"></a><br><sub>10 · Neden bu model? Üç soru</sub></td><td width="50%"><a href="docs/ekran/ogrenci4-11.png"><img src="docs/ekran/ogrenci4-11.png" alt="11 · Makine öğrenmesi gerçekten gerekli mi?"></a><br><sub>11 · Makine öğrenmesi gerçekten gerekli mi?</sub></td></tr>
<tr><td width="50%"><a href="docs/ekran/ogrenci4-12.png"><img src="docs/ekran/ogrenci4-12.png" alt="12 · Hangi karar ağacı modeli?"></a><br><sub>12 · Hangi karar ağacı modeli?</sub></td><td width="50%"><a href="docs/ekran/ogrenci4-13.png"><img src="docs/ekran/ogrenci4-13.png" alt="13 · Büyük veriye ölçeklenir mi? Spark"></a><br><sub>13 · Büyük veriye ölçeklenir mi? Spark</sub></td></tr>
<tr><td width="50%"><a href="docs/ekran/ogrenci4-14.png"><img src="docs/ekran/ogrenci4-14.png" alt="14 · Terimler"></a><br><sub>14 · Terimler</sub></td><td width="50%"><a href="docs/ekran/ogrenci4-03-kart.png"><img src="docs/ekran/ogrenci4-03-kart.png" alt="Üzerine gelince açılan kart: olağan ortalama"></a><br><sub>Üzerine gelince açılan kart: olağan ortalama</sub></td></tr>
<tr><td width="50%"><a href="docs/ekran/ogrenci4-05-kart.png"><img src="docs/ekran/ogrenci4-05-kart.png" alt="Üzerine gelince açılan kart: korelasyon matrisi"></a><br><sub>Üzerine gelince açılan kart: korelasyon matrisi</sub></td><td width="50%"><a href="docs/ekran/ogrenci4-12-kart.png"><img src="docs/ekran/ogrenci4-12-kart.png" alt="Üzerine gelince açılan kart: Google ve Uber"></a><br><sub>Üzerine gelince açılan kart: Google ve Uber</sub></td></tr>
</table>

## Gereksinimler

- **Node.js 20.19+ veya 22.12+** (vite 8 bunu ister; geliştirilirken Node 24 kullanıldı) ve **npm**
- İnternet yalnızca ilk `npm install` için gerekir; sonrasında site offline çalışır.

### Kütüphaneler (`npm install` ile otomatik kurulur)

| Paket | Ne için |
| --- | --- |
| `react`, `react-dom` | Arayüz |
| `framer-motion` | Slayt geçiş animasyonları |
| `tailwindcss`, `@tailwindcss/vite` | Stil (Tailwind CSS v4) |
| `vite`, `@vitejs/plugin-react` | Geliştirme sunucusu ve build |
| `@fontsource-variable/inter`, `@fontsource/jetbrains-mono` | Yerel yazı tipleri (CDN yok) |

## Çalıştırma

```bash
cd web
npm install
npm run build
npm run preview     # http://localhost:4173
```

Geliştirirken değişiklikleri canlı görmek için `npm run dev` kullan (varsayılan http://localhost:5173).

## Kullanım

- `←` `→` (veya PageUp / PageDown): slayt ileri / geri. Sağ üstteki butonlar da aynısını yapar.
- `F`: tam ekran. Sağ üstte aydınlık / karanlık mod düğmesi var.
- Sol panelin üzerine gelince genişler; panel seçince o öğrencinin ilk slaytı açılır.

## Kendi içeriğini doldurma

- `src/content/team.js`: ad ve öğrenci numaraları (boşsa "Öğrenci N" görünür).
- `src/content/panels.js`: her panelin slaytları. Dosyanın başındaki yorum alanları açıklar.
- `src/components/Panels.jsx`: giriş sayfası (başlık, problem, araştırma sorusu, teknolojiler, mimari akış).
- `src/index.css`: renk paleti (karanlık ve aydınlık mod) ve yazı boyutları (`html { font-size }`).
