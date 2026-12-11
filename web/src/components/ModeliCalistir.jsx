import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { agacKatkilari, girdiler, modelYukle } from '../lib/agacModel.js'
import { useTheme } from '../lib/theme.js'

// Canlı deneme: İstanbul geohash haritasında bir hücre seç, test ayından bir gün ve saat seç, "Tahmin et" de.
// Model (site_modeli.py: test ayından önceki aylarla eğitildi, test ayını görmedi) tarayıcıda o anda çalışır; adım adım hangi bilgiye baktığı
// seçilen hücre ve 8 komşusu üzerinde gösterilir. Model YALNIZ ortadaki hücrenin kendi geçmişine bakar;
// komşular çevreyi görmek için (komşu bilgisi modele eklenmedi, bkz. "Neyle eğitmiyoruz").
// Veri: public/data/trafik_harita_meta.json (hücreler, ilçe sınırları) + public/data/model/* (site_modeli.py)

const BASE = import.meta.env?.BASE_URL ?? './'
const YOK = 65535
const KX = Math.cos((41.05 * Math.PI) / 180) // enlem/boylam oranı (İstanbul'da 1° boylam ≈ 0,75° enlem)
const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi']
const RAMP = {
  light: ['#10b981', '#84cc16', '#facc15', '#fb923c', '#f97316', '#ef4444', '#b91c1c'],
  dark: ['#059669', '#65a30d', '#eab308', '#f97316', '#ef4444', '#dc2626', '#991b1b'],
}
const sayi = (v, b = 0) => (Number.isFinite(v) ? v.toFixed(b).replace('.', ',') : '–')
const saatYaz = (s) => `${String(s).padStart(2, '0')}:00`
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
const gunAdi = (g, yil, ay) => GUNLER[new Date(yil, ay, g).getDay()]
// g, test ayının g. günü; 31'i aşarsa sonraki aya taşar (32 Ekim = 1 Kasım). Gün numarasıyla birlikte doğru ay adı döner.
const tarihAd = (g, yil, ay) => { const d = new Date(yil, ay, g); return `${d.getDate()} ${AYLAR[d.getMonth()]}` }
// Test ayı site_modeli.py'den gelir (agaclar.json "test"/"egitim"); sayfa hangi ay olursa ona uyar.
function ayBilgisi(m) {
  if (!m) return { yil: 2024, ay: 9, ad: 'Ekim', gunSay: 31, egitim: 'Haziran–Eylül' }
  const s = m.yerel[m.gecmis] // test ayının ilk saati, "YYYY-MM-DD HH"
  const ay = Number(s.slice(5, 7)) - 1
  const e = (m.egitim || []).map((x) => AYLAR[Number(x.slice(5, 7)) - 1])
  return { yil: Number(s.slice(0, 4)), ay, ad: AYLAR[ay], gunSay: Math.round((m.saat_sayisi - m.gecmis) / 24),
    egitim: e.length ? `${e[0]}–${e[e.length - 1]}` : '' }
}

// ---- geohash (6 karakter ≈ 0,6 × 0,9 km)
const B32 = '0123456789bcdefghjkmnpqrstuvwxyz'
function ghKutu(h) {
  const la = [-90, 90], lo = [-180, 180]
  let cift = true
  for (const ch of h) {
    const v = B32.indexOf(ch)
    for (let b = 4; b >= 0; b--) {
      const r = cift ? lo : la
      const orta = (r[0] + r[1]) / 2
      if ((v >> b) & 1) r[0] = orta
      else r[1] = orta
      cift = !cift
    }
  }
  return { la0: la[0], la1: la[1], lo0: lo[0], lo1: lo[1] }
}
function ghKod(lat, lon, n = 6) {
  const la = [-90, 90], lo = [-180, 180]
  let cift = true, s = '', bit = 0, ch = 0
  while (s.length < n) {
    const r = cift ? lo : la
    const v = cift ? lon : lat
    const orta = (r[0] + r[1]) / 2
    if (v >= orta) { ch |= 1 << (4 - bit); r[0] = orta } else r[1] = orta
    cift = !cift
    if (++bit === 5) { s += B32[ch]; bit = 0; ch = 0 }
  }
  return s
}
// 3×3 blok: satır satır kuzeyden güneye, batıdan doğuya; ortadaki (indeks 4) seçilen hücre
function komsular(h) {
  const k = ghKutu(h)
  const dla = k.la1 - k.la0, dlo = k.lo1 - k.lo0
  const lat = (k.la0 + k.la1) / 2, lon = (k.lo0 + k.lo1) / 2
  const out = []
  for (const i of [1, 0, -1]) for (const j of [-1, 0, 1]) out.push(ghKod(lat + i * dla, lon + j * dlo))
  return out
}
const dikdortgen = (h) => {
  const k = ghKutu(h)
  return { x: k.lo0 * KX, y: -k.la1, w: (k.lo1 - k.lo0) * KX, h: k.la1 - k.la0 }
}

