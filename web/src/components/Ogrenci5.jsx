import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import d from '../content/ogrenci5.json'
import isi from '../content/ogrenci5_isi.json'

// Ogrenci 5: 7x24 isi haritasi, kurulum karsilastirmasi ve sure dokumu (pandas vs PySpark, CSV vs Parquet, 3 veri boyutu).
// Veri: web/src/content/ogrenci5.json <- src/05_performance/02_sunum_verisi.py <- report/05_benchmark.json (01_benchmark.py)
//       web/src/content/ogrenci5_isi.json <- src/05_performance/03_isi_haritasi.py (gun x saat matrisi, yogunluk + akis analizi)

const BOYUTLAR = [
  { id: '1_ay', kisa: '1 ay', ad: '1 aylık veri', donem: 'Temmuz 2024' },
  { id: '3_ay', kisa: '3 ay', ad: '3 aylık veri', donem: 'Temmuz–Eylül 2024' },
  { id: 'tum', kisa: 'Tüm veri', ad: 'Tüm veri', donem: 'Haziran–Kasım 2024' },
].map((b) => ({ ...b, kayit: d.boyutlar[b.id].kayit }))
const MOTOR_AD = { pandas: 'pandas', spark: 'PySpark' }
const FORMAT_AD = { csv: 'CSV', parquet: 'Parquet' }
const ISLEMCI = d.makine.islemci_adi.replace(/\((R|TM)\)/g, '').replace(/\s+/g, ' ').trim()
const IS_AD = { oku: 'okuma', groupby: 'groupby', join: 'join', window: 'window', uctan_uca: 'uçtan uca' }
const RENK = { pandas: 'var(--color-signal)', spark: 'var(--color-taxi)' }

const fmt = (v, dec = 0) =>
  v == null ? '—' : Number(v).toLocaleString('tr-TR', { minimumFractionDigits: dec, maximumFractionDigits: dec })
const sn = (v) => `${fmt(v, v < 10 ? 2 : 1)} sn`
const kat = (v) => `${fmt(v, 1)}×`
const R = (boyut, motor, format, is) => d.sonuclar.find((r) => r.boyut === boyut && r.motor === motor && r.format === format && r.is === is)
const med = (...k) => R(...k).medyan
const GB = (mib) => (mib * 2 ** 20) / 1e9 // veri MiB (2^20 bayt); slaytta ondalik GB (10^9 bayt)
const tepe = (motor, boyut) => Math.max(...d.sonuclar.filter((r) => r.motor === motor && r.boyut === boyut).map((r) => r.tepe_mb))

const medyanOf = (xs) => { const q = [...xs].sort((a, b) => a - b); return (q[(q.length - 1) >> 1] + q[q.length >> 1]) / 2 }
// Isinma turu / medyan: pandas'ta dosya zaten isletim sistemi onbelleginde (fark yok), Spark'ta JVM isinmasi (belirgin)
const ISINMA = (motor) => medyanOf(d.sonuclar.filter((r) => r.motor === motor).map((r) => r.ilk / r.medyan))

// pandas turlarinin medyandan en buyuk sapmasi (min/max'tan)
const PANDAS_SAPMA = Math.max(...d.sonuclar.filter((r) => r.motor === 'pandas').map((r) => Math.max(r.max - r.medyan, r.medyan - r.min) / r.medyan))

