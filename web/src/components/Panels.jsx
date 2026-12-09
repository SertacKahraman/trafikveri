import { motion } from 'framer-motion'
import { MEMBERS, STUDENTS } from '../content/team.js'
import TrafficMap from './TrafficMap.jsx'
import Ogrenci1, { SAYFALAR as OGRENCI1_SAYFALAR } from './Ogrenci1.jsx'
import Ogrenci2, { SAYFALAR as OGRENCI2_SAYFALAR } from './Ogrenci2.jsx'
import Ogrenci3, { SAYFALAR as OGRENCI3_SAYFALAR } from './Ogrenci3.jsx'
import Ogrenci4, { SAYFALAR as OGRENCI4_SAYFALAR } from './Ogrenci4.jsx'
import Ogrenci5, { SAYFALAR as OGRENCI5_SAYFALAR } from './Ogrenci5.jsx'

const TYPE = {
  table: { label: 'TABLO', icon: '▦' },
  chart: { label: 'GRAFİK', icon: '📊' },
  code: { label: 'KOD', icon: '</>' },
  sim: { label: 'SİMÜLASYON', icon: '▶' },
}

const FLOW = [
  ['İBB Açık Veri', '6 aylık saatlik GPS trafik CSV (775 MB)', 'Kaynak'],
  ['Hazırlama & EDA', 'CSV → Parquet, 12 zaman + 38 ilçe', 1],
  ['Kalite & Temizleme', 'Kesinti, MNAR, GPS sıçrama, bayraklama', 2],
  ['Spark Yoğunluk', 'Bölge, darboğaz & koridor analizi', 3],
  ['ML: Trafik Tahmini', '1 saat sonrası araç tahmini (GBT)', 4],
  ['Isı haritası & Performans', 'Isı haritası + hacim performansı', 5],
]
const TECH = ['PySpark 4.3', 'Apache Parquet (Snappy)', 'Python', 'Shapely / GeoJSON', 'LightGBM & XGBoost', 'React + Vite + Tailwind']
const CHECKS = [
  ['Gerçek, açık kaynak veri', 'İBB Açık Veri Portalı — Saatlik Trafik Yoğunluk Verisi (Haz–Kas 2024)'],
  ['Çoklu veri büyüklüğü', '1 ay (1,7M) · 3 ay / 1 mevsim (5,0M) · 6 ay / tam veri (10,24M satır)'],
  ['Ölçeklenebilir teknoloji', 'Apache Spark (PySpark 4.3, 12 çekirdek paralel + Broadcast Join)'],
  ['En az 2 depolama formatı', 'Ham CSV ve Hive-Partitioned Snappy Parquet karşılaştırması'],
  ['İleri analitik', 'Uzamsal eşleştirme, pencere (lag), yoğunluk & makine öğrenmesi'],
  ['Performans ölçümü', 'Disk boyutu, okuma/filtreleme hızı ve model eğitim süresi'],
  ['Etkileşimli görselleştirme', 'Canlı İstanbul trafik haritası, etkileşimli grafikler & tarayıcı modeli'],
  ['"Neden" yorumu', 'MNAR eksik kanıtı, tatil etkisi ve özellik önem analizi'],
  ['Mimari şema', 'Uçtan uca 6 aşamalı Büyük Veri hattı'],
  ['Ayrı öğrenci katkısı', 'Her öğrenci için bağımsız kod modülü ve sunum paneli'],
]

export function slideCount(panel) {
  if (panel.kind === 'intro') return 4
  if (panel.id === 'ogrenci-1') return OGRENCI1_SAYFALAR.length
  if (panel.id === 'ogrenci-2') return OGRENCI2_SAYFALAR.length
  if (panel.id === 'ogrenci-3') return OGRENCI3_SAYFALAR.length
  if (panel.id === 'ogrenci-4') return OGRENCI4_SAYFALAR.length
  if (panel.id === 'ogrenci-5') return OGRENCI5_SAYFALAR.length
  if (panel.kind === 'student') return 1 + panel.items.length + (panel.answer ? 1 : 0)
  return 1
}

const studentLabel = (s) => (s.name === s.role ? s.role : s.name)

