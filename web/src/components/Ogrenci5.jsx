import { useState } from 'react'
import d from '../content/ogrenci5.json'

// Ogrenci 5: kurulum karsilastirmasi ve sure dokumu (pandas vs PySpark, CSV vs Parquet, 3 veri boyutu).
// Veri: web/src/content/ogrenci5.json <- src/05_performance/02_sunum_verisi.py <- report/05_benchmark.json (01_benchmark.py)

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

function Baslik({ ust, children, alt }) {
  return (
    <header className="mb-5">
      <div className="text-xs font-bold tracking-[0.18em] text-taxi-ink">{ust}</div>
      <h2 className="mt-1 text-3xl font-extrabold leading-tight">{children}</h2>
      {alt && <p className="mt-2 max-w-5xl text-ink-muted">{alt}</p>}
    </header>
  )
}

function Not({ children }) {
  return <p className="mt-4 border-l-4 border-taxi pl-4 text-sm leading-relaxed text-ink-muted">{children}</p>
}

/* =========================================================================
   SLAYT 1: KAPAK
   ========================================================================= */
function Kapak() {
  return (
    <article>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold tracking-[0.18em] text-taxi-ink">PANEL 5 · ISI HARİTASI VE PERFORMANS</div>
        <span className="rounded-full border border-taxi/40 bg-taxi/10 px-3 py-0.5 text-xs font-bold text-taxi-ink">
          Buğra Can Salar · <span className="num">223311146</span>
        </span>
      </div>
      <h1 className="mt-2 text-4xl font-extrabold leading-tight">Veri hacmi büyüdükçe pandas ve PySpark, CSV ve Parquet üzerinde nasıl performans gösteriyor?</h1>
      <p className="mt-4 max-w-5xl rounded-2xl border-l-4 border-taxi bg-night-850 px-6 py-4 text-lg leading-relaxed">
        İstanbul trafik verisi üzerinde bir <strong>kurulum karşılaştırması</strong> yaptık: aynı okuma, groupby, join ve window işlerini
        <strong> pandas ve PySpark</strong> ile, <strong>CSV ve Parquet</strong> üzerinde, <strong>1 ay, 3 ay ve tüm veri</strong> ({fmt(BOYUTLAR[0].kayit)} → {fmt(BOYUTLAR[2].kayit)} kayıt) için
        {' '}<strong>{d.sonuclar.length} kombinasyonda</strong> ölçtük. Tüm motor ve formatlar aynı sonucu üretti ({d.tutarlilik.ayni}/{d.tutarlilik.toplam} kontrol).
      </p>
    </article>
  )
}

/* =========================================================================
   SLAYT 2: KPI VE OLCUM YONTEMI
   ========================================================================= */
const KPI = [
  ['Süre', 'İşin duvar saati süresi (okuma dahil)', 'time.perf_counter()', `Isınma turu atılır; medyan (pandas ${d.tekrar.pandas}, Spark ${d.tekrar.spark} tur)`, 'sn'],
  ['Tepe bellek', 'İş boyunca ulaşılan en yüksek bellek', `psutil, ${d.ortam.bellek_ornekleme_ms} ms örnekleme (süreç + Spark JVM)`, 'Her ölçüm ayrı süreçte; iş sırası belleği etkilemez', 'GB'],
]

function KpiYontem() {
  const m = d.makine
  const ornek = R('tum', 'pandas', 'csv', 'oku')
  const spOrnek = R('tum', 'spark', 'parquet', 'oku')
  return (
    <article>
      <Baslik ust="PANEL 5 · ADIM 1" alt="Sonraki tüm grafiklerdeki her rakam bu tablodaki tanımla, aynı makinede ve aynı temiz verinin 1 aylık, 3 aylık ve tamamı üzerinde ölçüldü.">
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
            <li>{fmt(GB(m.ram_gb * 1024), 1)} GB RAM · NVMe SSD · Windows 11</li>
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
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Kart baslik="Isınma turu ve önbellek" ton="text-warn">
          Windows'ta işletim sistemi önbelleği programla boşaltılamaz ve dosya önceki ölçümlerden zaten önbellekte; medyanlar sıcak önbellekle alınır.
          Bu yüzden pandas'ta ilk tur medyana yakın (tüm veri CSV okuma: ilk tur {sn(ornek.ilk)}, medyan {sn(ornek.medyan)}).
          Spark'ta ilk tur JVM ısınması yüzünden belirgin uzun (tüm veri Parquet okuma: ilk tur {sn(spOrnek.ilk)}, medyan {sn(spOrnek.medyan)}; Spark ölçümlerinde tipik olarak {kat(ISINMA('spark'))}).
        </Kart>
        <Kart baslik="Adil karşılaştırma" ton="text-ok">
          Her motor aynı kayıtları, aynı işleri işler. Her kombinasyonun sonucu pandas + CSV ile karşılaştırıldı: <b>{d.tutarlilik.ayni}/{d.tutarlilik.toplam}</b> aynı.
          Her ölçüm kendi sürecinde, karışık sırada ve makine boştayken çalıştı; bir işin belleği diğerini etkilemedi.
        </Kart>
      </div>
    </article>
  )
}