// ---- adımlar: her biri modelin baktığı bir bilgi
const ADIMLAR = [
  { id: 'hafta', ofs: 168, kisa: 'Geçen hafta', baslik: 'Geçen hafta aynı saat', acik: 'Haftalık düzen: aynı gün, aynı saat bir hafta önce.' },
  { id: 'dun', ofs: 24, kisa: 'Dün', baslik: 'Dün aynı saat', acik: 'Günlük düzen: dün bu saatte ne oldu?' },
  { id: 'saat', ofs: 1, kisa: '1 saat önce', baslik: '1 saat önce', acik: 'En taze bilgi: tahminden hemen önceki saat.' },
  { id: 'takvim', kisa: 'Takvim', baslik: 'Takvim ve olağan ortalama', acik: 'Saat, gün, tatil, okul ve bu hücrenin bu saatteki olağan trafiği.' },
  { id: 'model', kisa: 'Model', baslik: 'Model hesaplıyor', acik: 'Bu 8 bilgi ağaçlardan geçiyor; her ağaç tahmini biraz düzeltiyor.' },
  { id: 'sonuc', kisa: 'Sonuç', baslik: 'Sonuç', acik: 'Tahmin ve o saatte gerçekte geçen araç.' },
]
const SURE = { model: 3200, sonuc: 0 }
const ADIM_SURE = 2300

// Yollar (OpenStreetMap, site_yollar.py ile bir kez indirilip sadeleştirildi). Dosya yoksa harita yolsuz çalışır.
function useYollar() {
  const [yollar, setYollar] = useState(null)
  useEffect(() => {
    fetch(`${BASE}data/yollar.json`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!d) return
      const yol = ['', '', ''] // sınıf başına tek path: otoyol, ana, tali
      for (const [s, p] of d.yollar) {
        let t = ''
        for (let i = 0; i < p.length; i += 2) t += `${i ? 'L' : 'M'}${(p[i] * KX).toFixed(5)},${(-p[i + 1]).toFixed(5)}`
        yol[s] += t
      }
      setYollar({ yol, kaynak: d.kaynak })
    }).catch(() => {})
  }, [])
  return yollar
}
const YOL_STIL = [
  { w: 2.2, o: 0.75 }, // otoyol
  { w: 1.4, o: 0.6 },  // ana yol
  { w: 0.9, o: 0.5 },  // tali yol (yalnız yakınlaşınca)
]
const YolKatmani = memo(function YolKatmani({ yollar, tali }) {
  return yollar.yol.map((d, s) => (s === 2 && !tali) || !d ? null : (
    <path key={s} d={d} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"
      style={{ fill: 'none', stroke: 'var(--color-ink-strong)', strokeWidth: YOL_STIL[s].w, opacity: YOL_STIL[s].o }} />
  ))
})

function useHaritaMeta() {
  const [meta, setMeta] = useState(null)
  useEffect(() => {
    fetch(`${BASE}data/trafik_harita_meta.json`).then((r) => r.json()).then(setMeta).catch(() => setMeta(false))
  }, [])
  return meta
}

// Hücre ve ilçe katmanı: yalnız boyama değişince yeniden çizilir (fare hareketi bunu tetiklemez)
// Geçiş animasyonu yalnız 3×3 blokta: 2.400 hücrede birden geçiş tarayıcıyı boğuyor
const HucreKatmani = memo(function HucreKatmani({ hucreler, renk, soluk, blokSet }) {
  return hucreler.map((c) => (
    <rect key={c.gh} data-gh={c.gh} x={c.r.x} y={c.r.y} width={c.r.w} height={c.r.h}
      style={{ fill: renk(c), opacity: soluk(c), transition: blokSet.has(c.gh) ? 'fill 450ms' : undefined }} />
  ))
})
const IlceKatmani = memo(function IlceKatmani({ yollar }) {
  return yollar.map((d, i) => (
    <path key={i} d={d} vectorEffect="non-scaling-stroke"
      style={{ fill: 'none', stroke: 'var(--color-ink-faint)', strokeWidth: 0.7, opacity: 0.55 }} />
  ))
})

