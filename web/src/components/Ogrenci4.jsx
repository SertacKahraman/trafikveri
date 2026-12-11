import { Atif, GeohashKarti, KomsuHaritasi } from './GeohashGorsel.jsx'
import ileri from '../content/ileriye_kayan.json'
import komsu from '../content/komsu.json'
import ozellik from '../content/ozellik.json'
import modelKiyasi from '../content/model_kiyasi.json'
import hocaOneri from '../content/hoca_onerileri.json'
import tekKron from '../content/tek_kronolojik.json'
import sparkKiyasi from '../content/spark.json'
import ModeliCalistir from './ModeliCalistir.jsx'
import { AgacKarti, KODLAR, KodKarti } from './KodVeAgac.jsx'
import { MEMBERS } from '../content/team.js'

// Öğrenci 4 paneli: kendi içeriğimiz (şablondaki yer tutucuların yerine).
// Sayfalar SAYFALAR dizisinde; yeni sayfa eklemek için diziye bir bileşen ekle.

const Kart = ({ baslik, ton = 'text-signal', children, className = '' }) => (
  <div className={`rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.8rem,2.2vh,1.25rem)] ${className}`}>
    <div className={`mb-2 text-sm font-bold uppercase tracking-[0.15em] ${ton}`}>{baslik}</div>
    <div className="text-[clamp(0.95rem,2.4vh,1.1rem)] leading-snug">{children}</div>
  </div>
)

const AMAC_GIRDILERI = ['Geçmiş trafik', 'Takvim', 'Olağan ortalama']

function Amac() {
  return (
    <article>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">MAKİNE ÖĞRENMESİ</div>
        <span className="rounded-full border border-taxi/40 bg-taxi/10 px-3 py-0.5 text-xs font-bold text-taxi-ink">
          {MEMBERS[3].name} · <span className="num">{MEMBERS[3].no}</span>
        </span>
      </div>
      <h1 className="mt-2 text-[clamp(1.8rem,5.4vh,3rem)] font-extrabold leading-tight">Bir saat sonra trafik ne olacak?</h1>

      <p className="mt-[clamp(0.6rem,2.4vh,1.5rem)] rounded-2xl border-l-4 border-taxi bg-night-850 px-6 py-[clamp(0.8rem,2.4vh,1.25rem)] text-[clamp(1.05rem,2.8vh,1.5rem)] leading-relaxed">
        İstanbul'u <strong>~0,6 × 0,9 km'lik <Atif kart={<GeohashKarti />}>geohash hücrelerine</Atif></strong> böldük. Her hücre için <strong>1 saat sonra kaç aracın geçeceğini</strong> tahmin eden bir model kuruyoruz.
      </p>

      <div className="mt-[clamp(0.6rem,2.4vh,1.5rem)] grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="flex items-stretch gap-2 rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.7rem,2vh,1.1rem)]">
          <div className="flex flex-1 flex-col justify-center gap-2">
            {AMAC_GIRDILERI.map((ad) => (
              <div key={ad} className="rounded-xl border border-night-700 px-3 py-[clamp(0.35rem,1.2vh,0.6rem)] text-[clamp(0.95rem,2.4vh,1.1rem)] font-bold text-taxi-ink">{ad}</div>
            ))}
          </div>
          <span className="self-center text-3xl text-taxi-ink" aria-hidden>→</span>
          <div className="flex w-[clamp(5.5rem,9vw,7rem)] flex-col justify-center rounded-2xl border-2 border-taxi bg-taxi/10 p-3 text-center">
            <div className="text-3xl font-extrabold num text-taxi-ink">f( )</div>
            <div className="mt-1 text-xs font-bold uppercase tracking-[0.15em] text-taxi-ink">Model</div>
          </div>
          <span className="self-center text-3xl text-taxi-ink" aria-hidden>→</span>
          <div className="flex w-[clamp(6rem,10vw,8rem)] flex-col justify-center rounded-2xl border-2 border-signal/70 p-3 text-center">
            <div className="text-xs font-bold uppercase tracking-[0.15em] text-signal">Tahmin</div>
            <div className="text-sm text-ink-muted">1 saat sonra</div>
            <div className="text-4xl font-extrabold num">?</div>
            <div className="text-sm text-ink-muted">araç</div>
          </div>
        </div>
        <Kart baslik="Neden?" ton="text-taxi-ink">
          Yoğunluğu önceden bilmek trafik yönetimi ve yönlendirme gibi kararlara girdi olabilir.
        </Kart>
      </div>
    </article>
  )
}

const AYLAR = [['Haziran', '2024-06'], ['Temmuz', '2024-07'], ['Ağustos', '2024-08'], ['Eylül', '2024-09'], ['Ekim', '2024-10'], ['Kasım', '2024-11']]
const RENK = { egitim: 'bg-taxi', test: 'bg-signal', yok: 'bg-night-800' }
// İleriye kayan değerlendirme: deneme k → ilk k ay eğitim, (k+1). ay test, sonrası kullanılmaz
const hucreTuru = (deneme, ayNo) => (ayNo < deneme ? 'egitim' : ayNo === deneme ? 'test' : 'yok')
const f2 = (v) => v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const f1 = (v) => v.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function IleriyeKayanSema() {
  const maks = Math.max(...AYLAR.slice(1).map(([, k]) => ileri.ileriye_kayan[k].tum_ay.profil_mae))
  return (
    <div className="rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.7rem,2vh,1.25rem)]">
      <div className="mb-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-base">
        <span className="flex items-center gap-2"><i className={`h-4 w-4 rounded ${RENK.egitim}`} />Eğitim</span>
        <span className="flex items-center gap-2"><i className={`h-4 w-4 rounded ${RENK.test}`} />Test</span>
        <span className="flex items-center gap-2"><i className={`h-4 w-4 rounded ${RENK.yok} border border-night-600`} />Model görmedi</span>
        <span className="ml-auto text-sm text-ink-muted">Sağda: test ayındaki hata (MAE, araç) · çizgi: basit tahminin hatası</span>
      </div>
      <div className="grid grid-cols-[5.5rem_repeat(6,1fr)_minmax(22rem,2fr)] items-center gap-x-1.5 gap-y-[clamp(0.25rem,1vh,0.5rem)]">
        <div />
        {AYLAR.map(([ad]) => <div key={ad} className="text-center text-sm font-semibold text-ink-muted">{ad}</div>)}
        <div />
        {[1, 2, 3, 4, 5].map((d) => {
          const r = ileri.ileriye_kayan[AYLAR[d][1]].tum_ay
          return [
            <div key={`a${d}`} className="text-sm font-semibold text-ink-muted">Deneme {d}</div>,
            ...AYLAR.map(([ad], ayNo) => (
              <div key={`${d}${ad}`} className={`h-[clamp(1.3rem,3.4vh,1.9rem)] rounded-md ${RENK[hucreTuru(d, ayNo)]} ${hucreTuru(d, ayNo) === 'yok' ? 'border border-night-600' : ''}`} />
            )),
            <div key={`b${d}`} className="flex items-center gap-3 pl-3">
              <div className="relative h-3 flex-1 rounded bg-night-800">
                <div className="h-3 rounded bg-signal" style={{ width: `${(r.lightgbm_mae / maks) * 100}%` }} />
                <div className="absolute top-[-3px] h-[18px] w-[2px] bg-ink" style={{ left: `${(r.profil_mae / maks) * 100}%` }} title="basit tahmin" />
              </div>
              <div className="whitespace-nowrap text-sm text-ink-muted"><strong className="text-ink num">{f1(r.lightgbm_mae)}</strong> araç · basitten <strong className="text-ok num">%{f1(r.iyilesme_pct)}</strong> iyi</div>
            </div>,
          ]
        })}
      </div>
    </div>
  )
}

