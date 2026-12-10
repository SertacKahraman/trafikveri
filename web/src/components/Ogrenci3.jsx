import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import d from '../content/ogrenci3.json'

const fmt = (v, dec = 0) =>
  v == null ? '—' : Number(v).toLocaleString('tr-TR', { minimumFractionDigits: dec, maximumFractionDigits: dec })

const DAY_TR = {
  1: 'Pazartesi',
  2: 'Salı',
  3: 'Çarşamba',
  4: 'Perşembe',
  5: 'Cuma',
  6: 'Cumartesi',
  7: 'Pazar',
}

const DAY_NAME_FIX = {
  Sali: 'Salı',
  Carsamba: 'Çarşamba',
  Persembe: 'Perşembe',
}

const HOLIDAY_TR = {
  Normal: 'Normal Hafta İçi',
  'Kurban Bayrami': 'Kurban Bayramı',
  '15 Temmuz': '15 Temmuz',
  '30 Agustos': '30 Ağustos',
  '29 Ekim': '29 Ekim',
}

const SLOT_TR = {
  'Gece (00-05)': 'Gece (00–05)',
  'Sabah Pik (06-09)': 'Sabah Pik (06–09)',
  'Gunduz (10-15)': 'Gündüz (10–15)',
  'Aksam Pik (16-20)': 'Akşam Pik (16–20)',
  'Aksam (21-23)': 'Akşam (21–23)',
}

const Kart = ({ baslik, ton = 'text-signal', children, className = '' }) => (
  <div className={`rounded-2xl border border-night-700 bg-night-850 p-5 ${className}`}>
    {baslik && <div className={`mb-2 text-xs font-extrabold tracking-[0.06em] ${ton}`}>{baslik}</div>}
    <div className="text-[0.98rem] leading-snug">{children}</div>
  </div>
)

function Not({ children }) {
  return (
    <p className="mt-4 border-l-4 border-taxi pl-4 text-sm leading-relaxed text-ink-muted">
      {children}
    </p>
  )
}

function Tabs({ value, onChange, options }) {
  return (
    <div className="inline-flex flex-wrap rounded-xl bg-night-800 p-1">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onChange(v)
          }}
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

/**
 * Tıklandığında tam ekran modal (lightbox) içinde büyüyen grafik/görsel kartı.
 * Ana slaytta yalnızca "Büyüt" düğmesi yer alır; sekme kontrolleri modal açıkken de kullanılabilir.
 */