/* ---------- ortak parcalar ---------- */
const Kart = ({ baslik, ton = 'text-signal', children, className = '' }) => (
  <div className={`rounded-2xl border border-night-700 bg-night-850 p-5 ${className}`}>
    {baslik && <div className={`mb-2 text-xs font-extrabold tracking-[0.06em] ${ton}`}>{baslik}</div>}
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

function Baslik({ ust, children, alt, genis = false }) {
  return (
    <header className="mb-5">
      <div className="text-xs font-bold tracking-[0.18em] text-taxi-ink">{ust}</div>
      <h2 className="mt-1 text-3xl font-extrabold leading-tight">{children}</h2>
      {alt && <p className={`mt-2 text-ink-muted ${genis ? '' : 'max-w-5xl'}`}>{alt}</p>}
    </header>
  )
}

/* =========================================================================
   SLAYT 1: KAPAK
   ========================================================================= */
function KapakSorusu({ no, soru, children }) {
  return (
    <section className="mt-6">
      <div className="text-xs font-extrabold tracking-[0.18em] text-taxi-ink">SORU {no}</div>
      <h2 className="mt-1 text-4xl font-extrabold leading-tight">{soru}</h2>
      <p className="mt-3 max-w-5xl rounded-2xl border-l-4 border-taxi bg-night-850 px-6 py-4 text-lg leading-relaxed">{children}</p>
    </section>
  )
}

function Kapak() {
  return (
    <article>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold tracking-[0.18em] text-taxi-ink">PANEL 5 · ISI HARİTASI VE PERFORMANS</div>
        <span className="rounded-full border border-taxi/40 bg-taxi/10 px-3 py-0.5 text-xs font-bold text-taxi-ink">
          Buğra Can Salar · <span className="num">223311146</span>
        </span>
      </div>
      <KapakSorusu no={1} soru="Isı haritası bize ne anlatıyor?">
        Haziran–Kasım 2024 arasındaki {fmt(isi.satir)} kaydı PySpark ile haftanın günü ve saatine göre topladık: 7 × 24 hücreli iki adet ısı
        haritası oluşturduk. Araç sayısını ortalama hıza bölerek <strong>İSTANBUL TRAFİK YOĞUNLUĞU ISI HARİTASI</strong> çıkardık.
      </KapakSorusu>
      <KapakSorusu no={2} soru="Veri büyüdükçe hangisi daha hızlı: pandas mı PySpark mı, CSV mi Parquet mi?">
        İstanbul trafik verisi üzerinde bir <strong>kurulum karşılaştırması</strong> yaptık: aynı okuma, groupby, join ve window işlerini
        <strong> pandas ve PySpark</strong> ile, <strong>CSV ve Parquet</strong> üzerinde, <strong>1 ay, 3 ay ve tüm veri</strong> ({fmt(BOYUTLAR[0].kayit)} → {fmt(BOYUTLAR[2].kayit)} kayıt) için
        {' '}<strong>{d.sonuclar.length} kombinasyonda</strong> ölçtük. Tüm motor ve formatlar aynı sonucu üretti ({d.tutarlilik.ayni}/{d.tutarlilik.toplam} kontrol).
      </KapakSorusu>
    </article>
  )
}

/* =========================================================================
   SLAYT 2: 7x24 GUN x SAAT ISI HARITASI
   ========================================================================= */
const GUN = { 1: 'Pazartesi', 2: 'Salı', 3: 'Çarşamba', 4: 'Perşembe', 5: 'Cuma', 6: 'Cumartesi', 7: 'Pazar' }
const GUN_KISA = { 1: 'Pzt', 2: 'Sal', 3: 'Çar', 4: 'Per', 5: 'Cum', 6: 'Cmt', 7: 'Paz' }
const saatYaz = (h) => `${String(h).padStart(2, '0')}:00`
const hucreAdi = (c) => `${GUN[c.d]} ${saatYaz(c.h)}`

// Iki olcu de ayni palet: acik sari -> turuncu -> koyu kirmizi. Arac: cok arac = koyu; hiz: yavas = koyu (ters cevrilir)
const ISI_PALET = [[254, 243, 199], [251, 146, 60], [153, 27, 27]]
const ISI_GRADYAN = `linear-gradient(90deg, ${ISI_PALET.map((c) => `rgb(${c.join(',')})`).join(', ')})`
function yaziRengi(rgb) {
  const lin = rgb.map((x) => { const c = x / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  const parlaklik = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
  return parlaklik > 0.179 ? '#000000' : '#ffffff'
}
function isiRengi(deger, min, max, olcu) {
  const oran = Math.max(0, Math.min(1, (deger - min) / (max - min || 1)))
  const t = olcu === 'hiz' ? 1 - oran : oran
  const karis = (a, b, u) => a.map((x, i) => Math.round(x + (b[i] - x) * u))
  const [alt, orta, ust] = ISI_PALET
  const ilkYari = t < 0.5
  const u = ilkYari ? t * 2 : (t - 0.5) * 2
  const [r, g, b] = ilkYari ? karis(alt, orta, u) : karis(orta, ust, u)
  return { bg: `rgb(${r},${g},${b})`, yazi: yaziRengi([r, g, b]) }
}

// Kart + "Büyüt": grafiği tam ekran açar (ESC / dışarı tıklama kapatır)
function BuyutulebilirKart({ baslik, altBaslik, sag, children }) {
  const [acik, setAcik] = useState(false)
  useEffect(() => {
    if (!acik) return
    const tus = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setAcik(false)
      }
    }
    window.addEventListener('keydown', tus, true)
    return () => window.removeEventListener('keydown', tus, true)
  }, [acik])

  return (
    <>
      <div className="rounded-2xl border border-night-700 bg-night-850 p-5 transition hover:border-taxi/70">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-ink">{baslik}</div>
            {altBaslik && <div className="text-xs text-ink-muted">{altBaslik}</div>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {sag}
            <button
              type="button"
              onClick={() => setAcik(true)}
              title="Tam ekran büyüt"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-night-600 bg-night-800 px-2.5 py-1 text-[0.75rem] font-semibold text-ink-muted transition hover:border-taxi hover:bg-taxi hover:text-on-taxi"
            >
              <span aria-hidden>⤢</span> Büyüt
            </button>
          </div>
        </div>
        <div onDoubleClick={() => setAcik(true)} className="cursor-zoom-in">{children}</div>
      </div>
      {acik &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={baslik}
            onClick={() => setAcik(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm sm:p-8"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-h-[92vh] w-full max-w-[1440px] overflow-y-auto rounded-3xl border border-night-600 bg-night-850 p-6 shadow-2xl sm:p-8"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-night-700 pb-3">
                <div>
                  <h3 className="text-xl font-extrabold text-ink">{baslik}</h3>
                  {altBaslik && <p className="text-sm text-ink-muted">{altBaslik}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {sag}
                  <button
                    type="button"
                    onClick={() => setAcik(false)}
                    className="rounded-xl bg-taxi px-4 py-1.5 text-sm font-bold text-on-taxi hover:bg-taxi-deep"
                  >
                    ✕ Kapat (ESC)
                  </button>
                </div>
              </div>
              {children}
            </div>
          </div>,
          document.body
        )}
    </>
  )
}

function IsiHaritasi() {
  const [olcu, setOlcu] = useState('hiz')
  const [secili, setSecili] = useState(null)
  const { en_yavas: yavas, en_akici: akici, en_yogun: yogun, en_yogun_2: yogun2 } = isi.one_cikan

  const hucre = {}
  for (const c of isi.matris) hucre[`${c.d}-${c.h}`] = c
  const varsayilan = olcu === 'hiz' ? `${yavas.d}-${yavas.h}` : `${yogun.d}-${yogun.h}`
  const aktif = hucre[secili ?? varsayilan]
  const deger = (c) => (olcu === 'hiz' ? c.s : c.v)
  const degerler = isi.matris.map(deger)
  const min = Math.min(...degerler)
  const max = Math.max(...degerler)

  const sekme = (
    <Tabs
      value={olcu}
      onChange={(v) => {
        setOlcu(v)
        setSecili(null)
      }}
      options={[
        ['hiz', 'Ortalama hız (km/s)'],
        ['arac', 'Ort. araç sayısı / hücre'],
      ]}
    />
  )

  return (
    <article>
      <Baslik
        ust="PANEL 5 · ISI HARİTASI"
        alt={`${fmt(isi.satir)} kayıt (Haziran–Kasım 2024) PySpark ile haftanın günü × saat hücrelerine toplandı; pandas ile aynı sonuç birebir doğrulandı. Kısmi kesinti yaşanan ${isi.haric_saat} saat (${fmt(isi.haric_satir)} kayıt) hariç.`}
      >
        İstanbul trafiği haftanın hangi gün ve saatinde yavaşlıyor?
      </Baslik>

      <BuyutulebilirKart
        baslik={olcu === 'hiz' ? 'Gün × saat ortalama hız (km/s)' : 'Gün × saat ortalama araç sayısı (araç / hücre)'}
        altBaslik="Bir hücrenin üzerine gelin: o gün ve saatin değerleri üstte görünür"
        sag={sekme}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-night-700 bg-night-800/60 px-4 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-extrabold text-taxi-ink">{hucreAdi(aktif)}</span>
            <span className="num">Ort. hız: <strong className="text-ink">{fmt(aktif.s, 2)} km/s</strong></span>
            <span className="num">Ort. araç: <strong className="text-ink">{fmt(aktif.v, 1)} / hücre</strong></span>
            <span className="num text-ink-muted">6 ayda toplam: <strong className="text-ink">{fmt(aktif.t / 1e6, 2)} milyon araç</strong></span>
          </div>
          <div className="flex items-center gap-2 text-[0.7rem] text-ink-muted">
            <span>{olcu === 'hiz' ? 'Akıcı' : 'Az'}</span>
            <span className="inline-block h-2.5 w-20 rounded-full" style={{ background: ISI_GRADYAN }} />
            <span>{olcu === 'hiz' ? 'Yavaş' : 'Çok'}</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[820px]">
            <div className="mb-1 grid grid-cols-[80px_repeat(24,minmax(0,1fr))] gap-1 text-center text-[0.68rem] font-bold text-ink-faint num">
              <div className="whitespace-nowrap text-left">Gün / Saat</div>
              {Array.from({ length: 24 }, (_, h) => <div key={h}>{String(h).padStart(2, '0')}</div>)}
            </div>
            <div className="grid gap-1">
              {[1, 2, 3, 4, 5, 6, 7].map((g) => (
                <div key={g} className="grid grid-cols-[80px_repeat(24,minmax(0,1fr))] items-center gap-1">
                  <div className="text-xs font-bold text-ink">{GUN_KISA[g]}</div>
                  {Array.from({ length: 24 }, (_, h) => {
                    const k = `${g}-${h}`
                    const c = hucre[k]
                    const { bg, yazi } = isiRengi(deger(c), min, max, olcu)
                    const isaretli = (g === yavas.d && h === yavas.h) || (g === yogun.d && h === yogun.h)
                    return (
                      <button
                        key={k}
                        type="button"
                        onMouseEnter={() => setSecili(k)}
                        onFocus={() => setSecili(k)}
                        style={{ backgroundColor: bg, color: yazi }}
                        className={`flex h-7 items-center justify-center rounded-md text-[0.66rem] font-bold transition num ${
                          (secili ?? varsayilan) === k ? 'z-10 scale-110 shadow-md ring-2 ring-ink' : isaretli ? 'ring-2 ring-ink/80' : 'hover:scale-105'
                        }`}
                        title={`${hucreAdi(c)} · ${fmt(c.s, 2)} km/s · ${fmt(c.v, 1)} araç`}
                      >
                        {olcu === 'hiz' ? fmt(c.s, 0) : Math.round(c.v)}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </BuyutulebilirKart>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Kart baslik={`En yavaş: ${hucreAdi(yavas)}`} ton="text-danger">
          Ortalama hız <strong>{fmt(yavas.s, 2)} km/s</strong> ile haftanın en düşük noktası ({fmt(yavas.v, 1)} araç/hücre).
        </Kart>
        <Kart baslik={`En çok araç: ${hucreAdi(yogun)}`} ton="text-warn">
          Hücre başına <strong>{fmt(yogun.v, 1)} araç</strong> ile en yüksek hacim; hemen ardından {hucreAdi(yogun2)} ({fmt(yogun2.v, 1)} araç).
        </Kart>
        <Kart baslik={`En akıcı: ${hucreAdi(akici)}`} ton="text-ok">
          Hız <strong>{fmt(akici.s, 2)} km/s</strong> seviyesine çıkarken hücre başına yalnız {fmt(akici.v, 1)} araç geçiyor.
        </Kart>
      </div>
    </article>
  )
}

/* =========================================================================
   SLAYT 3: AKIS ANALIZI (en yogun saat neden en yavas saat degil?)
   ========================================================================= */
const AK = isi.akis

// Eksen icin yuvarlak adim: araligi ~4 parcaya bolen 1 / 2 / 5 x 10^n
function eksenAdimlari(lo, hi) {
  const ham = (hi - lo) / 4
  const us = 10 ** Math.floor(Math.log10(ham))
  const adim = [1, 2, 5, 10].map((k) => k * us).find((a) => a >= ham)
  const ilk = Math.ceil(lo / adim) * adim
  return Array.from({ length: Math.floor((hi - ilk) / adim) + 1 }, (_, i) => ilk + i * adim)
}

// Tek seri, tek eksen; iki olcu iki ayri grafikte (ortak saat ekseni)
function SaatGrafigi({ baslik, alan, secili, setSecili }) {
  const etiketli = alan === 'v' // saat etiketleri yalniz ustteki grafikte
  const W = 1200
  const H = etiketli ? 128 : 110
  const [L, Rr, T, B] = [40, 12, etiketli ? 24 : 8, 22]
  const degerler = AK.profil.map((p) => p[alan])
  const lo = Math.min(...degerler)
  const hi = Math.max(...degerler)
  const pay = (hi - lo) * 0.12
  const [y0, y1] = [lo - pay, hi + pay]
  const x = (h) => L + (h / 23) * (W - L - Rr)
  const y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B)
  const yol = AK.profil.map((p, i) => `${i ? 'L' : 'M'}${x(p.h).toFixed(1)},${y(p[alan]).toFixed(1)}`).join(' ')
  const isaret = [[AK.sabah, 'en çok araç'], [AK.aksam, 'en yavaş']]
  return (
    <div>
      <div className="mb-1 text-xs font-bold text-ink-muted">{baslik}</div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" onMouseLeave={() => setSecili(null)} role="img" aria-label={baslik}>
        {eksenAdimlari(y0, y1).map((t) => (
          <g key={t}>
            <line x1={L} x2={W - Rr} y1={y(t)} y2={y(t)} stroke="var(--color-night-700)" strokeWidth="1" />
            <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-ink-faint)" className="num">{fmt(t)}</text>
          </g>
        ))}
        {isaret.map(([h, ad]) => (
          <g key={h}>
            <line x1={x(h)} x2={x(h)} y1={T} y2={H - B} stroke="var(--color-ink-faint)" strokeWidth="1" strokeDasharray="3 3" />
            {etiketli && <text x={x(h)} y={T - 8} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--color-ink-muted)">{saatYaz(h)} · {ad}</text>}
          </g>
        ))}
        {secili != null && <line x1={x(secili)} x2={x(secili)} y1={T} y2={H - B} stroke="var(--color-ink)" strokeWidth="1" />}
        <path d={yol} fill="none" stroke="var(--color-taxi)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {AK.profil.filter((p) => p.h === AK.sabah || p.h === AK.aksam || p.h === secili).map((p) => (
          <circle key={p.h} cx={x(p.h)} cy={y(p[alan])} r="4.5" fill="var(--color-taxi)" stroke="var(--color-night-850)" strokeWidth="2" />
        ))}
        {AK.profil.map(({ h }) => (
          <text key={h} x={x(h)} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--color-ink-faint)" className="num">{String(h).padStart(2, '0')}</text>
        ))}
        {AK.profil.map((p) => (
          <rect key={p.h} data-saat={p.h} x={x(p.h) - (W - L - Rr) / 46} y={0} width={(W - L - Rr) / 23} height={H} fill="transparent"
            onMouseEnter={() => setSecili(p.h)} />
        ))}
      </svg>
    </div>
  )
}

const AKIS_KAYNAK = [
  ['Temel trafik diyagramı', 'Yoğunluk = (Akış / Hız). Kritik yoğunluktan sonra hız ve akış birlikte düşer.', 'Greenshields (1935); Highway Capacity Manual'],
  ['Kapasite düşüşü ve histerezis', 'Kuyruk oluşunca darboğaz daha az araç geçirir; trafik geldiği yoldan toparlanmaz.', 'Hall & Agyemang-Duah (1991); Cassidy & Bertini (1999); Treiterer & Myers (1974)'],
  ['Sabah keskin, akşam yayvan', 'Sabah talebi işe ve okula başlama saatine yığılır; akşam dönüşler saatlere yayılır.', 'Vickrey (1969); Small (1982)'],
]

function AkisAnalizi() {
  const [secili, setSecili] = useState(null)
  const p = AK.profil[secili ?? AK.aksam]
  const durum = [
    [AK.sabah, 'en çok araç', 'Ağ kapasiteye yakın, trafik hâlâ akıyor.'],
    [AK.aksam, 'en yavaş', 'Kuyruk var: yolda daha çok araç, daha az geçiş.'],
  ]
  return (
    <article>
      <Baslik
        ust="PANEL 5 · ISI HARİTASI ANALİZİ"
        alt="Araç sayısı yoldaki araç miktarını (yoğunluk) değil, bir saatte hücreden geçen aracı (akış) ölçer."
      >
        En çok aracın geçtiği saat neden en yavaş saat değil?
      </Baslik>

      <div className="rounded-2xl border border-night-700 bg-night-850 p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold">Hafta içi saatlik profil</div>
          <div className="flex flex-wrap gap-4 text-sm" data-akis-bilgi>
            <span className="font-extrabold text-taxi-ink">{saatYaz(p.h)}</span>
            <span className="num">Araç: <strong>{fmt(p.v, 1)} / hücre</strong></span>
            <span className="num">Hız: <strong>{fmt(p.s, 2)} km/s</strong></span>
          </div>
        </div>
        <SaatGrafigi baslik="Geçen araç / hücre" alan="v" secili={secili} setSecili={setSecili} />
        <div className="mt-2">
          <SaatGrafigi baslik="Ortalama hız (km/s)" alan="s" secili={secili} setSecili={setSecili} />
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {durum.map(([h, ad, metin]) => (
            <div key={h} className="rounded-xl bg-night-800/60 px-4 py-2.5 text-sm">
              <span className="font-extrabold text-taxi-ink">{saatYaz(h)} · {ad}:</span> {metin}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {AKIS_KAYNAK.map(([baslik, metin, kaynak]) => (
          <div key={baslik} className="flex flex-col rounded-2xl border border-night-700 bg-night-850 px-5 py-4">
            <div className="text-xs font-extrabold tracking-[0.06em] text-taxi-ink">{baslik}</div>
            <div className="mt-1.5 text-[0.95rem] leading-snug">{metin}</div>
            <div className="mt-auto pt-2 text-xs text-ink-muted">{kaynak}</div>
          </div>
        ))}
      </div>
    </article>
  )
}

/* =========================================================================
   SLAYT 4: YOGUNLUK ISI HARITASI (yogunluk = akis / hiz)
   ========================================================================= */
// Yesil = bos yol (iyi), amber, kirmizi = dolu yol (kotu). Yazi rengi zeminin parlakligina gore siyah ya da beyaz:
// goreli parlaklik 0,179'dan buyukse siyah (iki secenegin kontrasti esitlendigi nokta; her hucrede en az ~4,6:1)
const YOGUNLUK_DURAK = [[22, 163, 74], [245, 158, 11], [220, 38, 38]]
const YOGUNLUK_GRADYAN = `linear-gradient(90deg, ${YOGUNLUK_DURAK.map((c) => `rgb(${c.join(',')})`).join(', ')})`
function yogunlukRengi(t) {
  const [a, b] = t < 0.5 ? [YOGUNLUK_DURAK[0], YOGUNLUK_DURAK[1]] : [YOGUNLUK_DURAK[1], YOGUNLUK_DURAK[2]]
  const u = t < 0.5 ? t * 2 : (t - 0.5) * 2
  const rgb = a.map((x, i) => Math.round(x + (b[i] - x) * u))
  return { bg: `rgb(${rgb.join(',')})`, yazi: yaziRengi(rgb) }
}
const HAFTA_ICI = [1, 2, 3, 4, 5]
const enDoluSaat = (g) => isi.matris.filter((c) => c.d === g).reduce((a, c) => (c.k > a.k ? c : a))

function YogunlukHaritasi() {
  const [secili, setSecili] = useState(null)
  const { en_dolu: dolu, en_yogun: yogun, en_yavas: yavas } = isi.one_cikan
  const hucre = {}
  for (const c of isi.matris) hucre[`${c.d}-${c.h}`] = c
  const varsayilan = `${dolu.d}-${dolu.h}`
  const aktif = hucre[secili ?? varsayilan]
  const degerler = isi.matris.map((c) => c.k)
  const min = Math.min(...degerler)
  const max = Math.max(...degerler)
  const oran = (k) => (k - min) / (max - min || 1)
  const iciSaat = HAFTA_ICI.map((g) => enDoluSaat(g).h)
  const herGunAyni = iciSaat.every((h) => h === iciSaat[0])

  return (
    <article>
      <Baslik
        ust="PANEL 5 · YOĞUNLUK ISI HARİTASI"
        alt="Yoğunluk = akış / hız: her kayıtta geçen araç sayısı ortalama hıza bölündü, gün × saat hücresinde ortalandı. Saatleri karşılaştırmak için bir göstergedir, gerçek araç/km değildir."
      >
        Yol en çok ne zaman dolu?
      </Baslik>

      <BuyutulebilirKart
        baslik="Gün × saat yoğunluk göstergesi (araç / hız)"
        altBaslik="Bir hücrenin üzerine gelin: o gün ve saatin değerleri üstte görünür"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-night-700 bg-night-800/60 px-4 py-2 text-xs" data-yogunluk-bilgi>
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-extrabold text-taxi-ink">{hucreAdi(aktif)}</span>
            <span className="num">Yoğunluk: <strong className="text-ink">{fmt(aktif.k, 2)}</strong></span>
            <span className="num">Ort. hız: <strong className="text-ink">{fmt(aktif.s, 2)} km/s</strong></span>
            <span className="num">Ort. araç: <strong className="text-ink">{fmt(aktif.v, 1)} / hücre</strong></span>
          </div>
          <div className="flex items-center gap-2 text-[0.7rem] text-ink-muted">
            <span>Boş</span>
            <span className="inline-block h-2.5 w-20 rounded-full" style={{ background: YOGUNLUK_GRADYAN }} />
            <span>Dolu</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[820px]">
            <div className="mb-1 grid grid-cols-[80px_repeat(24,minmax(0,1fr))] gap-1 text-center text-[0.68rem] font-bold text-ink-faint num">
              <div className="whitespace-nowrap text-left">Gün / Saat</div>
              {Array.from({ length: 24 }, (_, h) => <div key={h}>{String(h).padStart(2, '0')}</div>)}
            </div>
            <div className="grid gap-1">
              {[1, 2, 3, 4, 5, 6, 7].map((g) => (
                <div key={g} className="grid grid-cols-[80px_repeat(24,minmax(0,1fr))] items-center gap-1">
                  <div className="text-xs font-bold text-ink">{GUN_KISA[g]}</div>
                  {Array.from({ length: 24 }, (_, h) => {
                    const k = `${g}-${h}`
                    const c = hucre[k]
                    const renk = yogunlukRengi(oran(c.k))
                    const isaretli = [dolu, yogun, yavas].some((x) => g === x.d && h === x.h)
                    return (
                      <button
                        key={k}
                        type="button"
                        data-hucre={k}
                        onMouseEnter={() => setSecili(k)}
                        onFocus={() => setSecili(k)}
                        style={{ backgroundColor: renk.bg, color: renk.yazi }}
                        className={`flex h-7 items-center justify-center rounded-md text-[0.66rem] font-bold transition num ${
                          (secili ?? varsayilan) === k ? 'z-10 scale-110 shadow-md ring-2 ring-ink' : isaretli ? 'ring-2 ring-ink/80' : 'hover:scale-105'
                        }`}
                        title={`${hucreAdi(c)} · yoğunluk ${fmt(c.k, 2)} · ${fmt(c.s, 2)} km/s · ${fmt(c.v, 1)} araç`}
                      >
                        {fmt(c.k, 1)}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </BuyutulebilirKart>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Kart baslik={`En yoğun: ${hucreAdi(dolu)}`} ton="text-danger">
          Yoğunluk <strong>{fmt(dolu.k, 2)}</strong>.
          {herGunAyni && <> Pazartesiden cumaya her gün en dolu saat <strong>{saatYaz(iciSaat[0])}</strong>.</>}
        </Kart>
        <Kart baslik={`En çok araç: ${hucreAdi(yogun)}`} ton="text-warn">
          Yoğunluk yalnız <strong>{fmt(yogun.k, 2)}</strong>, akşamdan %{fmt((1 - yogun.k / dolu.k) * 100)} düşük: araç çok ama trafik akıyor.
        </Kart>
        <Kart baslik={`En yavaş: ${hucreAdi(yavas)}`} ton="text-danger">
          Hız <strong>{fmt(yavas.s, 2)} km/s</strong>, yoğunluk <strong>{fmt(yavas.k, 2)}</strong>.
          {yavas.h === dolu.h && <> En yavaş saat de {saatYaz(yavas.h)}: yol dolunca trafik yavaşlıyor.</>}
        </Kart>
      </div>
    </article>
  )
}

/* =========================================================================
   SLAYT 5: KPI VE OLCUM YONTEMI
   ========================================================================= */
const KPI = [
  ['Süre', 'İşin duvar saati süresi (okuma dahil)', 'time.perf_counter()', `Isınma turu atılır; medyan (pandas ${d.tekrar.pandas}, Spark ${d.tekrar.spark} tur)`, 'sn'],
  ['Tepe bellek', 'İş boyunca ulaşılan en yüksek bellek', `psutil, ${d.ortam.bellek_ornekleme_ms} ms örnekleme (süreç + Spark JVM)`, 'Her ölçüm ayrı süreçte; iş sırası belleği etkilemez', 'GB'],
]

function KpiYontem() {
  const m = d.makine
  return (
    <article>
      <Baslik ust="PANEL 5 · ADIM 1" genis alt="Sonraki tüm grafiklerdeki her rakam bu tablodaki tanımla, aynı makinede ve aynı temiz verinin 1 aylık, 3 aylık ve tamamı üzerinde ölçüldü.">
        Performans göstergeleri (KPI) ve ölçüm yöntemi
      </Baslik>
      <div className="overflow-x-auto rounded-2xl border border-night-700 bg-night-850">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-ink-faint">
            <tr className="border-b border-night-700">
              <th className="px-4 py-2.5">Gösterge</th><th className="px-4 py-2.5">Tanım</th><th className="px-4 py-2.5">Nasıl ölçülür</th><th className="px-4 py-2.5">Kural</th><th className="px-4 py-2.5">Birim</th>
            </tr>
          </thead>
          <tbody>
            {KPI.map(([a, t, n, k, b]) => (
              <tr key={a} className="border-b border-night-700 last:border-0">
                <td className="whitespace-nowrap px-4 py-2.5 font-bold text-taxi-ink">{a}</td>
                <td className="px-4 py-2.5">{t}</td>
                <td className="px-4 py-2.5 font-mono text-[0.8rem] text-ink-muted">{n}</td>
                <td className="px-4 py-2.5 text-ink-muted">{k}</td>
                <td className="whitespace-nowrap px-4 py-2.5">{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <Kart baslik="Ölçüm koşulları">
          <ul className="space-y-1 text-sm">
            <li>{ISLEMCI} · {m.cekirdek} çekirdek / {m.is_parcacigi} iş parçacığı</li>
            <li>{fmt(Math.round(m.ram_gb))} GB RAM · NVMe SSD · Windows 11</li>
            <li>PySpark {d.surumler.spark} (<span className="font-mono">local[*]</span>) · Java 17 · Python {d.surumler.python} · pandas {d.surumler.pandas}</li>
            <li>Spark: sürücü belleği {d.spark.bellek} · {d.spark.shuffle} shuffle bölümü · açılış {sn(d.spark.acilis_sn)}</li>
            <li className="text-ink-muted">Ölçüm: {d.olcum_tarihi} · toplam {fmt(d.toplam_sure_sn / 60, 1)} dk · CPU kalibrasyonu başta/sonda %{fmt(Math.abs(d.ortam.kalibrasyon.fark_pct), 1)} fark</li>
          </ul>
        </Kart>
        <Kart baslik="Veri boyutları ve formatlar">
          <ul className="space-y-1.5 text-sm">
            {BOYUTLAR.map((b) => (
              <li key={b.id} className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg bg-night-800 px-2.5 py-1">
                <span><b>{b.ad}</b> <span className="text-ink-muted">· {b.donem}</span></span>
                <span className="num font-semibold">{fmt(b.kayit)} kayıt</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-ink-muted">Ay dilimleri İstanbul saatine göre; her boyut bir öncekini kapsar. Her boyut tek dosya CSV ve Parquet (snappy) olarak yazıldı; iki motor aynı dosyayı okur.</p>
        </Kart>
        <Kart baslik="Ölçülen işler" ton="text-taxi-ink">
          <ul className="space-y-1 text-sm">
            <li><b>okuma:</b> 4 kolonun tamamı</li>
            <li><b>groupby:</b> hücre × hafta içi/sonu × saat ortalaması (ısı haritası)</li>
            <li><b>join:</b> hücre → ilçe tablosu, ilçe özeti</li>
            <li><b>window:</b> hücrede önceki kayıt (lag) + 24 saatlik kayan ortalama</li>
            <li><b>uçtan uca:</b> bir okuma + üç iş</li>
          </ul>
        </Kart>
      </div>
    </article>
  )
}

/* =========================================================================
   SLAYT 6: OLCUM DONGUSU (kurallar ve cikti)
   ========================================================================= */
function OlcumKodu() {
  const ornek = R('tum', 'pandas', 'csv', 'oku')
  const spOrnek = R('tum', 'spark', 'parquet', 'oku')
  return (
    <article>
      <Baslik ust="PANEL 5 · ADIM 2" alt={`Tek bir ölçüm fonksiyonu, 3 boyut × 2 motor × 2 format × 5 iş = ${d.sonuclar.length} kombinasyonu aynı kuralla ölçer.`}>
        Ölçüm döngüsü
      </Baslik>
      <div className="grid gap-4 lg:grid-cols-3">
        <Kart baslik="Neden ısınma turu?" ton="text-warn" className="lg:col-span-3">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <b>pandas:</b> Dosya zaten işletim sistemi önbelleğinde olduğundan ilk tur medyana yakın ({kat(ISINMA('pandas'))}).
              <div className="mt-1 text-sm text-ink-muted">Tüm veri CSV okuma: ilk tur {sn(ornek.ilk)}, medyan {sn(ornek.medyan)}</div>
            </div>
            <div>
              <b>PySpark:</b> İlk turda JVM kodu derler ve iç önbelleklerini doldurur; ilk tur medyandan tipik olarak {kat(ISINMA('spark'))} uzun.
              <div className="mt-1 text-sm text-ink-muted">Tüm veri Parquet okuma: ilk tur {sn(spOrnek.ilk)}, medyan {sn(spOrnek.medyan)}</div>
            </div>
          </div>
          <p className="mt-3 text-sm text-ink-muted">Windows'ta işletim sistemi önbelleği programla boşaltılamaz; tüm medyanlar sıcak önbellekle alınır. Isınma turu medyana girmez ama raporda ayrıca saklanır.</p>
        </Kart>
        <Kart baslik={`Neden medyan, neden Spark'ta ${d.tekrar.spark} tur?`}>Arka plandaki işler tek turları yavaşlatabilir. pandas turları medyandan en fazla %{fmt(100 * PANDAS_SAPMA, 1)} saptı; Spark'ta tekil yavaş turlar görüldüğü için tur sayısı {d.tekrar.spark}'a çıkarıldı.</Kart>
        <Kart baslik="Doğruluk kontrolü" ton="text-ok">Her iş küçük kontrol değerleri döndürür (grup sayısı, toplamlar). Hızlı ama yanlış sonuç geçersizdir: {d.tutarlilik.ayni}/{d.tutarlilik.toplam} kombinasyon pandas + CSV ile aynı.</Kart>
        <Kart baslik="Çıktı" ton="text-taxi-ink">
          <span className="font-mono text-sm">report/05_benchmark.json</span> · {d.sonuclar.length} ölçüm + {d.ab_shuffle.length} shuffle A/B · toplam {fmt(d.toplam_sure_sn / 60, 1)} dk (hazırlık dahil)
        </Kart>
      </div>
    </article>
  )
}

/* =========================================================================
   SLAYT 7: KURULUM KARSILASTIRMASI (is secilir; satir = motor + format, sutun = veri boyutu)
   ========================================================================= */
const KURULUMLAR = [['pandas', 'csv'], ['pandas', 'parquet'], ['spark', 'csv'], ['spark', 'parquet']]
const ISLER = ['oku', 'uctan_uca'] // slaytta yalniz okuma ve uctan uca secilir
const IS_ACIKLAMA = {
  oku: 'Dosyanın 4 kolonunu okuma',
  uctan_uca: 'Okuma+GroupBy+Join+Window',
}
const PERF_METRIK = {
  sure: { deger: (r) => r.medyan, yazi: (v) => sn(v), iyi: 'min', kotu: 'yavaş' },
  bellek: { deger: (r) => GB(r.tepe_mb), yazi: (v) => `${fmt(v, 2)} GB`, iyi: 'min', kotu: 'fazla' },
}
// Sayidan sonra -(s)I(n)dA eki: 1'inde, 2'sinde, 3'ünde, 6'sında, 9'unda, 10'unda (0-19 icin son rakama gore)
const BULUNMA_EKI = ['ında', 'inde', 'sinde', 'ünde', 'ünde', 'inde', 'sında', 'sinde', 'inde', 'unda']
const sayiEki = (n) => `${n}'${n === 10 ? 'unda' : BULUNMA_EKI[n % 10]}`
const KURULUM_AD = (m, f) => `${MOTOR_AD[m]} · ${FORMAT_AD[f]}`
const SUTUN_AD = { '1_ay': '1 ay', '3_ay': '3 ay', tum: '6 ay (tüm veri)' }
// t = 0 en iyi (yesil), 1 en kotu (kirmizi); ara degerler amber uzerinden. Iki temada ayni renkler.
const YESIL = 'rgb(22,163,74)'
const AMBER = 'rgb(245,158,11)'
const KIRMIZI = 'rgb(220,38,38)'
const iyiKotuRenk = (t) =>
  t <= 0.5
    ? `color-mix(in oklch, ${YESIL} ${Math.round((1 - t * 2) * 100)}%, ${AMBER})`
    : `color-mix(in oklch, ${AMBER} ${Math.round((2 - t * 2) * 100)}%, ${KIRMIZI})`

function PerformansKarsilastirma() {
  const [is, setIs] = useState('oku')
  const [metrik, setMetrik] = useState('sure')
  const M = PERF_METRIK[metrik]
  const sutunlar = BOYUTLAR.map((b) => {
    const degerler = KURULUMLAR.map(([m, f]) => M.deger(R(b.id, m, f, is)))
    const sirali = [...degerler].sort((x, y) => (M.iyi === 'min' ? x - y : y - x))
    const enIyi = sirali[0]
    const enKotu = sirali[3]
    return { b, degerler, enIyi, enKotu, sira: degerler.map((v) => sirali.indexOf(v) + 1) }
  })
  const sureKazanan = {}
  for (const i of ISLER) for (const b of BOYUTLAR) {
    const k = KURULUMLAR.map(([m, f]) => [`${m}-${f}`, med(b.id, m, f, i)]).sort((x, y) => x[1] - y[1])[0][0]
    sureKazanan[k] = (sureKazanan[k] || 0) + 1
  }
  const buyume = KURULUMLAR.map(([m, f]) => [KURULUM_AD(m, f), med('tum', m, f, 'uctan_uca') / med('1_ay', m, f, 'uctan_uca')])
  const veriKat = BOYUTLAR[2].kayit / BOYUTLAR[0].kayit

  return (
    <article>
      <Baslik ust="PANEL 5 · KURULUM KARŞILAŞTIRMASI" genis alt="Bir iş ve bir gösterge seçin: dört kurulum her veri boyutunda yan yana. Renk her sütunda kurulumları birbirine göre gösterir: yeşil en iyi, kırmızı en kötü.">
        Hangi kurulum, hangi işte, hangi veri boyutunda önde?
      </Baslik>

      <div className="grid gap-3 sm:grid-cols-2" role="tablist" aria-label="İş seçimi">
        {ISLER.map((i) => (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={is === i}
            onClick={(e) => {
              e.stopPropagation()
              setIs(i)
            }}
            className={`rounded-2xl border-2 px-4 py-2 text-left transition ${
              is === i ? 'border-taxi bg-taxi text-on-taxi shadow-md' : 'border-night-700 bg-night-850 hover:border-taxi/70'
            }`}
          >
            <span className="text-lg font-extrabold">{IS_AD[i][0].toUpperCase() + IS_AD[i].slice(1)}</span>{' '}
            <span className={`ml-2 text-sm ${is === i ? 'text-on-taxi/80' : 'text-ink-muted'}`}>{IS_ACIKLAMA[i]}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-night-700 bg-night-850 p-3">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1.5 pb-1">
        <Tabs value={metrik} onChange={setMetrik} options={[['sure', 'Süre'], ['bellek', 'Tepe bellek']]} />
        {metrik === 'sure' ? (
          <div className="text-sm" data-kazanan>
            <span className="font-extrabold text-ok">En çok kazanan (süre): </span>
            {Object.entries(sureKazanan).sort((a, b) => b[1] - a[1]).map(([k, n], j) => {
              const [m, f] = k.split('-')
              return <span key={k}>{j > 0 && ' · '}<strong>{KURULUM_AD(m, f)}</strong>: {ISLER.length * BOYUTLAR.length} iş × boyut eşleşmesinin {n === ISLER.length * BOYUTLAR.length ? 'hepsinde' : sayiEki(n)} en hızlı</span>
            })}
          </div>
        ) : (
          <div className="text-sm text-ink-muted" data-bellek-notu>Süreç ve Spark JVM'inin toplam belleği; her ölçüm ayrı süreçte.</div>
        )}
        <div className="flex items-center gap-2 text-xs text-ink-muted">
          <span>En iyi</span>
          <span className="inline-block h-2.5 w-24 rounded-full" style={{ background: `linear-gradient(90deg, ${YESIL}, ${AMBER}, ${KIRMIZI})` }} />
          <span>En kötü</span>
        </div>
      </div>

        <table className="w-full min-w-[760px] border-separate border-spacing-1.5">
          <thead>
            <tr>
              <th className="text-left text-xs font-bold text-ink-faint">Kurulum</th>
              {sutunlar.map(({ b }) => (
                <th key={b.id} className="px-1 text-left">
                  <span className="text-base font-extrabold text-ink">{SUTUN_AD[b.id]}</span>
                  <span className="num ml-2 text-xs font-semibold text-ink-muted">{fmt(b.kayit)} kayıt</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {KURULUMLAR.map(([m, f], ri) => (
              <tr key={`${m}-${f}`}>
                <th className="text-left">
                  <div className="flex items-center gap-2 whitespace-nowrap pr-2 text-base font-extrabold text-ink">
                    <span className="inline-block h-3 w-3 rounded-full" style={{ background: RENK[m] }} />
                    {KURULUM_AD(m, f)}
                  </div>
                </th>
                {sutunlar.map(({ b, degerler, enIyi, enKotu, sira }) => {
                  const v = degerler[ri]
                  const t = enKotu === enIyi ? 0 : Math.abs(v - enIyi) / Math.abs(enKotu - enIyi)
                  const renk = iyiKotuRenk(t)
                  const kat_ = M.iyi === 'min' ? v / enIyi : enIyi / v
                  return (
                    <td
                      key={b.id}
                      data-hucre={`${m}-${f}-${b.id}`}
                      data-sira={sira[ri]}
                      className="rounded-xl border-2 px-3 py-1.5 align-middle"
                      style={{ borderColor: renk, background: `color-mix(in oklab, ${renk} 22%, transparent)` }}
                    >
                      <div className="flex items-center gap-3">
                        <span className="num text-xl font-extrabold text-ink">{M.yazi(v)}</span>
                        <span className="num min-w-0 flex-1 text-xs font-semibold text-ink-muted 2xl:whitespace-nowrap">
                          {sira[ri] === 1 ? 'en iyi' : kat_ < 1.1 ? `en iyiden %${fmt((kat_ - 1) * 100, kat_ < 1.01 ? 1 : 0)} ${M.kotu}` : `en iyiden ${kat(kat_)} ${M.kotu}`}
                        </span>
                        <span className="rounded-md px-1.5 py-0.5 text-[0.7rem] font-bold" style={{ background: `color-mix(in oklch, ${renk} 70%, black)`, color: '#ffffff' }}>{sira[ri]}.</span>
                      </div>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Kart baslik={`Veri ${fmt(veriKat, 1)}× büyüyünce (uçtan uca)`} ton="text-warn">
          <div className="grid justify-start gap-x-8 2xl:grid-cols-[auto_auto]">
            {buyume.map(([a, k]) => <div key={a} className="num whitespace-nowrap">{a}: süre <strong>{kat(k)}</strong> uzadı</div>)}
          </div>
          <div className="mt-1 text-xs text-ink-muted">Spark'ın süresi veriden yavaş büyür: sabit maliyetleri (görev planlama, JVM) büyük veride paylaşılır.</div>
        </Kart>
        <Kart baslik="Format farkı" ton="text-taxi-ink">
          pandas'ta Parquet her işte ve her boyutta CSV'den hızlı (6 ayda uçtan uca {sn(med('tum', 'pandas', 'csv', 'uctan_uca'))} → {sn(med('tum', 'pandas', 'parquet', 'uctan_uca'))}).
          PySpark'ta tek işlerde Parquet çoğunlukla hızlı, ama uçtan uca (önbellekli) her boyutta CSV'den yavaş: 6 ayda {sn(med('tum', 'spark', 'csv', 'uctan_uca'))} → {sn(med('tum', 'spark', 'parquet', 'uctan_uca'))}.
        </Kart>
      </div>
    </article>
  )
}

/* =========================================================================
   SLAYT 8: SURE NEREYE GIDIYOR
   ========================================================================= */
const PARCALAR = [['Okuma', 'var(--color-signal)'], ['groupby', 'var(--color-taxi)'], ['join', 'var(--color-ok)'], ['window', 'var(--color-warn)']]

function SureDokumu() {
  const pandasDokum = ['csv', 'parquet'].map((f) => {
    const oku = med('tum', 'pandas', f, 'oku')
    const p = [oku, ...['groupby', 'join', 'window'].map((is) => R('tum', 'pandas', f, is).islem)]
    return { ad: `pandas · ${FORMAT_AD[f]}`, parcalar: p, toplam: p.reduce((a, b) => a + b, 0) }
  })
  const enUzun = Math.max(...pandasDokum.map((x) => x.toplam))
  // slaytta yalniz uctan uca (CSV, Parquet) A/B satirlari gosterilir
  const ayar = d.ab_shuffle.filter((a) => a.is === 'uctan_uca').map((a) => [a.format, a.is, a.medyan, a.ayarli_medyan])
  const abBolum = d.ab_shuffle[0].shuffle
  const kazanc = (f) => { const x = ayar.find((r) => r[0] === f); return x[2] / x[3] }
  const sp = 'parquet'
  const ayriToplam = ['groupby', 'join', 'window'].reduce((a, is) => a + med('tum', 'spark', sp, is), 0)
  const uu = med('tum', 'spark', sp, 'uctan_uca')
  const acilisOran = d.spark.acilis_sn / uu
  const acilisKarsilastirma = acilisOran > 1.15
    ? `Tüm veride uçtan uca işten (${sn(uu)}) bile uzun`
    : acilisOran >= 0.85
      ? `Tüm veride neredeyse uçtan uca iş (${sn(uu)}) kadar`
      : `Tüm veride uçtan uca işten (${sn(uu)}) kısa`
  return (
    <article>
      <Baslik ust="PANEL 5 · SÜRE DÖKÜMÜ" alt={`Tüm veride (${fmt(BOYUTLAR[2].kayit)} kayıt) sürenin nereye gittiği ve Spark'ta ayarın etkisi.`}>
        Süre nereye gidiyor?
      </Baslik>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-night-700 bg-night-850 p-5">
          <div className="text-sm font-bold">pandas: okuma ve işler</div>
          <div className="text-xs text-ink-muted">İş süresi = (okuma + iş) − okuma. pandas her işte 4 kolonu da okuduğu için geçerli.</div>
          <div className="mb-2 mt-3 flex flex-wrap gap-4 text-xs text-ink-muted">
            {PARCALAR.map(([a, r]) => <span key={a} className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-sm" style={{ background: r }} />{a}</span>)}
          </div>
          <div className="space-y-3">
            {pandasDokum.map((x) => (
              <div key={x.ad} className="grid grid-cols-[8rem_minmax(0,1fr)_4.5rem] items-center gap-3 text-sm">
                <span className="font-semibold">{x.ad}</span>
                <div className="flex h-7 overflow-hidden rounded-lg" style={{ width: `${(x.toplam / enUzun) * 100}%` }}>
                  {x.parcalar.map((v, i) => (
                    <div key={i} title={`${PARCALAR[i][0]}: ${sn(v)}`} className="flex items-center justify-center text-[0.65rem] font-bold text-night-950" style={{ background: PARCALAR[i][1], width: `${(v / x.toplam) * 100}%` }}>
                      {v / x.toplam > 0.12 ? `%${fmt((100 * v) / x.toplam)}` : ''}
                    </div>
                  ))}
                </div>
                <span className="num text-right">{sn(x.toplam)}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-ink-muted">CSV'de okuma payı %{fmt((100 * pandasDokum[0].parcalar[0]) / pandasDokum[0].toplam)}: metin satır satır çözülür. Parquet'te %{fmt((100 * pandasDokum[1].parcalar[0]) / pandasDokum[1].toplam)}; süre artık işlerde, en çok window'da.</p>
        </div>
        <div className="rounded-2xl border border-night-700 bg-night-850 p-5">
          <div className="text-sm font-bold">PySpark: shuffle bölümü {abBolum} → {d.spark.shuffle}</div>
          <div className="text-xs text-ink-muted">Yalnız shuffle bölüm sayısı değişti: Spark varsayılanı {abBolum}, ayarlı {d.spark.shuffle} (iş parçacığı sayısı). Aynı kod, aynı tur sayısı ({d.tekrar.spark}), aynı oturum, tüm veri, medyan.</div>
          <table className="mt-3 w-full text-sm">
            <thead className="text-xs text-ink-faint"><tr><th className="py-1 text-left">İş</th><th className="py-1 text-right">{abBolum} bölüm</th><th className="py-1 text-right">{d.spark.shuffle} bölüm</th><th className="py-1 text-right">Kazanç</th></tr></thead>
            <tbody>
              {ayar.map(([f, is, once, simdi]) => (
                <tr key={f + is} className="border-t border-night-700">
                  <td className="py-1.5">{IS_AD[is]} · {FORMAT_AD[f]}</td>
                  <td className="num py-1.5 text-right text-ink-muted">{sn(once)}</td>
                  <td className="num py-1.5 text-right font-semibold">{sn(simdi)}</td>
                  <td className="num py-1.5 text-right text-ok">{kat(once / simdi)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-ink-muted">Kazanç CSV'de {kat(kazanc('csv'))}, Parquet'te {kat(kazanc('parquet'))}. Tek makinede {abBolum} bölüm, her shuffle'da çok sayıda küçük görev demek; uyarlamalı yürütme (AQE) açıkken bile fark sürüyor. {abBolum} bölümle Spark CSV uçtan uca {sn(ayar.find((x) => x[0] === 'csv' && x[1] === 'uctan_uca')[2])} sürüyor, pandas {sn(med('tum', 'pandas', 'csv', 'uctan_uca'))}.</p>
        </div>
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <Kart baslik="PySpark açılışı" ton="text-warn">Her oturumda bir kez <b>{sn(d.spark.acilis_sn)}</b> (JVM + yürütücü). {acilisKarsilastirma}; küçük veride Spark'ın asıl maliyeti budur.</Kart>
        <Kart baslik="Spark'ta önbellek (cache) her zaman kazandırmaz">Uçtan uca işte veri bir kez okunup bellekte tutulur. Parquet'te bu {sn(med('tum', 'spark', sp, 'uctan_uca'))} sürdü; üç işi ayrı ayrı çalıştırmak (her biri dosyayı yeniden okur) toplam {sn(ayriToplam)}. Parquet okuması o kadar ucuz ki önbelleği doldurmak daha pahalı.</Kart>
        <Kart baslik="Darboğaz formatta" ton="text-ok">pandas'ta Parquet okuması CSV'den <b>{kat(med('tum', 'pandas', 'csv', 'oku') / med('tum', 'pandas', 'parquet', 'oku'))}</b> hızlı. Okuma ucuzlayınca süre işlere kayar; motor seçimi ancak o zaman fark yaratır.</Kart>
      </div>
    </article>
  )
}

/* =========================================================================
   SLAYT 9: SONUC
   ========================================================================= */
const B = ({ children }) => <strong className="text-ink">{children}</strong>

// Bir soru + kisa cevap + destekleyen maddeler
function SoruBolumu({ no, soru, cevap, maddeler }) {
  return (
    <section className="flex flex-col rounded-2xl border border-night-700 bg-night-850 px-6 py-5">
      <div className="text-xs font-extrabold tracking-[0.18em] text-taxi-ink">SORU {no}</div>
      <h3 className="mt-1 text-2xl font-extrabold leading-snug">{soru}</h3>
      <p className="mt-3 rounded-xl border-l-4 border-taxi bg-night-800/60 px-4 py-3 text-lg font-semibold leading-snug">{cevap}</p>
      <ul className="mt-3 space-y-3 text-base leading-relaxed">
        {maddeler.map(([baslik, metin]) => (
          <li key={baslik}>
            <div className="font-bold text-ink">{baslik}</div>
            <div className="text-ink-muted">{metin}</div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Sonuc() {
  const { en_yavas: yavas, en_yavas_2: yavas2, en_yogun: yogun, en_dolu: dolu } = isi.one_cikan
  const ust = AK.ust
  const iciSaat = HAFTA_ICI.map((g) => enDoluSaat(g).h)
  const herGunAyni = iciSaat.every((h) => h === iciSaat[0])
  const pq = (b, mo) => med(b, mo, 'parquet', 'uctan_uca')
  const cs = (b, mo) => med(b, mo, 'csv', 'uctan_uca')
  const kazanc = d.ab_shuffle.filter((a) => a.is === 'uctan_uca').map((a) => a.medyan / a.ayarli_medyan)
  return (
    <article>
      <Baslik ust="PANEL 5 · SONUÇ">İki soru, iki cevap</Baslik>
      <div className="grid gap-5 lg:grid-cols-2">
        <SoruBolumu
          no={1}
          soru="Isı haritası bize ne anlatıyor?"
          cevap={`Trafik en çok hafta içi akşam ${saatYaz(AK.aksam)}'de yavaşlıyor; En çok araç sabah ${saatYaz(AK.sabah)}'de geçiyor, en yoğun saat ise ${GUN[dolu.d].toLocaleLowerCase('tr-TR')} ${saatYaz(dolu.h)}.`}
          maddeler={[
            ['En yavaş saat', <>{hucreAdi(yavas)}: <B>{fmt(yavas.s, 2)} km/s</B>. {hucreAdi(yavas2)} neredeyse aynı ({fmt(yavas2.s, 2)} km/s), yani tek bir gün değil, hafta içi akşamlar yavaş.</>],
            ['En çok araç', <>{hucreAdi(yogun)}: hücre başına <B>{fmt(yogun.v, 1)} araç</B>.</>],
            ['Neden aynı saat değil?', <>Araç sayısı yoldaki aracı değil, <B>geçen aracı</B> ölçer. Sabah trafik akıyor, akşam kuyruk oluşuyor: en işlek {AK.ust_n} hücrede akşam hız <B>{fmt(ust.sabah.s, 1)} → {fmt(ust.aksam.s, 1)} km/s</B> düşüyor, geçen araç da azalıyor.</>],
            ['Yol en çok ne zaman dolu?', <>Yoğunluk (akış / hız) en yüksek {hucreAdi(dolu)}'de: <B>{fmt(dolu.k, 2)}</B>{herGunAyni && <>; hafta içi her gün en dolu saat <B>{saatYaz(iciSaat[0])}</B></>}. En çok aracın geçtiği {hucreAdi(yogun)}'de %{fmt((1 - yogun.k / dolu.k) * 100)} daha düşük.</>],
          ]}
        />
        <SoruBolumu
          no={2}
          soru="Veri büyüdükçe hangisi daha hızlı: pandas mı PySpark mı, CSV mi Parquet mi?"
          cevap={`Bu veride (${fmt(BOYUTLAR[2].kayit / 1e6, 0)} milyon kayıt) en hızlısı pandas + Parquet. PySpark'ın avantajı veri büyüdükçe artıyor.`}
          maddeler={[
            ['Önce dosya formatı', <>Parquet, CSV'den <B>{kat(med('tum', 'pandas', 'csv', 'oku') / med('tum', 'pandas', 'parquet', 'oku'))} hızlı</B> okunuyor. Tüm veride uçtan uca en kısa süre pandas + Parquet: <B>{sn(pq('tum', 'pandas'))}</B>.</>],
            ['Veri büyüdükçe PySpark yetişiyor', <>CSV'de uçtan uca PySpark 1 ayda geride, 3 ayda başa baş, tüm veride önde: <B>PySpark {sn(cs('tum', 'spark'))}, pandas {sn(cs('tum', 'pandas'))}</B>.</>],
            ['pandas neden hâlâ önde?', <>Tüm veri belleğe sığıyor (<B>{fmt(GB(tepe('pandas', 'tum')), 1)} GB</B>) ve PySpark her oturumda {sn(d.spark.acilis_sn)} açılış maliyeti ödüyor. Ayar da şart: shuffle bölümü {d.ab_shuffle[0].shuffle} → {d.spark.shuffle} olunca PySpark işleri {kat(Math.min(...kazanc))}–{kat(Math.max(...kazanc))} hızlandı.</>],
          ]}
        />
      </div>
    </article>
  )
}

export const SAYFALAR = [Kapak, IsiHaritasi, AkisAnalizi, YogunlukHaritasi, KpiYontem, OlcumKodu, PerformansKarsilastirma, SureDokumu, Sonuc]

export default function Ogrenci5({ slide = 0 }) {
  const Sayfa = SAYFALAR[Math.max(0, Math.min(SAYFALAR.length - 1, slide))]
  return <Sayfa />
}
