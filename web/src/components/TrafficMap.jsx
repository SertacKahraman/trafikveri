import { useEffect, useMemo, useRef, useState } from 'react'
import { useTheme } from '../lib/theme.js'

// Etkileşimli İstanbul trafik haritası (offline): ilçe sınırları + 6 karakterli geohash hücreleri.
// Veri: web/public/data/trafik_harita_*.{json,bin}  ←  web/scripts/build_map_data.py

const BASE = import.meta.env.BASE_URL
// Tek tonlu mavi rampa. Açık temada koyu = yoğun, karanlık temada parlak = yoğun.
const RAMP = {
  light: ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'],
  dark: ['#16365e', '#1b4f8a', '#2370cd', '#338ced', '#6aabf1', '#9dc8f7', '#cce3fd'],
}
const DOW = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi']
const MONTHS_GEN = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
const COS = Math.cos((41.05 * Math.PI) / 180)

const fmt = (v, d = 0) => (v == null || Number.isNaN(v) ? '—' : v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }))
const trDate = (s) => { const [y, m, d] = s.split('-').map(Number); return `${d} ${MONTHS_GEN[m - 1]} ${y}` }
const dayName = (s) => DOW[new Date(`${s}T12:00:00Z`).getUTCDay()]
const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim()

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
  if (data.status === 'loading') return <div className="grid min-h-[420px] place-items-center rounded-2xl border border-night-700 bg-night-850 text-ink-faint">Harita verisi yükleniyor…</div>
  if (data.status === 'error') return <div className="rounded-2xl border border-warn/60 bg-night-850 p-6 text-warn">Harita verisi okunamadı ({data.message}). Önce <code>python web/scripts/build_map_data.py data/raw</code> çalıştırılmalı.</div>
  return <MapView meta={data.meta} values={data.values} />
}