function ZoomableCard({ title, subtitle, modalRight, children, className = '' }) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open])

  return (
    <>
      <div
        className={`group relative rounded-2xl border border-night-700 bg-night-850 p-5 transition hover:border-taxi/70 ${className}`}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            {title && <div className="text-sm font-bold text-ink">{title}</div>}
            {subtitle && <div className="text-xs text-ink-muted">{subtitle}</div>}
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            title="Tam ekran büyüt"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-night-600 bg-night-800 px-2.5 py-1 text-[0.75rem] font-semibold text-ink-muted transition hover:border-taxi hover:bg-taxi hover:text-on-taxi"
          >
            <span aria-hidden>⤢</span> Büyüt
          </button>
        </div>
        <div onDoubleClick={() => setOpen(true)} className="cursor-zoom-in">
          {children}
        </div>
      </div>

      {open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title || 'Grafik görünümü'}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm sm:p-8"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-h-[92vh] w-full max-w-[1440px] overflow-y-auto rounded-3xl border border-night-600 bg-night-850 p-6 shadow-2xl sm:p-8"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-night-700 pb-3">
                <div>
                  {title && <h3 className="text-xl font-extrabold text-ink">{title}</h3>}
                  {subtitle && <p className="text-sm text-ink-muted">{subtitle}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {modalRight}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-xl bg-taxi px-4 py-1.5 text-sm font-bold text-on-taxi hover:bg-taxi-deep"
                  >
                    ✕ Kapat (ESC)
                  </button>
                </div>
              </div>
              <div>{children}</div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}

/* =========================================================================
   SLAYT 1 (Slide 0): KAPAK & GENEL ÖZET
   ========================================================================= */
function KapakOzet() {
  const { meta, overall, free_flow: ff, congestion_overall: ci, highlights } = d
  const slowestDay = DAY_TR[highlights.slowest_cell.day_of_week]
  const busiestDay = DAY_TR[highlights.busiest_cell.day_of_week]

  const kpis = [
    [
      'Analiz Edilen Veri',
      fmt(meta.analyzed_rows),
      `Kısmi kesinti yaşanan 9 saat (${fmt(meta.excluded_partial_hour_rows)} satır) hariç`,
      'text-taxi-ink',
    ],
    [
      'Gece Referans Hızı',
      `${fmt(ff.mean_free_flow_speed, 2)} km/s`,
      `02:00–05:00 arası yol boşken · ${fmt(ff.total_cells)} bölge hücresi`,
      'text-ok',
    ],
    [
      'Genel Yoğunluk İndeksi',
      `%${fmt(ci.avg_congestion_pct, 2)}`,
      `Gece referansına göre ort. hız kaybı (${fmt(overall.avg_speed, 2)} km/s)`,
      'text-warn',
    ],
    [
      'En Yavaş Zaman Dilimi',
      `${slowestDay} ${String(highlights.slowest_cell.hour).padStart(2, '0')}:00`,
      `${fmt(highlights.slowest_cell.avg_speed, 2)} km/s · En yoğun akış: ${busiestDay} 07:00`,
      'text-danger',
    ],
  ]

  return (
    <article>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold tracking-[0.18em] text-taxi-ink">
          PANEL 3 · PYSPARK YOĞUNLUK, DARBOĞAZ VE KORİDOR ANALİZİ
        </div>
        <span className="rounded-full border border-taxi/40 bg-taxi/10 px-3 py-0.5 text-xs font-bold text-taxi-ink">
          Ahmet Çalışıcı · <span className="num">233311042</span>
        </span>
      </div>

      <h1 className="mt-2 text-4xl font-extrabold leading-tight">
        PySpark ile Yoğunluk, Darboğaz ve Koridor Analizi
      </h1>

      <p className="mt-4 max-w-5xl rounded-2xl border-l-4 border-taxi bg-night-850 px-6 py-4 text-lg leading-relaxed">
        Kısmi kesinti yaşanan 9 saat hariç tutulan <strong>{fmt(meta.analyzed_rows)} satır</strong> temiz İstanbul trafik verisi üzerinde,{' '}
        <strong>PySpark</strong> ile günlük ve saatlik yoğunluk profilini, ilçe ve yaka darboğazlarını, 7 günlük anomali trendini ve pik saat koridor yayılımını çıkardık.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map(([label, val, sub, tone]) => (
          <div key={label} className="rounded-2xl border border-night-700 bg-night-850 p-5">
            <div className="text-xs font-bold tracking-[0.06em] text-ink-faint">{label}</div>
            <div className={`mt-2 text-3xl font-extrabold num ${tone}`}>{val}</div>
            <div className="mt-1.5 text-xs text-ink-muted">{sub}</div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Kart baslik="1 · Zamansal & Bölgesel Özetler">
          Günlük ve saatlik profil, 38 ilçe, Avrupa/Anadolu yakaları, hafta sonu, resmi tatil ve okul dönemi karşılaştırmaları.
        </Kart>
        <Kart baslik="2 · Darboğaz Tespiti">
          Her bölgenin gece boş yol hızına göre gündüz ne kadar yavaşladığı ölçülerek sabah ve akşam pik darboğazları sıralandı.
        </Kart>
        <Kart baslik="3 · 7 Günlük Trend & Koridorlar" ton="text-taxi-ink">
          7 günlük kayan ortalama ile bayram/tatil anomalileri ve sabah–akşam koridor hız düşüşleri analiz edildi.
        </Kart>
      </div>
    </article>
  )
}

/* =========================================================================
   SLAYT 2 (Slide 1): PYSPARK PARALEL İŞLEME AKIŞI
   ========================================================================= */
const FLOW_STEPS = [
  ['1 · Parquet Okuma', 'Aylık bölümlenmiş sıkıştırılmış dosyadan yalnız gereken sütunlar okunur', '122,3 MB · 6 ay'],
  ['2 · Kısmi Kesinti Filtresi', 'Veri akışının yarım kaldığı 9 saat (16.160 satır) analiz dışı bırakılır', '10.031.881 satır'],
  ['3 · PySpark Paralel Gruplama', '10 milyon+ satır tüm işlemci çekirdeklerinde paralel olarak özetlenir', 'Çok çekirdekli'],
  ['4 · Özet Sonuçlar', 'Günlük ve saatlik profil, 38 ilçe, yaka, tatil ve darboğaz tabloları üretilir', '16,1 sn analiz'],
]

function PySparkMimari() {
  const { meta, overall } = d
  return (
    <article>
      <div className="text-xs font-bold tracking-[0.18em] text-taxi-ink">DAĞITIK HESAPLAMA AKIŞI</div>
      <h2 className="mt-1 text-3xl font-extrabold">10 Milyon Satırı PySpark Nasıl İşliyor?</h2>

      <div className="mt-5">
        <ZoomableCard
          title="4 Adımlı Paralel Veri İşleme Hattı"
          subtitle="Temiz Parquet verisi belleğe tek seferde alınır, tüm özet tablolar paralel çekirdeklerde üretilir"
        >
          <div className="grid gap-3 md:grid-cols-4">
            {FLOW_STEPS.map(([step, desc, badge], i) => (
              <div key={step} className="relative flex items-stretch gap-2">
                <div className="flex flex-1 flex-col justify-between rounded-2xl border border-night-700 bg-night-800/45 p-4">
                  <div>
                    <div className="text-sm font-extrabold text-taxi-ink">{step}</div>
                    <p className="mt-2 text-xs leading-relaxed text-ink-muted">{desc}</p>
                  </div>
                  <div className="mt-4">
                    <span className="inline-block rounded-lg border border-taxi/40 bg-taxi/10 px-2.5 py-1 text-xs font-bold text-taxi-ink num">
                      {badge}
                    </span>
                  </div>
                </div>
                {i < FLOW_STEPS.length - 1 && (
                  <span className="hidden self-center text-xl font-bold text-taxi-ink md:block" aria-hidden>
                    →
                  </span>
                )}
              </div>
            ))}
          </div>
        </ZoomableCard>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-night-700 bg-night-850 p-5 text-center">
          <div className="text-xs font-bold tracking-[0.06em] text-ink-faint">Çalışma Süresi</div>
          <div className="mt-2 text-3xl font-extrabold text-taxi-ink num">{fmt(meta.step1_sec, 1)} sn</div>
          <div className="mt-1 text-xs text-ink-muted">
            Toplam süre · Asıl analiz: <strong className="text-ink num">{fmt(meta.step1_agg_sec, 1)} sn</strong>
          </div>
        </div>
        <div className="rounded-2xl border border-night-700 bg-night-850 p-5 text-center">
          <div className="text-xs font-bold tracking-[0.06em] text-ink-faint">İşlenen Araç Kaydı</div>
          <div className="mt-2 text-3xl font-extrabold text-signal num">{fmt(overall.total_vehicles / 1e9, 2)} Milyar</div>
          <div className="mt-1 text-xs text-ink-muted">
            6 ayda <strong className="text-ink num">{fmt(overall.unique_hours)}</strong> aktif saatlik ölçüm
          </div>
        </div>
        <div className="rounded-2xl border border-night-700 bg-night-850 p-5 text-center">
          <div className="text-xs font-bold tracking-[0.06em] text-ink-faint">Uzamsal Kapsam</div>
          <div className="mt-2 text-3xl font-extrabold text-ok num">{overall.unique_districts} ilçe / {fmt(overall.unique_geohashes)} hücre</div>
          <div className="mt-1 text-xs text-ink-muted">Avrupa (25 ilçe) ve Anadolu (13 ilçe)</div>
        </div>
      </div>

      <div className="mt-5 rounded-2xl border-l-4 border-taxi bg-night-850 px-6 py-4">
        <div className="text-xs font-extrabold tracking-[0.06em] text-taxi-ink">Neden PySpark?</div>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
          10 milyon satır üzerinde 12 farklı özet tablo (günlük ve saatlik profil, 38 ilçe, yaka, tatil, okul ve 2.415 bölge hücresi) tek oturumda yalnızca{' '}
          <strong className="text-ink">16,1 saniyede</strong> hesaplandı. Her işlemci çekirdeği kendi veri parçasını önce yerinde özetlediği için hem bellek taşması yaşanmaz hem de veri yıllarca büyüse bile aynı kod değişmeden ölçeklenir.
        </p>
      </div>
    </article>
  )
}

/* =========================================================================
   SLAYT 3 (Slide 2): GÜNLÜK VE SAATLİK YOĞUNLUK PROFİLİ (Zaman Dilimi Analizi)
   ========================================================================= */
function ZamanDilimiAnalizi() {
  const [metric, setMetric] = useState('speed') // 'speed' | 'veh'
  const [hoverHour, setHoverHour] = useState(18)
  const { slowest_cell, busiest_cell, fastest_cell } = d.highlights

  const wk = d.congestion_by_hour_weekend.filter((r) => !r.is_weekend)
  const we = d.congestion_by_hour_weekend.filter((r) => r.is_weekend)

  // Haftanın 7 günü özeti (day_hour_matrix üzerinden gün bazlı ortalama)
  const dailySummary = [1, 2, 3, 4, 5, 6, 7].map((dayNum) => {
    const cells = d.day_hour_matrix.filter((r) => r.d === dayNum)
    const avgSpd = cells.reduce((a, c) => a + c.s, 0) / (cells.length || 1)
    const avgVeh = cells.reduce((a, c) => a + c.v, 0) / (cells.length || 1)
    return { d: dayNum, label: DAY_TR[dayNum], avg_speed: avgSpd, avg_vehicles: avgVeh }
  })

  const key = metric === 'speed' ? 'avg_speed' : 'avg_vehicles'
  const actWk = wk.find((r) => r.hour === hoverHour) || wk[18]
  const actWe = we.find((r) => r.hour === hoverHour) || we[18]

  const W = 740, H = 270, PL = 48, PR = 20, PT = 18, PB = 32
  const allVals = [...wk, ...we].map((r) => r[key])
  const minV = metric === 'speed' ? Math.floor(Math.min(...allVals) - 2) : 0
  const maxV = metric === 'speed' ? Math.ceil(Math.max(...allVals) + 2) : Math.ceil(Math.max(...allVals) * 1.1)
  const xOf = (h) => PL + (h / 23) * (W - PL - PR)
  const yOf = (v) => H - PB - ((v - minV) / (maxV - minV || 1)) * (H - PT - PB)
  const pathOf = (arr) =>
    arr.map((r, i) => `${i === 0 ? 'M' : 'L'}${xOf(r.hour).toFixed(1)},${yOf(r[key]).toFixed(1)}`).join(' ')

  const tabControl = (
    <Tabs
      value={metric}
      onChange={(v) => {
        setMetric(v)
        setHoverHour(v === 'speed' ? 18 : 7)
      }}
      options={[
        ['speed', 'Ortalama Hız (km/s)'],
        ['veh', 'Ort. Araç Sayısı / Hücre'],
      ]}
    />
  )

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.18em] text-taxi-ink">ZAMAN DİLİMİ ANALİZİ</div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-extrabold">Günlük ve Saatlik Yoğunluk Profili</h2>
        {tabControl}
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-[1.45fr_1fr]">
        <ZoomableCard
          title={
            metric === 'speed'
              ? '24 Saatlik Ortalama Hız Profili (Hafta İçi vs. Hafta Sonu)'
              : '24 Saatlik Araç Yoğunluğu Profili (Hafta İçi vs. Hafta Sonu)'
          }
          subtitle="Saat noktalarının üzerine gelin · Sabah (06–09) ve Akşam (16–20) pik dilimleri vurgulu"
          modalRight={tabControl}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5 font-semibold">
                <i className={`inline-block h-2.5 w-5 rounded ${metric === 'speed' ? 'bg-taxi' : 'bg-danger'}`} />
                Hafta İçi
              </span>
              <span className="flex items-center gap-1.5 font-semibold text-ink-muted">
                <i className="inline-block h-0.5 w-5 border-t-2 border-dashed border-signal" />
                Hafta Sonu
              </span>
            </div>
            <span className="rounded-lg bg-night-800 px-2.5 py-1 font-semibold num">
              {String(hoverHour).padStart(2, '0')}:00 → H.İçi{' '}
              <strong className={metric === 'speed' ? 'text-taxi-ink' : 'text-danger'}>
                {metric === 'speed' ? `${fmt(actWk.avg_speed, 2)} km/s` : `${fmt(actWk.avg_vehicles, 1)} araç`}
              </strong>{' '}
              · H.Sonu{' '}
              <strong className="text-signal">
                {metric === 'speed' ? `${fmt(actWe.avg_speed, 2)} km/s` : `${fmt(actWe.avg_vehicles, 1)} araç`}
              </strong>
            </span>
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible">
            <rect x={xOf(6)} y={PT} width={xOf(9) - xOf(6)} height={H - PT - PB} fill="var(--color-warn)" opacity="0.12" rx="4" />
            <rect x={xOf(16)} y={PT} width={xOf(20) - xOf(16)} height={H - PT - PB} fill="var(--color-danger)" opacity="0.12" rx="4" />
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const v = minV + t * (maxV - minV)
              const y = yOf(v)
              return (
                <g key={t}>
                  <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="var(--color-night-700)" strokeDasharray="3 3" />
                  <text x={PL - 7} y={y + 4} textAnchor="end" fontSize="11" fill="var(--color-ink-faint)">
                    {metric === 'speed' ? fmt(v, 0) : Math.round(v)}
                  </text>
                </g>
              )
            })}
            {[0, 3, 6, 9, 12, 15, 18, 21, 23].map((h) => (
              <text key={h} x={xOf(h)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--color-ink-faint)">
                {String(h).padStart(2, '0')}:00
              </text>
            ))}
            <path d={pathOf(we)} fill="none" stroke="var(--color-signal)" strokeWidth="2.8" strokeDasharray="6 4" />
            <path
              d={pathOf(wk)}
              fill="none"
              stroke={metric === 'speed' ? 'var(--color-taxi)' : 'var(--color-danger)'}
              strokeWidth="3.4"
            />
            {wk.map((r) => (
              <g key={r.hour} onMouseEnter={() => setHoverHour(r.hour)} className="cursor-pointer">
                <rect x={xOf(r.hour) - 13} y={PT} width={26} height={H - PT - PB} fill="transparent" />
                <circle
                  cx={xOf(r.hour)}
                  cy={yOf(r[key])}
                  r={r.hour === hoverHour ? 6 : r.hour === 7 || r.hour === 18 ? 4.4 : 2.8}
                  fill={r.hour === 18 ? 'var(--color-danger)' : r.hour === 7 ? 'var(--color-warn)' : metric === 'speed' ? 'var(--color-taxi)' : 'var(--color-danger)'}
                  stroke={r.hour === hoverHour ? 'var(--color-ink)' : 'none'}
                  strokeWidth="1.6"
                />
              </g>
            ))}
          </svg>
        </ZoomableCard>

        <ZoomableCard
          title="Haftanın 7 Günü Özeti"
          subtitle={metric === 'speed' ? 'Günlük ortalama hız (km/s)' : 'Günlük ort. araç sayısı / hücre'}
          modalRight={tabControl}
        >
          <div className="grid gap-3 pt-1">
            {dailySummary.map((r) => {
              const val = r[key]
              const pct =
                metric === 'speed'
                  ? ((val - 52) / (61 - 52)) * 100
                  : (val / 130) * 100
              const isBusyDay = r.d === 4 || r.d === 5
              const isSunday = r.d === 7
              return (
                <div key={r.d} className="grid grid-cols-[105px_1fr_102px] items-center gap-3 text-xs">
                  <span className="font-bold text-ink">{r.label}</span>
                  <div className="h-6 overflow-hidden rounded-lg bg-night-800">
                    <div
                      className={`h-full rounded-lg transition-[width] duration-500 ${
                        isBusyDay ? 'bg-warn' : isSunday ? 'bg-ok' : 'bg-taxi'
                      }`}
                      style={{ width: `${Math.max(14, Math.min(100, pct))}%` }}
                    />
                  </div>
                  <span className="text-right font-bold whitespace-nowrap num">
                    {metric === 'speed' ? `${fmt(r.avg_speed, 2)} km/s` : `${fmt(r.avg_vehicles, 1)} araç`}
                  </span>
                </div>
              )
            })}
          </div>
          <div className="mt-4 border-t border-night-700/60 pt-3 text-xs text-ink-muted">
            <strong className="text-warn">Perşembe & Cuma</strong> haftanın en yoğun iş günleri;{' '}
            <strong className="text-ok">Pazar</strong> en sakin ve en akıcı gün.
          </div>
        </ZoomableCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Kart baslik="En Yavaş Dilim: Cuma 18:00" ton="text-danger">
          Ortalama hız <strong>{fmt(slowest_cell.avg_speed, 2)} km/s</strong> ile haftanın en düşük noktasında ({fmt(slowest_cell.avg_vehicles, 1)} araç/hücre).
        </Kart>
        <Kart baslik="En Yoğun Akış: Perşembe 07:00" ton="text-warn">
          Sabah işe gidişte <strong>{fmt(busiest_cell.avg_vehicles, 1)} araç/hücre</strong> ile zirve hacim görülür; hemen ardından Cuma 07:00 (181 araç).
        </Kart>
        <Kart baslik="En Akıcı Dilim: Pazar 04:00" ton="text-ok">
          Hafta sonu sabaha karşı hız <strong>{fmt(fastest_cell.avg_speed, 2)} km/s</strong> seviyesine çıkarken araç sayısı 26'ya kadar geriler.
        </Kart>
      </div>
    </article>
  )
}

