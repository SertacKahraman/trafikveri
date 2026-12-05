# Web: Büyük Veri Analitiği sunum sitesi (kalıp)

Slayt mantığıyla çalışan, tamamen offline bir sunum sitesi. Her öğrencinin paneli ayrı slaytlara bölünmüştür;
içerik kalıp hâlindedir (yer tutucular `[köşeli parantez]` içinde). Kendi verini ve sonuçlarını doldurarak kullan.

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
