import { cloneElement, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// Sunumda bir terimin üstüne gelince açılan görsel açıklama kartı.
//   <Atif kart={<GeohashKarti />}>geohash</Atif>
// Veri: public/data/trafik_harita_meta.json (hücre köşeleri + ilçe sınırları), TrafficMap ile aynı dosya.

const BASE = import.meta.env.BASE_URL
const COS = Math.cos((41.05 * Math.PI) / 180)
let metaIstegi = null
const metaYukle = () => (metaIstegi ??= fetch(`${BASE}data/trafik_harita_meta.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json() }))

function useMeta() {
  const [m, setM] = useState(null)
  useEffect(() => { let on = true; metaYukle().then((x) => on && setM(x)).catch(() => {}); return () => { on = false } }, [])
  return m
}

// ---------------------------------------------------------------- hover kartı
export function Atif({ children, kart, genislik = 880, yukseklik = 760, simge = '🗺' }) {
  const tetik = useRef(null)
  const kapat = useRef(null)
  const [acik, setAcik] = useState(false)
  const [konum, setKonum] = useState({ left: 0, top: 0 })
  const [kalan, setKalan] = useState(yukseklik)

  const ac = () => {
    clearTimeout(kapat.current)
    // Kart, slayt alanının (üst çubuğun altı, kenar menünün sağı) tam ortasında açılır.
    // Slayt bulanıklaştığı için ortada durması rahatsız etmez; alan azsa içindeki harita küçülür.
    const m = document.querySelector('main').getBoundingClientRect()
    const kalan = m.height - 24
    setKonum({ left: m.left + m.width / 2, top: m.top + m.height / 2, transform: 'translate(-50%, -50%)', maxHeight: kalan, maxWidth: m.width - 24 })
    setKalan(kalan)
    setAcik(true)
  }
  useEffect(() => {
    // Kart açıkken arkadaki slayt bulanıklaşır (kural: index.css → html[data-atif] main > div)
    document.documentElement.toggleAttribute('data-atif', acik)
    return () => document.documentElement.removeAttribute('data-atif')
  }, [acik])
  const gec = () => { clearTimeout(kapat.current); kapat.current = setTimeout(() => setAcik(false), 180) }

  return (
    <>
      <span ref={tetik} tabIndex={0} onMouseEnter={ac} onMouseLeave={gec} onFocus={ac} onBlur={gec}
        className="cursor-help underline decoration-taxi decoration-dotted decoration-2 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-taxi">
        {children}<span aria-hidden className="ml-1 align-super text-xs text-taxi-ink">{simge}</span>
      </span>
      {acik && createPortal(
        <div role="tooltip" onMouseEnter={() => clearTimeout(kapat.current)} onMouseLeave={gec}
          style={{ position: 'fixed', width: genislik, zIndex: 60, overflowY: 'auto', ...konum }}
          className="rounded-2xl border border-night-600 bg-night-900 p-4 text-left text-base font-normal shadow-2xl">
          {cloneElement(kart, { maxYuk: Math.max(200, Math.min(540, kalan - 215)) })}
        </div>,
        document.body
      )}
    </>
  )
}

// ---------------------------------------------------------------- harita çizimi
function Harita({ meta, ilce, genislik, maxYuk = 540 }) {
  const { dlat, dlon } = meta.cell_size
  const sec = useMemo(() => meta.cells.filter((c) => !ilce || c[3] === ilce), [meta, ilce])
  const sinir = useMemo(() => meta.districts.filter((d) => !ilce || d.name === ilce), [meta, ilce])

  const kutu = useMemo(() => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    const ekle = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    if (ilce) {
      for (const c of sec) { ekle(c[2], c[1]); ekle(c[2] + dlon, c[1] + dlat) }
      for (const d of sinir) for (const r of d.rings) for (const [x, y] of r) ekle(x, y)
    } else {
      for (const d of meta.districts) for (const r of d.rings) for (const [x, y] of r) ekle(x, y)
    }
    const pad = (x1 - x0) * 0.03
    return { x0: x0 - pad, x1: x1 + pad, y0: y0 - pad / COS, y1: y1 + pad / COS }
  }, [meta, ilce, sec, sinir, dlat, dlon])

  const oran = (kutu.y1 - kutu.y0) / ((kutu.x1 - kutu.x0) * COS)
  genislik = Math.min(genislik, Math.round(maxYuk / oran))
  const yukseklik = Math.round(genislik * oran)
  const X = (lon) => ((lon - kutu.x0) / (kutu.x1 - kutu.x0)) * genislik
  const Y = (lat) => ((kutu.y1 - lat) / (kutu.y1 - kutu.y0)) * yukseklik
  const cw = (dlon / (kutu.x1 - kutu.x0)) * genislik
  const ch = (dlat / (kutu.y1 - kutu.y0)) * yukseklik

  const hucreYolu = useMemo(() => sec.map((c) => `M${X(c[2]).toFixed(1)} ${Y(c[1] + dlat).toFixed(1)}h${cw.toFixed(1)}v${ch.toFixed(1)}h${(-cw).toFixed(1)}z`).join(''), [sec, kutu, genislik]) // eslint-disable-line
  const sinirYolu = useMemo(() => sinir.flatMap((d) => d.rings.map((r) => 'M' + r.map(([x, y]) => `${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('L') + 'z')).join(''), [sinir, kutu, genislik]) // eslint-disable-line

  // İlçe görünümünde örnek bir hücrenin kodunu göster
  const ornek = ilce && sec.length ? sec[Math.floor(sec.length / 2)] : null

  return (
    <svg width={genislik} height={yukseklik} role="img" aria-label={ilce ? `${ilce} üzerindeki geohash hücreleri` : "İstanbul üzerindeki geohash hücreleri"} className="mx-auto block">
      <path d={sinirYolu} style={{ fill: 'var(--color-night-800)', stroke: 'var(--color-night-600)' }} strokeWidth={ilce ? 1.5 : 0.6} />
      <path d={hucreYolu} style={{ fill: 'var(--color-taxi)', fillOpacity: ilce ? 0.28 : 0.55, stroke: 'var(--color-taxi-deep)' }} strokeWidth={ilce ? 0.8 : 0.15} />
      {ornek && (
        <g>
          <rect x={X(ornek[2])} y={Y(ornek[1] + dlat)} width={cw} height={ch} style={{ fill: 'var(--color-signal)', stroke: 'var(--color-ink-strong)' }} strokeWidth={1.5} />
          <text x={X(ornek[2]) + cw / 2} y={Y(ornek[1] + dlat) - 6} textAnchor="middle" fontSize="18" fontWeight="700" style={{ fill: 'var(--color-ink-strong)' }}>{ornek[0]}</text>
        </g>
      )}
    </svg>
  )
}