/* =========================================================================
   SLAYT 3: OLCUM KODU
   ========================================================================= */
const KOD = `def olc(is_fn, tekrar, tur_oncesi=None):
    turlar = []
    for _ in range(tekrar + 1):          # 0. tur = isinma
        gc.collect()
        if tur_oncesi:
            tur_oncesi()                 # Spark: JVM cop toplama
        izleyici = BellekIzleyici()      # 25 ms'de RSS (+ Spark JVM)
        t0 = time.perf_counter()
        kontrol = is_fn()                # okuma + is; kontrol degerleri
        sure = time.perf_counter() - t0
        turlar.append({"sure_sn": sure,
                       "tepe_mib": izleyici.durdur()})
    return turlar, kontrol               # isinma atilir; medyan + tepe

# her olcum ayri surecte, sabit tohumla karisik sirada
for g in plan_olustur(a):                # ${d.sonuclar.length} olcum + ${d.ab_shuffle.length} shuffle A/B
    bosta_bekle()                        # sistem CPU < %10
    alt_surec("--isci", "olc", g)        # yeni surec: kalibrasyon + olc()`

function OlcumKodu() {
  return (
    <article>
      <Baslik ust="PANEL 5 · ADIM 2" alt={`Tek bir ölçüm fonksiyonu, 3 boyut × 2 motor × 2 format × 5 iş = ${d.sonuclar.length} kombinasyonu aynı kuralla ölçer; her ölçüm ayrı bir süreçte.`}>
        Ölçüm döngüsü
      </Baslik>
      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <pre className="overflow-x-auto rounded-2xl border border-night-700 bg-night-900 p-5 font-mono text-[0.8rem] leading-relaxed text-ink"><code>{KOD}</code></pre>
        <div className="grid content-start gap-4 sm:grid-cols-2 2xl:grid-cols-1">
          <Kart baslik="Neden ısınma turu?">Spark'ın ilk turunda JVM kodu derler ve iç önbelleklerini doldurur: ilk tur medyandan tipik olarak {kat(ISINMA('spark'))} uzun. pandas'ta dosya zaten önbellekte olduğundan fark küçük ({kat(ISINMA('pandas'))}). Bu tur medyana girmez ama ayrıca saklanır.</Kart>
          <Kart baslik={`Neden medyan, neden Spark'ta ${d.tekrar.spark} tur?`}>Arka plandaki işler tek turları yavaşlatabilir. pandas turları medyandan en fazla %{fmt(100 * PANDAS_SAPMA, 1)} saptı; Spark'ta tekil yavaş turlar görüldüğü için tur sayısı {d.tekrar.spark}'a çıkarıldı.</Kart>
          <Kart baslik="Doğruluk kontrolü" ton="text-ok">Her iş küçük kontrol değerleri döndürür (grup sayısı, toplamlar). Hızlı ama yanlış sonuç geçersizdir: {d.tutarlilik.ayni}/{d.tutarlilik.toplam} kombinasyon pandas + CSV ile aynı.</Kart>
          <Kart baslik="Çıktı" ton="text-taxi-ink">
            <span className="font-mono text-sm">report/05_benchmark.json</span> · {d.sonuclar.length} ölçüm + {d.ab_shuffle.length} shuffle A/B · toplam {fmt(d.toplam_sure_sn / 60, 1)} dk (hazırlık dahil)
          </Kart>
        </div>
      </div>
      <Not>Kod: <span className="font-mono">src/05_performance/01_benchmark.py</span> (kısaltılmış). Sunum verisi: <span className="font-mono">02_sunum_verisi.py</span>.</Not>
    </article>
  )
}

/* =========================================================================
   SLAYT 4: KURULUM KARSILASTIRMASI (is secilir; satir = motor + format, sutun = veri boyutu)
   ========================================================================= */
