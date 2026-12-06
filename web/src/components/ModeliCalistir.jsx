import { useEffect, useMemo, useState } from 'react'
import { gunuTahminEt, modelYukle } from '../lib/agacModel.js'

// Sunumda canlı: hücre ve gün seç, "Çalıştır" de; eğitilmiş model tarayıcıda o günün 24 saatini tahmin eder.
const sayi = (v, b = 1) => (Number.isFinite(v) ? v.toFixed(b).replace('.', ',') : '–')
const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi']

function Grafik({ saatler }) {
  const G = 760, Y = 260, sol = 44, alt = 26, ust = 10
  const max = Math.max(10, ...saatler.flatMap((r) => [r.gercek ?? 0, r.tahmin, r.olagan])) * 1.08
  const X = (s) => sol + (s / 23) * (G - sol - 10)
  const Yk = (v) => ust + (1 - v / max) * (Y - ust - alt)
  const cizgi = (k) => saatler.map((r, i) => (r[k] == null ? null : `${X(i)},${Yk(r[k])}`)).filter(Boolean).join(' ')
  const adim = max > 400 ? 200 : max > 200 ? 100 : max > 80 ? 40 : 20
  return (
    <svg viewBox={`0 0 ${G} ${Y}`} className="h-full w-full" role="img" aria-label="Saat saat gerçek ve tahmin edilen araç sayısı">
      {Array.from({ length: Math.floor(max / adim) + 1 }, (_, i) => i * adim).map((v) => (
        <g key={v}>
          <line x1={sol} x2={G - 10} y1={Yk(v)} y2={Yk(v)} style={{ stroke: 'var(--color-night-700)' }} />
          <text x={sol - 6} y={Yk(v) + 4} textAnchor="end" fontSize="12" style={{ fill: 'var(--color-ink-faint)' }}>{v}</text>
        </g>
      ))}
      {[0, 3, 6, 9, 12, 15, 18, 21, 23].map((s) => (
        <text key={s} x={X(s)} y={Y - 6} textAnchor="middle" fontSize="12" style={{ fill: 'var(--color-ink-faint)' }}>{String(saatler[s]?.saat ?? s).padStart(2, '0')}:00</text>
      ))}
      <polyline points={cizgi('olagan')} fill="none" strokeWidth="2" strokeDasharray="5 4" style={{ stroke: 'var(--color-ink-faint)' }} />
      <polyline points={cizgi('gercek')} fill="none" strokeWidth="3" style={{ stroke: 'var(--color-ink-strong)' }} />
      <polyline points={cizgi('tahmin')} fill="none" strokeWidth="3" style={{ stroke: 'var(--color-ok)' }} />
      {saatler.map((r, i) => r.gercek != null && <circle key={i} cx={X(i)} cy={Yk(r.gercek)} r="2.5" style={{ fill: 'var(--color-ink-strong)' }} />)}
    </svg>
  )
}

