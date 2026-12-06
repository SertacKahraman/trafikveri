import { useState } from 'react'
import d from '../content/ogrenci1.json'

const fmt = (v, dec = 0) =>
  v == null ? '—' : Number(v).toLocaleString('tr-TR', { minimumFractionDigits: dec, maximumFractionDigits: dec })

const Kart = ({ baslik, ton = 'text-signal', children, className = '' }) => (
  <div className={`rounded-2xl border border-night-700 bg-night-850 p-5 ${className}`}>
    {baslik && <div className={`mb-2 text-xs font-bold uppercase tracking-[0.15em] ${ton}`}>{baslik}</div>}
    <div className="text-[0.98rem] leading-snug">{children}</div>
  </div>
)

function Tabs({ value, onChange, options }) {
  return (
    <div className="inline-flex flex-wrap rounded-xl bg-night-800 p-1">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
            value === v ? 'bg-taxi text-on-taxi shadow-sm' : 'text-ink-muted hover:text-ink'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/* ---------------- SLAYT 0: AMAÇ & GENEL ÖZET ---------------- */
function GirisOzet() {
  const s2 = d.step2
  const s4 = d.step4
  const kpis = [
    ['Toplam Ham Kayıt', fmt(s2.total_rows_csv), '6 aylık İBB verisi (Haz–Kas 2024)'],
    ['Parquet Sıkıştırma', `-%${fmt(s2.compression_ratio_pct, 1)}`, `${fmt(s2.csv_size_mb, 0)} MB CSV → ${fmt(s2.parquet_size_mb, 1)} MB Parquet`],
    ['Tek Ay Okuma Hızı', `${fmt(s2.benchmarks.single_month_filter_2024_11.speedup_x, 1)}×`, 'Bölüm budama (year_month=2024-11)'],
    ['Uzamsal Kapsam', `${s4.unique_districts_matched} / 39 ilçe`, `${fmt(s4.unique_geohashes_6m)} Geohash (Adalar: motorlu araç yok)`],
  ]

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.2em] text-taxi-ink">VERİ HAZIRLAMA VE UZAMSAL-ZAMANSAL KEŞİF</div>
      <h1 className="mt-2 text-4xl font-extrabold leading-tight">Ham CSV'den Hızlı ve Zengin Büyük Veri Tablosuna</h1>
      <p className="mt-4 max-w-5xl rounded-2xl border-l-4 border-taxi bg-night-850 px-6 py-4 text-lg leading-relaxed">
        6 aylık ham İBB CSV dosyalarını (<strong>{fmt(s2.csv_size_mb, 1)} MB</strong>) tek şemada standartlaştırıp{' '}
        <strong>ay bazlı bölümlenmiş Parquet</strong> formatına dönüştürdük, <strong>12 zamansal özellik</strong> ekledik ve{' '}
        <strong>{fmt(s4.unique_geohashes_6m)} Geohash</strong> noktasını İstanbul'un ilçeleriyle uzamsal olarak eşleştirdik.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map(([label, val, sub]) => (
          <div key={label} className="rounded-2xl border border-night-700 bg-night-850 p-5">
            <div className="text-xs font-bold uppercase tracking-[0.14em] text-ink-faint">{label}</div>
            <div className="mt-2 text-3xl font-extrabold text-taxi-ink num">{val}</div>
            <div className="mt-1.5 text-xs text-ink-muted">{sub}</div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Kart baslik="1 · Depolama & Şema">
          6 aylık ham CSV tek şemada standartlaştırıldı ve ay bazlı bölümlenmiş Parquet'e çevrildi.
        </Kart>
        <Kart baslik="2 · Zaman Özellikleri">
          Saat, gün, mevsim, resmi tatiller (Kurban Bayramı dahil) ve okul açılışı sütunları eklendi.
        </Kart>
        <Kart baslik="3 · Konum Eşleştirme" ton="text-taxi-ink">
          2.462 Geohash hücresi İstanbul'un ilçeleri ve yakalarıyla eşleştirilip bölgesel örüntüler çıkarıldı.
        </Kart>
      </div>
    </article>
  )
}