function Placeholder({ children, className = '' }) {
  return <span className={`rounded-md border border-dashed border-taxi/60 bg-taxi/10 px-2 py-0.5 text-taxi-ink ${className}`}>{children}</span>
}

const TEAM = [
  { name: 'Sertaç Kahraman', no: '233311083', area: 'Veri Hazırlama, EDA & Kalite' },
  { name: 'Ahmet Çalışıcı', no: '233311042', area: 'Spark Yoğunluk Analizi' },
  { name: 'Hamza Başkan', no: '233311134', area: 'Makine Öğrenmesi & Tahmin' },
  { name: 'Buğra Can Salar', no: '223311146', area: 'Isı haritası & Performans' },
]

function TeamList() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {TEAM.map((m) => (
        <div key={m.no} className="rounded-2xl border border-night-700 bg-night-850 p-4">
          <div className="text-xl font-bold leading-snug">{m.name}</div>
          <div className="mt-0.5 text-sm font-semibold text-taxi-ink num">{m.no}</div>
          <div className="mt-1.5 text-xs text-ink-muted">{m.area}</div>
        </div>
      ))}
    </div>
  )
}

export function Intro({ slide = 0 }) {
  return (
    <div>
      {slide === 0 && (
        <>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="mb-2 text-sm font-semibold tracking-[0.2em] text-taxi-ink">BÜYÜK VERİ ANALİTİĞİ · PROJE 9</div>
            <h1 className="text-5xl font-extrabold leading-tight tracking-tight">Şehir Trafik ve GPS Büyük Veri Analizi</h1>
            <p className="mt-2 text-xl text-ink-muted">İstanbul İBB Saatlik Trafik Yoğunluk Verisi · Haziran – Kasım 2024 · 10,24 Milyon Kayıt</p>
            <div className="mt-5 grid gap-3 lg:grid-cols-2">
              <p className="rounded-2xl border border-night-700 bg-night-850 p-5 text-lg">
                <span className="block text-sm font-semibold text-signal">Problem</span>
                İstanbul geneline yayılmış saatlik GPS ve trafik kayıtlarından yoğunluk, hız ve uzamsal-zamansal hareket örüntülerinin büyük veri araçlarıyla çıkarılması.
              </p>
              <p className="rounded-2xl border border-taxi/50 bg-night-850 p-5 text-lg">
                <span className="block text-sm font-semibold text-taxi-ink">Araştırma sorusu</span>
                Büyük GPS verisinden hangi yolların ve bölgelerin ne zaman yoğunlaşacağı öngörülebilir mi?
              </p>
            </div>
          </motion.div>
          <h2 className="mt-8 mb-3 text-xl font-bold">Ekip</h2>
          <TeamList />
        </>
      )}

      {slide === 1 && (
        <div className="grid gap-5">
          <h2 className="text-3xl font-extrabold">Veri seti, ölçek ve teknolojiler</h2>
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-night-700 bg-night-850 p-5">
              <div className="text-sm font-semibold text-signal">Veri seti</div>
              <div className="mt-1 text-lg font-bold">İBB Saatlik Trafik Yoğunluk Verisi</div>
              <div className="mt-1 text-sm text-taxi-ink">Haziran – Kasım 2024 (6 ay · Yaz &amp; Sonbahar)</div>
              <div className="mt-3 space-y-1 text-sm text-ink-muted">
                <div>• Kaynak: İBB Açık Veri Portalı (gerçek GPS tabanlı özet)</div>
                <div>• Ham hacim: <strong className="text-ink num">10.240.540</strong> satır · <strong className="text-ink num">8</strong> sütun</div>
                <div>• Ham dosyalar: <strong className="text-ink num">6</strong> aylık CSV (toplam <strong className="text-ink num">775,1 MB</strong>)</div>
                <div>• Kapsam: İstanbul geneli ~<strong className="text-ink num">0,6 × 0,9 km</strong> Geohash hücreleri</div>
              </div>
            </div>
            <div className="rounded-2xl border border-night-700 bg-night-850 p-5">
              <div className="text-sm font-semibold text-signal">Veri büyüklükleri ve kapsam</div>
              <div className="mt-3 flex flex-wrap gap-2">
                {['1 Ay · 1,7M', '3 Ay · 5,0M (1 Mevsim)', '6 Ay · 10,24M (Tam)', '4.392 Saatlik Takvim'].map((s) => (
                  <span key={s} className="rounded-lg border border-taxi/40 bg-taxi/10 px-2.5 py-1 text-sm font-semibold text-taxi-ink num">{s}</span>
                ))}
              </div>
              <p className="mt-4 text-sm leading-relaxed text-ink-muted">
                Veri tekil araç yörüngesi değil, GPS verilerinden üretilmiş 6-haneli Geohash saatlik özetidir. Aylık ayrı CSV dosyaları (<code className="text-xs">year_month</code>) sayesinde hem ölçekleme testleri hem bölüm budama doğrudan uygulanabilir.
              </p>
            </div>
            <div className="rounded-2xl border border-night-700 bg-night-850 p-5">
              <div className="text-sm font-semibold text-signal">Teknolojiler</div>
              <div className="mt-3 flex flex-wrap gap-2">
                {TECH.map((t) => (
                  <span key={t} className="rounded-full border border-night-600 bg-night-800 px-3 py-1 text-sm text-ink">{t}</span>
                ))}
              </div>
              <p className="mt-4 text-sm leading-relaxed text-ink-muted">
                Dağıtık veri hazırlama, kalite denetimi ve agregasyonlar <strong>PySpark</strong> ile; uzamsal ilçe eşleştirme <strong>Shapely + GeoJSON</strong> ile; tahmin modelleri <strong>LightGBM / XGBoost / Spark GBT</strong> ile yürütüldü.
              </p>
            </div>
          </div>
        </div>
      )}

      {slide === 2 && (
        <>
          <h2 className="mb-3 text-3xl font-extrabold">Mimari: veri akışı</h2>
          <div className="flex items-stretch gap-1.5" role="list" aria-label="Veri akışı">
            {FLOW.map(([t, d, who], i) => (
              <div key={t} className="flex min-w-0 flex-1 items-center gap-1.5" role="listitem">
                <div className={`h-full min-w-0 flex-1 rounded-xl border p-3 ${i === 0 ? 'border-night-600 bg-night-800' : 'border-taxi/50 bg-night-850'}`}>
                  <div className="text-xs font-semibold text-taxi-ink">{typeof who === 'number' ? STUDENTS[who - 1].name : who}</div>
                  <div className="font-bold leading-tight">{t}</div>
                  <div className="mt-1 text-sm leading-snug text-ink-muted">{d}</div>
                </div>
                {i < FLOW.length - 1 && <span className="shrink-0 text-xl text-taxi-ink" aria-hidden>→</span>}
              </div>
            ))}
          </div>
          <h2 className="mt-8 mb-3 text-xl font-bold">Gereksinimler</h2>
          <ul className="grid gap-x-6 gap-y-1.5 md:grid-cols-2">
            {CHECKS.map(([t, d]) => (
              <li key={t} className="flex gap-2"><span className="font-bold text-ok">✓</span><span><strong>{t}:</strong> <span className="text-ink-muted">{d}</span></span></li>
            ))}
          </ul>
        </>
      )}

      {slide === 3 && (
        <div>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-2xl font-extrabold">Veri haritada: İstanbul trafiği gün gün</h2>
            <span className="text-sm text-ink-muted">2.420 Geohash hücresi (~0,6 × 0,9 km) · Haziran–Kasım 2024</span>
          </div>
          <TrafficMap />
        </div>
      )}
    </div>
  )
}