function MapView({ meta, values }) {
  const theme = useTheme()
  const N = meta.n
  const L = meta.layout
  const [metric, setMetric] = useState('veh') // 'veh' | 'spd'
  const [month, setMonth] = useState(-1) // -1 = tüm aylar
  const [mode, setMode] = useState('avg') // 'avg' (dönem ortalaması) | 'day' (gün gün)
  const [hour, setHour] = useState(-1) // -1 = tüm gün
  const [day, setDay] = useState(17) // 18 Haziran: bayram
  const [playing, setPlaying] = useState(false)
  const [hover, setHover] = useState(null)

  // Seçili aya düşen günler
  const dayRange = useMemo(() => {
    const all = meta.days.map((d, i) => ({ d, i }))
    return month < 0 ? all : all.filter(({ d }) => Number(d.slice(5, 7)) - 6 === month)
  }, [meta.days, month])
  useEffect(() => {
    if (!dayRange.some((x) => x.i === day)) setDay(dayRange[0].i)
  }, [dayRange, day])

  // Oynatma: gün gün ya da saat saat ilerler
  useEffect(() => {
    if (!playing) return undefined
    const t = setInterval(() => {
      if (mode === 'day') {
        setDay((cur) => { const k = dayRange.findIndex((x) => x.i === cur); return dayRange[(k + 1) % dayRange.length].i })
      } else {
        setHour((h) => (h >= 23 ? 0 : h + 1))
      }
    }, mode === 'day' ? 650 : 800)
    return () => clearInterval(t)
  }, [playing, mode, dayRange])
  useEffect(() => { setPlaying(false) }, [mode, month])

  const block = mode === 'day' ? L.day + day : hour >= 0 ? L.month_hour + (month < 0 ? 6 : month) * 24 + hour : L.month + (month < 0 ? 6 : month)
  const off = (b, k) => (b * 2 + k) * N
  const get = (b, k, c) => { const v = values[off(b, k) + c]; return v === L.missing ? null : k === 1 ? v / L.speed_scale : v }
  const mk = metric === 'veh' ? 0 : 1

  // Özet sayılar
  const stats = useMemo(() => {
    let s = 0, n = 0, sAll = 0, nAll = 0
    const byD = new Map()
    const allB = L.month + 6
    for (let c = 0; c < N; c++) {
      const v = get(block, mk, c)
      const va = get(allB, mk, c)
      if (v != null) {
        s += v; n++
        const name = meta.cells[c][3]
        const e = byD.get(name) || [0, 0]; e[0] += v; e[1]++; byD.set(name, e)
        if (va != null) { sAll += va; nAll++ }
      }
    }
    const districts = [...byD.entries()].filter(([, e]) => e[1] >= 3).map(([name, e]) => ({ name, v: e[0] / e[1] }))
    districts.sort((a, b) => (metric === 'veh' ? b.v - a.v : a.v - b.v))
    return { mean: n ? s / n : null, cells: n, baseline: nAll ? sAll / nAll : null, top: districts.slice(0, 6) }
  }, [block, mk, metric]) // eslint-disable-line react-hooks/exhaustive-deps

  const bins = meta.bins[metric]
  const ramp = RAMP[theme === 'light' ? 'light' : 'dark']
  // Hızda vurgu yavaşlığa verilir: yavaş = yoğun renk
  const colorOf = (v) => {
    let k = 0
    while (k < bins.length && v >= bins[k]) k++
    return ramp[metric === 'veh' ? k : ramp.length - 1 - k]
  }

  const dateStr = meta.days[day]
  const event = mode === 'day' ? meta.events[dateStr] : null
  const empty = stats.cells === 0
  const diff = stats.mean != null && stats.baseline ? (stats.mean / stats.baseline - 1) * 100 : null
  const periodLabel = mode === 'day'
    ? `${trDate(dateStr)}, ${dayName(dateStr)}`
    : `${month < 0 ? 'Haziran–Kasım 2024' : `${meta.months[month]} 2024`} · ${hour < 0 ? 'tüm gün' : `saat ${String(hour).padStart(2, '0')}:00`}`

  return (
    <div className="grid gap-4">
      <Controls {...{ metric, setMetric, month, setMonth, mode, setMode, hour, setHour, day, setDay, dayRange, playing, setPlaying, meta }} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="relative rounded-2xl border border-night-700 bg-night-850 p-3">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 px-1">
            <div className="text-lg font-semibold num">{periodLabel}</div>
            {event && <span className="rounded-full bg-taxi/15 px-3 py-0.5 text-sm font-semibold text-taxi-ink">{event}</span>}
          </div>
          <Canvas {...{ meta, block, mk, colorOf, theme, setHover, get }} />
          {empty && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="rounded-xl border border-night-600 bg-night-900/90 px-5 py-3 text-center">
                <div className="font-semibold">Bu gün için veri yok</div>
                <div className="text-sm text-ink-faint">İBB bu tarihte hiç kayıt yayınlamamış (sistemik kesinti).</div>
              </div>
            </div>
          )}
          {hover && <Tooltip hover={{ ...hover, veh: get(block, 0, hover.i), spd: get(block, 1, hover.i) }} />}
          <Legend bins={bins} ramp={ramp} metric={metric} />
        </div>
        <aside className="grid content-start gap-3">
          <div className="rounded-2xl border border-night-700 bg-night-850 p-4">
            <div className="text-sm text-ink-faint">{metric === 'veh' ? 'Ortalama araç / saat (hücre başına)' : 'Ortalama hız (km/s)'}</div>
            <div className="mt-1 text-4xl font-bold num">{fmt(stats.mean, metric === 'veh' ? 0 : 1)}</div>
            {diff != null && block !== L.month + 6 && (
              <div className="mt-1 text-sm text-ink-muted num">
                6 aylık ortalamaya göre <span className="whitespace-nowrap font-semibold text-ink">{diff >= 0 ? '+' : '−'}%{fmt(Math.abs(diff), 0)}</span>
              </div>
            )}
            {block === L.month + 6 && <div className="mt-1 text-sm text-ink-muted">6 aylık ortalama (karşılaştırma tabanı)</div>}
            <div className="mt-2 text-xs text-ink-faint num">{fmt(stats.cells)} hücrede ölçüm var</div>
          </div>
          <div className="rounded-2xl border border-night-700 bg-night-850 p-4">
            <div className="mb-2 text-sm text-ink-faint">{metric === 'veh' ? 'En yoğun ilçeler' : 'En yavaş ilçeler'}</div>
            <ol className="grid gap-1">
              {stats.top.map((d, i) => (
                <li key={d.name} className="flex items-baseline justify-between gap-2">
                  <span><span className="mr-2 text-ink-faint num">{i + 1}.</span>{d.name}</span>
                  <span className="font-semibold num">{fmt(d.v, metric === 'veh' ? 0 : 1)}</span>
                </li>
              ))}
              {stats.top.length === 0 && <li className="text-ink-faint">—</li>}
            </ol>
          </div>
          <p className="text-xs leading-snug text-ink-faint">{meta.source} Eksik hücre ve saatler doldurulmadı, boş görünür.</p>
        </aside>
      </div>
    </div>
  )
}

