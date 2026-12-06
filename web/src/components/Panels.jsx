import { motion } from 'framer-motion'
import { MEMBERS, STUDENTS } from '../content/team.js'
import TrafficMap from './TrafficMap.jsx'
import Ogrenci4, { SAYFALAR as OGRENCI4_SAYFALAR } from './Ogrenci4.jsx'

const TYPE = {
  table: { label: 'TABLO', icon: '▦' },
  chart: { label: 'GRAFİK', icon: '📊' },
  code: { label: 'KOD', icon: '</>' },
  sim: { label: 'SİMÜLASYON', icon: '▶' },
}

const FLOW = [
  ['Veri kaynağı', 'Açık kaynak veri seti', 'Kaynak'],
  ['Veri ve formatlar', 'CSV / Parquet, farklı boyutlar', 1],
  ['Temizlik ve anomali', 'Kural + istatistik', 2],
  ['PySpark aggregation', 'groupBy, window, join', 3],
  ['ML', 'süre tahmini', 4],
  ['Performans + Dashboard', 'pandas vs Spark × CSV vs Parquet', 5],
]
const TECH = ['PySpark', 'pandas', 'scikit-learn', 'Parquet', 'CSV', 'Python', 'React + ECharts (dashboard)']
const CHECKS = [
  ['Gerçek, açık kaynak veri', '[veri seti adı ve kaynağı]'],
  ['En az 3 veri büyüklüğü', '[kullandığın boyutlar]'],
  ['Ölçeklenebilir teknoloji', '[ör. PySpark]'],
  ['En az 2 format', '[ör. CSV ve Parquet]'],
  ['İleri analitik', '[ör. aggregation, window, join]'],
  ['Performans ölçümü', '[süre, bellek, disk boyutu]'],
  ['Görselleştirme', '[grafik / harita / simülasyon]'],
  ['"Neden" yorumu', 'her kartta "Ana çıkarım"'],
  ['Mimari şema', 'veri akışı slaytı'],
  ['Ayrı öğrenci katkısı', 'her öğrenci için ayrı panel'],
]

export function slideCount(panel) {
  if (panel.kind === 'intro') return 4
  if (panel.id === 'ogrenci-4') return OGRENCI4_SAYFALAR.length
  if (panel.kind === 'student') return 1 + panel.items.length + (panel.answer ? 1 : 0)
  return 1
}

const studentLabel = (s) => (s.name === s.role ? s.role : s.name)

function Placeholder({ children, className = '' }) {
  return <span className={`rounded-md border border-dashed border-taxi/60 bg-taxi/10 px-2 py-0.5 text-taxi-ink ${className}`}>{children}</span>
}

function TeamList() {
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {STUDENTS.map((s) => (
        <div key={s.n} className="rounded-2xl border border-night-700 bg-night-850 p-4">
          <div className="text-2xl font-bold">{s.role}</div>
          <div className="mt-1 text-ink-muted">{MEMBERS[s.n - 1].name ? <>{s.name} · <span className="num">{s.no}</span></> : <Placeholder className="text-base">[Ad Soyad · Numara]</Placeholder>}</div>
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
            <div className="mb-2 text-sm font-semibold tracking-[0.2em] text-taxi-ink">BÜYÜK VERİ ANALİTİĞİ · PROJE</div>
            <h1 className="text-5xl font-extrabold leading-tight tracking-tight"><Placeholder className="text-5xl">[Proje Başlığı]</Placeholder></h1>
            <div className="mt-5 grid gap-3 lg:grid-cols-2">
              <p className="rounded-2xl border border-night-700 bg-night-850 p-5 text-lg"><span className="block text-sm font-semibold text-signal">Problem</span>[Problemi bir iki cümleyle yaz. Önceki sunumda: çok sayıda kaydı olan gerçek bir veri setinden davranış çıkarmak.]</p>
              <p className="rounded-2xl border border-taxi/50 bg-night-850 p-5 text-lg"><span className="block text-sm font-semibold text-taxi-ink">Araştırma sorusu</span>[Önceki sunumda: veri büyüdükçe klasik analiz yaklaşımı ne zaman yetersiz kalıyor?]</p>
            </div>
          </motion.div>
          <h2 className="mt-8 mb-3 text-xl font-bold">Ekip</h2>
          <TeamList />
        </>
      )}

      {slide === 1 && (
        <div className="grid gap-5">
          <h2 className="text-3xl font-extrabold">Veri ve teknolojiler</h2>
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-night-700 bg-night-850 p-5">
              <div className="text-sm font-semibold text-signal">Veri seti</div>
              <div className="mt-1 text-lg font-bold">[Veri setinin adı, dönemi]</div>
              <div className="mt-2 text-ink-muted">[Ham kayıt sayısı, kolon sayısı, CSV ve Parquet dosya boyutları]</div>
              <div className="mt-1 text-ink-muted">[Temizlik sonrası kalan kayıt ve yüzdesi]</div>
            </div>
            <div className="rounded-2xl border border-night-700 bg-night-850 p-5">
              <div className="text-sm font-semibold text-signal">Veri büyüklükleri</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {['[boyut 1]', '[boyut 2]', '[boyut 3]', '[tamamı]', '[sentetik]'].map((s) => <Placeholder key={s}>{s}</Placeholder>)}
              </div>
              <p className="mt-3 text-sm text-ink-faint">Önceki sunumda: küçükten tam veriye 5 boyut + ölçeklenmiş sentetik veri.</p>
            </div>
            <div className="rounded-2xl border border-night-700 bg-night-850 p-5">
              <div className="text-sm font-semibold text-signal">Teknolojiler</div>
              <div className="mt-2 flex flex-wrap gap-2">{TECH.map((t) => <span key={t} className="rounded-full border border-night-600 px-3 py-0.5 text-sm text-ink-muted">{t}</span>)}</div>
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
                  <div className="text-xs font-semibold text-taxi-ink">{typeof who === 'number' ? STUDENTS[who - 1].role : who}</div>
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
        <>
          <h2 className="mb-1 text-3xl font-extrabold">Veri haritada: İstanbul trafiği gün gün</h2>
          <p className="mb-4 text-ink-muted">2.420 geohash hücresi (~0,6 × 0,9 km), Haziran–Kasım 2024. Ay, gün ve saat seçerek filtrele; ▶ ile günleri ya da saatleri oynat.</p>
          <TrafficMap />
        </>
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
  if (panel.id === 'ogrenci-4') return <Ogrenci4 slide={slide} />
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
      <p className="mt-5 max-w-4xl text-xl text-ink-muted">[Sunumun tek cümlelik ana mesajı. Önceki sunumda: formatı değiştirmek motoru değiştirmekten daha etkili, ama RAM dolunca Spark gibi dağıtık bir motor gerekiyor.]</p>
      <div className="mt-10"><TeamList /></div>
      <div className="mt-12 text-5xl font-extrabold text-taxi-ink">Sorularınız?</div>
    </div>
  )
}