const KURULUMLAR = [['pandas', 'csv'], ['pandas', 'parquet'], ['spark', 'csv'], ['spark', 'parquet']]
const ISLER = ['oku', 'groupby', 'join', 'window', 'uctan_uca']
const IS_ACIKLAMA = {
  oku: 'Dosyanın 4 kolonunu okuma',
  groupby: 'Hücre × gün tipi × saat ortalaması',
  join: 'Hücre → ilçe tablosu, ilçe özeti',
  window: 'Önceki kayıt + 24 saatlik kayan ortalama',
  uctan_uca: 'Bir okuma + üç iş',
}
const PERF_METRIK = {
  sure: { deger: (r) => r.medyan, yazi: (v) => sn(v), iyi: 'min', kotu: 'yavaş' },
  bellek: { deger: (r) => GB(r.tepe_mb), yazi: (v) => `${fmt(v, 2)} GB`, iyi: 'min', kotu: 'fazla' },
}
const KURULUM_AD = (m, f) => `${MOTOR_AD[m]} · ${FORMAT_AD[f]}`
const SUTUN_AD = { '1_ay': '1 ay', '3_ay': '3 ay', tum: '6 ay (tüm veri)' }
// t = 0 en iyi (yesil), 1 en kotu (kirmizi); ara degerler amber uzerinden. Ogrenci 3 isi haritasinin renkleri, iki temada ayni.
const YESIL = 'rgb(22,163,74)'
const AMBER = 'rgb(245,158,11)'
const KIRMIZI = 'rgb(220,38,38)'
const iyiKotuRenk = (t) =>
  t <= 0.5
    ? `color-mix(in oklch, ${YESIL} ${Math.round((1 - t * 2) * 100)}%, ${AMBER})`
    : `color-mix(in oklch, ${AMBER} ${Math.round((2 - t * 2) * 100)}%, ${KIRMIZI})`