/* ---------------- SLAYT 1: VERİ SÖZLÜĞÜ & ŞEMA ---------------- */
const RAW_SCHEMA = [
  ['DATE_TIME', 'Timestamp', '0%', '2024-06-01 00:00 → 2024-11-30 23:00', 'Saatlik ölçüm damgası'],
  ['LATITUDE / LONGITUDE', 'Double', '0%', '40.768–41.344 / 27.966–29.636', 'Geohash hücre merkez koordinatı'],
  ['GEOHASH', 'String (6)', '0%', '2.462 benzersiz hücre', '~0,6 × 0,9 km uzamsal ızgara kodu'],
  ['MINIMUM_SPEED', 'Int', '0%', '0 – 192 km/s', 'Hücredeki en düşük anlık hız'],
  ['MAXIMUM_SPEED', 'Int', '0%', '2 – 255 km/s', 'Hücredeki en yüksek anlık hız'],
  ['AVERAGE_SPEED', 'Int', '0%', '1 – 207 km/s (ort. 56,7)', 'Saatlik ortalama trafik hızı'],
  ['NUMBER_OF_VEHICLES', 'Int', '0%', '1 – 1.684 araç (ort. 106,9)', 'O saatte hücreden geçen GPS araç sayısı'],
]

const DERIVED_SCHEMA = [
  ['year, month, day, hour', 'Int', '0%', '2024 · 6–11 · 1–31 · 0–23', 'Temel takvim ayrıştırması'],
  ['day_of_week, day_name', 'Int / String', '0%', '1 (Pazartesi) – 7 (Pazar)', 'ISO haftanın günü'],
  ['is_weekend', 'Boolean', '0%', 'Hafta içi %70,6 / Sonu %29,4', 'İş günü – hafta sonu ayrımı'],
  ['season', 'String', '0%', 'Yaz (Haz–Ağu) / Sonbahar (Eyl–Kas)', '2 tam mevsim etiketi'],
  ['time_slot', 'String', '0%', '5 dilim (Gece, Sabah Pik, …)', 'Günün yoğunluk dilimleri'],
  ['is_holiday, holiday_name', 'Bool / String', '0%', 'Kurban Bayr., 15 Tem, 30 Ağu, 29 Eki', 'Resmi tatil bayrakları'],
  ['is_school_open', 'Boolean', '0%', '9 Eyl açılış (11–15 Kas ara tatil hariç)', 'Okul sezonu trafik etkisi'],
]

function VeriSozlugu() {
  const [tab, setTab] = useState('raw')
  const rows = tab === 'raw' ? RAW_SCHEMA : DERIVED_SCHEMA

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.2em] text-taxi-ink">ŞEMA VE VERİ SÖZLÜĞÜ</div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-extrabold">Veri Sözlüğü ve Format Standardizasyonu</h2>
        <Tabs value={tab} onChange={setTab} options={[['raw', '8 Ham Sütun'], ['derived', '12 Türetilen Zamansal Sütun']]} />
      </div>

      <div className="mt-5 overflow-x-auto rounded-2xl border border-night-700 bg-night-850">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-night-700 bg-night-800/60 text-xs uppercase tracking-[0.12em] text-ink-faint">
              <th className="px-4 py-3">Sütun</th>
              <th className="px-4 py-3">Tip</th>
              <th className="px-4 py-3">Null</th>
              <th className="px-4 py-3">Aralık / Değerler</th>
              <th className="px-4 py-3">Açıklama</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([col, typ, nl, rng, desc]) => (
              <tr key={col} className="border-b border-night-700/50 last:border-0">
                <td className="px-4 py-2.5 font-mono text-xs font-bold text-taxi-ink">{col}</td>
                <td className="px-4 py-2.5 text-xs text-ink-muted">{typ}</td>
                <td className="px-4 py-2.5 text-xs font-semibold text-ok num">{nl}</td>
                <td className="px-4 py-2.5 text-xs num">{rng}</td>
                <td className="px-4 py-2.5 text-xs text-ink-muted">{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <Kart baslik="Yakalanan Format Farkı (Temmuz 2024)">
          Haziran 2024 dosyası tırnaksız CSV iken, <strong>Temmuz 2024 itibarıyla</strong> İBB tarih ve koordinat alanlarına çift tırnak (<code className="text-xs">"..."</code>) eklemiş. PySpark'ta <code className="text-xs">quote='"'</code> ve açık <code className="text-xs">StructType</code> şeması ile 6 dosya tek geçişte standartlaştırıldı.
        </Kart>
        <Kart baslik="Açık Şema (StructType) Avantajı" ton="text-taxi-ink">
          PySpark'ta <code className="text-xs">inferSchema=True</code> kullanmak tüm 775 MB CSV'yi iki kez taratır. Açık şema tanımlayarak 6 dosya tek geçişte, doğru veri tipleriyle ve sıfır tip hatasıyla okundu.
        </Kart>
      </div>
    </article>
  )
}