function Seg({ value, onChange, options, label }) {
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label={label}>
      {options.map(([v, t]) => (
        <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={value === v}
          className={`rounded-lg px-3 py-1 text-sm transition ${value === v ? 'bg-taxi font-semibold text-on-taxi' : 'border border-night-600 text-ink-muted hover:border-taxi hover:text-ink'}`}>{t}</button>
      ))}
    </div>
  )
}

function Controls({ metric, setMetric, month, setMonth, mode, setMode, hour, setHour, day, setDay, dayRange, playing, setPlaying, meta }) {
  const k = Math.max(0, dayRange.findIndex((x) => x.i === day))
  return (
    <div className="grid gap-3 rounded-2xl border border-night-700 bg-night-850 p-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Seg label="Ölçü" value={metric} onChange={setMetric} options={[['veh', 'Araç sayısı'], ['spd', 'Hız']]} />
        <Seg label="Ay" value={month} onChange={setMonth} options={[[-1, 'Tüm aylar'], ...meta.months.map((m, i) => [i, m])]} />
        <Seg label="Görünüm" value={mode} onChange={setMode} options={[['avg', 'Dönem ortalaması'], ['day', 'Gün gün']]} />
      </div>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => { if (mode === 'avg' && hour < 0) setHour(0); setPlaying((p) => !p) }}
          className="w-28 shrink-0 rounded-lg bg-taxi px-3 py-1.5 text-sm font-semibold text-on-taxi hover:bg-taxi-deep" aria-label={playing ? 'Durdur' : 'Oynat'}>
          {playing ? '❚❚ Durdur' : '▶ Oynat'}
        </button>
        {mode === 'day' ? (
          <>
            <input type="range" min={0} max={dayRange.length - 1} value={k} onChange={(e) => { setPlaying(false); setDay(dayRange[Number(e.target.value)].i) }}
              className="w-full accent-[var(--color-taxi)]" aria-label="Gün" />
            <span className="w-44 shrink-0 text-right text-sm num">{trDate(meta.days[day])}</span>
          </>
        ) : (
          <>
            <input type="range" min={-1} max={23} value={hour} onChange={(e) => { setPlaying(false); setHour(Number(e.target.value)) }}
              className="w-full accent-[var(--color-taxi)]" aria-label="Saat" />
            <span className="w-44 shrink-0 text-right text-sm num">{hour < 0 ? 'Tüm gün' : `${String(hour).padStart(2, '0')}:00–${String(hour).padStart(2, '0')}:59`}</span>
          </>
        )}
      </div>
      <div className="text-xs text-ink-faint">
        {mode === 'day'
          ? 'Gün gün: seçili günün tüm saatlerinin ortalaması. Oynat, seçili aydaki günleri sırayla gösterir.'
          : 'Dönem ortalaması: seçili ay(lar)daki tüm günlerin ortalaması. Kaydırıcıyı en sola çekince tüm gün, aksi hâlde tek saat gösterilir.'}
      </div>
    </div>
  )
}