// Literatürdeki bölme yöntemleri (hover kartı). Kaynaklar: Li vd. 2018 (DCRNN, METR-LA/PEMS-BAY 70/10/20),
// Bergmeir & Benítez 2012 (bloklu çapraz doğrulama), Cerqueira vd. 2020 (Machine Learning; durağan olmayan seride tekrarlı ileriye dönük test)
const AY6 = ['Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas']
const YONTEMLER = [
  ['2. yol: Tek kronolojik bölme', 'EEEETT', 'İlk aylar eğitim, son aylar test. Literatürde standart.',
    'Geleceği görmez ama yalnız bir kez sınar: tek sonuç. Test ayları tuhafsa sonuç yanıltır.', false],
  ['3. yol: Bloklu çapraz doğrulama', 'ETEEEE', 'Her ay sırayla test olur, geri kalan aylar eğitim.',
    "Temmuz'u test ederken Ağustos–Kasım'la eğitilmiş olur: model geleceği görür.", true],
]

function AySeridi({ sema, gelecekVurgu }) {
  const t = sema.indexOf('T')
  return (
    <div className="grid grid-cols-6 gap-1.5">
      {[...sema].map((c, i) => {
        const gelecek = gelecekVurgu && c === 'E' && i > t
        return (
          <div key={i} className={`relative rounded-lg px-2 pt-1 pb-4 text-on-taxi ${c === 'T' ? 'bg-signal' : 'bg-taxi'} ${gelecek ? 'ring-[3px] ring-warn ring-offset-2 ring-offset-night-850' : ''}`}>
            <div className="text-sm font-bold">{AY6[i]}</div>
            <span className="absolute bottom-0.5 right-1.5 text-sm font-extrabold opacity-90">{c}</span>
          </div>
        )
      })}
    </div>
  )
}

// Rastgele gün bölmesinde sızıntı örneği. Gerçek değerler: sxk9n2 (Kadıköy), yerel saat 08:00, model_panel (y ve lag_24h).
// 11 Haziran satırının lag_24h değeri (724) = 10 Haziran'ın gerçek değeri. E/T dağılımı örnek amaçlı.
const SIZINTI = [['8 Haz', 'Cmt', 'E', 477], ['9 Haz', 'Paz', 'E', 245], ['10 Haz', 'Pzt', 'T', 724],
  ['11 Haz', 'Sal', 'E', 718], ['12 Haz', 'Çar', 'T', 716], ['13 Haz', 'Per', 'E', 519]]