function ItemSlide({ item }) {
  const t = TYPE[item.type]
  return (
    <section>
      <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-taxi/15 px-3 py-1 text-sm font-bold tracking-[0.15em] text-taxi-ink"><span aria-hidden>{t.icon}</span>{t.label}</div>
      <h2 className="text-4xl font-extrabold leading-tight">{item.title}</h2>

      <div className="mt-6 flex min-h-[200px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-night-600 bg-night-850 px-6 py-8 text-center">
        <div className="text-sm font-semibold uppercase tracking-[0.18em] text-ink-faint">Buraya gelecek</div>
        <div className="text-2xl font-semibold text-ink-muted">{item.holder}</div>
        <div className="mt-1 text-ink-faint">[Kendi {t.label.toLocaleLowerCase('tr')} içeriğini koy]</div>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Block label="Ne yapıldı" tone="text-signal" body={item.did} />
        <Block label="Nasıl okunur" tone="text-ink-muted" body={item.how} />
        <Block label="Ana çıkarım" tone="text-taxi-ink" body={<><Placeholder className="mb-2 inline-block text-sm">[kendi sonucunu yaz]</Placeholder><br /><span className="text-ink-muted">Önceki sunumda: {item.example}</span></>} />
      </div>
      {item.not && (
        <p className="mt-4 rounded-2xl border border-dashed border-warn/60 bg-warn/10 px-5 py-3 text-base leading-snug">
          <span className="font-bold text-warn">NOT (Öğrenci 1 için): </span>{item.not}
        </p>
      )}
    </section>
  )
}