const ILCELER = ['Kadıköy', 'Beşiktaş', 'Fatih']

export function GeohashKarti({ maxYuk }) {
  const meta = useMeta()
  const [ilce, setIlce] = useState(ILCELER[0])
  if (!meta) return <div className="grid h-40 place-items-center text-ink-faint">Harita yükleniyor…</div>
  const adet = meta.cells.filter((c) => c[3] === ilce).length

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        {ILCELER.map((a) => (
          <button key={a} type="button" onClick={() => setIlce(a)}
            className={`rounded-lg px-4 py-1.5 text-base font-semibold ${ilce === a ? 'bg-taxi text-on-taxi' : 'bg-night-800 text-ink-muted hover:text-ink'}`}>{a}</button>
        ))}
      </div>
      <Harita meta={meta} ilce={ilce} genislik={848} maxYuk={maxYuk} />
      <p className="mt-3 text-lg leading-snug text-ink-muted">
        <strong className="text-ink">{ilce}</strong> üzerinde <strong className="text-ink">{adet}</strong> geohash hücresi var, her biri yaklaşık 0,6 × 0,9 km.
        Sarı kare örnek bir hücre; üstündeki yazı o hücrenin geohash kodu, yani adresi.
      </p>
    </div>
  )
}

// ---------------------------------------------------------------- komşuluk haritası (9 hücre)
// Gerçek harita: merkez hücre + 8 komşusu, çevresinde ±3 hücrelik pencere ve ilçe sınırları.
export function KomsuHaritasi({ merkez = 'sxk9n2', pencere = 3, genislik = 300 }) {
  const meta = useMeta()
  if (!meta) return <div className="grid h-40 place-items-center text-ink-faint">Harita yükleniyor…</div>
  const { dlat, dlon } = meta.cell_size
  const m = meta.cells.find((c) => c[0] === merkez)
  if (!m) return null
  const [, mlat, mlon, ilce] = m
  const x0 = mlon - pencere * dlon, x1 = mlon + (pencere + 1) * dlon
  const y0 = mlat - pencere * dlat, y1 = mlat + (pencere + 1) * dlat
  const yukseklik = Math.round(genislik * ((y1 - y0) / ((x1 - x0) * COS)))
  const X = (lon) => ((lon - x0) / (x1 - x0)) * genislik
  const Y = (lat) => ((y1 - lat) / (y1 - y0)) * yukseklik
  const cw = (dlon / (x1 - x0)) * genislik, ch = (dlat / (y1 - y0)) * yukseklik
  const adim = (c) => [Math.round((c[1] - mlat) / dlat), Math.round((c[2] - mlon) / dlon)]
  const gorunen = meta.cells.filter((c) => c[2] > x0 - dlon && c[2] < x1 && c[1] > y0 - dlat && c[1] < y1)
  const tur = (c) => {
    const [i, j] = adim(c)
    if (i === 0 && j === 0) return 'merkez'
    return Math.abs(i) <= 1 && Math.abs(j) <= 1 ? 'komsu' : 'diger'
  }
  const sinir = meta.districts.flatMap((d) => d.rings.map((r) => 'M' + r.map(([x, y]) => `${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('L') + 'z')).join('')
  return (
    <figure className="mx-auto" style={{ width: genislik }}>
      <svg width={genislik} height={yukseklik} role="img" aria-label={`${ilce}: ${merkez} hücresi ve 8 komşusu`} className="block overflow-hidden rounded-lg" style={{ background: 'var(--color-night-900)' }}>
        <path d={sinir} style={{ fill: 'var(--color-night-800)', stroke: 'var(--color-night-600)' }} strokeWidth={1.2} />
        {gorunen.map((c) => {
          const t = tur(c)
          return (
            <rect key={c[0]} x={X(c[2])} y={Y(c[1] + dlat)} width={cw} height={ch}
              style={{
                fill: t === 'merkez' ? 'var(--color-signal)' : 'var(--color-taxi)',
                fillOpacity: t === 'merkez' ? 1 : t === 'komsu' ? 0.75 : 0.12,
                stroke: t === 'diger' ? 'var(--color-night-600)' : 'var(--color-ink-strong)',
              }} strokeWidth={t === 'diger' ? 0.5 : 1.2} />
          )
        })}
        <path d={sinir} style={{ fill: 'none', stroke: 'var(--color-ink-faint)' }} strokeWidth={1} strokeDasharray="4 3" />
        <text x={X(mlon) + cw / 2} y={Y(mlat + dlat / 2) + 4} textAnchor="middle" fontSize="11" fontWeight="700" style={{ fill: 'var(--color-on-taxi)' }}>{merkez}</text>
      </svg>
      <figcaption className="mt-1 text-center text-xs text-ink-muted">{ilce}: <span className="font-semibold text-signal">hücre</span> ve <span className="font-semibold text-taxi-ink">8 komşusu</span> (gerçek harita)</figcaption>
    </figure>
  )
}