function SizintiGorsel() {
  return (
    <div className="rounded-2xl border border-night-700 bg-night-850 px-4 py-[clamp(0.5rem,1.5vh,0.8rem)]">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
        <div className="text-[clamp(1.05rem,2.7vh,1.25rem)] font-bold">1. yol: Rastgele gün bölmesi (%70 / %30). <span className="text-warn">Sorun: testin cevabı eğitime sızar</span></div>
        <div className="text-sm text-ink-muted">Kadıköy (sxk9n2) saat 08:00'de araç sayısı kaçtır?</div>
      </div>
      <div className="grid grid-cols-6 gap-2.5">
        {SIZINTI.map(([g, ad, t, y]) => (
          <div key={g} className={`relative rounded-xl px-3 pt-1.5 pb-6 text-on-taxi ${t === 'T' ? 'bg-signal' : 'bg-taxi'}`}>
            <div className="text-sm font-bold">{g} {ad}</div>
            <div className="text-[clamp(1.05rem,2.8vh,1.3rem)] font-extrabold num">
              {g === '10 Haz' ? <span className="rounded-md bg-night-850 px-1.5 text-warn">{y}</span> : y}
            </div>
            <span className="absolute bottom-1 right-2.5 text-lg font-extrabold opacity-90">{t}</span>
            {g === '11 Haz' && (
              <div className="mt-0.5 mr-5 inline-block whitespace-nowrap rounded-md bg-night-850 px-1.5 text-xs text-ink">
                <span className="text-warn">←</span> dün 08:00: <strong className="text-warn num">724</strong>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

// "2. yol" kartındaki hover kartı: tek kronolojik bölmeyi gerçekten çalıştırdık (deney_tek_kronolojik.py), elediğimiz gerekçe.
function TekBolmeKarti() {
  const A = tekKron.A, B = tekKron.B, C = tekKron.C
  const ik = ileri.ileriye_kayan
  const ekiKas = (ik['2024-10'].tum_ay.lightgbm_mae + ik['2024-11'].tum_ay.lightgbm_mae) / 2
  const satirlar = [
    ['Aylara göre: ilk 4 ay / son 2 ay', 'Haz–Eyl → Eki + Kas', f2(A.mae), f2(A.profil)],
    ['Günlere göre: ilk %80 / son %20', '1 Haz–24 Eki → 25 Eki–30 Kas', f2(B.mae), f2(B.profil)],
    ['Haziran sonunda kursaydık', '1–24 Haz → 25–30 Haz', f2(C.mae), f2(C.profil)],
    ['İleriye kayan (aynı iki ay)', 'her ay geçmişin tamamıyla', f2(ekiKas), '–'],
  ]
  return (
    <div>
      <div className="text-[1.15rem] font-extrabold">Tek kronolojik bölmeyi denedik</div>
      <div className="mt-2 overflow-hidden rounded-xl border-2 border-night-600">
        <table className="w-full border-collapse text-left text-[0.98rem]">
          <thead className="bg-night-800 text-sm text-ink">
            <tr className="border-b-2 border-night-600 [&>th]:px-3 [&>th]:py-2 [&>th]:font-bold [&>th]:whitespace-nowrap [&>th:not(:last-child)]:border-r [&>th]:border-night-600">
              <th>Bölme</th><th>Eğitim → test</th><th className="text-right">Hata (araç)</th><th className="text-right">Olağan ort.</th>
            </tr>
          </thead>
          <tbody className="[&>tr:not(:last-child)]:border-b [&>tr]:border-night-600 [&_td]:px-3 [&_td]:py-2 [&_td:not(:last-child)]:border-r [&_td]:border-night-600">
            {satirlar.map(([a, b, m, o], i) => (
              <tr key={i} className={i === 3 ? 'bg-ok/10' : i % 2 ? 'bg-night-850' : ''}>
                <td className={`font-semibold ${i === 3 ? 'text-ok' : ''}`}>{a}</td>
                <td className="text-ink-muted">{b}</td>
                <td className="text-right text-lg font-extrabold num">{m}</td>
                <td className="whitespace-nowrap text-right text-ink-muted num">{o}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function NedenBuYontem() {
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">LİTERATÜRDEKİ BÖLME YÖNTEMLERİ</div>
      <h2 className="mt-2 text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">Modele eğitim ve tahmin verisi nasıl sağlanacak?</h2>
      <p className="mt-1 mb-[clamp(0.4rem,1.2vh,0.7rem)] text-[clamp(1.05rem,2.8vh,1.35rem)] text-ink-muted">
        Trafik düzeni zamanla değişiyor (bayram, okul). Literatür bu durumda <strong className="text-ink">ileriye kayan değerlendirmeyi</strong> öneriyor.
      </p>
      <SizintiGorsel />
      <div className="mt-[clamp(0.4rem,1.2vh,0.7rem)]" />
      <div className="grid gap-4 lg:grid-cols-2">
        {YONTEMLER.map(([ad, sema, nasil, sorun, gv]) => (
          <div key={ad} className="rounded-2xl border border-night-700 bg-night-850 px-4 py-[clamp(0.5rem,1.5vh,0.8rem)]">
            <div className="text-[clamp(1.05rem,2.7vh,1.25rem)] font-bold">{ad}</div>
            <div className="mb-2 text-[clamp(0.9rem,2.2vh,1.02rem)] text-ink-muted">{nasil}</div>
            <AySeridi sema={sema} gelecekVurgu={gv} />
            <div className="mt-2 text-[clamp(0.95rem,2.4vh,1.08rem)] leading-snug"><strong className="text-warn">Sorun: </strong>{sorun}
              {ad.startsWith('2. yol') && <div className="mt-1"><Atif kart={<TekBolmeKarti />} genislik={820} simge="📊">Bunu denedik, sonuçlar</Atif></div>}</div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm text-ink-faint">Kaynaklar: Li vd. 2018 (DCRNN; METR-LA, PEMS-BAY) · Bergmeir &amp; Benítez 2012 · Cerqueira, Torgo &amp; Mozetič 2020, Machine Learning 109.</p>
    </article>
  )
}

// Olağan ortalama (profil) hover kartı. Gerçek değerler: sx7fvb, hafta içi, saat 11, tatil hariç, ölçülmüş saatler (model_panel)
const PROFIL_ORNEK = [['Temmuz', 'Haziran', 12, 71.9], ['Ağustos', 'Haz–Tem', 34, 69.5], ['Eylül', 'Haz–Ağu', 55, 71.5],
  ['Ekim', 'Haz–Eyl', 76, 70.2], ['Kasım', 'Haz–Eki', 98, 69.7]]

function ProfilKarti() {
  return (
    <div className="space-y-3">
      <div className="text-xl font-bold">Olağan ortalama</div>
      <div className="rounded-xl border border-night-700 px-4 py-3 text-center">
        <div className="text-2xl font-bold num">
          O.O. = <span className="inline-flex flex-col items-center align-middle leading-tight">
            <span className="border-b-2 border-ink px-2">y<sub>1</sub> + y<sub>2</sub> + … + y<sub>n</sub></span><span>n</span>
          </span>
        </div>
        <div className="mt-2 text-base text-ink-muted">
          y: <strong className="text-ink">aynı hücre</strong> · <strong className="text-ink">aynı saat</strong> · <strong className="text-ink">aynı gün türü</strong> (hafta içi / sonu)
        </div>
        <div className="text-base text-ink-muted">yalnız <strong className="text-taxi-ink">eğitim ayları</strong> · tatil hariç</div>
      </div>
      <div className="rounded-xl border border-night-700 p-3">
        <div className="mb-2 text-sm font-semibold text-taxi-ink">Örnek: sx7fvb, hafta içi, 11:00</div>
        <table className="w-full text-left text-base">
          <thead className="text-sm text-ink-muted">
            <tr><th className="py-1">Tahmin edilen ay</th><th>Giren aylar</th><th>n</th><th>O.O.</th></tr>
          </thead>
          <tbody className="num">
            {PROFIL_ORNEK.map(([ay, egitim, n, v]) => (
              <tr key={ay} className="border-t border-night-700">
                <td className="py-0.5 font-semibold">{ay}</td><td className="text-ink-muted">{egitim}</td><td>{n}</td><td className="font-bold text-taxi-ink">{f1(v)} araç</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Bolme() {
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">MODELİ NASIL SINIYORUZ</div>
      <h2 className="mt-2 mb-[clamp(0.6rem,2vh,1.25rem)] text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">İleriye kayan değerlendirme: model geleceği hiç görmüyor</h2>
      <IleriyeKayanSema />
      <div className="mt-[clamp(0.6rem,2vh,1.25rem)] grid gap-4 lg:grid-cols-2">
        <Kart baslik="Gelecek yok">
          Her deneme yalnız <strong>test ayından öncesiyle</strong> eğitiliyor, gerçek hayattaki gibi.
        </Kart>
        <Kart baslik="Her denemede sıfırdan" ton="text-taxi-ink">
          <Atif kart={<ProfilKarti />} genislik={800} simge="ⓘ">Olağan ortalama</Atif> da <strong>yalnız o denemenin eğitim aylarından</strong> hesaplanıyor.
        </Kart>
      </div>
    </article>
  )
}

// ---- Modeli neyle eğitiyoruz? Gerçek bir satır: sx7fvb, 15 Ekim 2024 Salı 11:00 (model_panel)
// ---- Hangi girdi ne kadar işe yarıyor? Kaynak: report/04_deney_ozellik.json (deney_ozellik.py) + korelasyon (1 M örnek)
const OZ_AD = {
  hour: 'Saat', day_of_week: 'Haftanın günü', is_weekend: 'Hafta sonu', is_holiday: 'Tatil', is_school_open: 'Okul açık',
  lag_1h: '1 saat önce', lag_2h: '2 saat önce', lag_3h: '3 saat önce', lag_24h: 'Dün aynı saat', lag_168h: 'Geçen hafta aynı saat',
  roll_mean_3h: 'Son 3 saat ort.', roll_mean_24h: 'Son 24 saat ort.', profile_veh: 'Olağan ortalama', y: 'Hedef (araç)',
}
const GURULTU = 0.2
const GEREKSIZ = ['lag_2h', 'lag_3h', 'roll_mean_3h', 'roll_mean_24h', 'is_weekend']
const ASIL = ['lag_24h', 'is_holiday', 'profile_veh', 'lag_168h'] // gürültü bandının (±0,2) üstünde

function KorelasyonKarti() {
  const { sutunlar, degerler } = ozellik.korelasyon
  const sec = ['y', 'lag_1h', 'lag_2h', 'lag_3h', 'roll_mean_3h', 'lag_24h', 'lag_168h', 'roll_mean_24h', 'profile_veh']
  const idx = sec.map((c) => sutunlar.indexOf(c))
  return (
    <div className="space-y-3">
      <div className="text-xl font-bold">Neden bazı girdiler fazlalık? Korelasyon matrisi</div>
      <p className="leading-snug text-ink-muted">1'e yakın sayı: iki sütun neredeyse aynı şeyi söylüyor; biri varken diğeri yeni bilgi getirmiyor.</p>
      <table className="text-center text-xs num">
        <thead><tr><th />{sec.map((c) => <th key={c} className="h-[5.5rem] w-11 align-bottom"><div className="mx-auto w-4 whitespace-nowrap [writing-mode:vertical-rl] rotate-180 text-[0.7rem] font-semibold text-ink-muted">{OZ_AD[c]}</div></th>)}</tr></thead>
        <tbody>
          {idx.map((i, r) => (
            <tr key={sec[r]}>
              <th className="whitespace-nowrap pr-2 text-right text-sm font-semibold text-ink-muted">{OZ_AD[sec[r]]}</th>
              {idx.map((j, k) => {
                const v = degerler[i][j]
                const vurgu = ['lag_2h', 'lag_3h', 'roll_mean_3h'].includes(sec[r]) && ['lag_1h', 'lag_2h', 'roll_mean_3h'].includes(sec[k]) && r !== k
                return (
                  <td key={k} className={`h-7 w-11 ${vurgu ? 'outline outline-2 -outline-offset-2 outline-signal' : ''}`}
                    style={{ background: `color-mix(in oklab, var(--color-taxi) ${Math.round(Math.max(0, (v - 0.6) / 0.4) * 85)}%, var(--color-night-850))` }}>
                    {v.toFixed(2).replace('.', ',')}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm leading-snug text-ink-muted">
        Turuncu çerçeve: "1 saat önce" ile 0,87–0,99 benzeyenler. Not: hemen her sütun hedefle yüksek ilişkili; katkıyı korelasyon değil "çıkarınca" testi gösteriyor.
      </p>
      <p className="text-xs text-ink-faint">Pearson korelasyonu, ölçülmüş saatlerden 1 milyon satırlık örnek.</p>
    </div>
  )
}

function GirdiKatkisi() {
  const o = ozellik.ortalama
  const sira = Object.keys(o.cikarinca_fark).sort((a, b) => o.cikarinca_fark[b] - o.cikarinca_fark[a])
  const min = -0.25, max = 0.62
  const X = (v) => ((v - min) / (max - min)) * 100
  const renk = (c) => (ASIL.includes(c) ? 'bg-ok' : GEREKSIZ.includes(c) ? 'bg-warn' : 'bg-taxi')
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">GİRDİLERİN KATKISI</div>
      <h2 className="mt-2 text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight mb-[clamp(0.6rem,2vh,1rem)]">Hangi girdi ne kadar işe yarıyor?</h2>
      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.7rem,2vh,1rem)]">
          <div className="relative">
            <div className="pointer-events-none absolute inset-y-0 left-[14.5rem] right-0">
              <div className="absolute inset-y-0 left-0 right-0 rounded bg-night-700/40" />
              {[-GURULTU, GURULTU].map((g) => (
                <div key={g} className="absolute inset-y-0 border-l-2 border-dashed border-red-600" style={{ left: `${X(g)}%` }} />
              ))}
              <div className="absolute inset-y-0 w-px bg-ink-faint" style={{ left: `${X(0)}%` }} />
            </div>
            {sira.map((c) => {
              const v = o.cikarinca_fark[c]
              return (
                <div key={c} className="grid h-[clamp(1.35rem,3.6vh,1.85rem)] grid-cols-[14.5rem_1fr] items-center">
                  <span className="whitespace-nowrap pr-3 text-right text-sm">
                    {OZ_AD[c]} <strong className="num">{Math.abs(v) < 0.005 ? '0,00' : `${v > 0 ? '+' : ''}${f2(v)}`}</strong>
                  </span>
                  <div className="relative h-full">
                    <div className="absolute top-[20%] h-[60%] rounded" style={{ left: `${X(Math.min(0, v))}%`, width: `${Math.max(0.4, Math.abs(X(v) - X(0)))}%` }}>
                      <div className={`h-full rounded ${renk(c)}`} />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
            <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-ok" />gürültü bandının üstünde</span>
            <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-taxi" />bantta, ama kalıyor</span>
            <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-warn" />gereksiz, atıyoruz</span>
            <span className="flex items-center gap-1.5"><i className="h-3 w-0 border-l-2 border-dashed border-red-600" />kesikli çizgi: ±{f1(GURULTU)} ölçüm gürültüsü (eşik)</span>
          </div>
        </div>
        <div className="grid content-start gap-3">
          <Kart baslik="Bandın üstündeki dört girdi" ton="text-ok">
            <strong>Dün aynı saat, tatil, olağan ortalama, geçen hafta aynı saat.</strong> Her biri çıkarılınca hata 0,2–0,6 araç artıyor.
          </Kart>
          <Kart baslik="Benzer girdiler birbirinin yerini tutuyor" ton="text-warn">
            1 saat önce yalnız <strong>+{f2(o.cikarinca_fark.lag_1h)}</strong>: <Atif kart={<KorelasyonKarti />} genislik={760} simge="ⓘ">2, 3 saat önce ve son 3 saat ort. aynı bilgiyi taşıyor</Atif>, biri çıkınca diğeri dolduruyor. Asıl kanıt: <strong>5 girdiyi birden atınca</strong> hata {f2(o.tam_mae)} → {f2(o.sekiz_girdi_mae)} (gürültü bandında).
          </Kart>
          <Kart baslik="Bantta ama kalıyor" ton="text-taxi-ink">
            Saat, okul, haftanın günü: fark gürültü bandında. Bayrakları lag'lerin yanıldığı günler (bayram, okul açılışı) için tutuyoruz; veri azken (Temmuz) yanlış öğrenebiliyorlar.
          </Kart>
        </div>
      </div>
    </article>
  )
}

// ---- Modeli neyle eğitmiyoruz? Komşu hücreler. Kaynak: report/04_deney_komsu.json (deney_komsu.py)
// Karıştırma örneği: gerçek satırlar, sxk9n2 (Kadıköy), 15 Ekim 2024; komşu = 8 komşunun 1 saat önceki ortalaması
const KARISTIRMA = [['03:00', 63, 28.9, 233.1], ['08:00', 665, 366.5, 28.9], ['11:00', 526, 241.8, 160.6],
  ['14:00', 625, 233.1, 366.5], ['18:00', 794, 337.9, 241.8], ['22:00', 366, 160.6, 337.9]]

function KaristirmaKarti() {
  return (
    <div className="space-y-3">
      <div className="text-xl font-bold">Karıştırılmış sütun ne demek?</div>
      <p className="leading-snug text-ink-muted">
        Komşu sütunundaki sayıları satırlar arasında karıştırıyoruz. Sayılar <strong className="text-ink">aynı</strong> kalıyor (aynı en küçük, en büyük, ortalama), ama artık <strong className="text-ink">yanlış satırdalar</strong>: sütun var, bilgi yok.
      </p>
      <table className="w-full text-left text-base">
        <thead className="text-sm text-ink-muted">
          <tr><th className="py-1">Saat</th><th>Hücrede araç</th><th>Komşular, 1 saat önce</th><th>Karıştırılmış</th></tr>
        </thead>
        <tbody className="num">
          {KARISTIRMA.map(([t, y, k, kk]) => (
            <tr key={t} className="border-t border-night-700">
              <td className="py-1">{t}</td><td>{y}</td><td className="text-ok">{f1(k)}</td><td className="text-warn">{f1(kk)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm text-ink-muted">Gerçek veri: Kadıköy'de bir hücre (sxk9n2), 15 Ekim 2024. Örneğin gece 03:00 satırının yanına artık öğleden sonranın değeri (233,1) gelmiş.</p>
    </div>
  )
}

function NeyleEgitmiyoruz() {
  const o = komsu.ortalama
  const satirlar = [
    ['Komşusuz', o.komsusuz_mae, 'bg-night-600', null],
    ['Karıştırılmış komşu', o.kontrol_mae, 'bg-warn', <Atif key="a" kart={<KaristirmaKarti />} genislik={720} simge="ⓘ">Karıştırılmış komşu</Atif>],
    ['Gerçek komşu', o.komsulu_mae, 'bg-ok', null],
  ]
  const min = 11.8, max = 12.1
  const cekilis = o.kontrol_mae - o.komsusuz_mae
  const bilgi = o.kontrol_mae - o.komsulu_mae
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">DENEYİP ELEDİĞİMİZ</div>
      <h2 className="mt-2 mb-[clamp(0.6rem,2vh,1rem)] text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">Modeli neyle eğitmiyoruz? Komşu hücreler</h2>
      <div className="grid gap-4 lg:grid-cols-[1fr_1fr_1.3fr]">
        <Kart baslik="Fikir">
          <KomsuHaritasi genislik={320} pencere={2} />
          <p className="mt-3">Komşular az önce yoğunsa bu hücre de yoğunlaşır mı? Google Haritalar yollar arasındaki bu yayılmayı kullanıyor. Her hücreye <strong>8 komşusunun</strong> 1 saat ve 24 saat önceki ortalamasını ekleyip denedik.</p>
        </Kart>
        <Kart baslik="Neden işe yaramadı?" ton="text-warn">
          Bir hücre yaklaşık 0,6 × 0,9 km; saatte 50 km giden bir araç onu <strong>yaklaşık 1 dakikada</strong> geçer.
          Yoğunluk komşuya <strong>aynı saatin içinde</strong> yayılıyor. Verimiz saatlik olduğu için bunu bir saat sonra, toplu görüyoruz; o bilgi hücrenin kendi geçmişinde zaten var.
          Bu etkiyi yakalamak dakikalık veri ister.
        </Kart>
        <Kart baslik="Ölçüm (ileriye kayan, 5 ay ortalaması)" ton="text-ok">
          <div className="space-y-3">
            {satirlar.map(([ad, v, renk, etiket]) => (
              <div key={ad}>
                <div className="flex justify-between text-base"><span>{etiket ?? ad}</span><strong className="num">{f2(v)} <span className="font-normal text-ink-muted">araç hata</span></strong></div>
                <div className="mt-1 h-3 rounded bg-night-800"><div className={`h-3 rounded ${renk}`} style={{ width: `${((v - min) / (max - min)) * 100}%` }} /></div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-base text-ink-muted">
            Anlamsız bir sütun eklemek bile hatayı <strong className="text-warn num">{f2(cekilis)}</strong> araç <strong>artırdı</strong> (ağaçların rastgele sütun çekilişi değişti).
            Gerçek komşu ile karıştırılmış komşu arasındaki fark yalnız <strong className="text-ok num">{f2(bilgi)}</strong> araç.
          </p>
        </Kart>
      </div>
      <p className="mt-[clamp(0.6rem,2vh,1rem)] text-[clamp(0.95rem,2.4vh,1.1rem)] text-ink-muted">
        Çubuklar 11,8'den başlıyor; farklar küçük. Sonuç: komşu bilgisi bu veride hiçbir şey katmıyor (gerçek komşu karıştırılmıştan bile ayırt edilemiyor), modele <strong className="text-ink">eklemedik</strong>.
      </p>
    </article>
  )
}


// ---- Üç sorunun sonuçları. Kaynak: content/model_kiyasi.json (deney_model_kiyasi.py) ve content/spark.json (03_spark_gbt.py).
// İleriye kayan değerlendirme (5 deneme, Temmuz→Kasım), 8 girdi; sayılar 5 ayın ortalaması.
const MK = modelKiyasi.ortalama
const MODELLER = [
  // [json anahtarı, ekranda ad, tür]
  ['Basit: 1 saat önceki değer', 'Basit: 1 saat önceki değer', 'basit'],
  ['Basit: hücrenin olağan ortalaması', 'Basit: olağan ortalama', 'basit'],
  ['Doğrusal regresyon', 'Doğrusal regresyon', 'dogrusal'],
  ['Tek karar ağacı', 'Tek karar ağacı', 'agac'],
  ['XGBoost', 'XGBoost', 'agac'],
  ['LightGBM', 'LightGBM', 'agac'],
].map(([k, ad, tur]) => [ad, MK[k].mae, MK[k].egitim_sn, tur, MK[k]])
const model = (ad) => MODELLER.find((r) => r[0] === ad)

function OlcumNotu({ children }) {
  return (
    <div className="rounded-xl border border-night-700 px-4 py-2 text-[clamp(0.85rem,2.1vh,0.95rem)] text-ink-muted">
      {children ?? <>İleriye kayan değerlendirme: 5 deneme (Temmuz → Kasım), her ay yalnız önceki aylarla eğitildi. 8 girdi. Sayılar 5 ayın ortalaması.</>}
    </div>
  )
}

// Model adı (kod kartları kaldırıldı; KodVeAgac.jsx'te duruyor).
const ModelAdi = ({ ad, children }) => <>{children ?? ad}</>

function MaeCubuk({ satirlar, renk, max = 22, sureGoster = false }) {
  return (
    <div className="grid gap-[clamp(0.4rem,1.4vh,0.75rem)]">
      {satirlar.map(([ad, mae, sn, tur]) => (
        <div key={ad}>
          <div className="flex items-baseline justify-between text-[clamp(0.95rem,2.4vh,1.1rem)]">
            <span><ModelAdi ad={ad} /></span>
            <span><strong className="num">{f2(mae)}</strong> <span className="text-ink-muted">araç hata</span>{sureGoster && <span className="ml-3 text-ink-muted num">{sn ? `${f1(sn)} sn` : ''}</span>}</span>
          </div>
          <div className="mt-1 h-[clamp(0.6rem,1.6vh,0.9rem)] rounded bg-night-800"><div className={`h-full rounded ${renk(tur, ad)}`} style={{ width: `${(mae / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  )
}

function Soru1() {
  const xgb = model('XGBoost'), gecen = model('Basit: 1 saat önceki değer'), olagan = model('Basit: olağan ortalama')
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">SORU 1</div>
      <h2 className="mt-2 mb-[clamp(0.5rem,1.6vh,0.9rem)] text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">Makine öğrenmesi gerçekten gerekli mi?</h2>
      <OlcumNotu />
      <div className="mt-[clamp(0.6rem,2vh,1rem)] grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.8rem,2.4vh,1.25rem)]">
          <MaeCubuk max={24} satirlar={[...MODELLER.slice(0, 3), xgb]} renk={(t) => (t === 'agac' ? 'bg-ok' : t === 'dogrusal' ? 'bg-taxi' : 'bg-night-600')} />
          <p className="mt-3 text-sm text-ink-muted">Hata: tahminle gerçek arasındaki ortalama fark (MAE). Küçük olan iyi.</p>
        </div>
        <div className="grid content-start gap-3">
          <Kart baslik="Büyük yanılgılar da azalıyor" ton="text-ok">
            50 araçtan fazla yanıldığı saatler: olağan ortalamada <strong>%{f1(olagan[4].hata_50_ustu_pct)}</strong>, modelde <strong>%{f1(xgb[4].hata_50_ustu_pct)}</strong>.
            En kötü %10'luk saatlerde ortalama hata {Math.round(olagan[4].en_kotu_yuzde10_ort)} → {Math.round(xgb[4].en_kotu_yuzde10_ort)} araç.
          </Kart>
          <Kart baslik="Neden doğrusal yetmiyor?" ton="text-taxi-ink">
            Doğrusal model her girdiye tek bir çarpan veriyor. Trafik ise saate ve güne göre bambaşka davranıyor; ağaç bunu "saat 8 mi, hafta içi mi?" diye bölerek yakalıyor.
          </Kart>
        </div>
      </div>
    </article>
  )
}

function BuyukSirketKarti() {
  return (
    <div className="space-y-3">
      <div className="text-xl font-bold">Google ve Uber neden XGBoost kullanmıyor?</div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-night-700 bg-night-850 p-3">
          <div className="font-bold text-taxi-ink">Uber</div>
          <p className="mt-1 leading-snug">Varış süresi tahmininde <strong>yıllarca XGBoost</strong> kullandı (dünyanın en büyük XGBoost modellerinden biri). 2022'de derin öğrenmeye (DeepETA) geçti:</p>
          <ul className="mt-1 list-disc pl-5 text-ink-muted leading-snug">
            <li>veri o kadar büyüdü ki XGBoost'u büyütmek sürdürülemez oldu</li>
            <li>her isteğe birkaç milisaniyede cevap gerekiyor</li>
          </ul>
        </div>
        <div className="rounded-xl border border-night-700 bg-night-850 p-3">
          <div className="font-bold text-taxi-ink">Google Haritalar</div>
          <p className="mt-1 leading-snug"><strong>Grafik sinir ağı</strong> (DeepMind). Yolları birbirine bağlı bir ağ olarak görüyor; trafiğin bir yoldan ötekine geçişini öğreniyor.</p>
        </div>
      </div>
      <table className="w-full text-left">
        <thead><tr className="text-xs uppercase tracking-[0.12em] text-ink-faint"><th className="py-1" /><th>Onlarda</th><th>Bizde</th></tr></thead>
        <tbody className="[&_td]:border-t [&_td]:border-night-700 [&_td]:py-1.5 [&_td]:pr-3">
          <tr><td className="text-ink-muted">Veri</td><td>milyarlarca yolculuk, canlı akış</td><td>6 ay, 2.359 hücre, saatlik</td></tr>
          <tr><td className="text-ink-muted">Yol ağı</td><td>çok değerli</td><td>komşu bilgisi işe yaramadı</td></tr>
          <tr><td className="text-ink-muted">Hız ihtiyacı</td><td>milisaniyede milyonlarca istek</td><td>ayda bir eğitim</td></tr>
        </tbody>
      </table>
      <p className="leading-snug">Bu ölçekte ve bu tür tablo verisinde ağaç modelleri doğru araç.</p>
      <p className="text-xs text-ink-faint">Kaynak: Uber Engineering, "DeepETA: How Uber Predicts Arrival Times Using Deep Learning" (2022) · Derrow-Pinion vd., "ETA Prediction with Graph Neural Networks in Google Maps", CIKM 2021.</p>
    </div>
  )
}

function AgacAyarKarti({ xgb, lgbm }) {
  return (
    <div className="space-y-3">
      <div className="text-xl font-bold">Ağaç modellerinin eğitim ayarları</div>
    <div className="overflow-x-auto rounded-xl border border-night-700">
      <table className="w-full text-left text-base">
        <thead className="text-ink-muted"><tr><th className="px-2 py-1 font-medium">Model</th><th className="px-2 py-1 font-medium">Ayar</th><th className="px-2 py-1 font-medium">Kullanılan ağaç (5 deneme)</th></tr></thead>
        <tbody className="align-top">
          <tr className="border-t border-night-700"><td className="px-2 py-1 font-semibold">Tek ağaç</td><td className="px-2 py-1">1 ağaç, en çok 12 kat derin, yaprakta en az 200 satır</td><td className="px-2 py-1 num">1</td></tr>
          <tr className="border-t border-night-700"><td className="px-2 py-1 font-semibold">XGBoost</td><td className="px-2 py-1">ağaçlar sırayla, her biri öncekinin hatasını düzeltir; 8 kat derin</td><td className="px-2 py-1 num">{Math.min(...xgb)}–{Math.max(...xgb)}</td></tr>
          <tr className="border-t border-night-700"><td className="px-2 py-1 font-semibold">LightGBM</td><td className="px-2 py-1">aynı mantık; derinlik yerine en çok 127 yaprak</td><td className="px-2 py-1 num">{Math.min(...lgbm)}–{Math.max(...lgbm)}</td></tr>
        </tbody>
      </table>
    </div>
    <p className="leading-snug text-ink-muted">XGBoost ve LightGBM ortak: en çok 800 ağaç, öğrenme hızı 0,1 (her ağaç hatayı %10 düzeltir). <strong>Erken durdurma:</strong> eğitimin son 7 günü sınav gibi ayrılır; art arda 30 ağaç bu günlerde hatayı azaltmazsa eğitim durur, o ana kadarki en iyi ağaç sayısı kullanılır. Bu yüzden sayılar aydan aya değişir.</p>
    </div>
  )
}

function Soru2() {
  const agac = MODELLER.filter((r) => r[3] === 'agac')
  const ilk3 = agac.slice(1)
  const fark = Math.max(...ilk3.map((r) => r[1])) - Math.min(...ilk3.map((r) => r[1]))
  const AYLAR5 = Object.keys(modelKiyasi.denemeler)
  const XGB_AGAC = AYLAR5.map((a) => modelKiyasi.denemeler[a].modeller.XGBoost.agac)
  const LGBM_AGAC = AYLAR5.map((a) => modelKiyasi.denemeler[a].modeller.LightGBM.agac)
  // Hocanın önerdiği iki model (content/hoca_onerileri.json): aynı ileriye kayan düzen, aynı test satırları, ayrı koşu.
  const CB = hocaOneri.CatBoost, GWN = hocaOneri['Graph WaveNet'], SEHIR = hocaOneri['LightGBM + şehir sapması']
  const ekModeller = [
    ['CatBoost', CB.mae, CB.egitim_sn, `${Math.round(CB.egitim_sn)} sn`, CB.wape_pct],
    ['Graph WaveNet', GWN.mae, GWN.egitim_sn, `${f1(GWN.egitim_sn / 60)} dk, GPU`, GWN.wape_pct],
  ]
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">SORU 2</div>
      <h2 className="mt-2 mb-[clamp(0.5rem,1.6vh,0.9rem)] text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">Hangi karar ağacı modeli?</h2>
      <OlcumNotu />
      <div className="mt-[clamp(0.6rem,2vh,1rem)] grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.8rem,2.4vh,1.25rem)]">
          {/* Her satır: model adı | hata çubuğu | hata | eğitim süresi (deneme başına ortalama) */}
          <div className="mb-1 grid grid-cols-[13.5rem_1fr_3rem_4.5rem_6.5rem] gap-x-3 text-xs font-semibold text-ink-faint">
            <span>model</span><span className="flex items-center gap-1.5 whitespace-nowrap"><i className="h-2.5 w-2.5 rounded bg-ok" />hata (araç, 0–14)</span><span /><span className="text-right">doğruluk</span><span className="text-right">eğitim süresi</span>
          </div>
          <div className="grid gap-[clamp(0.35rem,1.3vh,0.7rem)]">
            {[...agac.map(([ad, mae, sn, , mk]) => [ad, mae, `${f1(sn)} sn`, mk.wape_pct]), 'ayrac', ...ekModeller.map(([ad, mae, , sure, w]) => [ad, mae, sure, w])].map((r) => r === 'ayrac' ? (
              <div key="ayrac" className="border-t border-night-600" />
            ) : (
              <div key={r[0]} className="grid grid-cols-[13.5rem_1fr_3rem_4.5rem_6.5rem] items-center gap-x-3">
                <div className="whitespace-nowrap text-[clamp(0.95rem,2.4vh,1.1rem)] font-semibold leading-tight"><ModelAdi ad={r[0]} /></div>
                <div className="h-[clamp(0.6rem,1.6vh,0.85rem)] rounded bg-night-800"><div className="h-full rounded bg-ok" style={{ width: `${(r[1] / 14) * 100}%` }} /></div>
                <span className="text-right text-sm num"><strong>{f2(r[1])}</strong></span>
                <span className="text-right text-sm num"><strong>%{f1(100 - r[3])}</strong></span>
                <span className="whitespace-nowrap text-right text-sm text-ink-muted num">{r[2]}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-ink-muted">
            <Atif kart={<AgacAyarKarti xgb={XGB_AGAC} lgbm={LGBM_AGAC} />} genislik={860} simge="ⓘ">Eğitim ayarları: ağaç sayısı, derinlik, erken durdurma</Atif>
          </p>
        </div>
        <div className="grid content-start gap-3">
          <Kart baslik="Hata: ikisi aynı" ton="text-ok">
            XGBoost ve LightGBM arasında <strong>{f2(fark)} araç</strong> fark var; ölçüm gürültüsü ±0,2–0,3. Tek ağaç belirgin geride.
          </Kart>
          <Kart baslik="Literatür" ton="text-signal">
            XGBoost en sık "en iyi" çıkan ağaç modeli. <Atif kart={<BuyukSirketKarti />} genislik={860} simge="ⓘ">Google ve Uber neden kullanmıyor?</Atif>
          </Kart>
        </div>
      </div>
    </article>
  )
}

function Soru3() {
  const tek = sparkKiyasi.tek_makine, sp = sparkKiyasi.spark
  const kutular = [
    ['XGBoost', 'tek bilgisayar', tek['XGBoost (tek makine)'], 'bg-ok'],
    ['XGBoost', 'Spark', sp['XGBoost (Spark)'], 'bg-taxi'],
    ['LightGBM', 'tek bilgisayar', tek['LightGBM (tek makine)'], 'bg-ok'],
    ['Spark MLlib GBT', 'Spark', sp['Spark MLlib GBT'], 'bg-taxi'],
  ]
  const maxSn = Math.max(...kutular.map((k) => k[2].egitim_sn))
  const hiz = (r) => Math.round(r.egitim_sn / tek['XGBoost (tek makine)'].egitim_sn)
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">SORU 3</div>
      <h2 className="mt-2 mb-[clamp(0.5rem,1.6vh,0.9rem)] text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">Büyük veriye ölçeklenir mi? Spark</h2>
      <OlcumNotu>
        Hepsi aynı koşulda: Haziran–Ekim ile eğit, Kasım'ı test et; aynı 8 girdi, aynı eğitim örneği (%{Math.round(tek.ornek_orani * 100)}, {(sparkKiyasi.train_rows / 1e6).toFixed(1).replace('.', ',')} M satır), test {(sparkKiyasi.test_rows / 1e6).toFixed(2).replace('.', ',')} M satır. Aynı bilgisayar (Spark yerel modda).
      </OlcumNotu>
      <div className="mt-[clamp(0.6rem,2vh,1rem)] grid gap-3 lg:grid-cols-2">
        {kutular.map(([ad, nerede, r, renk]) => (
          <div key={ad + nerede} className="rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.6rem,1.8vh,1rem)]">
            <div className="flex items-baseline justify-between">
              <div className="text-lg font-bold">{ad}</div>
              <div className={`text-sm font-semibold ${nerede === 'Spark' ? 'text-taxi-ink' : 'text-ok'}`}>{nerede}</div>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-3 text-center">
              <div><div className="text-2xl font-extrabold num">{f2(r.mae)}</div><div className="text-sm text-ink-muted">araç hata</div></div>
              <div><div className="text-2xl font-extrabold num">{f1(r.egitim_sn)}</div><div className="text-sm text-ink-muted">sn eğitim</div></div>
            </div>
            <div className="mt-2 h-2.5 rounded bg-night-800"><div className={`h-full rounded ${renk}`} style={{ width: `${(r.egitim_sn / maxSn) * 100}%` }} /></div>
          </div>
        ))}
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Kart baslik="Aynı algoritma, aynı sonuç" ton="text-ok">
          XGBoost Spark'ta <strong>{f2(sp['XGBoost (Spark)'].mae)}</strong>, tek bilgisayarda <strong>{f2(tek['XGBoost (tek makine)'].mae)}</strong> araç hata. Spark'a taşımak doğruluğu bozmuyor.
        </Kart>
        <Kart baslik="Tek bilgisayarda Spark yavaş" ton="text-warn">
          Spark'taki XGBoost ~{hiz(sp['XGBoost (Spark)'])} kat, Spark'ın kendi GBT'si ~{hiz(sp['Spark MLlib GBT'])} kat daha uzun sürdü; GBT'nin hatası da yüksek.
        </Kart>
        <Kart baslik="Spark ne zaman kazanır?" ton="text-taxi-ink">
          Veri tek bilgisayarın belleğine sığmadığında, işi birçok makineye dağıtarak. Bizim 6 aylık veri tek bilgisayara sığıyor.
        </Kart>
      </div>
    </article>
  )
}


// ---- Modelimizin sonuçları (ileriye kayan, 5 deneme). Kaynak: content/ileriye_kayan.json (deney_ileriye_kayan.py)
const HACIM_ETIKET = { '0-10': '0–10', '10-50': '10–50', '50-200': '50–200', '200-500': '200–500', '500-': '500+' }

function Sonuclar() {
  const ay = Object.entries(ileri.ileriye_kayan)
  const ort = (k) => ay.reduce((t, [, v]) => t + v.tum_ay[k], 0) / ay.length
  const maks = Math.max(...ay.map(([, v]) => v.tum_ay.profil_mae))
  const ortModel = ort('lightgbm_mae'), ortBasit = ort('profil_mae')
  const m = modelKiyasi.denemeler['2024-10'].modeller
  const basit = m['Basit: hücrenin olağan ortalaması'].hacim, model = m.LightGBM.hacim
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">SONUÇLAR</div>
      <h2 className="mt-2 mb-[clamp(0.5rem,1.6vh,0.9rem)] text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">
        Model her ayda basit tahminden <span className="text-ok">daha az yanılıyor</span>
      </h2>
      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.8rem,2.4vh,1.25rem)]">
          <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-ink-muted">
            <span className="font-semibold text-ink">Ortalama hata (araç, düşük iyi)</span>
            <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-night-600" />Basit tahmin (olağan ortalama)</span>
            <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-ok" />Modelimiz</span>
          </div>
          <div className="space-y-[clamp(0.5rem,1.6vh,0.9rem)]">
            {ay.map(([k, v]) => {
              const ad = AYLAR.find((a) => a[1] === k)?.[0] ?? k
              const t = v.tum_ay
              return (
                <div key={k} className="grid grid-cols-[5.5rem_1fr_7rem] items-center gap-3">
                  <div className="text-[clamp(1rem,2.6vh,1.2rem)] font-bold">{ad}</div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="h-[clamp(0.9rem,2.4vh,1.2rem)] rounded bg-night-600" style={{ width: `${(t.profil_mae / maks) * 85}%` }} />
                      <span className="text-sm num text-ink-muted">{f1(t.profil_mae)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-[clamp(0.9rem,2.4vh,1.2rem)] rounded bg-ok" style={{ width: `${(t.lightgbm_mae / maks) * 85}%` }} />
                      <span className="text-sm font-bold num text-ok">{f1(t.lightgbm_mae)}</span>
                    </div>
                  </div>
                  <div className="rounded-lg bg-ok/10 px-2 py-1 text-center text-sm font-bold text-ok">%{Math.round(t.iyilesme_pct)} daha az hata</div>
                </div>
              )
            })}
          </div>
          <div className="mt-3 text-sm text-ink-muted">Hata: tahminle gerçek arasındaki ortalama fark. Her ay yalnız önceki aylarla eğitilen modelle tahmin edildi (ileriye kayan, 8 girdi).</div>
        </div>
        <div className="grid content-start gap-3">
          <Kart baslik="Beş ayın ortalaması" ton="text-ok">
            Model <strong className="num">±{f1(ortModel)}</strong> araç yanılıyor, basit tahmin <strong className="num">±{f1(ortBasit)}</strong>.
            Hata <strong>%{Math.round((1 - ortModel / ortBasit) * 100)}</strong> azalıyor.
          </Kart>
          <div className="rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.7rem,2vh,1rem)]">
            <div className="mb-2 text-sm font-bold uppercase tracking-[0.15em] text-taxi-ink">Araç sayısına göre (Ekim)</div>
            <table className="w-full text-left text-[clamp(0.9rem,2.3vh,1.05rem)]">
              <thead className="text-sm text-ink-muted"><tr><th className="pb-1 font-semibold">Saatte geçen araç</th><th className="pb-1 text-right font-semibold">Basit</th><th className="pb-1 text-right font-semibold text-ok">Model</th></tr></thead>
              <tbody className="num">
                {Object.keys(model).map((b) => (
                  <tr key={b} className="border-t border-night-700/60">
                    <td className="py-0.5">{HACIM_ETIKET[b]} <span className="text-sm text-ink-faint">(%{Math.round(model[b].satir_pct)} satır)</span></td>
                    <td className="text-right text-ink-muted">±{f1(basit[b].mae)}</td>
                    <td className="text-right font-bold text-ok">±{f1(model[b].mae)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Kart baslik="Temmuz ve Kasım daha zor" ton="text-signal">
            Temmuz'da model yalnız Haziran'ı (bayram ayı) görmüştü. Kasım'da 18'inden sonra trafik ~%20 düştü. İkisinde de basit tahminin hatası da artıyor, aradaki fark korunuyor.
          </Kart>
        </div>
      </div>
    </article>
  )
}

function HataOlculeri() {
  const mk = modelKiyasi
  const o = mk.ortalama['LightGBM'], b = mk.ortalama['Basit: hücrenin olağan ortalaması']
  const r2 = (ad) => Object.values(mk.denemeler).reduce((t, d) => t + d.modeller[ad].r2, 0) / Object.keys(mk.denemeler).length
  const OLCULER = [
    ['MAE', true, 'MAE = (1/n) · Σ |gerçek − tahmin|', `Model ±${f1(o.mae)} araç · basit ±${f1(b.mae)} araç`, 'Araç cinsinden. "12" demek ortalama 12 araç yanılıyor.'],
    ['WAPE', true, 'WAPE = Σ |gerçek − tahmin| / Σ gerçek', `Model %${f1(o.wape_pct)} · basit %${f1(b.wape_pct)}`, 'Aynı hatanın yüzdesi. Her ay ve her trafik seviyesini kıyaslamak için.'],
    ['R²', false, 'R² = 1 − Σ (gerçek − tahmin)² / Σ (gerçek − ortalama)²', `Model ${f2(r2('LightGBM'))} · basit ${f2(r2('Basit: hücrenin olağan ortalaması'))}`, 'Basit tahmin bile 0,94: fark küçük, model başarısını tam olarak anlatmıyor.'],
  ]
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">HATAYI NASIL ÖLÇÜYORUZ</div>
      <h2 className="mt-2 mb-[clamp(0.6rem,2vh,1.25rem)] text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">Hata ölçüleri: hangisini, neden seçtik?</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {OLCULER.map(([ad, kullan, formul, deger, neden]) => (
          <div key={ad} className={`rounded-2xl border bg-night-850 p-[clamp(0.8rem,2.2vh,1.25rem)] ${kullan ? 'border-ok/60' : 'border-night-700'}`}>
            <div className="flex items-center justify-between">
              <div className="text-[clamp(1.4rem,3.6vh,1.9rem)] font-extrabold">{ad}</div>
              <span className={`rounded-full px-3 py-0.5 text-xs font-bold tracking-wide ${kullan ? 'bg-ok/15 text-ok' : 'bg-warn/15 text-warn'}`}>{kullan ? 'KULLANIYORUZ' : 'KULLANMIYORUZ'}</span>
            </div>
            <div className="mt-2 rounded-xl bg-night-800 px-3 py-2 text-[clamp(0.9rem,2.3vh,1.05rem)] font-semibold num">{formul}</div>
            <div className={`mt-2 text-[clamp(1rem,2.6vh,1.2rem)] font-bold num ${kullan ? 'text-ok' : 'text-ink-muted'}`}>{deger}</div>
            <div className="mt-1 text-[clamp(0.9rem,2.3vh,1.05rem)] leading-snug text-ink-muted">{neden}</div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm text-ink-muted">Hataları ayrıca trafik seviyesine göre ayırıyoruz (Sonuçlar, sağdaki tablo). 5 ayın ortalaması, ileriye kayan değerlendirme.</p>
    </article>
  )
}

export const SAYFALAR = [Amac, NedenBuYontem, Bolme, GirdiKatkisi, NeyleEgitmiyoruz, ModeliCalistir, HataOlculeri, Sonuclar, Soru1, Soru2]

export default function Ogrenci4({ slide = 0 }) {
  const Sayfa = SAYFALAR[slide] ?? SAYFALAR[0]
  return <Sayfa />
}