function Block({ label, tone, body }) {
  return (
    <div className="rounded-2xl border border-night-700 bg-night-850 p-5">
      <div className={`mb-2 text-sm font-bold uppercase tracking-[0.15em] ${tone}`}>{label}</div>
      <div className="text-[1.1rem] leading-snug">{body}</div>
    </div>
  )
}

export function StudentPanel({ panel, slide = 0 }) {
  if (panel.id === 'ogrenci-1') return <Ogrenci1 slide={slide} />
  if (panel.id === 'ogrenci-2') return <Ogrenci2 slide={slide} />
  if (panel.id === 'ogrenci-3') return <Ogrenci3 slide={slide} />
  if (panel.id === 'ogrenci-4') return <Ogrenci4 slide={slide} />
  if (panel.id === 'ogrenci-5') return <Ogrenci5 slide={slide} />
  const s = STUDENTS[panel.n - 1]
  const itemSlide = slide - 1
  if (slide === 0) {
    return (
      <article className="flex min-h-[64vh] flex-col justify-center">
        <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">PANEL {panel.n}</div>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-4 text-5xl font-extrabold leading-tight">
          <span className="text-taxi-ink">{studentLabel(s)}</span>
          {s.no && <span className="text-2xl font-semibold text-ink-muted num">({s.no})</span>}
        </div>
        <div className="mt-2 text-2xl text-ink-muted">{panel.short}</div>
        <p className="mt-8 max-w-4xl rounded-2xl border-l-4 border-taxi bg-night-850 px-6 py-5 text-xl leading-relaxed"><span className="font-semibold text-taxi-ink">Önceki sunumda bu öğrenci: </span>{panel.contribution}</p>
        <p className="mt-4 text-ink-faint">[Kendi katkını buraya yaz]</p>
      </article>
    )
  }
  return (
    <article>
      <div className="mb-4 flex items-baseline gap-3 text-ink-muted"><span className="font-bold text-taxi-ink">{studentLabel(s)}</span><span>·</span><span>{panel.short}</span></div>
      {itemSlide < panel.items.length && <ItemSlide key={itemSlide} item={panel.items[itemSlide]} />}
      {panel.answer && slide === 1 + panel.items.length && (
        <section className="my-8 rounded-2xl border-2 border-taxi bg-night-850 p-8">
          <div className="text-sm font-semibold text-taxi-ink">Araştırma sorusunun cevabı</div>
          <h2 className="mt-2 text-3xl font-bold">[Araştırma sorunu buraya yaz]</h2>
          <p className="mt-3 text-ink-faint">Önceki sunumda cevap şu yapıdaydı:</p>
          <ol className="mt-2 list-decimal space-y-2 pl-6 text-xl leading-relaxed">{panel.answer.map((a, i) => <li key={i}>{a}</li>)}</ol>
        </section>
      )}
    </article>
  )
}

export function Thanks() {
  return (
    <div className="flex min-h-[70vh] flex-col justify-center">
      <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-6xl font-extrabold">Teşekkürler</motion.h1>
      <p className="mt-5 max-w-4xl text-xl text-ink-muted">
        Doğru depolama formatı (Parquet + bölümleme), bilinçli kalite kontrolü (kesinti ve MNAR ayrımı) ve geçmiş saat sinyalleriyle İstanbul trafiğinin yoğunlaşacağı bölge ve saatler yüksek doğrulukla öngörülebilir.
      </p>
      <div className="mt-10"><TeamList /></div>
      <div className="mt-12 text-5xl font-extrabold text-taxi-ink">Sorularınız?</div>
    </div>
  )
}