function PerformansKarsilastirma() {
  const [is, setIs] = useState('uctan_uca')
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
      <Baslik ust="PANEL 5 · KURULUM KARŞILAŞTIRMASI" alt="Bir iş ve bir gösterge seçin: dört kurulum her veri boyutunda yan yana. Renk her sütunda kurulumları birbirine göre gösterir: yeşil en iyi, kırmızı en kötü.">
        Hangi kurulum, hangi işte, hangi veri boyutunda önde?
      </Baslik>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5" role="tablist" aria-label="İş seçimi">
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
            className={`rounded-2xl border-2 px-4 py-3 text-left transition ${
              is === i ? 'border-taxi bg-taxi text-on-taxi shadow-md' : 'border-night-700 bg-night-850 hover:border-taxi/70'
            }`}
          >
            <div className="text-lg font-extrabold">{IS_AD[i][0].toUpperCase() + IS_AD[i].slice(1)}</div>
            <div className={`text-xs ${is === i ? 'text-on-taxi/80' : 'text-ink-muted'}`}>{IS_ACIKLAMA[i]}</div>
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={metrik} onChange={setMetrik} options={[['sure', 'Süre'], ['bellek', 'Tepe bellek']]} />
        <div className="flex items-center gap-2 text-xs text-ink-muted">
          <span>En iyi</span>
          <span className="inline-block h-2.5 w-24 rounded-full" style={{ background: `linear-gradient(90deg, ${YESIL}, ${AMBER}, ${KIRMIZI})` }} />
          <span>En kötü</span>
        </div>
      </div>

      <div className="mt-3 overflow-x-auto rounded-2xl border border-night-700 bg-night-850 p-4">
        <table className="w-full min-w-[760px] border-separate border-spacing-2">
          <thead>
            <tr>
              <th className="w-44 text-left text-xs font-bold text-ink-faint">Kurulum</th>
              {sutunlar.map(({ b }) => (
                <th key={b.id} className="text-left">
                  <div className="text-base font-extrabold text-ink">{SUTUN_AD[b.id]}</div>
                  <div className="num text-xs font-semibold text-ink-muted">{fmt(b.kayit)} kayıt</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {KURULUMLAR.map(([m, f], ri) => (
              <tr key={`${m}-${f}`}>
                <th className="text-left">
                  <div className="flex items-center gap-2 text-base font-extrabold text-ink">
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
                      className="rounded-xl border-2 px-4 py-3 align-top"
                      style={{ borderColor: renk, background: `color-mix(in oklab, ${renk} 22%, transparent)` }}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="num text-xl font-extrabold text-ink">{M.yazi(v)}</span>
                        <span className="rounded-md px-1.5 py-0.5 text-[0.7rem] font-bold" style={{ background: `color-mix(in oklch, ${renk} 70%, black)`, color: '#ffffff' }}>{sira[ri]}.</span>
                      </div>
                      <div className="num mt-0.5 text-xs font-semibold text-ink-muted">
                        {sira[ri] === 1 ? 'en iyi' : kat_ < 1.1 ? `en iyiden %${fmt((kat_ - 1) * 100, kat_ < 1.01 ? 1 : 0)} ${M.kotu}` : `en iyiden ${kat(kat_)} ${M.kotu}`}
                      </div>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {metrik === 'bellek' && (
          <p className="mt-2 text-xs text-ink-muted">Tepe bellek: sürecin ve Spark JVM'inin toplam belleği. Her ölçüm ayrı süreçte yapıldı; önceki işin belleği taşınmaz.</p>
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Kart baslik="En çok kazanan (süre)" ton="text-ok">
          {Object.entries(sureKazanan).sort((a, b) => b[1] - a[1]).map(([k, n]) => {
            const [m, f] = k.split('-')
            return <div key={k}><strong>{KURULUM_AD(m, f)}</strong>: 15 iş × boyut eşleşmesinin {n}'inde en hızlı</div>
          })}
        </Kart>
        <Kart baslik={`Veri ${fmt(veriKat, 1)}× büyüyünce (uçtan uca)`} ton="text-warn">
          {buyume.map(([a, k]) => <div key={a} className="num">{a}: süre <strong>{kat(k)}</strong> uzadı</div>)}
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
   SLAYT 5: SURE NEREYE GIDIYOR
   ========================================================================= */
const PARCALAR = [['Okuma', 'var(--color-signal)'], ['groupby', 'var(--color-taxi)'], ['join', 'var(--color-ok)'], ['window', 'var(--color-warn)']]

function SureDokumu() {
  const pandasDokum = ['csv', 'parquet'].map((f) => {
    const oku = med('tum', 'pandas', f, 'oku')
    const p = [oku, ...['groupby', 'join', 'window'].map((is) => R('tum', 'pandas', f, is).islem)]
    return { ad: `pandas · ${FORMAT_AD[f]}`, parcalar: p, toplam: p.reduce((a, b) => a + b, 0) }
  })
  const enUzun = Math.max(...pandasDokum.map((x) => x.toplam))
  const ayar = d.ab_shuffle.map((a) => [a.format, a.is, a.medyan, a.ayarli_medyan])
  const abBolum = d.ab_shuffle[0].shuffle
  const kazanc = (f) => ayar.filter((x) => x[0] === f).map((x) => x[2] / x[3])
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
          <p className="mt-3 text-xs text-ink-muted">Kazanç CSV'de {kat(Math.min(...kazanc('csv')))}–{kat(Math.max(...kazanc('csv')))}, Parquet'te {kat(Math.min(...kazanc('parquet')))}–{kat(Math.max(...kazanc('parquet')))}. Tek makinede {abBolum} bölüm, her shuffle'da çok sayıda küçük görev demek; uyarlamalı yürütme (AQE) açıkken bile fark sürüyor. {abBolum} bölümle Spark CSV uçtan uca {sn(ayar.find((x) => x[0] === 'csv' && x[1] === 'uctan_uca')[2])} sürüyor, pandas {sn(med('tum', 'pandas', 'csv', 'uctan_uca'))}.</p>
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
   SLAYT 6: SONUC
   ========================================================================= */
function Sonuc() {
  const pq = (b, mo) => med(b, mo, 'parquet', 'uctan_uca')
  const cs = (b, mo) => med(b, mo, 'csv', 'uctan_uca')
  return (
    <article>
      <section className="rounded-2xl border-2 border-taxi bg-night-850 p-7">
        <div className="text-sm font-semibold text-taxi-ink">Öğrenci 5'in sorusu</div>
        <h2 className="mt-2 text-3xl font-bold">Veri hacmi büyüdükçe pandas ve PySpark, CSV ve Parquet üzerinde nasıl performans gösteriyor?</h2>
        <ol className="mt-4 list-decimal space-y-2 pl-6 text-lg leading-relaxed">
          <li><b>Format önce gelir:</b> pandas'ta Parquet okuması {kat(med('tum', 'pandas', 'csv', 'oku') / med('tum', 'pandas', 'parquet', 'oku'))} hızlı. Tüm veride en hızlı uçtan uca sonuç pandas + Parquet ({sn(pq('tum', 'pandas'))}).</li>
          <li><b>Motorun etkisi hacme ve işe bağlı:</b> CSV'de uçtan uca PySpark 1 ayda geride, 3 ayda pandas'la başa baş ({sn(cs('3_ay', 'spark'))} vs {sn(cs('3_ay', 'pandas'))}), tüm veride önde ({sn(cs('tum', 'spark'))} vs {sn(cs('tum', 'pandas'))}). Parquet'te tüm veride groupby, join ve window'un üçünde de Spark daha hızlı; ancak bu boyutta veri belleğe sığdığı için ({fmt(GB(tepe('pandas', 'tum')), 1)} GB) uçtan uca pandas önde. Spark'ın {sn(d.spark.acilis_sn)} açılışı ve doğru ayar (shuffle {d.spark.shuffle}) sonucu belirliyor.</li>
        </ol>
      </section>
    </article>
  )
}

export const SAYFALAR = [Kapak, KpiYontem, OlcumKodu, PerformansKarsilastirma, SureDokumu, Sonuc]

export default function Ogrenci5({ slide = 0 }) {
  const Sayfa = SAYFALAR[Math.max(0, Math.min(SAYFALAR.length - 1, slide))]
  return <Sayfa />
}
