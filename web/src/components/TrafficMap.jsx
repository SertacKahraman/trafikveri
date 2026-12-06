import { useEffect, useMemo, useRef, useState } from 'react'
import { useTheme } from '../lib/theme.js'

// Tam ekran etkileşimli İstanbul trafik haritası (offline HUD yerleşimi + detaylı filtreleme)
// Veri: web/public/data/trafik_harita_*.{json,bin}  ←  web/scripts/build_map_data.py

const BASE = import.meta.env.BASE_URL
const RAMP = {
  light: ['#10b981', '#84cc16', '#facc15', '#fb923c', '#f97316', '#ef4444', '#b91c1c'],
  dark: ['#059669', '#65a30d', '#eab308', '#f97316', '#ef4444', '#dc2626', '#991b1b'],
}
const DOW = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi']
const MONTHS_GEN = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
const MONTHS_SHORT = ['Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas']
const COS = Math.cos((41.05 * Math.PI) / 180)

const ANADOLU = new Set([
  'Adalar', 'Ataşehir', 'Beykoz', 'Çekmeköy', 'Kadıköy', 'Kartal', 'Maltepe',
  'Pendik', 'Sancaktepe', 'Sultanbeyli', 'Şile', 'Tuzla', 'Ümraniye', 'Üsküdar',
])

const fmt = (v, d = 0) => (v == null || Number.isNaN(v) ? '—' : v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }))
const trDate = (s) => { const [y, m, d] = s.split('-').map(Number); return `${d} ${MONTHS_GEN[m - 1]} ${y}` }
const dayName = (s) => DOW[new Date(`${s}T12:00:00Z`).getUTCDay()]

const HOUR_PRESETS = [
  { label: 'Sabah 08', hour: 8 },
  { label: 'Akşam 18', hour: 18 },
  { label: 'Gece 03', hour: 3 },
]

const SPECIAL_DATES = [
  { group: '↓ En Sakin Günler & Tatiller', date: '2024-06-18', label: '18 Haz · Kurban Bayramı 3. Gün (-%46)', badge: 'Kurban Bayramı · En Sakin Gün' },
  { group: '↓ En Sakin Günler & Tatiller', date: '2024-11-24', label: '24 Kas · En Sakin Pazar (-%41)', badge: 'En Sakin Pazar' },
  { group: '↓ En Sakin Günler & Tatiller', date: '2024-10-29', label: '29 Eki · Cumhuriyet Bayramı (-%19)', badge: '29 Ekim Resmi Tatil' },
  { group: '↓ En Sakin Günler & Tatiller', date: '2024-07-15', label: '15 Tem · Demokrasi Günü (-%16)', badge: '15 Temmuz Resmi Tatil' },
  { group: '↓ En Sakin Günler & Tatiller', date: '2024-08-30', label: '30 Ağu · Zafer Bayramı (-%13)', badge: '30 Ağustos Resmi Tatil' },
  { group: '↑ En Yoğun Günler', date: '2024-10-18', label: '18 Eki · En Yoğun Gün (Cuma · +%26)', badge: '6 Ayın En Yoğun Günü' },
  { group: '↑ En Yoğun Günler', date: '2024-10-23', label: '23 Eki · Sonbahar Zirvesi (Çar · +%26)', badge: 'Sonbahar Zirvesi' },
  { group: '↑ En Yoğun Günler', date: '2024-06-07', label: '7 Haz · Yaz Öncesi Zirve (Cuma · +%26)', badge: 'Yaz Öncesi Zirve' },
]
const SPECIAL_BY_DATE = Object.fromEntries(SPECIAL_DATES.map((x) => [x.date, x]))

const LANDMARKS_ALL = [
  ['Silivri', 28.25, 41.09],
  ['Çatalca', 28.46, 41.21],
  ['Arnavutköy', 28.73, 41.21],
  ['Esenyurt', 28.67, 41.03],
  ['Başakşehir', 28.80, 41.09],
  ['Fatih', 28.94, 41.01],
  ['Şişli', 28.99, 41.06],
  ['Sarıyer', 29.04, 41.18],
  ['Beykoz', 29.15, 41.14],
  ['Kadıköy', 29.05, 40.98],
  ['Ümraniye', 29.13, 41.03],
  ['Pendik', 29.28, 40.91],
  ['Tuzla', 29.34, 40.84],
  ['Şile', 29.55, 41.15],
]