/* ---------------- SLAYT 2: 6 AYLIK HACİM & AYLIK TRAFİK TRENDİ ---------------- */
const AY_AD = { '2024-06': 'Haziran', '2024-07': 'Temmuz', '2024-08': 'Ağustos', '2024-09': 'Eylül', '2024-10': 'Ekim', '2024-11': 'Kasım' }

function AylikHacim() {
  const [view, setView] = useState('rows') // 'rows' | 'trend'
  const months = d.step2.monthly_summary
  const maxRows = Math.max(...months.map((m) => m.rows))

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.2em] text-taxi-ink">6 AYLIK VERİ ENVANTERİ</div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-extrabold">6 Aylık Veri Hacmi ve Mevsimsel Akış</h2>
        <Tabs value={view} onChange={setView} options={[['rows', 'Kayıt Sayısı (Milyon)'], ['trend', 'Aylık Ort. Araç & Hız']]} />
      </div>

      <div className="mt-5 rounded-2xl border border-night-700 bg-night-850 p-6">
        <div className="grid gap-3">
          {months.map((m) => {
            const pctRow = (m.rows / maxRows) * 100
            const pctVeh = (m.avg_vehicles / 122) * 100
            const isYaz = m.year_month <= '2024-08'
            return (
              <div key={m.year_month} className="grid grid-cols-[110px_1fr_180px] items-center gap-4">
                <div>
                  <div className="text-sm font-bold">{AY_AD[m.year_month]}</div>
                  <div className="font-mono text-[0.72rem] text-ink-faint">{isYaz ? 'Yaz' : 'Sonbahar'}</div>
                </div>
                {view === 'rows' ? (
                  <div className="h-8 w-full overflow-hidden rounded-xl bg-night-800">
                    <div
                      className={`flex h-full items-center justify-end pr-3 text-xs font-bold text-on-taxi transition-[width] duration-500 ${isYaz ? 'bg-signal' : 'bg-taxi'}`}
                      style={{ width: `${pctRow}%` }}
                    >
                      {fmt(m.rows / 1e6, 2)}M satır
                    </div>
                  </div>
                ) : (
                  <div className="h-8 w-full overflow-hidden rounded-xl bg-night-800">
                    <div
                      className={`flex h-full items-center justify-end pr-3 text-xs font-bold text-on-taxi transition-[width] duration-500 ${m.year_month === '2024-10' ? 'bg-warn' : 'bg-taxi'}`}
                      style={{ width: `${pctVeh}%` }}
                    >
                      {fmt(m.avg_vehicles, 1)} araç/hücre·saat
                    </div>
                  </div>
                )}
                <div className="text-right text-xs text-ink-muted num">
                  Ort. hız: <strong className="text-ink">{fmt(m.avg_speed, 1)} km/s</strong> · {fmt(m.unique_geohashes)} hücre
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <Kart baslik="Yaz → Sonbahar Geçişi">
          Yaz aylarında ortalama hız <strong>57,6 → 56,8 km/s</strong> bandındayken, okulların açıldığı Sonbahar döneminde trafik yoğunlaşıp Kasım'da <strong>55,9 km/s</strong> seviyesine iner.
        </Kart>
        <Kart baslik="Ekim Zirvesi" ton="text-taxi-ink">
          En yüksek aylık araç yoğunluğu <strong>Ekim 2024 (113,9 araç/hücre·saat)</strong>, en sakin ay ise bayram tatilinin bulunduğu <strong>Haziran 2024 (101,7 araç/hücre·saat)</strong> olarak ölçüldü.
        </Kart>
      </div>
    </article>
  )
}

/* ---------------- SLAYT 3: DİSK BOYUTU — CSV vs PARQUET ---------------- */
function DiskBoyutu() {
  const s2 = d.step2
  const pqPct = (s2.parquet_size_mb / s2.csv_size_mb) * 100

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.2em] text-taxi-ink">FORMAT VE DEPOLAMA</div>
      <h2 className="mt-1 text-3xl font-extrabold">Disk Boyutu: Ham CSV vs. Partitioned Parquet</h2>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div className="rounded-2xl border border-night-700 bg-night-850 p-6">
          <div className="text-xs font-bold uppercase tracking-[0.14em] text-ink-faint">Aynı 10.240.540 Satır — Disk Karşılaştırması</div>

          <div className="mt-5 grid gap-5">
            <div>
              <div className="mb-1.5 flex items-baseline justify-between">
                <span className="font-bold">Ham CSV (6 Aylık Dosya)</span>
                <span className="text-lg font-extrabold text-warn num">{fmt(s2.csv_size_mb, 1)} MB</span>
              </div>
              <div className="h-10 w-full overflow-hidden rounded-xl bg-night-800">
                <div className="flex h-full w-full items-center pl-4 text-xs font-bold text-white bg-warn">
                  Metin tabanlı · satır satır saklama · sıkıştırmasız
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-baseline justify-between">
                <span className="font-bold">Partitioned Parquet (Snappy)</span>
                <span className="text-lg font-extrabold text-ok num">{fmt(s2.parquet_size_mb, 2)} MB</span>
              </div>
              <div className="h-10 w-full overflow-hidden rounded-xl bg-night-800">
                <div className="h-full rounded-xl bg-ok transition-[width] duration-500" style={{ width: `${pqPct}%` }} />
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3 border-t border-night-700/60 pt-4 text-center">
            <div>
              <div className="text-xs text-ink-faint">Sıkıştırma</div>
              <div className="text-2xl font-extrabold text-ok num">-%{fmt(s2.compression_ratio_pct, 1)}</div>
            </div>
            <div>
              <div className="text-xs text-ink-faint">Küçülme Katı</div>
              <div className="text-2xl font-extrabold text-taxi-ink num">{fmt(s2.size_reduction_x, 2)}×</div>
            </div>
            <div>
              <div className="text-xs text-ink-faint">PySpark Dönüşüm</div>
              <div className="text-2xl font-extrabold num">{fmt(s2.conversion_sec, 1)} sn</div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <Kart baslik="Hive Ay Bazlı Bölümleme (year_month)">
            <div className="mt-1 rounded-xl bg-night-900 p-3 font-mono text-xs leading-relaxed text-ink-muted">
              <div>data/processed/base_traffic.parquet/</div>
              <div className="pl-3 text-taxi-ink">├── year_month=2024-06/</div>
              <div className="pl-3 text-taxi-ink">├── year_month=2024-07/</div>
              <div className="pl-3 text-taxi-ink">├── …</div>
              <div className="pl-3 text-taxi-ink">└── year_month=2024-11/</div>
            </div>
          </Kart>
          <Kart baslik="Neden 11,4× Küçüldü?" ton="text-taxi-ink">
            Parquet veriyi <strong>kolon bazlı</strong> saklar: tekrar eden <code className="text-xs">GEOHASH</code>, koordinat ve zaman değerleri sözlük kodlaması (dictionary encoding) + Snappy ile sıkıştırılır; sıfır veri kaybıyla 10,24M satır %100 korunur.
          </Kart>
        </div>
      </div>
    </article>
  )
}