export default function ModeliCalistir() {
  const tema = useTheme()
  const ramp = RAMP[tema === 'dark' ? 'dark' : 'light']
  const meta = useHaritaMeta()
  const yollar = useYollar()
  const [m, setM] = useState(null)
  const [hata, setHata] = useState(null)
  // Model modu: 'lgbm' tarayıcıda canlı hesaplanır; 'gwn' (Graph WaveNet) önceden hesaplanmış Ekim tahminlerini gösterir (gwn.bin)
  const [mod, setMod] = useState('lgbm')
  const [gwn, setGwn] = useState(null) // Uint16Array (araç x10) | false (yüklenemedi)
  useEffect(() => {
    if (mod !== 'gwn' || gwn !== null) return
    fetch(`${BASE}data/model/gwn.bin`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((b) => setGwn(new Uint16Array(b))).catch(() => setGwn(false))
  }, [mod, gwn])
  useEffect(() => { modelYukle().then(setM).catch((e) => setHata(String(e))) }, [])

  const [secili, setSecili] = useState(null)
  // Varsayılan gün: test ayının 7'si (Ekim 2024: Pazartesi, sıradan iş günü)
  const [gun, setGun] = useState(7)
  const [saat, setSaat] = useState(8)
  const [adim, setAdim] = useState(-1) // -1: başlamadı
  const [oynuyor, setOynuyor] = useState(false)
  const [agacSay, setAgacSay] = useState(0)
  const [uzerinde, setUzerinde] = useState(null)
  const [uyari, setUyari] = useState(null)

  // ---- hücreler ve indeksler
  const modelIdx = useMemo(() => (m ? new Map(m.hucreler.map((h, i) => [h[0], i])) : new Map()), [m])
  const hucreler = useMemo(() => (meta ? meta.cells.map(([gh, , , ilce]) => ({ gh, ilce, r: dikdortgen(gh) })) : []), [meta])
  const ilceAdi = useMemo(() => new Map(hucreler.map((c) => [c.gh, c.ilce])), [hucreler])
  const ilceYollari = useMemo(() => (meta ? meta.districts.map((d) => d.rings.map((r) => 'M' + r.map(([x, y]) => `${(x * KX).toFixed(5)},${(-y).toFixed(5)}`).join('L') + 'Z').join('')) : []), [meta])
  const tumKutu = useMemo(() => {
    if (!meta) return null
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const d of meta.districts) for (const r of d.rings) for (const [x, y] of r) {
      x0 = Math.min(x0, x * KX); x1 = Math.max(x1, x * KX); y0 = Math.min(y0, -y); y1 = Math.max(y1, -y)
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
  }, [meta])

  // ---- görünüm (yakınlaştır / kaydır)
  const svgRef = useRef(null)
  const [gorunum, setGorunum] = useState(null)
  const gorunumRef = useRef(null)
  gorunumRef.current = gorunum
  useEffect(() => { if (tumKutu && !gorunum) setGorunum(tumKutu) }, [tumKutu, gorunum])
  const ucusRef = useRef(0)
  const ucus = useCallback((hedef, ms = 750) => {
    const bas = gorunumRef.current
    if (!bas) { setGorunum(hedef); return }
    const t0 = performance.now()
    const id = ++ucusRef.current
    const ad = (t) => {
      if (id !== ucusRef.current) return
      const p = Math.min(1, (t - t0) / ms)
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2
      setGorunum({ x: bas.x + (hedef.x - bas.x) * e, y: bas.y + (hedef.y - bas.y) * e, w: bas.w + (hedef.w - bas.w) * e, h: bas.h + (hedef.h - bas.h) * e })
      if (p < 1) requestAnimationFrame(ad)
    }
    requestAnimationFrame(ad)
  }, [])
  const svgNoktasi = (e) => {
    const svg = svgRef.current
    const p = svg.createSVGPoint()
    p.x = e.clientX; p.y = e.clientY
    return p.matrixTransform(svg.getScreenCTM().inverse())
  }
  const yakinlas = useCallback((kat, merkez) => {
    const g = gorunumRef.current
    if (!g || !tumKutu) return
    const w = Math.min(tumKutu.w * 1.3, Math.max(0.015, g.w * kat))
    const k = w / g.w
    const cx = merkez?.x ?? g.x + g.w / 2, cy = merkez?.y ?? g.y + g.h / 2
    ucusRef.current++
    setGorunum({ x: cx - (cx - g.x) * k, y: cy - (cy - g.y) * k, w, h: g.h * k })
  }, [tumKutu])
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const tekerlek = (e) => { e.preventDefault(); yakinlas(e.deltaY > 0 ? 1.2 : 1 / 1.2, svgNoktasi(e)) }
    svg.addEventListener('wheel', tekerlek, { passive: false })
    return () => svg.removeEventListener('wheel', tekerlek)
  }, [yakinlas, gorunum === null])
  const surukle = useRef(null)
  // Tıklanan hücre basışta okunur: işaretçi yakalanınca sonraki olayların hedefi svg olur
  const asagi = (e) => { surukle.current = { x: e.clientX, y: e.clientY, g: gorunumRef.current, oynadi: false, gh: e.target?.dataset?.gh }; e.currentTarget.setPointerCapture(e.pointerId) }
  const hareket = (e) => {
    const gh = e.target?.dataset?.gh
    setUzerinde(gh ?? null)
    const s = surukle.current
    if (!s) return
    const dx = e.clientX - s.x, dy = e.clientY - s.y
    if (!s.oynadi && Math.hypot(dx, dy) < 5) return
    s.oynadi = true
    const svg = svgRef.current
    const olcek = s.g.w / svg.getBoundingClientRect().width
    ucusRef.current++
    setGorunum({ ...s.g, x: s.g.x - dx * olcek, y: s.g.y - dy * olcek })
  }
  const yukari = (e) => {
    const s = surukle.current
    surukle.current = null
    if (s && !s.oynadi && s.gh) sec(s.gh)
  }

  // ---- seçim
  const blok = useMemo(() => (secili ? komsular(secili) : []), [secili])
  const blokSet = useMemo(() => new Set(blok), [blok])
  const sec = (gh) => {
    if (!modelIdx.has(gh)) { setUyari(`${gh}: bu hücrede yeterli ölçüm yok, model dışında.`); return }
    setUyari(null)
    setSecili(gh)
    setAdim(-1); setOynuyor(false)
    const a = dikdortgen(gh)
    const svg = svgRef.current?.getBoundingClientRect()
    const oran = svg ? svg.height / svg.width : 0.6
    const w = a.w * 7
    ucus({ x: a.x + a.w / 2 - w / 2, y: a.y + a.h / 2 - (w * oran) / 2, w, h: w * oran })
  }
  const sehreDon = () => { if (tumKutu) ucus(tumKutu); setAdim(-1); setOynuyor(false) }

  // ---- hesap: seçilen hücre ve saat için girdiler, ağaç katkıları, sonuç
  const k = m ? m.gecmis + (gun - 1) * 24 + saat : 0
  const deger = useCallback((gh, kk) => {
    if (!m) return null
    const c = modelIdx.get(gh)
    if (c == null) return undefined // model dışı hücre
    const v = m.y[c * m.saat_sayisi + kk]
    return v === YOK ? null : v
  }, [m, modelIdx])
  const hesap = useMemo(() => {
    if (!m || !secili) return null
    const c = modelIdx.get(secili)
    const x = girdiler(m, c, k)
    const katki = agacKatkilari(m.agaclar, x)
    const birikim = []
    let t = 0
    for (const v of katki) { t += v; birikim.push(t) }
    const gv = gwn ? gwn[c * m.saat_sayisi + k] : null
    return { x, birikim, tahmin: Math.max(0, Math.expm1(t)), gwn: gv == null || gv === YOK ? null : gv / 10, gercek: deger(secili, k), olagan: x[7] }
  }, [m, secili, k, modelIdx, deger, gwn])
  const GW = mod === 'gwn'
  // sonuç kutusu: GWN modunda 4 sütun sığsın diye etiket düz yazı, sayı bir boy küçük
  const etk = GW ? 'text-xs font-bold' : 'text-xs font-bold uppercase tracking-[0.12em]'
  const say = GW ? 'text-2xl font-extrabold num' : 'text-3xl font-extrabold num'
  const tahminG = hesap ? (GW ? hesap.gwn : hesap.tahmin) : null // sayfada gösterilen tahmin

  // ---- oynatma
  useEffect(() => {
    if (!oynuyor || adim < 0) return
    const id = ADIMLAR[adim].id
    if (id === 'sonuc') { setOynuyor(false); return }
    const t = setTimeout(() => setAdim((a) => Math.min(ADIMLAR.length - 1, a + 1)), SURE[id] ?? ADIM_SURE)
    return () => clearTimeout(t)
  }, [oynuyor, adim])
  useEffect(() => { // model adımında ağaç sayacı
    if (!m) return
    const id = adim >= 0 ? ADIMLAR[adim].id : null
    if (id !== 'model' || mod === 'gwn') { setAgacSay(id === 'sonuc' ? m.agaclar.length : 0); return }
    const N = m.agaclar.length, t0 = performance.now(), sure = SURE.model - 500
    let r
    const ad = (t) => { const p = Math.min(1, (t - t0) / sure); setAgacSay(Math.round(N * (1 - Math.pow(1 - p, 2)))); if (p < 1) r = requestAnimationFrame(ad) }
    r = requestAnimationFrame(ad)
    return () => cancelAnimationFrame(r)
  }, [adim, m, mod])
  const baslat = () => { if (!hesap || (GW && hesap.gwn == null)) return; setAdim(0); setOynuyor(true) }
  useEffect(() => { setAdim(-1); setOynuyor(false) }, [gun, saat, mod])
  // Graph WaveNet yalnız test ayını (Ekim) içerir; sonraki aydaki bir gün seçiliyse Ekim sonuna çek
  useEffect(() => { if (GW && m) { const son = new Date(A.yil, A.ay + 1, 0).getDate(); if (gun > son) setGun(son) } }, [GW, m, gun])

  // ---- boyama
  const aktif = adim >= 0 ? ADIMLAR[adim] : null
  const kk = aktif?.ofs ? k - aktif.ofs : null
  const bins = meta?.bins?.veh ?? [10, 25, 47, 78, 121, 217]
  const kova = (v) => { let i = 0; while (i < bins.length && v > bins[i]) i++; return i }
  const renk = useCallback((c) => {
    const ic = modelIdx.has(c.gh)
    if (!ic) return 'var(--color-night-800)'
    if (kk != null) {
      const v = deger(c.gh, kk)
      return v == null ? 'var(--color-night-700)' : ramp[kova(v)]
    }
    if (c.gh === secili) return 'var(--color-taxi)'
    return 'var(--color-night-600)'
  }, [modelIdx, kk, deger, ramp, secili, bins]) // eslint-disable-line react-hooks/exhaustive-deps
  const soluk = useCallback((c) => {
    if (!secili) return modelIdx.has(c.gh) ? 0.9 : 0.5
    if (blokSet.has(c.gh)) return 1
    return kk != null ? 0.28 : 0.45
  }, [secili, blokSet, kk, modelIdx])

  // m.yerel: "YYYY-MM-DD HH" (İstanbul saati); geçen hafta Ekim'e düşebilir
  const zaman = (ofs) => {
    if (!m) return ''
    const s = m.yerel[k - ofs]
    const tarih = new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)))
    return `${tarih.getDate()} ${AYLAR[tarih.getMonth()]} ${GUNLER[tarih.getDay()]} ${s.slice(11, 13)}:00`
  }
  const A = ayBilgisi(m)

  // ---- 9 hücrenin üstündeki yazılar
  const blokYazilari = () => {
    if (!secili || !gorunum) return null
    return blok.map((gh, i) => {
      const r = dikdortgen(gh)
      const orta = i === 4
      const fs = r.h * 0.34
      let ust = null, alt = null
      if (kk != null) {
        const v = deger(gh, kk)
        ust = v === undefined ? '—' : v == null ? 'yok' : String(v)
        alt = v === undefined ? 'model dışı' : v == null ? 'ölçüm' : 'araç'
      } else if (orta && aktif?.id === 'takvim') { ust = sayi(hesap?.olagan); alt = 'olağan ort.' }
      else if (orta && (aktif?.id === 'model' || aktif?.id === 'sonuc')) { ust = aktif.id === 'sonuc' ? sayi(tahminG) : '?'; alt = aktif.id === 'sonuc' ? 'tahmin' : 'hesaplanıyor' }
      else if (orta && adim < 0) { ust = '?'; alt = saatYaz(saat) }
      return (
        <g key={gh} style={{ pointerEvents: 'none' }}>
          {ilceAdi.has(gh) && (
            <rect x={r.x} y={r.y} width={r.w} height={r.h} vectorEffect="non-scaling-stroke"
              style={{ fill: 'none', stroke: orta ? 'var(--color-ink-strong)' : 'var(--color-ink-faint)', strokeWidth: orta ? 3 : 1, opacity: orta ? 1 : 0.7 }} />
          )}
          {ust != null && (
            <>
              <text x={r.x + r.w / 2} y={r.y + r.h * 0.52} textAnchor="middle" fontSize={fs} fontWeight="800"
                style={{ fill: kk != null ? '#fff' : 'var(--color-on-taxi)', paintOrder: 'stroke', stroke: kk != null ? 'rgba(0,0,0,0.45)' : 'none', strokeWidth: fs * 0.08 }}>{ust}</text>
              <text x={r.x + r.w / 2} y={r.y + r.h * 0.8} textAnchor="middle" fontSize={fs * 0.42}
                style={{ fill: kk != null ? '#fff' : 'var(--color-on-taxi)', opacity: 0.9 }}>{alt}</text>
            </>
          )}
        </g>
      )
    })
  }

  // ---- sağ panel
  const takvimSatirlari = hesap && m ? [
    ['Saat', saatYaz(m.hour[k])],
    ['Gün', gunAdi(gun, A.yil, A.ay)],
    ['Tatil', m.is_holiday[k] ? 'evet' : 'hayır'],
    ['Okul', m.is_school_open[k] ? 'açık' : 'kapalı'],
    ['Olağan ortalama', `${sayi(hesap.olagan, 1)} araç`],
  ] : []
  const gecmisSatir = (ofs, ad) => {
    const v = deger(secili, k - ofs)
    return [ad, v == null ? `ölçüm yok → olağan (${sayi(hesap?.x?.[ofs === 1 ? 4 : ofs === 24 ? 5 : 6])})` : `${v} araç`]
  }
  const ara = hesap && agacSay > 0 ? Math.max(0, Math.expm1(hesap.birikim[Math.min(agacSay, hesap.birikim.length) - 1])) : null
  const hataAraci = hesap && hesap.gercek != null && tahminG != null ? Math.abs(tahminG - hesap.gercek) : null

  const secim = 'w-full min-w-0 rounded-lg border border-night-600 bg-night-800 px-2 py-1.5 text-[clamp(0.9rem,2.2vh,1rem)] font-normal normal-case tracking-normal text-ink'
  const dugme = 'rounded-lg border border-night-600 bg-night-800 px-2.5 py-1 text-sm font-semibold text-ink hover:bg-night-700 disabled:opacity-40'

  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">CANLI DENEME</div>
      <h2 className="mt-1 mb-1 text-[clamp(1.5rem,4.2vh,2.1rem)] font-extrabold leading-tight">Modeli çalıştır</h2>
      <p className="mb-[clamp(0.4rem,1.2vh,0.7rem)] text-[clamp(0.9rem,2.2vh,1.05rem)] text-ink-muted">
        Model <strong className="text-ink">{A.egitim}</strong> ile eğitildi, <strong className="text-ink">{A.ad}'i hiç görmedi</strong>.
        Haritadan bir hücre seç, {A.ad}'den bir saat seç: {GW ? <>Graph WaveNet'in o saat için tahmini gösterilir (tahminler bilgisayarda önceden hesaplandı, aynı eğitim aylarıyla).</> : 'model o saati tarayıcıda, şimdi tahmin ediyor.'}
      </p>

      <div className="grid gap-3 lg:grid-cols-[1fr_19rem]">
        {/* ---------------- harita */}
        <div className="relative h-[clamp(19rem,60vh,36rem)] overflow-hidden rounded-2xl border border-night-700 bg-night-900">
          {gorunum ? (
            <svg ref={svgRef} viewBox={`${gorunum.x} ${gorunum.y} ${gorunum.w} ${gorunum.h}`} preserveAspectRatio="xMidYMid meet"
              className="h-full w-full cursor-grab touch-none select-none active:cursor-grabbing"
              onPointerDown={asagi} onPointerMove={hareket} onPointerUp={yukari} onPointerLeave={() => setUzerinde(null)}
              role="img" aria-label="İstanbul geohash hücreleri; bir hücre seçmek için tıkla">
              <g style={{ cursor: 'pointer' }}><HucreKatmani hucreler={hucreler} renk={renk} soluk={soluk} blokSet={blokSet} /></g>
              <g style={{ pointerEvents: 'none' }}><IlceKatmani yollar={ilceYollari} /></g>
              {yollar && <g style={{ pointerEvents: 'none' }}><YolKatmani yollar={yollar} tali={gorunum.w < 0.25} /></g>}
              {blokYazilari()}
            </svg>
          ) : (
            <div className="grid h-full place-items-center text-ink-faint">{meta === false || hata ? 'Harita yüklenemedi' : 'Harita yükleniyor…'}</div>
          )}

          {/* üst bilgi */}
          <div className="pointer-events-none absolute left-3 top-3 max-w-[70%] space-y-1">
            {aktif ? (
              <div className="rounded-xl bg-night-950/85 px-3 py-2 shadow-lg backdrop-blur">
                <div className="text-xs font-bold uppercase tracking-[0.15em] text-taxi-ink">{adim + 1}/{ADIMLAR.length} · {aktif.baslik}</div>
                {aktif.ofs && <div className="text-lg font-extrabold num">{zaman(aktif.ofs)}</div>}
                <div className="text-sm text-ink-muted">{GW && aktif.id === 'model' ? 'Graph WaveNet: bütün şehrin son 24 saati, komşuluk grafıyla birlikte ağdan geçiyor.' : aktif.acik}</div>
              </div>
            ) : (
              <div className="rounded-xl bg-night-950/80 px-3 py-1.5 text-sm text-ink-muted backdrop-blur">
                {secili ? <>Seçili: <strong className="text-ink num">{secili}</strong> · {ilceAdi.get(secili)}</> : 'Yakınlaş, bir hücreye tıkla'}
              </div>
            )}
            {uyari && <div className="rounded-lg bg-warn/90 px-3 py-1 text-sm font-semibold text-white">{uyari}</div>}
          </div>
          {uzerinde && !aktif && (
            <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-night-950/85 px-2.5 py-1 text-sm backdrop-blur">
              <strong className="num">{uzerinde}</strong> · {ilceAdi.get(uzerinde)}{!modelIdx.has(uzerinde) && <span className="text-ink-faint"> · model dışı</span>}
            </div>
          )}
          {yollar && <div className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 text-[0.65rem] text-ink-faint">Yollar: {yollar.kaynak}</div>}
          {/* yakınlaştırma */}
          <div className="absolute right-3 top-3 flex flex-col gap-1">
            <button type="button" className={dugme} onClick={() => yakinlas(1 / 1.6)} aria-label="Yakınlaş">+</button>
            <button type="button" className={dugme} onClick={() => yakinlas(1.6)} aria-label="Uzaklaş">−</button>
            <button type="button" className={dugme} onClick={sehreDon} title="Tüm şehir">⌂</button>
          </div>
          {/* renk açıklaması */}
          {kk != null && (
            <div className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1 rounded-lg bg-night-950/85 px-2 py-1 text-[0.7rem] text-ink-muted backdrop-blur">
              <span>az</span>{ramp.map((r) => <i key={r} className="h-2.5 w-4 rounded-sm" style={{ background: r }} />)}<span>çok araç</span>
            </div>
          )}
        </div>

        {/* ---------------- kontrol ve adımlar */}
        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-[1fr_5.5rem] gap-2 rounded-2xl border border-night-700 bg-night-850 p-3">
            <div className="col-span-2 grid grid-cols-2 gap-1 rounded-lg bg-night-800 p-1" role="tablist" aria-label="Model">
              {[['lgbm', 'LightGBM'], ['gwn', 'Graph WaveNet']].map(([id, ad]) => (
                <button key={id} type="button" role="tab" aria-selected={mod === id} onClick={() => setMod(id)}
                  className={`rounded-md px-2 py-1 text-sm font-bold ${mod === id ? 'bg-taxi text-on-taxi' : 'text-ink-muted hover:text-ink'}`}>{ad}</button>
              ))}
            </div>
            <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.12em] text-ink-faint">Gün
              <select className={secim} value={gun} onChange={(e) => setGun(Number(e.target.value))}>
                {Array.from({ length: GW ? new Date(A.yil, A.ay + 1, 0).getDate() : A.gunSay }, (_, i) => i + 1).map((g) => <option key={g} value={g}>{tarihAd(g, A.yil, A.ay)} {gunAdi(g, A.yil, A.ay)}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.12em] text-ink-faint">Saat
              <select className={`${secim} num`} value={saat} onChange={(e) => setSaat(Number(e.target.value))}>
                {Array.from({ length: 24 }, (_, s) => <option key={s} value={s}>{saatYaz(s)}</option>)}
              </select>
            </label>
            <button type="button" onClick={baslat} disabled={!hesap || oynuyor || (GW && !gwn)}
              className="col-span-2 rounded-lg bg-taxi px-4 py-2 text-base font-bold text-on-taxi disabled:opacity-50">
              {!m ? (hata ? 'Model yüklenemedi' : 'Model yükleniyor…') : GW && gwn === false ? 'Graph WaveNet tahminleri yüklenemedi' : GW && gwn === null ? 'Graph WaveNet yükleniyor…' : !secili ? 'Önce haritadan hücre seç' : oynuyor ? 'Tahmin ediliyor…' : '▶ Bu hücreyi tahmin et'}
            </button>
            {!secili && m && (
              <button type="button" className="col-span-2 text-sm text-taxi-ink underline decoration-dotted underline-offset-4" onClick={() => sec('sxk9n2')}>
                örnek: Kadıköy'de bir hücre
              </button>
            )}
          </div>

          {/* adım listesi: 3 × 2 küçük kutu */}
          <ol className="grid grid-cols-3 gap-1">
            {ADIMLAR.map((a, i) => (
              <li key={a.id}>
                <button type="button" disabled={!hesap} onClick={() => { setOynuyor(false); setAdim(i) }}
                  className={`flex w-full flex-col items-start rounded-lg px-2 py-1 text-left text-xs leading-tight transition disabled:opacity-40 ${i === adim ? 'bg-taxi text-on-taxi' : i < adim ? 'bg-night-800 text-ink' : 'bg-night-850 text-ink-faint hover:bg-night-800'}`}>
                  <span className="font-semibold">{i < adim ? '✓ ' : `${i + 1}. `}{a.kisa}</span>
                  <span className="num text-sm font-bold">{hesap && a.ofs ? (() => { const v = deger(secili, k - a.ofs); return v == null ? 'yok' : v })() : ' '}</span>
                </button>
              </li>
            ))}
          </ol>
          {hesap && (
            <div className="flex gap-1">
              <button type="button" className={dugme} disabled={adim <= 0} onClick={() => { setOynuyor(false); setAdim((a) => a - 1) }}>◀</button>
              <button type="button" className={`${dugme} flex-1`} disabled={adim >= ADIMLAR.length - 1 && !oynuyor} onClick={() => { if (adim < 0) setAdim(0); setOynuyor((o) => !o) }}>{oynuyor ? '⏸ Durdur' : '▶ Oynat'}</button>
              <button type="button" className={dugme} disabled={adim >= ADIMLAR.length - 1} onClick={() => { setOynuyor(false); setAdim((a) => a + 1) }}>▶</button>
            </div>
          )}

          {/* adım ayrıntısı */}
          <div className="min-h-[8.5rem] rounded-2xl border border-night-700 bg-night-850 p-3 text-sm">
            {!hesap && <p className="text-ink-muted">Seçilen hücre ortada, 8 komşusu çevresinde gösterilir. {GW ? <strong className="text-ink">Graph WaveNet bütün şehre ve komşu bağlantılarına bakar</strong> : <strong className="text-ink">Model yalnız ortadaki hücrenin kendi geçmişine bakar</strong>}{GW ? '.' : '; komşular çevreyi görmek için.'}</p>}
            {hesap && adim < 0 && <p className="text-ink-muted"><strong className="text-ink">{tarihAd(gun, A.yil, A.ay)} {gunAdi(gun, A.yil, A.ay)} {saatYaz(saat)}</strong>: bu saatte <strong className="text-ink num">{secili}</strong> hücresinden kaç araç geçecek? ▶ ile başla.</p>}
            {hesap && aktif?.ofs && (
              <div className="space-y-1.5">
                <div className="text-ink-muted">Ortadaki hücre, {zaman(aktif.ofs)}:</div>
                <div className="text-3xl font-extrabold num">{(() => { const v = deger(secili, k - aktif.ofs); return v == null ? 'ölçüm yok' : `${v} araç` })()}</div>
                {deger(secili, k - aktif.ofs) == null && <div className="text-ink-faint">Model bu boşluğu olağan ortalamayla dolduruyor.</div>}
              </div>
            )}
            {hesap && aktif?.id === 'takvim' && (
              <table className="w-full"><tbody>
                {[gecmisSatir(168, 'Geçen hafta'), gecmisSatir(24, 'Dün'), gecmisSatir(1, '1 saat önce'), ...takvimSatirlari].map(([a, b]) => (
                  <tr key={a}><td className="py-0.5 text-ink-muted">{a}</td><td className="text-right font-semibold num">{b}</td></tr>
                ))}
              </tbody></table>
            )}
            {hesap && aktif?.id === 'model' && GW && (
              <div className="space-y-1.5 text-ink-muted">
                <div><strong className="text-ink">Graph WaveNet</strong> aynı 8 bilgiyle yetinmez: <strong className="text-ink">{m.hucreler.length.toLocaleString('tr-TR')} hücrenin son 24 saatine</strong> birden bakar.</div>
                <div>4 zaman bloğu her hücrenin son saatlerindeki kalıbı çıkarır; graf katmanı bunu komşu hücrelerle (hücre başına ≈5,6 komşu) ve öğrenilmiş bağlantılarla harmanlar.</div>
                <div className="text-xs text-ink-faint">Bu ağ tarayıcıda çalıştırılmıyor: Ekim tahminleri aynı eğitim ayları (Haz–Eyl) ile önceden hesaplandı, Ekim'i görmedi.</div>
              </div>
            )}
            {hesap && aktif?.id === 'model' && !GW && (
              <div className="space-y-2">
                <div className="flex items-baseline justify-between text-ink-muted"><span>ağaç</span><span className="num"><strong className="text-ink">{agacSay}</strong> / {m.agaclar.length}</span></div>
                <div className="h-2 overflow-hidden rounded bg-night-800"><div className="h-2 rounded bg-taxi" style={{ width: `${(agacSay / m.agaclar.length) * 100}%` }} /></div>
                <div className="text-ink-muted">ara tahmin</div>
                <div className="text-3xl font-extrabold num">{ara == null ? '…' : `${sayi(ara)} araç`}</div>
              </div>
            )}
            {hesap && aktif?.id === 'sonuc' && (
              <div className="space-y-1.5">
                <div className={`grid gap-2 ${GW ? 'grid-cols-4' : 'grid-cols-3'}`}>
                  <div><div className={`${etk} text-ok`} title={GW ? 'Graph WaveNet' : undefined}>{GW ? 'WaveNet' : 'Model'}</div><div className={say}>{sayi(tahminG)}</div></div>
                  {GW && <div><div className={`${etk} text-ink-muted`}>LightGBM</div><div className={say}>{sayi(hesap.tahmin)}</div></div>}
                  <div><div className={`${etk} text-taxi-ink`} title="Olağan ortalama">O.O.</div><div className={say}>{sayi(hesap.olagan)}</div></div>
                  <div><div className={`${etk} text-ink-muted`}>Gerçek</div><div className={say}>{hesap.gercek == null ? '–' : hesap.gercek}</div></div>
                </div>
                {hataAraci != null ? (
                  <div className="text-ink-muted">Fark <strong className="text-ink num">{sayi(hataAraci)} araç</strong>{hesap.gercek > 0 && <> (gerçeğin %<span className="num">{Math.round(hataAraci / hesap.gercek * 100)}</span>'i)</>} · model {tahminG > hesap.gercek ? 'fazla' : 'az'} söyledi.</div>
                ) : <div className="text-ink-faint">Bu saatte ölçüm yok: İBB bu saati eksik ya da yarım yayınlamış, gerçek değer bilinmiyor.</div>}
              </div>
            )}
          </div>
          {m && <div className="text-xs text-ink-faint">{GW ? 'Graph WaveNet · 97.805 parametre · 24 saatlik pencere · önceden hesaplanmış' : `LightGBM · ${m.agaclar.length} ağaç · 8 girdi`}</div>}
        </div>
      </div>
    </article>
  )
}