function Canvas({ meta, block, mk, colorOf, theme, setHover, get }) {
  const wrap = useRef(null)
  const cvs = useRef(null)
  const [w, setW] = useState(0)

  const geo = useMemo(() => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const d of meta.districts) for (const r of d.rings) for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    const { dlat, dlon } = meta.cell_size
    const grid = new Map(meta.cells.map((c, i) => [`${Math.round((c[1] + 90) / dlat)},${Math.round((c[2] + 180) / dlon)}`, i]))
    return { x0, x1, y0, y1, dlat, dlon, grid, aspect: (y1 - y0) / ((x1 - x0) * COS) }
  }, [meta])

  // Harita ekrana sığsın: genişlik kutudan, yükseklik pencerenin kalan kısmından sınırlanır
  useEffect(() => {
    const fit = () => {
      const el = wrap.current
      if (!el) return
      const top = el.getBoundingClientRect().top + (el.closest('main')?.scrollTop || 0) - (el.closest('main')?.getBoundingClientRect().top || 0)
      const maxH = Math.max(300, (el.closest('main')?.clientHeight || window.innerHeight) - top - 90)
      setW(Math.floor(Math.min(el.clientWidth, maxH / geo.aspect)))
    }
    const ro = new ResizeObserver(fit)
    ro.observe(wrap.current)
    window.addEventListener('resize', fit)
    fit()
    return () => { ro.disconnect(); window.removeEventListener('resize', fit) }
  }, [geo.aspect])
  const h = Math.round(w * geo.aspect)
  const sx = (lon) => ((lon - geo.x0) / (geo.x1 - geo.x0)) * w
  const sy = (lat) => ((geo.y1 - lat) / (geo.y1 - geo.y0)) * h

  useEffect(() => {
    const c = cvs.current
    if (!c || !w) return
    const dpr = window.devicePixelRatio || 1
    c.width = w * dpr; c.height = h * dpr
    const ctx = c.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const land = cssVar('--color-night-800'), border = cssVar('--color-night-600')
    const paths = meta.districts.flatMap((d) => d.rings.map((r) => {
      const p = new Path2D()
      r.forEach(([x, y], i) => (i ? p.lineTo(sx(x), sy(y)) : p.moveTo(sx(x), sy(y))))
      p.closePath(); return p
    }))
    ctx.fillStyle = land
    paths.forEach((p) => ctx.fill(p))
    const cw = (geo.dlon / (geo.x1 - geo.x0)) * w, ch = (geo.dlat / (geo.y1 - geo.y0)) * h
    for (let i = 0; i < meta.n; i++) {
      const v = get(block, mk, i)
      if (v == null) continue
      const cell = meta.cells[i]
      ctx.fillStyle = colorOf(v)
      ctx.fillRect(sx(cell[2]), sy(cell[1] + geo.dlat), cw + 0.5, ch + 0.5)
    }
    ctx.strokeStyle = border; ctx.lineWidth = 0.7
    paths.forEach((p) => ctx.stroke(p))
  }, [w, h, block, mk, theme, colorOf]) // eslint-disable-line react-hooks/exhaustive-deps

  const onMove = (e) => {
    const r = cvs.current.getBoundingClientRect()
    const px = e.clientX - r.left, py = e.clientY - r.top
    const lon = geo.x0 + (px / w) * (geo.x1 - geo.x0)
    const lat = geo.y1 - (py / h) * (geo.y1 - geo.y0)
    const i = geo.grid.get(`${Math.floor((lat + 90) / geo.dlat)},${Math.floor((lon + 180) / geo.dlon)}`)
    if (i == null) { setHover(null); return }
    const c = meta.cells[i]
    const pr = cvs.current.offsetParent.getBoundingClientRect()
    setHover({ x: e.clientX - pr.left + 14, y: e.clientY - pr.top + 14, w: pr.width, i, gh: c[0], district: c[3] })
  }

  return (
    <div ref={wrap} className="w-full">
      <canvas ref={cvs} style={{ width: w, height: h, display: 'block', margin: '0 auto' }} onMouseMove={onMove} onMouseLeave={() => setHover(null)}
        role="img" aria-label="İstanbul geohash hücreleri trafik haritası" />
    </div>
  )
}

function Tooltip({ hover }) {
  const left = Math.min(hover.x, hover.w - 250)
  return (
    <div className="pointer-events-none absolute z-10 w-[240px] rounded-xl border border-night-600 bg-night-900/95 px-3 py-2 text-sm shadow-lg" style={{ left, top: hover.y }}>
      <div className="font-semibold">{hover.district}</div>
      <div className="text-xs text-ink-faint">{hover.gh}</div>
      {hover.veh == null ? <div className="mt-1 text-ink-muted">Bu dönemde ölçüm yok</div> : (
        <div className="mt-1 grid grid-cols-[1fr_auto] gap-x-3 num">
          <span className="text-ink-muted">Araç / saat</span><span className="font-semibold">{fmt(hover.veh)}</span>
          <span className="text-ink-muted">Hız</span><span className="font-semibold">{fmt(hover.spd, 1)} km/s</span>
        </div>
      )}
    </div>
  )
}

function Legend({ bins, ramp, metric }) {
  const colors = metric === 'veh' ? ramp : [...ramp].reverse()
  const edges = ['', ...bins.map((b) => fmt(b, 0)), '']
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 px-1 text-xs text-ink-muted">
      <span>{metric === 'veh' ? 'Araç / saat' : 'Hız (km/s), yavaş = yoğun renk'}</span>
      <div className="flex items-end">
        {colors.map((c, i) => (
          <div key={c} className="flex flex-col items-start">
            <div style={{ background: c }} className="h-3 w-12" />
            <span className="h-4 -translate-x-1/2 num">{i > 0 ? edges[i] : ''}</span>
          </div>
        ))}
      </div>
      <span className="ml-2 flex items-center gap-1"><span className="inline-block h-3 w-4 rounded-sm bg-night-800 ring-1 ring-night-600" />ölçüm yok / yol yok</span>
    </div>
  )
}