const LANDMARKS_CORE = [
  ['Avcılar', 28.72, 40.99],
  ['Küçükçekmece', 28.78, 41.02],
  ['Bağcılar', 28.85, 41.04],
  ['Bahçelievler', 28.85, 41.00],
  ['Bakırköy', 28.87, 40.98],
  ['Gaziosmanpaşa', 28.91, 41.07],
  ['Fatih', 28.95, 41.01],
  ['Beyoğlu', 28.97, 41.035],
  ['Şişli', 28.99, 41.06],
  ['Beşiktaş', 29.02, 41.05],
  ['Sarıyer', 29.05, 41.13],
  ['Üsküdar', 29.03, 41.025],
  ['Kadıköy', 29.05, 40.985],
  ['Ataşehir', 29.12, 40.99],
  ['Ümraniye', 29.13, 41.03],
  ['Maltepe', 29.15, 40.94],
  ['Beykoz', 29.14, 41.12],
]

function useMapData() {
  const [state, setState] = useState({ status: 'loading' })
  useEffect(() => {
    let alive = true
    Promise.all([
      fetch(`${BASE}data/trafik_harita_meta.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json() }),
      fetch(`${BASE}data/trafik_harita_degerler.bin`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer() }),
    ])
      .then(([meta, buf]) => { if (alive) setState({ status: 'ok', meta, values: new Uint16Array(buf) }) })
      .catch((e) => { if (alive) setState({ status: 'error', message: String(e) }) })
    return () => { alive = false }
  }, [])
  return state
}

export default function TrafficMap() {
  const data = useMapData()
  if (data.status === 'loading') return <div className="grid h-[calc(100vh-176px)] place-items-center rounded-2xl bg-night-850 text-ink-faint">Harita verisi yükleniyor…</div>
  if (data.status === 'error') return <div className="rounded-2xl border border-warn/60 bg-night-850 p-6 text-warn">Harita verisi okunamadı ({data.message}).</div>
  return <MapView meta={data.meta} values={data.values} />
}

function MapView({ meta, values }) {
  const theme = useTheme()
  const N = meta.n
  const L = meta.layout
  const [metric, setMetric] = useState('veh')
  const [month, setMonth] = useState(-1)
  const [mode, setMode] = useState('avg')
  const [hour, setHour] = useState(-1)
  const [day, setDay] = useState(17)
  const [playing, setPlaying] = useState(false)
  const [hover, setHover] = useState(null)
  const [zoomCore, setZoomCore] = useState(false)
  const [sideFilter, setSideFilter] = useState('all') // 'all' | 'Avrupa' | 'Anadolu'
  const [districtFilter, setDistrictFilter] = useState('') // '' = tüm ilçeler
  const [showFilters, setShowFilters] = useState(false)
  const [mapFs, setMapFs] = useState(false)
  const mapBoxRef = useRef(null)

  const allDistricts = useMemo(() => {
    const s = new Set(meta.cells.map((c) => c[3]))
    return [...s].sort((a, b) => a.localeCompare(b, 'tr'))
  }, [meta.cells])

  useEffect(() => {
    const onFs = () => setMapFs(document.fullscreenElement === mapBoxRef.current)
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  const toggleMapFs = () => {
    if (document.fullscreenElement === mapBoxRef.current) document.exitFullscreen()
    else mapBoxRef.current?.requestFullscreen?.()
  }

  const dayRange = useMemo(() => {
    const all = meta.days.map((d, i) => ({ d, i }))
    return month < 0 ? all : all.filter(({ d }) => Number(d.slice(5, 7)) - 6 === month)
  }, [meta.days, month])

  useEffect(() => {
    if (!dayRange.some((x) => x.i === day)) setDay(dayRange[0].i)
  }, [dayRange, day])

  useEffect(() => {
    if (!playing) return undefined
    const t = setInterval(() => {
      if (mode === 'day') {
        setDay((cur) => { const k = dayRange.findIndex((x) => x.i === cur); return dayRange[(k + 1) % dayRange.length].i })
      } else {
        setHour((h) => (h >= 23 ? 0 : h + 1))
      }
    }, mode === 'day' ? 650 : 750)
    return () => clearInterval(t)
  }, [playing, mode, dayRange])

  useEffect(() => { setPlaying(false) }, [mode, month])

  const jumpSpecialDate = (dateStr) => {
    if (!dateStr) return
    const idx = meta.days.indexOf(dateStr)
    if (idx < 0) return
    setPlaying(false)
    setMonth(-1)
    setMode('day')
    setDay(idx)
  }

  const jumpHour = (h) => {
    setPlaying(false)
    setMode('avg')
    setMonth(-1)
    setHour(h)
  }

  const cellMatchesFilter = (cIdx) => {
    const dName = meta.cells[cIdx][3]
    if (districtFilter && dName !== districtFilter) return false
    if (sideFilter !== 'all') {
      const side = ANADOLU.has(dName) ? 'Anadolu' : 'Avrupa'
      if (side !== sideFilter) return false
    }
    return true
  }

  const block = mode === 'day'
    ? L.day + day
    : hour >= 0
      ? L.month_hour + (month < 0 ? 6 : month) * 24 + hour
      : L.month + (month < 0 ? 6 : month)
  const off = (b, k) => (b * 2 + k) * N
  const get = (b, k, c) => { const v = values[off(b, k) + c]; return v === L.missing ? null : k === 1 ? v / L.speed_scale : v }
  const mk = metric === 'veh' ? 0 : 1
  const bins = meta.bins[metric]
  const ramp = RAMP[theme === 'light' ? 'light' : 'dark']

  const bucketOf = (v) => {
    let k = 0
    while (k < bins.length && v >= bins[k]) k++
    return metric === 'veh' ? k : ramp.length - 1 - k
  }
  const colorOf = (v) => ramp[bucketOf(v)]

  const stats = useMemo(() => {
    let s = 0, n = 0, sAll = 0, nAll = 0, totalScope = 0
    const byD = new Map()
    const allB = L.month + 6
    for (let c = 0; c < N; c++) {
      if (!cellMatchesFilter(c)) continue
      totalScope++
      const v = get(block, mk, c)
      const va = get(allB, mk, c)
      if (v != null) {
        s += v; n++
        const name = meta.cells[c][3]
        const e = byD.get(name) || [0, 0]; e[0] += v; e[1]++; byD.set(name, e)
        if (va != null) { sAll += va; nAll++ }
      }
    }
    const minCells = districtFilter ? 1 : 3
    const districts = [...byD.entries()].filter(([, e]) => e[1] >= minCells).map(([name, e]) => ({ name, v: e[0] / e[1] }))
    districts.sort((a, b) => (metric === 'veh' ? b.v - a.v : a.v - b.v))
    const maxV = districts.reduce((m, d) => Math.max(m, d.v), 1)
    return { mean: n ? s / n : null, cells: n, totalScope, baseline: nAll ? sAll / nAll : null, top: districts.slice(0, 5), maxV }
  }, [block, mk, metric, sideFilter, districtFilter]) // eslint-disable-line react-hooks/exhaustive-deps

  const dateStr = meta.days[day]
  const specialInfo = mode === 'day' ? SPECIAL_BY_DATE[dateStr] : null
  const eventBadge = specialInfo?.badge || (mode === 'day' ? meta.events[dateStr] : null)
  const empty = stats.cells === 0
  const diff = stats.mean != null && stats.baseline ? (stats.mean / stats.baseline - 1) * 100 : null
  const scopeLabel = districtFilter || (sideFilter === 'all' ? 'Tüm İstanbul' : `${sideFilter} Yakası`)
  const periodLabel = mode === 'day'
    ? `${trDate(dateStr)} · ${dayName(dateStr)}`
    : `${month < 0 ? 'Haz–Kas 2024' : `${meta.months[month]} 2024`} · ${hour < 0 ? 'Tüm Gün' : `${String(hour).padStart(2, '0')}:00`}`
  const kDay = Math.max(0, dayRange.findIndex((x) => x.i === day))
  const hasFilter = sideFilter !== 'all' || districtFilter !== ''

  const glass = theme === 'light'
    ? 'bg-white/85 backdrop-blur-md shadow-md ring-1 ring-slate-900/10'
    : 'bg-night-900/82 backdrop-blur-md shadow-xl ring-1 ring-white/10'

  const selectCls = theme === 'light'
    ? 'rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800 focus:border-teal-600 focus:outline-none'
    : 'rounded-lg border border-night-600 bg-night-850 px-2 py-1 text-xs font-semibold text-ink focus:border-taxi focus:outline-none'

  return (
    <div ref={mapBoxRef} className={`relative w-full overflow-hidden ring-1 ring-night-700/80 ${mapFs ? 'h-screen rounded-none' : 'h-[calc(100vh-176px)] min-h-[480px] rounded-2xl'}`}>
      <FullCanvas {...{ meta, block, mk, colorOf, theme, setHover, hover, get, zoomCore, cellMatchesFilter, districtFilter }} />

      {/* SOL ÜST HUD: Tek satır sade kontrol + açılır Filtre çekmecesi */}
      <div className="absolute top-3.5 left-3.5 z-20 flex flex-col items-start gap-2">
        <div className={`flex flex-wrap items-center gap-2 rounded-2xl px-3.5 py-2 ${glass}`}>
          <div className="mr-1">
            <div className="text-sm font-extrabold leading-tight num">{periodLabel}</div>
            {(eventBadge || hasFilter) && (
              <div className="mt-0.5 flex items-center gap-1.5 text-[0.7rem] font-semibold">
                {eventBadge && <span className="text-warn">{eventBadge}</span>}
                {hasFilter && <span className="text-taxi-ink">{scopeLabel}</span>}
              </div>
            )}
          </div>
          <PillGroup value={metric} onChange={setMetric} options={[['veh', 'Araç'], ['spd', 'Hız']]} />
          <button type="button" onClick={() => setShowFilters((s) => !s)}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${showFilters || hasFilter ? 'bg-taxi text-on-taxi' : 'bg-night-800/80 text-ink-muted hover:text-ink'}`}>
            Filtre {hasFilter ? '•' : ''}
          </button>
          <button type="button" onClick={() => setZoomCore((z) => !z)}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${zoomCore ? 'bg-taxi text-on-taxi' : 'bg-night-800/80 text-ink-muted hover:text-ink'}`}>
            {zoomCore ? 'Tüm Şehir' : 'Merkez'}
          </button>
          <button type="button" onClick={toggleMapFs}
            className="rounded-lg bg-night-800/80 px-2.5 py-1 text-xs font-semibold text-ink-muted transition hover:text-ink"
            title={mapFs ? 'Tam ekrandan çık' : 'Haritayı tam ekranda aç'}>
            {mapFs ? '✕' : '⛶'}
          </button>
        </div>

        {/* Açılır Filtre Çekmecesi (Yalnızca tıklayınca görünür) */}
        {showFilters && (
          <div className={`grid w-fit min-w-[340px] max-w-[calc(100vw-48px)] gap-2.5 rounded-2xl p-4 ${glass}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-[0.12em] text-ink-faint">Detaylı Filtre</span>
              {hasFilter && (
                <button type="button" onClick={() => { setSideFilter('all'); setDistrictFilter('') }}
                  className="text-xs font-semibold text-warn hover:underline">Sıfırla</button>
              )}
            </div>
            <div className="grid grid-cols-[68px_1fr] items-center gap-2">
              <span className="text-xs text-ink-muted">Mod</span>
              <div className="justify-self-end">
                <PillGroup value={mode} onChange={setMode} options={[['avg', 'Saatlik'], ['day', 'Gün Gün']]} />
              </div>
            </div>
            <div className="grid grid-cols-[68px_1fr] items-center gap-2">
              <span className="text-xs text-ink-muted">Yaka</span>
              <div className="justify-self-end">
                <PillGroup value={sideFilter} onChange={(v) => { setSideFilter(v); setDistrictFilter('') }}
                  options={[['all', 'Tümü'], ['Avrupa', 'Avrupa'], ['Anadolu', 'Anadolu']]} />
              </div>
            </div>
            <div className="grid grid-cols-[68px_1fr] items-center gap-2">
              <span className="text-xs text-ink-muted">İlçe</span>
              <select value={districtFilter} onChange={(e) => { setDistrictFilter(e.target.value); if (e.target.value) setSideFilter('all') }}
                className={`${selectCls} w-full`} aria-label="İlçe filtresi">
                <option value="">Tüm İlçeler (38)</option>
                {allDistricts.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-[68px_1fr] items-center gap-2">
              <span className="text-xs text-ink-muted">Saat</span>
              <div className="flex justify-end gap-1">
                {HOUR_PRESETS.map((p) => (
                  <button key={p.label} type="button" onClick={() => jumpHour(p.hour)}
                    className={`rounded-md px-2 py-1 text-xs font-semibold transition ${mode === 'avg' && hour === p.hour ? 'bg-taxi text-on-taxi' : 'bg-night-800/80 text-ink-muted hover:text-ink'}`}>
                    {String(p.hour).padStart(2, '0')}:00
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* SAĞ ÜST HUD: Ultra sade KPI + 5 İlçe */}
      <div className={`absolute top-3.5 right-3.5 z-10 w-[210px] rounded-2xl px-3.5 py-2.5 ${glass}`}>
        <div className="text-[0.66rem] font-bold uppercase tracking-[0.14em] text-ink-faint">
          {metric === 'veh' ? 'Ort. Araç / Saat' : 'Ort. Hız'}
        </div>
        <div className="mt-0.5 flex items-baseline gap-1.5">
          <span className="text-3xl font-extrabold tracking-tight num">{fmt(stats.mean, metric === 'veh' ? 0 : 1)}</span>
          <span className="text-xs text-ink-muted">{metric === 'veh' ? 'araç' : 'km/s'}</span>
        </div>
        {diff != null && block !== L.month + 6 && (
          <div className="mt-0.5 text-[0.72rem] text-ink-muted num">
            6 aylık ort. göre{' '}
            <span className={`font-bold ${(metric === 'veh' ? diff > 5 : diff < -5) ? 'text-warn' : (metric === 'veh' ? diff < -5 : diff > 5) ? 'text-ok' : 'text-ink'}`}>
              {diff >= 0 ? '+' : '−'}%{fmt(Math.abs(diff), 0)}
            </span>
          </div>
        )}

        <div className="mt-2 border-t border-night-700/40 pt-2">
          <div className="mb-1 text-[0.65rem] font-bold uppercase tracking-[0.12em] text-ink-faint">
            {districtFilter ? districtFilter : (metric === 'veh' ? 'En Yoğun 5' : 'En Yavaş 5')}
          </div>
          <ol className="grid gap-1">
            {stats.top.map((d, i) => (
              <li key={d.name}>
                <button type="button" onClick={() => setDistrictFilter((cur) => (cur === d.name ? '' : d.name))}
                  className="flex w-full items-baseline justify-between text-left text-xs transition hover:text-taxi-ink">
                  <span className="truncate"><span className="mr-1 text-ink-faint num">{i + 1}.</span>{d.name}</span>
                  <span className="font-bold num">{fmt(d.v, metric === 'veh' ? 0 : 1)}</span>
                </button>
              </li>
            ))}
            {stats.top.length === 0 && <li className="text-xs text-ink-faint">Ölçüm yok</li>}
          </ol>
        </div>
      </div>

      {empty && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
          <div className={`rounded-2xl px-6 py-4 text-center ${glass}`}>
            <div className="text-base font-bold text-warn">Bu gün için veri yok</div>
            <div className="mt-1 text-xs text-ink-muted">İBB bu tarihte kayıt yayınlamamış (sistemik kesinti).</div>
          </div>
        </div>
      )}

      {hover && <Tooltip hover={{ ...hover, veh: get(block, 0, hover.i), spd: get(block, 1, hover.i) }} />}

      {/* ALT HUD: Tek satır vakit çubuğu + Özel Tarihler + Kompakt Renk Skalası */}
      <div className={`absolute right-3.5 bottom-3.5 left-3.5 z-10 flex flex-wrap items-center gap-3 rounded-2xl px-3.5 py-2 ${glass}`}>
        <button type="button" onClick={() => { if (mode === 'avg' && hour < 0) setHour(0); setPlaying((p) => !p) }}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-taxi text-xs font-bold text-on-taxi transition hover:bg-taxi-deep"
          aria-label={playing ? 'Durdur' : 'Oynat'} title={playing ? 'Durdur' : 'Oynat'}>
          {playing ? '❚❚' : '▶'}
        </button>

        <div className="flex min-w-[160px] flex-1 items-center gap-2.5">
          {mode === 'day' ? (
            <>
              <input type="range" min={0} max={dayRange.length - 1} value={kDay}
                onChange={(e) => { setPlaying(false); setDay(dayRange[Number(e.target.value)].i) }}
                className="w-full accent-[var(--color-taxi)]" aria-label="Gün" />
              <span className="w-28 shrink-0 text-right text-xs font-bold num">{trDate(meta.days[day])}</span>
            </>
          ) : (
            <>
              <input type="range" min={-1} max={23} value={hour}
                onChange={(e) => { setPlaying(false); setHour(Number(e.target.value)) }}
                className="w-full accent-[var(--color-taxi)]" aria-label="Saat" />
              <span className="w-20 shrink-0 text-right text-xs font-bold num">
                {hour < 0 ? 'Tüm Gün' : `${String(hour).padStart(2, '0')}:00`}
              </span>
            </>
          )}
        </div>

        <select
          value={mode === 'day' && SPECIAL_BY_DATE[dateStr] ? dateStr : ''}
          onChange={(e) => jumpSpecialDate(e.target.value)}
          className={`${selectCls} max-w-[230px]`}
          aria-label="Özel tarih seç"
        >
          <option value="">Özel Tarihler…</option>
          {['↓ En Sakin Günler & Tatiller', '↑ En Yoğun Günler'].map((grp) => (
            <optgroup key={grp} label={grp}>
              {SPECIAL_DATES.filter((x) => x.group === grp).map((x) => (
                <option key={x.date} value={x.date}>{x.label}</option>
              ))}
            </optgroup>
          ))}
        </select>

        <PillGroup value={month} onChange={setMonth} options={[[-1, 'Tümü'], ...MONTHS_SHORT.map((m, i) => [i, m])]} />
        <CompactLegend bins={bins} ramp={ramp} metric={metric} />
      </div>
    </div>
  )
}

function PillGroup({ value, onChange, options }) {
  return (
    <div className="inline-flex rounded-xl bg-night-800/85 p-0.5">
      {options.map(([v, t]) => (
        <button key={v} type="button" onClick={() => onChange(v)}
          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${value === v ? 'bg-taxi text-on-taxi shadow-sm' : 'text-ink-muted hover:text-ink'}`}>
          {t}
        </button>
      ))}
    </div>
  )
}

function FullCanvas({ meta, block, mk, colorOf, theme, setHover, hover, get, zoomCore, cellMatchesFilter, districtFilter }) {
  const wrap = useRef(null)
  const cvs = useRef(null)
  const [size, setSize] = useState({ w: 0, h: 0 })

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const fit = () => setSize({ w: Math.floor(el.clientWidth), h: Math.floor(el.clientHeight) })
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    fit()
    return () => ro.disconnect()
  }, [])

  const proj = useMemo(() => {
    const { w, h } = size
    if (!w || !h) return null
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const d of meta.districts) for (const r of d.rings) for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    const box = zoomCore
      ? { x0: 28.66, x1: 29.28, y0: 40.89, y1: 41.18 }
      : { x0: x0 - 0.06, x1: x1 + 0.14, y0: y0 - 0.12, y1: y1 + 0.10 }

    const spanX = (box.x1 - box.x0) * COS
    const spanY = box.y1 - box.y0
    const scale = Math.min(w / spanX, h / spanY)
    const cx = (box.x0 + box.x1) / 2
    const cy = (box.y0 + box.y1) / 2
    const ox = w * 0.47
    const oy = h * 0.47
    const sx = (lon) => ox + (lon - cx) * COS * scale
    const sy = (lat) => oy - (lat - cy) * scale
    const invLon = (px) => cx + (px - ox) / (COS * scale)
    const invLat = (py) => cy - (py - oy) / scale

    const { dlat, dlon } = meta.cell_size
    const grid = new Map(meta.cells.map((c, i) => [`${Math.round((c[1] + 90) / dlat)},${Math.round((c[2] + 180) / dlon)}`, i]))
    return { w, h, sx, sy, invLon, invLat, dlat, dlon, cw: dlon * COS * scale, ch: dlat * scale, grid }
  }, [meta, size, zoomCore])

  useEffect(() => {
    const c = cvs.current
    if (!c || !proj) return
    const { w, h, sx, sy, dlat, cw, ch } = proj
    const dpr = window.devicePixelRatio || 1
    c.width = w * dpr; c.height = h * dpr
    const ctx = c.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const isLight = theme === 'light'
    ctx.fillStyle = isLight ? '#dbeafe' : '#0a1626'
    ctx.fillRect(0, 0, w, h)

    ctx.strokeStyle = isLight ? 'rgba(3, 105, 161, 0.08)' : 'rgba(148, 163, 184, 0.06)'
    ctx.lineWidth = 0.6
    for (let lon = 27.6; lon <= 30.2; lon += 0.2) {
      const x = sx(lon); if (x > 0 && x < w) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke() }
    }
    for (let lat = 40.4; lat <= 41.8; lat += 0.1) {
      const y = sy(lat); if (y > 0 && y < h) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }
    }

    const districtPaths = meta.districts.map((d) => ({
      name: d.name,
      paths: d.rings.map((r) => {
        const p = new Path2D()
        r.forEach(([x, y], i) => (i ? p.lineTo(sx(x), sy(y)) : p.moveTo(sx(x), sy(y))))
        p.closePath(); return p
      }),
    }))

    ctx.save()
    ctx.shadowColor = isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(0, 0, 0, 0.6)'
    ctx.shadowBlur = 12
    ctx.shadowOffsetY = 3
    ctx.fillStyle = isLight ? '#f8fafc' : '#16202e'
    districtPaths.forEach((d) => d.paths.forEach((p) => ctx.fill(p)))
    ctx.restore()

    for (let i = 0; i < meta.n; i++) {
      const v = get(block, mk, i)
      if (v == null) continue
      const inScope = cellMatchesFilter(i)
      const cell = meta.cells[i]
      const x = sx(cell[2]), y = sy(cell[1] + dlat)
      if (x + cw < 0 || x > w || y + ch < 0 || y > h) continue
      ctx.fillStyle = colorOf(v)
      ctx.globalAlpha = inScope ? 0.9 : 0.12
      ctx.fillRect(x, y, cw + 0.5, ch + 0.5)
    }
    ctx.globalAlpha = 1

    ctx.strokeStyle = isLight ? 'rgba(51, 65, 85, 0.42)' : 'rgba(148, 163, 184, 0.35)'
    ctx.lineWidth = zoomCore ? 1.1 : 0.8
    districtPaths.forEach((d) => d.paths.forEach((p) => ctx.stroke(p)))

    // Seçili ilçe varsa sınırını belirgin vurgula
    if (districtFilter) {
      const sel = districtPaths.find((d) => d.name === districtFilter)
      if (sel) {
        ctx.strokeStyle = isLight ? '#0f766e' : '#2dd4bf'
        ctx.lineWidth = 2.4
        sel.paths.forEach((p) => ctx.stroke(p))
      }
    }

    if (hover && hover.i != null) {
      const cell = meta.cells[hover.i]
      if (cell) {
        ctx.strokeStyle = isLight ? '#0f172a' : '#ffffff'
        ctx.lineWidth = 2.2
        ctx.strokeRect(sx(cell[2]), sy(cell[1] + dlat), cw, ch)
      }
    }

    ctx.font = '600 10.5px Inter, system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const marks = zoomCore ? LANDMARKS_CORE : LANDMARKS_ALL
    for (const [name, lon, lat] of marks) {
      const x = sx(lon), y = sy(lat)
      if (x < 30 || x > w - 30 || y < 20 || y > h - 20) continue
      ctx.lineWidth = 3.2
      ctx.strokeStyle = isLight ? 'rgba(255,255,255,0.9)' : 'rgba(10,22,38,0.88)'
      ctx.strokeText(name, x, y)
      ctx.fillStyle = isLight ? '#1e293b' : '#e2e8f0'
      ctx.fillText(name, x, y)
    }

    ctx.font = 'italic 600 12px Inter, system-ui, sans-serif'
    ctx.fillStyle = isLight ? 'rgba(3, 105, 161, 0.45)' : 'rgba(125, 211, 252, 0.32)'
    const marmara = zoomCore ? [28.94, 40.94] : [28.60, 40.86]
    ctx.fillText('Marmara Denizi', sx(marmara[0]), sy(marmara[1]))
    if (!zoomCore) ctx.fillText('Karadeniz', sx(29.02), sy(41.32))
  }, [proj, block, mk, theme, colorOf, zoomCore, hover, districtFilter, cellMatchesFilter]) // eslint-disable-line react-hooks/exhaustive-deps

  const onMove = (e) => {
    if (!proj) return
    const r = cvs.current.getBoundingClientRect()
    const lon = proj.invLon(e.clientX - r.left)
    const lat = proj.invLat(e.clientY - r.top)
    const i = proj.grid.get(`${Math.floor((lat + 90) / proj.dlat)},${Math.floor((lon + 180) / proj.dlon)}`)
    if (i == null) { setHover(null); return }
    const c = meta.cells[i]
    setHover({ x: e.clientX - r.left + 16, y: e.clientY - r.top + 16, w: r.width, h: r.height, i, gh: c[0], district: c[3] })
  }

  return (
    <div ref={wrap} className="h-full w-full">
      <canvas ref={cvs} className="block h-full w-full cursor-crosshair" onMouseMove={onMove} onMouseLeave={() => setHover(null)}
        role="img" aria-label="Tam ekran İstanbul trafik haritası" />
    </div>
  )
}

function Tooltip({ hover }) {
  const left = Math.min(hover.x, hover.w - 235)
  const top = Math.min(hover.y, hover.h - 140)
  return (
    <div className="pointer-events-none absolute z-20 w-[220px] rounded-xl border border-night-600 bg-night-900/95 px-3.5 py-2.5 text-sm shadow-xl" style={{ left, top }}>
      <div className="font-bold">{hover.district}</div>
      <div className="font-mono text-xs text-ink-faint">{hover.gh}</div>
      {hover.veh == null ? <div className="mt-1 text-xs text-ink-muted">Bu dönemde ölçüm yok</div> : (
        <div className="mt-1.5 grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 text-xs num">
          <span className="text-ink-muted">Araç / saat</span><span className="font-bold">{fmt(hover.veh)}</span>
          <span className="text-ink-muted">Ortalama hız</span><span className="font-bold">{fmt(hover.spd, 1)} km/s</span>
        </div>
      )}
    </div>
  )
}

function CompactLegend({ bins, ramp, metric }) {
  const colors = metric === 'veh' ? ramp : [...ramp].reverse()
  return (
    <div className="flex items-center gap-2 text-ink-muted">
      <span className="font-semibold text-ink">{metric === 'veh' ? 'Az' : 'Yavaş'}</span>
      <div className="flex">
        {colors.map((c, i) => (
          <div key={c} style={{ background: c }} className={`h-2.5 w-6 ${i === 0 ? 'rounded-l-full' : ''} ${i === colors.length - 1 ? 'rounded-r-full' : ''}`} />
        ))}
      </div>
      <span className="font-semibold text-ink">{metric === 'veh' ? `${fmt(bins[bins.length - 1])}+ araç` : 'Akıcı'}</span>
    </div>
  )
}