export default function ModeliCalistir() {
  const [m, setM] = useState(null)
  const [hata, setHata] = useState(null)
  const [ilce, setIlce] = useState('Kadıköy')
  const [hucre, setHucre] = useState('sxk9n2')
  const [gun, setGun] = useState(15)
  const [sonuc, setSonuc] = useState(null)
  const [calisiyor, setCalisiyor] = useState(false)

  useEffect(() => { modelYukle().then(setM).catch((e) => setHata(String(e))) }, [])

  const ilceler = useMemo(() => (m ? [...new Set(m.hucreler.map((h) => h[1]))].filter((x) => x !== '?').sort((a, b) => a.localeCompare(b, 'tr')) : []), [m])
  const ilceHucreleri = useMemo(() => (m ? m.hucreler.map((h, i) => [h[0], i]).filter((_, i) => m.hucreler[i][1] === ilce) : []), [m, ilce])
  const gunAdi = (g) => GUNLER[new Date(2024, 10, g).getDay()]

  const calistir = () => {
    if (!m) return
    const c = m.hucreler.findIndex((h) => h[0] === hucre)
    if (c < 0) return
    setCalisiyor(true)
    setTimeout(() => {   // düğmenin "çalışıyor" hâli görünsün
      setSonuc({ ...gunuTahminEt(m, c, gun), hucre, ilce, gun })
      setCalisiyor(false)
    }, 30)
  }

  const secim = 'rounded-lg border border-night-600 bg-night-800 px-3 py-2 text-[clamp(0.95rem,2.3vh,1.05rem)] text-ink'
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">PANEL 4 · CANLI DENEME</div>
      <h2 className="mt-2 mb-1 text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">Modeli çalıştır</h2>
      <p className="mb-[clamp(0.5rem,1.6vh,0.9rem)] text-[clamp(0.95rem,2.4vh,1.1rem)] text-ink-muted">
        Model <strong className="text-ink">Haziran–Ekim</strong> ile eğitildi, <strong className="text-ink">Kasım'ı hiç görmedi</strong>. Hücre ve gün seç: model her saati, bir saat öncesini bilerek tahmin ediyor.
      </p>

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.6rem,1.8vh,0.9rem)]">
        <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.12em] text-ink-faint">İlçe
          <select className={secim} value={ilce} disabled={!m} onChange={(e) => { setIlce(e.target.value); const ilk = m.hucreler.find((h) => h[1] === e.target.value); if (ilk) setHucre(ilk[0]) }}>
            {ilceler.map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.12em] text-ink-faint">Hücre ({ilceHucreleri.length})
          <select className={`${secim} num`} value={hucre} disabled={!m} onChange={(e) => setHucre(e.target.value)}>
            {ilceHucreleri.map(([h]) => <option key={h}>{h}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.12em] text-ink-faint">Gün
          <select className={secim} value={gun} disabled={!m} onChange={(e) => setGun(Number(e.target.value))}>
            {Array.from({ length: 30 }, (_, i) => i + 1).map((g) => <option key={g} value={g}>{g} Kasım 2024 {gunAdi(g)}</option>)}
          </select>
        </label>
        <button type="button" onClick={calistir} disabled={!m || calisiyor}
          className="rounded-lg bg-taxi px-6 py-2 text-lg font-bold text-on-taxi disabled:opacity-50">
          {!m ? (hata ? 'Model yüklenemedi' : 'Model yükleniyor…') : calisiyor ? 'Çalışıyor…' : '▶ Çalıştır'}
        </button>
        {m && <span className="ml-auto text-sm text-ink-faint">LightGBM · {m.agaclar.length} ağaç · {m.girdiler.length} girdi</span>}
      </div>

      <div className="mt-[clamp(0.6rem,1.8vh,1rem)] grid gap-4 lg:grid-cols-[1fr_17rem]">
        <div className="h-[clamp(14rem,38vh,21rem)] rounded-2xl border border-night-700 bg-night-850 p-3">
          {sonuc ? <Grafik saatler={sonuc.saatler} /> : (
            <div className="grid h-full place-items-center text-ink-faint">{hata ?? 'Hücre ve gün seç, sonra ▶ Çalıştır.'}</div>
          )}
        </div>
        <div className="grid content-start gap-3">
          <div className="flex flex-col gap-1.5 text-sm text-ink-muted">
            <span className="flex items-center gap-2"><i className="h-1 w-6 rounded bg-ink-strong" />gerçek</span>
            <span className="flex items-center gap-2"><i className="h-1 w-6 rounded bg-ok" />model tahmini</span>
            <span className="flex items-center gap-2"><i className="h-0 w-6 border-t-2 border-dashed border-ink-faint" />basit tahmin (olağan ortalama)</span>
          </div>
          {sonuc && (
            <>
              <div className="rounded-2xl border border-night-700 bg-night-850 p-3">
                <div className="text-xs font-bold uppercase tracking-[0.15em] text-ok">Model hatası (o gün)</div>
                <div className="text-3xl font-extrabold num">{sayi(sonuc.modelHata)} <span className="text-base font-normal text-ink-muted">araç</span></div>
                <div className="text-sm text-ink-muted">basit tahmin: <strong className="num">{sayi(sonuc.olaganHata)}</strong> araç</div>
              </div>
              <div className="text-sm text-ink-faint">
                {sonuc.hucre} · {sonuc.gun} Kasım {gunAdi(sonuc.gun)}<br />
                {sonuc.olcum}/24 saat ölçülmüş · {sonuc.sure < 1 ? '<1' : sayi(sonuc.sure, 0)} ms
              </div>
            </>
          )}
        </div>
      </div>
      <p className="mt-2 text-xs text-ink-faint">Ön sürüm: LightGBM, 8 girdi. Model seçimi (XGBoost / LightGBM) kesinleşince güncellenecek.</p>
    </article>
  )
}