/* ---------------- SLAYT 4 (#ogrenci-1/4): OKUMA SÜRESİ & BÖLÜM BUDAMA (Öğr. 4 Atıf Hedefi!) ---------------- */
function OkumaSuresi() {
  const bm = d.step2.benchmarks
  const queries = [
    {
      name: 'Tam Tarama (count)',
      why: 'Parquet satır sayısını dosya alt bilgisinden (metadata) okur',
      csv: bm.full_count.csv_sec,
      pq: bm.full_count.parquet_sec,
      sp: bm.full_count.speedup_x,
    },
    {
      name: 'Kolon Agregasyonu (groupBy GEOHASH)',
      why: 'Columnar pruning: 8 sütunun sadece 3\'ü diskten okunur',
      csv: bm.columnar_groupby.csv_sec,
      pq: bm.columnar_groupby.parquet_sec,
      sp: bm.columnar_groupby.speedup_x,
    },
    {
      name: 'Tek Ay Filtresi (year_month = 2024-11)',
      why: 'Partition pruning: diğer 5 ayın dosyaları hiç açılmaz!',
      csv: bm.single_month_filter_2024_11.csv_sec,
      pq: bm.single_month_filter_2024_11.parquet_sec,
      sp: bm.single_month_filter_2024_11.speedup_x,
      highlight: true,
    },
  ]
  const maxSec = Math.max(...queries.map((q) => q.csv))

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.2em] text-taxi-ink">PERFORMANS & BÖLÜM BUDAMA</div>
      <h2 className="mt-1 text-3xl font-extrabold">Okuma Süresi ve Bölüm Budama (Partition Pruning)</h2>

      <div className="mt-5 grid gap-4">
        {queries.map((q) => (
          <div
            key={q.name}
            className={`rounded-2xl border p-4 ${
              q.highlight ? 'border-taxi bg-night-850 ring-1 ring-taxi/30' : 'border-night-700 bg-night-850'
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <span className="text-base font-bold">{q.name}</span>
                <span className="ml-2 text-xs text-ink-muted">— {q.why}</span>
              </div>
              <span className="rounded-full bg-taxi/15 px-3 py-0.5 text-sm font-extrabold text-taxi-ink num">
                {fmt(q.sp, 2)}× daha hızlı
              </span>
            </div>

            <div className="mt-3 grid gap-2">
              <div className="grid grid-cols-[74px_1fr_64px] items-center gap-3 text-xs">
                <span className="font-semibold text-ink-muted">Ham CSV</span>
                <div className="h-5 overflow-hidden rounded-lg bg-night-800">
                  <div className="h-full rounded-lg bg-warn" style={{ width: `${(q.csv / maxSec) * 100}%` }} />
                </div>
                <span className="text-right font-bold num">{fmt(q.csv, 2)} sn</span>
              </div>
              <div className="grid grid-cols-[74px_1fr_64px] items-center gap-3 text-xs">
                <span className="font-semibold text-ok">Parquet</span>
                <div className="h-5 overflow-hidden rounded-lg bg-night-800">
                  <div className="h-full rounded-lg bg-ok" style={{ width: `${Math.max(4, (q.pq / maxSec) * 100)}%` }} />
                </div>
                <span className="text-right font-bold text-ok num">{fmt(q.pq, 2)} sn</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <Kart baslik="Model Okuma Kazancı (~7×)">
          Ay bazlı bölümleme (<code className="text-xs">year_month</code>) sayesinde ileriye kayan model eğitiminde yalnızca ilgili ay okunuyor: <code className="text-xs">model_panel</code> üzerinde tüm veri <strong>0,68 sn</strong> → tek ay <strong>0,09 sn (~7× hızlanma)</strong>.
        </Kart>
        <Kart baslik="Ana Çıkarım" ton="text-taxi-ink">
          CSV metin formatı her satırı baştan sona çözmeye zorlar. <strong>Parquet + Bölüm Budama</strong>, aynı Spark kümesinde tek ay sorgularını <strong>2,09 sn → 0,18 sn (11,61×)</strong> seviyesine indirir.
        </Kart>
      </div>
    </article>
  )
}

/* ---------------- SLAYT 5: ZAMANSAL ÖRÜNTÜLER (24 SAAT, 7 GÜN, TATİLLER) ---------------- */
function ZamansalOruntuler() {
  const [tab, setTab] = useState('hour') // 'hour' | 'dow' | 'holiday'
  const [metric, setMetric] = useState('veh') // 'veh' | 'spd'

  const wk = d.hourly_weekday
  const we = d.hourly_weekend
  const dow = d.step3.by_day_of_week
  const hols = d.step3.by_holiday_weekday
  const normalVeh = hols.find((h) => h.holiday_name === 'Normal')?.avg_vehicles || 119.1

  const W = 760, H = 250, PL = 46, PR = 20, PT = 18, PB = 32
  const key = metric === 'veh' ? 'avg_vehicles' : 'avg_speed'
  const allVals = [...wk, ...we].map((r) => r[key])
  const minV = metric === 'veh' ? 0 : Math.floor(Math.min(...allVals) - 4)
  const maxV = metric === 'veh' ? Math.ceil(Math.max(...allVals) * 1.1) : Math.ceil(Math.max(...allVals) + 3)
  const xOf = (h) => PL + (h / 23) * (W - PL - PR)
  const yOf = (v) => H - PB - ((v - minV) / (maxV - minV)) * (H - PT - PB)
  const pathOf = (arr) => arr.map((r, i) => `${i === 0 ? 'M' : 'L'}${xOf(r.hour).toFixed(1)},${yOf(r[key]).toFixed(1)}`).join(' ')

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.2em] text-taxi-ink">ZAMANSAL KEŞİF (10,24M SATIR)</div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-extrabold">En Yoğun Saatler, Günler ve Tatil Etkisi</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={tab} onChange={setTab} options={[['hour', '24 Saatlik Profil'], ['dow', 'Haftanın 7 Günü'], ['holiday', 'Resmi Tatiller']]} />
          {tab !== 'holiday' && (
            <Tabs value={metric} onChange={setMetric} options={[['veh', 'Araç'], ['spd', 'Hız']]} />
          )}
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-night-700 bg-night-850 p-5">
        {tab === 'hour' && (
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5 font-semibold"><i className="inline-block h-2.5 w-5 rounded bg-taxi" />Hafta İçi</span>
                <span className="flex items-center gap-1.5 font-semibold text-ink-muted"><i className="inline-block h-0.5 w-5 border-t-2 border-dashed border-signal" />Hafta Sonu</span>
              </div>
              <span className="text-ink-muted num">
                Hafta içi en yoğun saat: <strong className="text-taxi-ink">07:00 (178,4 araç)</strong> · En yavaş saat: <strong className="text-warn">18:00 (52,1 km/s)</strong>
              </span>
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible">
              {/* Sabah & Aksam Pik golgeleri */}
              <rect x={xOf(6.5)} y={PT} width={xOf(9.5) - xOf(6.5)} height={H - PT - PB} fill="var(--color-taxi)" opacity="0.1" rx="6" />
              <rect x={xOf(16.5)} y={PT} width={xOf(19.5) - xOf(16.5)} height={H - PT - PB} fill="var(--color-warn)" opacity="0.1" rx="6" />
              {/* Yatay cizgiler */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const v = minV + t * (maxV - minV)
                const y = yOf(v)
                return (
                  <g key={t}>
                    <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="var(--color-night-700)" strokeDasharray="3 3" />
                    <text x={PL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="var(--color-ink-faint)">{Math.round(v)}</text>
                  </g>
                )
              })}
              {/* X ekseni saatler */}
              {[0, 3, 6, 9, 12, 15, 18, 21, 23].map((h) => (
                <text key={h} x={xOf(h)} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--color-ink-faint)">
                  {String(h).padStart(2, '0')}:00
                </text>
              ))}
              <path d={pathOf(we)} fill="none" stroke="var(--color-signal)" strokeWidth="2.5" strokeDasharray="6 4" />
              <path d={pathOf(wk)} fill="none" stroke="var(--color-taxi)" strokeWidth="3" />
              {wk.map((r) => (
                <circle key={r.hour} cx={xOf(r.hour)} cy={yOf(r[key])} r={r.hour === 7 || r.hour === 18 ? 4.8 : 2.6}
                  fill={r.hour === 18 ? 'var(--color-warn)' : 'var(--color-taxi)'} />
              ))}
            </svg>
          </div>
        )}

        {tab === 'dow' && (
          <div className="grid gap-3">
            {dow.map((r) => {
              const val = metric === 'veh' ? r.avg_vehicles : r.avg_speed
              const maxD = metric === 'veh' ? 130 : 62
              const minD = metric === 'veh' ? 0 : 50
              const pct = ((val - minD) / (maxD - minD)) * 100
              const isPeak = r.day_name === 'Persembe' || r.day_name === 'Cuma'
              const isQuiet = r.day_name === 'Pazar'
              const trName = { Sali: 'Salı', Carsamba: 'Çarşamba', Persembe: 'Perşembe' }[r.day_name] || r.day_name
              return (
                <div key={r.day_of_week} className="grid grid-cols-[110px_1fr_140px] items-center gap-4">
                  <span className="text-sm font-bold">{trName}</span>
                  <div className="h-7 overflow-hidden rounded-xl bg-night-800">
                    <div
                      className={`h-full rounded-xl transition-[width] duration-500 ${isPeak ? 'bg-warn' : isQuiet ? 'bg-ok' : 'bg-taxi'}`}
                      style={{ width: `${Math.max(10, pct)}%` }}
                    />
                  </div>
                  <span className="text-right text-sm font-bold num">
                    {metric === 'veh' ? `${fmt(r.avg_vehicles, 1)} araç` : `${fmt(r.avg_speed, 2)} km/s`}
                  </span>
                </div>
              )
            })}
          </div>
        )}

        {tab === 'holiday' && (
          <div className="grid gap-3">
            {[...hols].reverse().map((h) => {
              const diffPct = ((h.avg_vehicles - normalVeh) / normalVeh) * 100
              const lbl = { 'Kurban Bayrami': 'Kurban Bayramı (5 iş günü)', '30 Agustos': '30 Ağustos', Normal: 'Normal Hafta İçi (119 gün)' }[h.holiday_name] || h.holiday_name
              const isNorm = h.holiday_name === 'Normal'
              return (
                <div key={h.holiday_name} className="grid grid-cols-[220px_1fr_170px] items-center gap-4">
                  <span className="text-sm font-bold">{lbl}</span>
                  <div className="h-7 overflow-hidden rounded-xl bg-night-800">
                    <div
                      className={`flex h-full items-center justify-end pr-3 text-xs font-bold text-on-taxi ${isNorm ? 'bg-taxi' : 'bg-ok'}`}
                      style={{ width: `${(h.avg_vehicles / 125) * 100}%` }}
                    >
                      {fmt(h.avg_vehicles, 1)} araç
                    </div>
                  </div>
                  <div className="text-right text-xs num">
                    {isNorm ? <span className="text-ink-muted">Referans · {fmt(h.avg_speed, 1)} km/s</span> : (
                      <span className="font-bold text-ok">{fmt(diffPct, 1)}% araç · {fmt(h.avg_speed, 1)} km/s</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Kart baslik="En Yoğun Günler">
          <strong>Perşembe (119,9 araç)</strong> ve <strong>Cuma (55,94 km/s)</strong> haftanın zirvesi; <strong>Pazar (68,6 araç, 59,12 km/s)</strong> en rahat gün.
        </Kart>
        <Kart baslik="Çift Pik Yapısı">
          Hafta içi <strong>07:00</strong>'de araç sayısı tepe yapar (<strong>178,4</strong>); <strong>18:00</strong>'de ise hız <strong>52,1 km/s</strong> ile dip noktaya iner.
        </Kart>
        <Kart baslik="Tatil & Okul Etkisi" ton="text-taxi-ink">
          Kurban Bayramı'nda hafta içi araç hacmi <strong>-%38,7</strong> düşer; okul açılışıyla Yaz (57,1) → Sonbahar (56,3 km/s) yavaşlaması görülür.
        </Kart>
      </div>
    </article>
  )
}

/* ---------------- SLAYT 6: UZAMSAL ZENGİNLEŞTİRME & İLÇE ANALİZİ ---------------- */
function UzamsalAnaliz() {
  const [tab, setTab] = useState('slow') // 'slow' | 'busy' | 'fd'
  const s4 = d.step4
  const fd = d.step5.fundamental_diagram_bins
  const list = tab === 'slow' ? s4.slowest_10_districts : s4.busiest_10_districts_by_vehicles

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.2em] text-taxi-ink">UZAMSAL EŞLEŞTİRME (38 İLÇE)</div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-extrabold">İlçe, Yaka ve Temel Trafik Diyagramı</h2>
        <Tabs value={tab} onChange={setTab} options={[['slow', 'En Yavaş 10 İlçe'], ['busy', 'En Yoğun 10 İlçe'], ['fd', 'Araç–Hız İlişkisi']]} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="rounded-2xl border border-night-700 bg-night-850 p-5">
          {tab !== 'fd' ? (
            <div className="grid gap-2.5">
              {list.map((r, i) => {
                const val = tab === 'slow' ? r.avg_speed : r.avg_vehicles
                const pct = tab === 'slow' ? (val / 40) * 100 : (val / 250) * 100
                const isAvr = r.SIDE === 'Avrupa'
                return (
                  <div key={r.DISTRICT} className="grid grid-cols-[145px_1fr_92px] items-center gap-3 text-xs">
                    <span className="truncate font-bold">
                      <span className="mr-1.5 text-ink-faint num">{i + 1}.</span>{r.DISTRICT}
                    </span>
                    <div className="h-5 overflow-hidden rounded-lg bg-night-800">
                      <div className={`h-full rounded-lg ${isAvr ? 'bg-taxi' : 'bg-signal'}`} style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                    <span className="text-right font-bold num">
                      {tab === 'slow' ? `${fmt(val, 1)} km/s` : `${fmt(val, 1)} araç`}
                    </span>
                  </div>
                )
              })}
              <div className="mt-2 flex gap-4 text-xs text-ink-muted">
                <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-4 rounded bg-taxi" />Avrupa Yakası</span>
                <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-4 rounded bg-signal" />Anadolu Yakası</span>
              </div>
            </div>
          ) : (
            <div className="grid gap-2.5">
              <div className="text-xs font-semibold text-ink-muted">Hücre Başına Saatlik Araç Dilimi → Ortalama Hız (km/s)</div>
              {fd.map((b) => (
                <div key={b.bin_id} className="grid grid-cols-[80px_1fr_120px] items-center gap-3 text-xs">
                  <span className="font-mono font-bold">{b.veh_bin}</span>
                  <div className="h-5 overflow-hidden rounded-lg bg-night-800">
                    <div className={`h-full rounded-lg ${b.veh_bin === '450+' ? 'bg-warn' : 'bg-taxi'}`} style={{ width: `${(b.avg_speed / 68) * 100}%` }} />
                  </div>
                  <span className="text-right font-bold num">{fmt(b.avg_speed, 1)} km/s <span className="font-normal text-ink-faint">({fmt(b.rows / 1e6, 2)}M)</span></span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <Kart baslik="Avrupa vs. Anadolu Yakası">
            <div className="grid grid-cols-2 gap-3 text-xs num">
              {s4.by_side.filter((x) => x.SIDE !== 'Il Disi').map((x) => (
                <div key={x.SIDE} className="rounded-xl bg-night-800/70 p-3">
                  <div className="font-bold text-taxi-ink">{x.SIDE}</div>
                  <div className="mt-1 text-lg font-extrabold">{fmt(x.avg_speed, 1)} km/s</div>
                  <div className="text-ink-muted">{fmt(x.avg_vehicles, 0)} araç · {fmt(x.geohashes)} hücre</div>
                </div>
              ))}
            </div>
          </Kart>
          <Kart baslik="Broadcast Join Performansı">
            2.462 Geohash <code className="text-xs">shapely</code> ile <strong>{fmt(s4.timings_sec.shapely_spatial_join, 2)} sn</strong>'de eşleşti; 10,24M satırla PySpark Broadcast Join yalnızca <strong>{fmt(s4.timings_sec.spark_broadcast_join_10_24M, 2)} sn</strong> sürdü.
          </Kart>
          <Kart baslik="Yol Kapasitesi Etkisi" ton="text-taxi-ink">
            <strong>201–300 araç</strong> diliminde çok şeritli otoyollar nedeniyle hız 60,4 km/s kalırken, <strong>450+ araç</strong> eşiğinde otoyollar bile tıkanıp hız <strong>47,3 km/s</strong>'e düşer.
          </Kart>
        </div>
      </div>
    </article>
  )
}

export const SAYFALAR = [
  GirisOzet,
  VeriSozlugu,
  AylikHacim,
  DiskBoyutu,
  OkumaSuresi, // #ogrenci-1/4 -> Ogrenci4.jsx atif hedefi!
  ZamansalOruntuler,
  UzamsalAnaliz,
]

export default function Ogrenci1({ slide = 0 }) {
  const Sayfa = SAYFALAR[Math.max(0, Math.min(SAYFALAR.length - 1, slide))]
  return <Sayfa />
}