/* =========================================================================
   SLAYT 4 (Slide 3): İLÇE & YAKA (AVRUPA VS. ANADOLU) ANALİZİ
   ========================================================================= */
function IlceYakaAnalizi() {
  const [tab, setTab] = useState('slow')
  const avr = d.by_side.find((s) => s.SIDE === 'Avrupa')
  const ana = d.by_side.find((s) => s.SIDE === 'Anadolu')
  const ciAvr = d.congestion_by_side.find((s) => s.SIDE === 'Avrupa')
  const ciAna = d.congestion_by_side.find((s) => s.SIDE === 'Anadolu')

  const vehDiffPct = (ana.avg_vehicles / avr.avg_vehicles - 1) * 100
  const spdDiff = avr.avg_speed - ana.avg_speed

  const list = tab === 'slow' ? d.top10_slowest_districts : d.top10_busiest_districts
  const maxBar = tab === 'slow' ? 38 : 255

  const tabControl = (
    <Tabs
      value={tab}
      onChange={setTab}
      options={[
        ['slow', 'En Yavaş 10 İlçe'],
        ['busy', 'En Yoğun 10 İlçe (Araç)'],
        ['side', 'Avrupa / Anadolu'],
      ]}
    />
  )

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.18em] text-taxi-ink">BÖLGESEL ANALİZ (38 İLÇE · 2 YAKA)</div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-extrabold">İlçe ve Yaka (Avrupa vs. Anadolu) Analizi</h2>
        {tabControl}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <ZoomableCard
          title={
            tab === 'slow'
              ? 'En Düşük Ortalama Hıza Sahip 10 İlçe (6 Aylık Temiz Veri)'
              : tab === 'busy'
                ? 'Hücre Başına En Yüksek Araç Yoğunluğuna Sahip 10 İlçe'
                : 'Avrupa vs. Anadolu Yakası Karşılaştırması'
          }
          modalRight={tabControl}
        >
          {tab !== 'side' ? (
            <div className="grid gap-2.5">
              {list.map((r, idx) => {
                const val = tab === 'slow' ? r.avg_speed : r.avg_vehicles
                const pct = Math.min(100, (val / maxBar) * 100)
                const isAvr = r.SIDE === 'Avrupa'
                return (
                  <div key={r.DISTRICT} className="grid grid-cols-[195px_1fr_148px] items-center gap-3 text-xs">
                    <div className="flex items-center gap-2 font-bold whitespace-nowrap">
                      <span className="w-6 shrink-0 text-right text-ink-faint num">{idx + 1}.</span>
                      <span>{r.DISTRICT}</span>
                    </div>
                    <div className="h-6 overflow-hidden rounded-lg bg-night-800">
                      <div
                        className={`flex h-full items-center justify-end pr-2 text-[0.7rem] font-bold text-on-taxi transition-[width] duration-500 ${
                          isAvr ? 'bg-taxi' : 'bg-signal'
                        }`}
                        style={{ width: `${Math.max(18, pct)}%` }}
                      >
                        {r.SIDE}
                      </div>
                    </div>
                    <span className="text-right font-bold whitespace-nowrap num">
                      {tab === 'slow' ? (
                        <>
                          {fmt(r.avg_speed, 2)} km/s <span className="font-normal text-ink-faint">({fmt(r.avg_vehicles, 0)} araç)</span>
                        </>
                      ) : (
                        <>
                          {fmt(r.avg_vehicles, 1)} araç <span className="font-normal text-ink-faint">({fmt(r.avg_speed, 1)} km/s)</span>
                        </>
                      )}
                    </span>
                  </div>
                )
              })}
              <div className="mt-2 flex flex-wrap gap-5 border-t border-night-700/60 pt-2.5 text-xs text-ink-muted">
                <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-4 rounded bg-taxi" />Avrupa Yakası (25 ilçe)</span>
                <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-4 rounded bg-signal" />Anadolu Yakası (13 ilçe)</span>
              </div>
            </div>
          ) : (
            <div className="grid gap-4">
              {[
                ['Ort. Araç / Hücre·Saat', avr.avg_vehicles, ana.avg_vehicles, 'araç', 140],
                ['Ortalama Hız', avr.avg_speed, ana.avg_speed, 'km/s', 65],
                ['Yoğunluk İndeksi', ciAvr.avg_congestion_pct, ciAna.avg_congestion_pct, '%', 25],
                ['Toplam Araç Payı', avr.vehicle_share_pct, ana.vehicle_share_pct, '%', 70],
              ].map(([label, vAvr, vAna, unit, maxScale]) => (
                <div key={label} className="rounded-xl border border-night-700 bg-night-800/40 p-3.5">
                  <div className="mb-2 text-xs font-bold text-ink">{label}</div>
                  <div className="grid gap-1.5 text-xs">
                    <div className="grid grid-cols-[72px_1fr_84px] items-center gap-2">
                      <span className="font-semibold text-taxi-ink">Avrupa</span>
                      <div className="h-5 overflow-hidden rounded-lg bg-night-800">
                        <div className="h-full rounded-lg bg-taxi" style={{ width: `${(vAvr / maxScale) * 100}%` }} />
                      </div>
                      <span className="text-right font-bold num">{unit === '%' ? `%${fmt(vAvr, 2)}` : `${fmt(vAvr, 2)} ${unit}`}</span>
                    </div>
                    <div className="grid grid-cols-[72px_1fr_84px] items-center gap-2">
                      <span className="font-semibold text-signal">Anadolu</span>
                      <div className="h-5 overflow-hidden rounded-lg bg-night-800">
                        <div className="h-full rounded-lg bg-signal" style={{ width: `${(vAna / maxScale) * 100}%` }} />
                      </div>
                      <span className="text-right font-bold num">{unit === '%' ? `%${fmt(vAna, 2)}` : `${fmt(vAna, 2)} ${unit}`}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ZoomableCard>

        <div className="flex flex-col gap-4">
          <Kart baslik="Yaka Farkı: Anadolu Daha Yoğun & Yavaş" ton="text-signal">
            Anadolu yakası daha az hücreye ({fmt(ana.unique_geohashes)} vs. {fmt(avr.unique_geohashes)}) sahip olmasına karşın hücre başına{' '}
            <strong>%{fmt(vehDiffPct, 1)} daha yoğun</strong> ({fmt(ana.avg_vehicles, 1)} vs. {fmt(avr.avg_vehicles, 1)} araç) ve{' '}
            <strong>{fmt(spdDiff, 2)} km/s daha yavaş</strong> ({fmt(ana.avg_speed, 2)} vs. {fmt(avr.avg_speed, 2)} km/s).
          </Kart>
          <Kart baslik="Şehir İçi Yavaşlık vs. Otoyol Hacmi">
            <strong>Gaziosmanpaşa ({fmt(d.top10_slowest_districts[0].avg_speed, 2)} km/s)</strong> ve{' '}
            <strong>Güngören ({fmt(d.top10_slowest_districts[1].avg_speed, 2)} km/s)</strong> dar şehir içi yollarla en yavaş ilçelerken;{' '}
            <strong>Sultanbeyli ({fmt(d.top10_busiest_districts[0].avg_vehicles, 1)} araç)</strong> ve{' '}
            <strong>Bağcılar ({fmt(d.top10_busiest_districts[1].avg_vehicles, 1)} araç)</strong> TEM/E-5 koridoru nedeniyle hücre başına en yüksek araç akışını taşır.
          </Kart>
          <Kart baslik="Yoğunluk İndeksi Farkı" ton="text-taxi-ink">
            Gece referansına göre ortalama hız kaybı Anadolu'da <strong>%{fmt(ciAna.avg_congestion_pct, 2)}</strong>, Avrupa'da{' '}
            <strong>%{fmt(ciAvr.avg_congestion_pct, 2)}</strong> olarak ölçüldü.
          </Kart>
        </div>
      </div>
    </article>
  )
}

/* =========================================================================
   SLAYT 5 (Slide 4): TAKVİM, RESMİ TATİL VE OKUL ETKİSİ
   ========================================================================= */
function TakvimTatilOkul() {
  const [tab, setTab] = useState('holiday')
  const holOrder = ['Normal', '30 Agustos', '15 Temmuz', '29 Ekim', 'Kurban Bayrami']
  const hols = holOrder
    .map((k) => d.by_holiday_weekday.find((x) => x.holiday_name === k))
    .filter(Boolean)

  const wkndFalse = d.by_weekend.find((x) => !x.is_weekend)
  const wkndTrue = d.by_weekend.find((x) => x.is_weekend)
  const wkndDiffPct = (wkndTrue.avg_vehicles / wkndFalse.avg_vehicles - 1) * 100

  const schClosed = d.by_school_weekday_non_holiday.find((x) => !x.is_school_open)
  const schOpen = d.by_school_weekday_non_holiday.find((x) => x.is_school_open)

  const tabControl = (
    <Tabs
      value={tab}
      onChange={setTab}
      options={[
        ['holiday', 'Resmi Tatiller (Hafta İçi)'],
        ['school', 'Hafta Sonu & Okul Etkisi'],
        ['slot', '5 Zaman Dilimi'],
      ]}
    />
  )

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.18em] text-taxi-ink">TAKVİM VE DAVRANIŞ KIRILIMLARI</div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-extrabold">Takvim, Resmi Tatil ve Okul Etkisi</h2>
        {tabControl}
      </div>

      <div className="mt-5">
        <ZoomableCard
          title={
            tab === 'holiday'
              ? 'Hafta İçi Resmi Tatiller vs. Normal İş Günü (119 Normal Gün Bazlı)'
              : tab === 'school'
                ? 'Hafta İçi / Hafta Sonu ve Tatilsiz Hafta İçi Okul Etkisi'
                : 'Günün 5 Zaman Diliminde Ortalama Hız ve Araç Akışı'
          }
          modalRight={tabControl}
        >
          {tab === 'holiday' && (
            <div className="grid gap-3.5">
              {hols.map((h) => {
                const isNorm = h.holiday_name === 'Normal'
                const pctW = (h.avg_vehicles / 128) * 100
                return (
                  <div key={h.holiday_name} className="grid grid-cols-[190px_1fr_210px] items-center gap-4">
                    <div>
                      <div className="text-sm font-bold">{HOLIDAY_TR[h.holiday_name] || h.holiday_name}</div>
                      <div className="text-[0.72rem] text-ink-faint num">{h.unique_days} hafta içi gün</div>
                    </div>
                    <div className="h-8 overflow-hidden rounded-xl bg-night-800">
                      <div
                        className={`flex h-full items-center justify-between px-3 text-xs font-bold text-on-taxi transition-[width] duration-500 ${
                          isNorm ? 'bg-taxi' : 'bg-ok'
                        }`}
                        style={{ width: `${pctW}%` }}
                      >
                        <span className="num">{fmt(h.avg_vehicles, 2)} araç</span>
                        <span className="num opacity-90">{fmt(h.avg_speed, 2)} km/s</span>
                      </div>
                    </div>
                    <div className="text-right text-xs num">
                      {isNorm ? (
                        <span className="rounded-lg bg-night-800 px-2.5 py-1 font-semibold text-ink-muted">Referans Baz</span>
                      ) : (
                        <span className="font-extrabold text-ok">
                          {fmt(h.veh_diff_vs_normal_pct, 2)}% araç · +{fmt(h.speed_diff_vs_normal_kmh, 2)} km/s
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {tab === 'school' && (
            <div className="grid gap-5 md:grid-cols-2">
              <div className="rounded-2xl border border-night-700 bg-night-800/40 p-5">
                <div className="text-xs font-extrabold tracking-[0.06em] text-taxi-ink">Hafta İçi vs. Hafta Sonu</div>
                <div className="mt-4 grid gap-3">
                  {[
                    ['Hafta İçi', wkndFalse, 'bg-taxi'],
                    ['Hafta Sonu', wkndTrue, 'bg-ok'],
                  ].map(([lbl, r, col]) => (
                    <div key={lbl}>
                      <div className="mb-1 flex justify-between text-xs font-bold">
                        <span>{lbl} ({r.unique_days} gün)</span>
                        <span className="num">{fmt(r.avg_vehicles, 2)} araç · {fmt(r.avg_speed, 2)} km/s</span>
                      </div>
                      <div className="h-6 overflow-hidden rounded-lg bg-night-800">
                        <div className={`h-full rounded-lg ${col}`} style={{ width: `${(r.avg_vehicles / 130) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 rounded-xl bg-night-850 px-3.5 py-2.5 text-xs text-ink-muted">
                  Hafta sonu araç yoğunluğu hafta içine göre <strong className="text-ok num">{fmt(wkndDiffPct, 1)}%</strong> düşer; ortalama hız{' '}
                  <strong className="text-ok num">+{fmt(wkndTrue.avg_speed - wkndFalse.avg_speed, 2)} km/s</strong> artar.
                </div>
              </div>

              <div className="rounded-2xl border border-night-700 bg-night-800/40 p-5">
                <div className="text-xs font-extrabold tracking-[0.06em] text-signal">Okul Etkisi (Tatilsiz Hafta İçi)</div>
                <div className="mt-4 grid gap-3">
                  {[
                    ['Okul Kapalı', schClosed, 'bg-taxi'],
                    ['Okul Açık', schOpen, 'bg-warn'],
                  ].map(([lbl, r, col]) => (
                    <div key={lbl}>
                      <div className="mb-1 flex justify-between text-xs font-bold">
                        <span>{lbl} ({r.unique_days} gün)</span>
                        <span className="num">{fmt(r.avg_vehicles, 2)} araç · {fmt(r.avg_speed, 2)} km/s</span>
                      </div>
                      <div className="h-6 overflow-hidden rounded-lg bg-night-800">
                        <div className={`h-full rounded-lg ${col}`} style={{ width: `${(r.avg_vehicles / 130) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 rounded-xl bg-night-850 px-3.5 py-2.5 text-xs text-ink-muted">
                  Okul açık iş günlerinde araç sayısı <strong className="text-warn num">+{fmt(d.school_impact.veh_diff_open_vs_closed_pct, 2)}%</strong> artarken, ortalama hız{' '}
                  <strong className="text-warn num">{fmt(d.school_impact.speed_diff_open_vs_closed_kmh, 2)} km/s</strong> geriler.
                </div>
              </div>
            </div>
          )}

          {tab === 'slot' && (
            <div className="grid gap-3">
              {d.by_time_slot.map((s) => {
                const isPeak = s.time_slot.includes('Pik')
                return (
                  <div key={s.time_slot} className="grid grid-cols-[170px_1fr_180px] items-center gap-4">
                    <span className="text-sm font-bold">{SLOT_TR[s.time_slot] || s.time_slot}</span>
                    <div className="h-7 overflow-hidden rounded-xl bg-night-800">
                      <div
                        className={`flex h-full items-center justify-end pr-3 text-xs font-bold text-on-taxi ${
                          s.time_slot.includes('Aksam Pik') ? 'bg-danger' : isPeak ? 'bg-warn' : 'bg-taxi'
                        }`}
                        style={{ width: `${(s.avg_vehicles / 155) * 100}%` }}
                      >
                        {fmt(s.avg_vehicles, 1)} araç/hücre
                      </div>
                    </div>
                    <span className="text-right text-xs font-bold num">
                      {fmt(s.avg_speed, 2)} km/s <span className="font-normal text-ink-faint">({fmt(s.rows / 1e6, 2)}M satır)</span>
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </ZoomableCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Kart baslik="Kurban Bayramı: -%38,97 Araç" ton="text-ok">
          5 hafta içi bayram gününde araç yoğunluğu <strong>119,67 → 73,04</strong>'e inerken şehir ortalaması <strong>+4,16 km/s</strong> hızlanır.
        </Kart>
        <Kart baslik="Tek Günlük Resmi Tatiller">
          <strong>29 Ekim (-%27,49)</strong>, <strong>15 Temmuz (-%25,34)</strong> ve <strong>30 Ağustos (-%22,61)</strong> belirgin ve tutarlı düşüş gösterir.
        </Kart>
        <Kart baslik="Okul Açılışı Sinyali" ton="text-warn">
          Tatiller arındırıldığında okul açık iş günlerinde <strong>+%2,51</strong> araç artışı ve <strong>-0,52 km/s</strong> yavaşlama net biçimde ölçülür.
        </Kart>
      </div>
    </article>
  )
}

/* =========================================================================
   SLAYT 6 (Slide 5): GECE REFERANS HIZI & YOĞUNLUK İNDEKSİ YÖNTEMİ
   ========================================================================= */
function WindowVeSerbestAkis() {
  const wk = d.congestion_by_hour_weekend.filter((r) => !r.is_weekend)
  const we = d.congestion_by_hour_weekend.filter((r) => r.is_weekend)
  const [hoverH, setHoverH] = useState(18)

  const actWk = wk.find((r) => r.hour === hoverH) || wk[18]
  const actWe = we.find((r) => r.hour === hoverH) || we[18]

  const W = 760, H = 275, PL = 46, PR = 20, PT = 18, PB = 32
  const maxY = 28
  const xOf = (h) => PL + (h / 23) * (W - PL - PR)
  const yOf = (v) => H - PB - (v / maxY) * (H - PT - PB)
  const pathOf = (arr) =>
    arr.map((r, i) => `${i === 0 ? 'M' : 'L'}${xOf(r.hour).toFixed(1)},${yOf(r.avg_congestion_pct).toFixed(1)}`).join(' ')

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.18em] text-taxi-ink">YOĞUNLUK ÖLÇÜM YÖNTEMİ</div>
      <h2 className="mt-1 text-3xl font-extrabold">Gece Referans Hızı ve Yoğunluk İndeksi Nasıl Hesaplandı?</h2>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-taxi/50 bg-night-850 p-4">
          <div className="text-xs font-extrabold tracking-[0.06em] text-taxi-ink">1 · Gece Referans Hızı</div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink">
            Her bölgenin gece <strong>02:00–05:00</strong> arası yol boşken ulaştığı normal hız: şehir genelinde ortalama{' '}
            <strong className="text-taxi-ink num">{fmt(d.free_flow.mean_free_flow_speed, 2)} km/s</strong> ({fmt(d.free_flow.total_cells)} bölge hücresi).
          </p>
        </div>

        <div className="rounded-2xl border border-warn/50 bg-night-850 p-4">
          <div className="text-xs font-extrabold tracking-[0.06em] text-warn">2 · Yoğunluk İndeksi</div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink">
            Gündüz hızının gece referansına göre yüzde kaç düştüğü. <strong>%0</strong> = tamamen akıcı, <strong>%50</strong> = hız yarıya düşmüş. Şehir ortalaması:{' '}
            <strong className="text-warn num">%{fmt(d.congestion_overall.avg_congestion_pct, 2)}</strong>.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <ZoomableCard
          title="Saatlik Yoğunluk İndeksi Eğrisi (Hafta İçi vs. Hafta Sonu)"
          subtitle="Saat noktalarının üzerine gelin · Sabah (07–09) ve Akşam (17–19) pik bantları vurgulu"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5 font-semibold"><i className="inline-block h-2.5 w-5 rounded bg-danger" />Hafta İçi</span>
              <span className="flex items-center gap-1.5 font-semibold text-ink-muted"><i className="inline-block h-0.5 w-5 border-t-2 border-dashed border-taxi" />Hafta Sonu</span>
            </div>
            <span className="rounded-lg bg-night-800 px-2.5 py-1 font-semibold num">
              {String(hoverH).padStart(2, '0')}:00 → H.İçi <strong className="text-danger">%{fmt(actWk.avg_congestion_pct, 1)}</strong> · H.Sonu{' '}
              <strong className="text-taxi-ink">%{fmt(actWe.avg_congestion_pct, 1)}</strong>
            </span>
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible">
            <rect x={xOf(7)} y={PT} width={xOf(9) - xOf(7)} height={H - PT - PB} fill="var(--color-warn)" opacity="0.12" rx="4" />
            <rect x={xOf(17)} y={PT} width={xOf(19) - xOf(17)} height={H - PT - PB} fill="var(--color-danger)" opacity="0.12" rx="4" />
            {[0, 7, 14, 21, 28].map((v) => (
              <g key={v}>
                <line x1={PL} y1={yOf(v)} x2={W - PR} y2={yOf(v)} stroke="var(--color-night-700)" strokeDasharray="3 3" />
                <text x={PL - 7} y={yOf(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-ink-faint)">%{v}</text>
              </g>
            ))}
            {[0, 3, 6, 9, 12, 15, 18, 21, 23].map((h) => (
              <text key={h} x={xOf(h)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--color-ink-faint)">
                {String(h).padStart(2, '0')}:00
              </text>
            ))}
            <path d={pathOf(we)} fill="none" stroke="var(--color-taxi)" strokeWidth="2.8" strokeDasharray="6 4" />
            <path d={pathOf(wk)} fill="none" stroke="var(--color-danger)" strokeWidth="3.4" />
            {wk.map((r) => (
              <g key={r.hour} onMouseEnter={() => setHoverH(r.hour)} className="cursor-pointer">
                <rect x={xOf(r.hour) - 13} y={PT} width={26} height={H - PT - PB} fill="transparent" />
                <circle
                  cx={xOf(r.hour)}
                  cy={yOf(r.avg_congestion_pct)}
                  r={r.hour === hoverH ? 6 : 3.2}
                  fill="var(--color-danger)"
                  stroke={r.hour === hoverH ? 'var(--color-ink)' : 'none'}
                  strokeWidth="1.6"
                />
              </g>
            ))}
          </svg>
        </ZoomableCard>

        <div className="flex flex-col justify-between gap-3">
          <Kart baslik="Neden ortalama hız tek başına yetmez?">
            Otoyoldaki 45 km/s hız ciddi tıkanıklık demekken, şehir içi dar bir caddede 35 km/s akıcı olabilir. Her bölgeyi kendi gece hızıyla ölçmek adil kıyaslama sağlar.
          </Kart>
          <Kart baslik="Darboğazlar nasıl sıralandı?" ton="text-danger">
            Hafta içi sabah (07–09) ve akşam (17–19) pik saatlerinde hız kaybı en yüksek ilçe ve hücreler PySpark pencere sıralamasıyla belirlendi.
          </Kart>
          <Kart baslik="7 günlük ortalama ne işe yarar?" ton="text-taxi-ink">
            Günlük hafta içi–hafta sonu dalgalanmalarını yumuşatarak ana eğilimi ortaya çıkarır; bayram, tatil ve okul açılışı gibi sıradışı günleri netleştirir.
          </Kart>
        </div>
      </div>
    </article>
  )
}

/* =========================================================================
   SLAYT 7 (Slide 6): PARAMETRELİ DARBOĞAZ ANALİZİ
   ========================================================================= */
function DarbogazAnalizi() {
  const [period, setPeriod] = useState('evening')
  const [level, setLevel] = useState('district')

  const rows =
    period === 'morning'
      ? level === 'district'
        ? d.bottleneck_districts_morning
        : d.bottleneck_cells_morning
      : level === 'district'
        ? d.bottleneck_districts_evening
        : d.bottleneck_cells_evening

  const maxCI = level === 'district' ? 54 : 78

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <Tabs
        value={period}
        onChange={setPeriod}
        options={[
          ['morning', 'Sabah Pik (07–09)'],
          ['evening', 'Akşam Pik (17–19)'],
        ]}
      />
      <Tabs
        value={level}
        onChange={setLevel}
        options={[
          ['district', 'İlçe Bazlı'],
          ['cell', 'Bölge Hücresi'],
        ]}
      />
    </div>
  )

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.18em] text-taxi-ink">DARBOĞAZ TESPİTİ · PİK SAAT SIRALAMASI</div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-extrabold">Parametreli Darboğaz Analizi</h2>
        {controls}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.65fr_1fr]">
        <ZoomableCard
          title={`${period === 'morning' ? 'Hafta İçi Sabah Pik (07–09)' : 'Hafta İçi Akşam Pik (17–19)'} — En Kritik 10 ${
            level === 'district' ? 'Darboğaz İlçe' : 'Darboğaz Bölge Hücresi'
          }`}
          subtitle="Gece referans hızına göre pik saatlerdeki ortalama hız kaybı yüzdesi"
          modalRight={controls}
        >
          <div className="grid gap-2.5">
            {rows.map((r) => {
              const pct = Math.min(100, (r.avg_congestion_pct / maxCI) * 100)
              const ff = level === 'district' ? r.avg_free_flow_speed : r.free_flow_speed
              const isAvr = r.SIDE === 'Avrupa'
              const name = level === 'district' ? r.DISTRICT : `${r.GEOHASH} · ${r.DISTRICT}`
              return (
                <div key={name} className="grid grid-cols-[210px_1fr_190px] items-center gap-3 text-xs">
                  <div className="flex items-center gap-2.5 font-bold whitespace-nowrap">
                    <span className="w-8 shrink-0 text-right font-extrabold text-ink-faint num">#{r.bottleneck_rank}</span>
                    <span className={`truncate ${level === 'cell' ? 'font-mono text-[0.74rem]' : ''}`}>{name}</span>
                  </div>
                  <div className="h-6 overflow-hidden rounded-lg bg-night-800">
                    <div
                      className={`flex h-full items-center justify-end pr-2.5 text-[0.7rem] font-extrabold text-on-taxi transition-[width] duration-500 ${
                        r.bottleneck_rank <= 3 ? 'bg-danger' : isAvr ? 'bg-taxi' : 'bg-signal'
                      }`}
                      style={{ width: `${Math.max(18, pct)}%` }}
                    >
                      %{fmt(r.avg_congestion_pct, 1)}
                    </div>
                  </div>
                  <div className="text-right text-[0.74rem] text-ink-muted whitespace-nowrap num">
                    <strong className="text-ink">{fmt(ff, 0)}→{fmt(r.avg_speed, 1)}</strong> km/s · {fmt(r.avg_vehicles, 0)} araç
                  </div>
                </div>
              )
            })}
          </div>
        </ZoomableCard>

        <div className="flex flex-col gap-4">
          <Kart baslik="Sabah Pik (07–09) Özeti" ton="text-warn">
            <strong>İlçe:</strong> Avcılar (<strong>%35,65</strong>), Bahçelievler (%35,29), Bayrampaşa (%34,61) — batıdan merkeze E-5/TEM girişleri kilitlenir.<br />
            <span className="mt-1.5 block">
              <strong>Kritik Hücreler:</strong> <code className="text-xs">sxk9f8</code> (Eyüpsultan, <strong>%67,40</strong>), <code className="text-xs">sxk9w9</code> (Ümraniye, %64,14), <code className="text-xs">sxkb99</code> (Pendik, %63,74).
            </span>
          </Kart>
          <Kart baslik="Akşam Pik (17–19) Özeti" ton="text-danger">
            <strong>İlçe:</strong> Beşiktaş (<strong>%48,76</strong>, 53→25,5 km/s), Şişli (%44,70), Bağcılar (%43,43) — köprü bağlantı ve merkezi iş alanları hızının yarısını kaybeder.<br />
            <span className="mt-1.5 block">
              <strong>Kritik Hücreler:</strong> <code className="text-xs">sxk9u2</code> (Beşiktaş, <strong>%73,00</strong>), <code className="text-xs">sxk9n4</code> (Kadıköy, %71,97), <code className="text-xs">sxk9gf</code> (Sarıyer, %71,14).
            </span>
          </Kart>
          <Kart baslik="Güvenilirlik Eşiği" ton="text-taxi-ink">
            Hücre sıralamasında az veriyle oluşan yanıltıcı uçları elemek için hafta içi pik penceresinde en az <strong>150 saatlik gözlem</strong> şartı uygulanmıştır.
          </Kart>
        </div>
      </div>
    </article>
  )
}

/* =========================================================================
   SLAYT 8 (Slide 7): 7 GÜNLÜK KAYAN PENCERE TRENDİ VE ANOMALİ GÜNLER
   ========================================================================= */
const MONTH_X_LABELS = [
  ['2024-06-01', 'Haz'],
  ['2024-07-01', 'Tem'],
  ['2024-08-01', 'Ağu'],
  ['2024-09-01', 'Eyl'],
  ['2024-10-01', 'Eki'],
  ['2024-11-01', 'Kas'],
]

const KEY_DATES = [
  ['2024-06-17', 'Kurban B.', 'var(--color-danger)'],
  ['2024-06-24', 'Bayram Dönüş', 'var(--color-warn)'],
  ['2024-07-15', '15 Tem', 'var(--color-danger)'],
  ['2024-08-30', '30 Ağu', 'var(--color-danger)'],
  ['2024-09-09', 'Okul Açılış', 'var(--color-ok)'],
  ['2024-10-29', '29 Eki', 'var(--color-danger)'],
]

function KayanPencereAnomali() {
  const [metric, setMetric] = useState('veh')
  const series = d.daily_rolling_city
  const [hoverIdx, setHoverIdx] = useState(() => Math.max(0, series.findIndex((r) => r.date === '2024-06-17')))
  const active = series[hoverIdx] || series[0]

  const W = 860, H = 250, PL = 46, PR = 20, PT = 22, PB = 30
  const rawKey = metric === 'veh' ? 'avg_vehicles' : 'avg_speed'
  const rollKey = metric === 'veh' ? 'roll7d_avg_vehicles' : 'roll7d_avg_speed'

  const allV = series.flatMap((r) => [r[rawKey], r[rollKey]])
  const minV = metric === 'veh' ? 50 : Math.floor(Math.min(...allV) - 0.8)
  const maxV = metric === 'veh' ? 145 : Math.ceil(Math.max(...allV) + 0.8)
  const xOf = (i) => PL + (i / (series.length - 1)) * (W - PL - PR)
  const yOf = (v) => H - PB - ((v - minV) / (maxV - minV)) * (H - PT - PB)

  const pathOf = (k) => series.map((r, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(r[k]).toFixed(1)}`).join(' ')
  const idxOfDate = (dt) => series.findIndex((r) => r.date >= dt)

  const kbStart = idxOfDate('2024-06-15')
  const kbEnd = idxOfDate('2024-06-23')
  const araStart = idxOfDate('2024-11-11')
  const araEnd = idxOfDate('2024-11-15')

  const tabControl = (
    <Tabs
      value={metric}
      onChange={setMetric}
      options={[
        ['veh', 'Ort. Araç / Hücre'],
        ['speed', 'Ort. Hız (km/s)'],
      ]}
    />
  )

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.18em] text-taxi-ink">7 GÜNLÜK TREND VE ANOMALİ GÜNLER</div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-extrabold">7 Günlük Kayan Pencere Trendi ve Anomali Günler</h2>
        {tabControl}
      </div>

      <div className="mt-4">
        <ZoomableCard
          title={
            metric === 'veh'
              ? '6 Aylık Günlük Araç Yoğunluğu ve 7 Günlük Kayan Ortalama'
              : '6 Aylık Günlük Ortalama Hız ve 7 Günlük Kayan Ortalama'
          }
          subtitle="Grafik üzerinde gezerek her günün 7 günlük ortalamadan sapmasını görün"
          modalRight={tabControl}
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-night-800/60 px-3.5 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-extrabold text-taxi-ink num">
                {active.date} ({DAY_NAME_FIX[active.day_name] || active.day_name})
              </span>
              {active.is_holiday && (
                <span className="rounded-md bg-danger/15 px-2 py-0.5 font-bold text-danger">
                  {HOLIDAY_TR[active.holiday_name] || active.holiday_name}
                </span>
              )}
              <span className="num">
                Günlük: <strong className="text-ink">{fmt(active[rawKey], 2)} {metric === 'veh' ? 'araç' : 'km/s'}</strong>
              </span>
              <span className="num">
                7g Kayan Ort.: <strong className="text-taxi-ink">{fmt(active[rollKey], 2)}</strong>
              </span>
              <span className={`font-extrabold num ${active.veh_dev_roll7d_pct < 0 ? 'text-danger' : 'text-ok'}`}>
                Sapma: {active.veh_dev_roll7d_pct > 0 ? '+' : ''}{fmt(active.veh_dev_roll7d_pct, 1)}% araç
              </span>
            </div>
            <div className="flex items-center gap-3 text-[0.72rem] text-ink-muted">
              <span className="flex items-center gap-1"><i className="inline-block h-1.5 w-4 rounded bg-taxi/40" />Günlük</span>
              <span className="flex items-center gap-1"><i className="inline-block h-1.5 w-4 rounded bg-taxi" />7g Kayan Ort.</span>
            </div>
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible">
            {kbStart >= 0 && kbEnd >= 0 && (
              <rect x={xOf(kbStart)} y={PT} width={Math.max(4, xOf(kbEnd) - xOf(kbStart))} height={H - PT - PB} fill="var(--color-danger)" opacity="0.12" />
            )}
            {araStart >= 0 && araEnd >= 0 && (
              <rect x={xOf(araStart)} y={PT} width={Math.max(4, xOf(araEnd) - xOf(araStart))} height={H - PT - PB} fill="var(--color-warn)" opacity="0.14" />
            )}

            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const v = minV + t * (maxV - minV)
              const y = yOf(v)
              return (
                <g key={t}>
                  <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="var(--color-night-700)" strokeDasharray="3 3" />
                  <text x={PL - 7} y={y + 4} textAnchor="end" fontSize="10" fill="var(--color-ink-faint)">
                    {metric === 'veh' ? Math.round(v) : fmt(v, 1)}
                  </text>
                </g>
              )
            })}

            {MONTH_X_LABELS.map(([dt, lbl]) => {
              const idx = idxOfDate(dt)
              if (idx < 0) return null
              return (
                <text key={lbl} x={xOf(idx)} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--color-ink-faint)">
                  {lbl}
                </text>
              )
            })}

            <path d={pathOf(rawKey)} fill="none" stroke="var(--color-taxi)" strokeWidth="1.4" opacity="0.45" />
            <path d={pathOf(rollKey)} fill="none" stroke="var(--color-taxi)" strokeWidth="3" />

            {KEY_DATES.map(([dt, lbl, col]) => {
              const idx = series.findIndex((r) => r.date === dt)
              if (idx < 0) return null
              const cx = xOf(idx)
              const cy = yOf(series[idx][rawKey])
              return (
                <g key={dt}>
                  <circle cx={cx} cy={cy} r="4.2" fill={col} stroke="var(--color-night-850)" strokeWidth="1.2" />
                  <text x={cx} y={cy < PT + 20 ? cy + 14 : cy - 8} textAnchor="middle" fontSize="8.8" fontWeight="700" fill={col}>
                    {lbl}
                  </text>
                </g>
              )
            })}

            <line x1={xOf(hoverIdx)} y1={PT} x2={xOf(hoverIdx)} y2={H - PB} stroke="var(--color-ink-faint)" strokeDasharray="3 3" />
            <circle cx={xOf(hoverIdx)} cy={yOf(active[rawKey])} r="5" fill="var(--color-ink)" />

            {series.map((r, i) => (
              <rect
                key={r.date}
                x={xOf(i) - (W - PL - PR) / (series.length * 2)}
                y={PT}
                width={(W - PL - PR) / series.length + 1}
                height={H - PT - PB}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoverIdx(i)}
              />
            ))}
          </svg>
        </ZoomableCard>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {d.top_anomaly_days_weekday.slice(0, 4).map((a) => {
          const pos = a.veh_dev_roll7d_pct > 0
          return (
            <div key={a.date} className="rounded-2xl border border-night-700 bg-night-850 p-4">
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-xs font-bold text-ink">{a.date}</span>
                <span className={`text-sm font-extrabold num ${pos ? 'text-warn' : 'text-danger'}`}>
                  {pos ? '+' : ''}{fmt(a.veh_dev_roll7d_pct, 1)}%
                </span>
              </div>
              <div className="mt-1 text-xs font-semibold text-taxi-ink">
                {DAY_NAME_FIX[a.day_name] || a.day_name} · {HOLIDAY_TR[a.holiday_name] || a.holiday_name}
              </div>
              <div className="mt-1 text-[0.74rem] text-ink-muted num">
                {fmt(a.avg_vehicles, 1)} araç (7g ort: {fmt(a.roll7d_avg_vehicles, 1)}) · {fmt(a.avg_speed, 1)} km/s
              </div>
            </div>
          )
        })}
      </div>
    </article>
  )
}

/* =========================================================================
   SLAYT 9 (Slide 8): KORİDOR SAATLİK YAYILIMI
   ========================================================================= */
const DISTRICT_COLORS = ['#0f766e', '#c2410c', '#b91c1c', '#2563eb', '#7c3aed']

function KoridorYayilimi() {
  const [win, setWin] = useState('evening')
  const [scope, setScope] = useState('districts')

  const winName = win === 'morning' ? 'Sabah (06-09)' : 'Aksam (16-20)'
  const hours = win === 'morning' ? [6, 7, 8, 9] : [16, 17, 18, 19, 20]

  const top5Summary =
    win === 'morning'
      ? d.corridor_summary.morning_06_to_08_top_districts.slice(0, 5)
      : d.corridor_summary.evening_16_to_18_top_districts.slice(0, 5)

  const morningTop3 = d.corridor_summary.morning_06_to_08_top_districts.slice(0, 3)
  const sidePoint = (side, wName, h) =>
    d.corridor_by_side.find((r) => r.SIDE === side && r.corridor_window === wName && r.hour === h)

  const anaM6 = sidePoint('Anadolu', 'Sabah (06-09)', 6)
  const anaM8 = sidePoint('Anadolu', 'Sabah (06-09)', 8)
  const avrM6 = sidePoint('Avrupa', 'Sabah (06-09)', 6)
  const avrM8 = sidePoint('Avrupa', 'Sabah (06-09)', 8)
  const anaE16 = sidePoint('Anadolu', 'Aksam (16-20)', 16)
  const anaE18 = sidePoint('Anadolu', 'Aksam (16-20)', 18)
  const avrE16 = sidePoint('Avrupa', 'Aksam (16-20)', 16)
  const avrE18 = sidePoint('Avrupa', 'Aksam (16-20)', 18)

  const seriesList =
    scope === 'side'
      ? ['Avrupa', 'Anadolu'].map((side, i) => ({
          name: `${side} Yakası`,
          color: i === 0 ? 'var(--color-taxi)' : 'var(--color-signal)',
          points: hours.map((h) => sidePoint(side, winName, h)),
        }))
      : top5Summary.map((s, i) => ({
          name: s.DISTRICT,
          color: DISTRICT_COLORS[i % DISTRICT_COLORS.length],
          points: hours.map((h) => d.corridor_top_districts.find((r) => r.DISTRICT === s.DISTRICT && r.corridor_window === winName && r.hour === h)),
        }))

  const W = 740, H = 270, PL = 46, PR = 24, PT = 18, PB = 32
  const allSpd = seriesList.flatMap((s) => s.points.filter(Boolean).map((p) => p.avg_speed))
  const minY = Math.floor(Math.min(...allSpd) - 2)
  const maxY = Math.ceil(Math.max(...allSpd) + 2)
  const xOf = (idx) => PL + (idx / (hours.length - 1)) * (W - PL - PR)
  const yOf = (v) => H - PB - ((v - minY) / (maxY - minY || 1)) * (H - PT - PB)

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <Tabs
        value={win}
        onChange={setWin}
        options={[
          ['morning', 'Sabah (06→09)'],
          ['evening', 'Akşam (16→20)'],
        ]}
      />
      <Tabs
        value={scope}
        onChange={setScope}
        options={[
          ['districts', 'En Yoğun 5 İlçe'],
          ['side', 'Avrupa vs. Anadolu'],
        ]}
      />
    </div>
  )

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.18em] text-taxi-ink">KORİDOR SAATLİK YAYILIMI</div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-extrabold">Koridor Saatlik Yayılımı</h2>
        {controls}
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <ZoomableCard
          title={`${win === 'morning' ? 'Hafta İçi Sabah (06→09)' : 'Hafta İçi Akşam (16→20)'} — Saatlik Hız Düşüşü (km/s)`}
          subtitle="Pik saatlere girerken ilçe ve yakalardaki saatlik hız değişimi"
          modalRight={controls}
        >
          <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {seriesList.map((s) => (
              <span key={s.name} className="flex items-center gap-1.5 font-bold">
                <i className="inline-block h-2.5 w-4 rounded" style={{ backgroundColor: s.color }} />
                {s.name}
              </span>
            ))}
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible">
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const v = minY + t * (maxY - minY)
              const y = yOf(v)
              return (
                <g key={t}>
                  <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="var(--color-night-700)" strokeDasharray="3 3" />
                  <text x={PL - 7} y={y + 4} textAnchor="end" fontSize="11" fill="var(--color-ink-faint)">{fmt(v, 0)}</text>
                </g>
              )
            })}
            {hours.map((h, idx) => (
              <text key={h} x={xOf(idx)} y={H - 8} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--color-ink-faint)">
                {String(h).padStart(2, '0')}:00
              </text>
            ))}
            {seriesList.map((s) => {
              const pts = s.points.filter(Boolean)
              const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(p.avg_speed).toFixed(1)}`).join(' ')
              return (
                <g key={s.name}>
                  <path d={path} fill="none" stroke={s.color} strokeWidth="3.2" />
                  {pts.map((p, i) => (
                    <g key={p.hour}>
                      <circle cx={xOf(i)} cy={yOf(p.avg_speed)} r="4.5" fill={s.color} />
                      <title>{`${s.name} ${String(p.hour).padStart(2, '0')}:00 · ${fmt(p.avg_speed, 2)} km/s · Yoğunluk %${fmt(p.avg_congestion_pct, 1)}`}</title>
                    </g>
                  ))}
                </g>
              )
            })}
          </svg>

          <div className="mt-3 grid gap-2 border-t border-night-700/60 pt-3 text-xs sm:grid-cols-3">
            {top5Summary.slice(0, 3).map((s) => (
              <div key={s.DISTRICT} className="rounded-xl bg-night-800/50 px-3 py-2">
                <div className="font-bold text-ink">{s.DISTRICT}</div>
                <div className="font-extrabold text-danger num">
                  {fmt(s.speed_change_kmh, 2)} km/s ({fmt(s.start_speed, 1)}→{fmt(s.end_speed, 1)})
                </div>
                <div className="text-[0.72rem] text-ink-muted num">
                  Yoğunluk: %{fmt(s.end_congestion_pct, 1)} · Araç {s.vehicles_change_pct > 0 ? '+' : ''}{fmt(s.vehicles_change_pct, 1)}%
                </div>
              </div>
            ))}
          </div>
        </ZoomableCard>

        <div className="flex flex-col gap-4">
          <Kart baslik="Kritik Akşam Geçişi (16:00 → 18:00)" ton="text-danger" className="flex-1">
            <p>
              <strong>Ataşehir</strong> (-4,03 km/s, araç +%24,6), <strong>Kağıthane</strong> (-3,29 km/s) ve <strong>Bayrampaşa</strong> (-2,91 km/s) en sert hız kaybını yaşar;{' '}
              <strong>Beşiktaş</strong> saat 18:00'de <strong>%50,84</strong> yoğunluk indeksine ulaşır.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs num">
              <div className="rounded-xl bg-night-800/50 px-3 py-2">
                <div className="font-bold text-signal">Anadolu (16→18)</div>
                <div className="mt-0.5 font-extrabold text-ink">{fmt(anaE16.avg_speed, 1)} → {fmt(anaE18.avg_speed, 1)} km/s</div>
                <div className="text-[0.72rem] text-ink-muted">Yoğunluk: %{fmt(anaE18.avg_congestion_pct, 1)}</div>
              </div>
              <div className="rounded-xl bg-night-800/50 px-3 py-2">
                <div className="font-bold text-taxi-ink">Avrupa (16→18)</div>
                <div className="mt-0.5 font-extrabold text-ink">{fmt(avrE16.avg_speed, 1)} → {fmt(avrE18.avg_speed, 1)} km/s</div>
                <div className="text-[0.72rem] text-ink-muted">Yoğunluk: %{fmt(avrE18.avg_congestion_pct, 1)}</div>
              </div>
            </div>
          </Kart>

          <Kart baslik="Sabah ve Yaka Yayılımı Özeti (06:00 → 08:00)" ton="text-taxi-ink" className="flex-1">
            <p>
              Sabah işe gidişte en sert düşüş{' '}
              <strong>{morningTop3[0].DISTRICT}</strong> ({fmt(morningTop3[0].speed_change_kmh, 2)} km/s),{' '}
              <strong>{morningTop3[1].DISTRICT}</strong> ({fmt(morningTop3[1].speed_change_kmh, 2)} km/s) ve{' '}
              <strong>{morningTop3[2].DISTRICT}</strong> ({fmt(morningTop3[2].speed_change_kmh, 2)} km/s) koridorlarında görülür.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs num">
              <div className="rounded-xl bg-night-800/50 px-3 py-2">
                <div className="font-bold text-signal">Anadolu (06→08)</div>
                <div className="mt-0.5 font-extrabold text-danger">
                  {fmt(anaM8.avg_speed - anaM6.avg_speed, 2)} km/s ({fmt(anaM6.avg_speed, 1)}→{fmt(anaM8.avg_speed, 1)})
                </div>
                <div className="text-[0.72rem] text-ink-muted">
                  Yoğunluk: %{fmt(anaM6.avg_congestion_pct, 1)} → %{fmt(anaM8.avg_congestion_pct, 1)}
                </div>
              </div>
              <div className="rounded-xl bg-night-800/50 px-3 py-2">
                <div className="font-bold text-taxi-ink">Avrupa (06→08)</div>
                <div className="mt-0.5 font-extrabold text-warn">
                  {fmt(avrM8.avg_speed - avrM6.avg_speed, 2)} km/s ({fmt(avrM6.avg_speed, 1)}→{fmt(avrM8.avg_speed, 1)})
                </div>
                <div className="text-[0.72rem] text-ink-muted">
                  Yoğunluk: %{fmt(avrM6.avg_congestion_pct, 1)} → %{fmt(avrM8.avg_congestion_pct, 1)}
                </div>
              </div>
            </div>
          </Kart>
        </div>
      </div>
    </article>
  )
}

export const SAYFALAR = [
  KapakOzet,
  PySparkMimari,
  ZamanDilimiAnalizi,
  IlceYakaAnalizi,
  TakvimTatilOkul,
  WindowVeSerbestAkis,
  DarbogazAnalizi,
  KayanPencereAnomali,
  KoridorYayilimi,
]

export default function Ogrenci3({ slide = 0 }) {
  const Sayfa = SAYFALAR[Math.max(0, Math.min(SAYFALAR.length - 1, slide))]
  return <Sayfa />
}
