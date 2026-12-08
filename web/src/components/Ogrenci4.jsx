import { Atif, GeohashKarti, KomsuHaritasi } from './GeohashGorsel.jsx'
import ileri from '../content/ileriye_kayan.json'
import komsu from '../content/komsu.json'
import ozellik from '../content/ozellik.json'
import modelKiyasi from '../content/model_kiyasi.json'
import sparkKiyasi from '../content/spark.json'
import ModeliCalistir from './ModeliCalistir.jsx'

// Öğrenci 4 paneli: kendi içeriğimiz (şablondaki yer tutucuların yerine).
// Sayfalar SAYFALAR dizisinde; yeni sayfa eklemek için diziye bir bileşen ekle.

const Kart = ({ baslik, ton = 'text-signal', children, className = '' }) => (
  <div className={`rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.8rem,2.2vh,1.25rem)] ${className}`}>
    <div className={`mb-2 text-sm font-bold uppercase tracking-[0.15em] ${ton}`}>{baslik}</div>
    <div className="text-[clamp(0.95rem,2.4vh,1.1rem)] leading-snug">{children}</div>
  </div>
)

function Amac() {
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">PANEL 4 · MAKİNE ÖĞRENMESİ</div>
      <h1 className="mt-2 text-[clamp(1.8rem,5.4vh,3rem)] font-extrabold leading-tight">Bir saat sonra trafik ne olacak?</h1>

      <p className="mt-[clamp(0.6rem,2.4vh,1.5rem)] max-w-5xl rounded-2xl border-l-4 border-taxi bg-night-850 px-6 py-[clamp(0.8rem,2.4vh,1.25rem)] text-[clamp(1.05rem,2.8vh,1.5rem)] leading-relaxed">
        İstanbul'u <strong>~0,6 × 0,9 km'lik <Atif kart={<GeohashKarti />}>geohash hücrelerine</Atif></strong> böldük. Her hücre için <strong>1 saat sonra kaç aracın geçeceğini</strong> tahmin eden bir model kuruyoruz.
      </p>

      <div className="mt-[clamp(0.6rem,2.4vh,1.5rem)] grid gap-4 lg:grid-cols-2">
        <Kart baslik="Ne yapıyoruz?">
          Önceki saatlerin trafiğinden (1 saat, 1 gün ve 1 hafta öncesi) ve takvimden (saat, gün, tatil, okul) yola çıkıp sonraki saatin araç sayısını tahmin ediyoruz.
        </Kart>
        <Kart baslik="Neden?" ton="text-taxi-ink">
          Yoğunluğu önceden bilmek trafik yönetimi ve yönlendirme gibi kararlara girdi olabilir.
        </Kart>
      </div>

    </article>
  )
}

const TERIMLER = [
  ['Geohash', 'Haritayı eşit karelere bölen kısa kod; her kare bir hücre. Bizde 2.359 hücre, her biri yaklaşık 0,6 × 0,9 km.',
    "Hücre = mahalle büyüklüğünde alan. Üstüne gel: hücreleri gör."],
  ['Hedef', 'Tahmin etmeye çalıştığımız değer: bir hücrede o saat içinde geçen araç sayısı (NUMBER_OF_VEHICLES).',
    'Her satır: bir hücre + bir saat + o saatte geçen araç sayısı.'],
  ['Özellik', 'Modelin tahmin için bakabildiği bilgiler: saat, haftanın günü, tatil mi, okul açık mı, geçmiş saatlerin araç sayısı.',
    'Hedef dışındaki her sütun.'],
  ['Lag (gecikmeli değer)', 'Aynı hücrenin k saat önceki değeri. lag_1h = 1 saat önce, lag_24h = dün aynı saat, lag_168h = geçen hafta aynı saat.',
    'Trafik kendini tekrar eder; geçmiş en iyi ipucu.'],
  ['Profil (olağan ortalama)', 'Bir hücrenin aynı gün türü (hafta içi / sonu) ve aynı saatteki ortalama araç sayısı. Yalnız eğitim aylarından.',
    '"Burada bu saatte genelde şu kadar araç olur."'],
  ['Eğitim ve test', 'Model, test edeceği aydan önceki aylarla eğitilir ve o ayı tahmin eder; sonra bir ay ileri kayar (5 deneme).',
    'Model, test ettiği aydan sonrasını hiç görmez.'],
  ['MAE', 'Ortalama mutlak hata: tahminle gerçek arasındaki farkın ortalaması, araç cinsinden. Küçük olan iyi.',
    'MAE = 11 → model ortalama 11 araç yanılıyor.'],
  ['Basit tahmin (baseline)', 'Model kurmadan yapılabilecek tahmin: "1 saat önceki değer" ya da "olağan ortalama". Modelin geçmesi gereken çıta.',
    'Model baseline\'ı geçemiyorsa kurmaya değmez.'],
]

function Terimler() {
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">PANEL 4 · BİLİNMESİ GEREKENLER</div>
      <h2 className="mt-2 mb-[clamp(0.6rem,2vh,1.25rem)] text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">Terimler</h2>
      <div className="grid gap-[clamp(0.5rem,1.6vh,1rem)] md:grid-cols-4">
        {TERIMLER.map(([t, d, o]) => (
          <div key={t} className="rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.7rem,2vh,1.1rem)]">
            <div className="text-xl font-bold text-taxi-ink">{t === 'Geohash' ? <Atif kart={<GeohashKarti />}>{t}</Atif> : t}</div>
            <p className="mt-1 text-[clamp(0.9rem,2.3vh,1.05rem)] leading-snug">{d}</p>
            <p className="mt-1.5 text-sm leading-snug text-ink-muted">{o}</p>
          </div>
        ))}
      </div>
    </article>
  )
}

const SORULAR = [
  ['1', 'Makine öğrenmesi gerçekten gerekli mi?', 'Basit tahminlere (geçen saat, olağan ortalama) ve doğrusal modele göre ne kadar kazanç var?'],
  ['2', 'Hangi karar ağacı modeli?', 'Tek ağaç, rastgele orman, XGBoost, LightGBM: literatürde en iyi kim deniyor, bizim verimizde kim çıkıyor?'],
  ['3', 'Büyük veriye ölçeklenir mi?', 'Aynı yöntemi Spark ile (dağıtık) ve tek makinede deneyip hız ve doğruluğu kıyaslıyoruz.'],
]

function Sorular() {
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">PANEL 4 · MODEL SEÇİMİ</div>
      <h2 className="mt-2 mb-[clamp(0.8rem,3vh,1.5rem)] text-[clamp(1.8rem,5vh,2.25rem)] font-extrabold leading-tight">Neden bu model? Üç soru</h2>
      <ol className="grid gap-[clamp(0.6rem,2.4vh,1.25rem)]">
        {SORULAR.map(([n, t, d]) => (
          <li key={n} className="flex items-center gap-6 rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.9rem,3vh,1.75rem)]">
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-taxi text-4xl font-extrabold text-on-taxi">{n}</span>
            <span><span className="block text-[clamp(1.4rem,4vh,1.875rem)] font-bold leading-tight">{t}</span><span className="mt-1 block text-[clamp(1rem,2.8vh,1.25rem)] text-ink-muted">{d}</span></span>
          </li>
        ))}
      </ol>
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
const YONTEMLER = [
  ['Tek kronolojik bölme', 'EEEEDT', "Trafik kıyas setlerinde standart: %70 eğitim, %10 doğrulama, %20 test.", 'Hayır', '1', '1', false],
  ['Bloklu çapraz doğrulama', 'ETEEEE', 'Her ay sırayla test; önceki ve sonraki aylar eğitim.', 'Evet', '6', '6', false],
  ['İleriye kayan (bizim)', 'EEETYY', 'Önceki aylarla eğit, sonraki ayı test et, bir ay kay.', 'Hayır', '5', '5', true],
]
const SEMA_RENK = { E: 'bg-taxi', T: 'bg-signal', D: 'bg-taxi/40', Y: 'bg-night-800 border border-night-600' }

function NedenBuYontem() {
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">PANEL 4 · LİTERATÜRDEKİ BÖLME YÖNTEMLERİ</div>
      <h2 className="mt-2 text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">Neden bu yöntem?</h2>
      <p className="mt-1 mb-[clamp(0.6rem,2vh,1rem)] text-[clamp(1.05rem,2.8vh,1.35rem)] text-ink-muted">
        Trafik düzeni zamanla değişiyor (bayram, okul). Literatür bu durumda <strong className="text-ink">ileriye kayan değerlendirmeyi</strong> öneriyor.
      </p>
      <div className="rounded-2xl border border-night-700 bg-night-850 px-5 py-[clamp(0.4rem,1.5vh,0.75rem)]">
        <table className="w-full text-left">
          <thead className="text-sm uppercase tracking-[0.12em] text-ink-muted">
            <tr className="whitespace-nowrap"><th className="py-1.5">Yöntem</th><th className="w-[12rem] pr-6">6 ay (örnek)</th><th className="pr-6">Gelecek görülür mü?</th><th>Sınanan dönem</th></tr>
          </thead>
          <tbody>
            {YONTEMLER.map(([ad, sema, acik, gelecek, donem, , biz]) => (
              <tr key={ad} className="border-t border-night-700 align-middle">
                <td className="py-[clamp(0.35rem,1.3vh,0.7rem)] pr-6">
                  <div className={`text-[clamp(1.1rem,2.9vh,1.35rem)] font-bold ${biz ? 'text-ok' : ''}`}>{ad}</div>
                  <div className="text-[clamp(0.9rem,2.3vh,1.05rem)] leading-snug text-ink-muted">{acik}</div>
                </td>
                <td className="pr-6">
                  <div className="flex gap-1">{[...sema].map((c, i) => <i key={i} className={`h-6 flex-1 rounded ${SEMA_RENK[c]}`} />)}</div>
                </td>
                <td className={`pr-6 text-[clamp(1.05rem,2.7vh,1.25rem)] font-bold ${gelecek === 'Hayır' ? 'text-ok' : 'text-warn'}`}>{gelecek}</td>
                <td className="text-[clamp(1.05rem,2.7vh,1.25rem)] font-bold num">{donem}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-[clamp(0.6rem,2vh,1rem)] rounded-2xl border-l-4 border-ok bg-night-850 px-5 py-3 text-[clamp(1rem,2.6vh,1.2rem)] leading-snug">
        Tek kronolojik bölme yalnız <strong>bir ayı</strong> sınıyor; bloklu çapraz doğrulama model test ayından <strong>sonrasını</strong> da görüyor.
        İleriye kayan ikisinin iyi yanını birleştiriyor: <strong className="text-ok">geleceği görmez, 5 dönemi sınar.</strong> 
      </p>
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
      <div className="text-xl font-bold">Olağan ortalama nedir?</div>
      <p className="leading-snug">
        Bir hücrede, <strong>aynı saatte</strong> ve <strong>aynı gün türünde</strong> (hafta içi / hafta sonu) genelde kaç araç geçtiği.
        Eğitim aylarındaki ölçümlerin ortalaması; tatil günleri hariç. Model bunu ipucu olarak kullanır: <em>"burada bu saatte genelde şu kadar araç olur."</em>
      </p>
      <div className="rounded-xl border border-night-700 p-3">
        <div className="mb-2 text-sm font-semibold text-taxi-ink">Örnek: sx7fvb hücresi, hafta içi, saat 11:00</div>
        <table className="w-full text-left text-base">
          <thead className="text-sm text-ink-muted">
            <tr><th className="py-1">Tahmin edilen ay</th><th>Ortalama alınan aylar</th><th>Ölçüm sayısı</th><th>Olağan ortalama</th></tr>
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
      <p className="leading-snug">
        <strong className="text-warn">Neden her denemede yeniden?</strong> Ekim'i tahmin ederken ortalamaya Kasım da girseydi, model geleceğin trafiğinden bilgi almış olurdu. Bu yüzden her deneme yalnız <strong>önceki aylarla</strong> hesaplıyor.
      </p>
    </div>
  )
}

function Bolme() {
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">PANEL 4 · MODELİ NASIL SINIYORUZ</div>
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

// ---- Veri nasıl bölünmüştü? (Öğrenci 1'in Parquet bölümleri) ve bizim bölmemizle etkileşimi
// Kaynak: VERI_GUNLUGU.md (6 CSV, 775,10 MB → 6 bölüm year_month=…, 67,87 MB) ve report/04_step1_panel_metrics.json (lag kontrolü)
const OK = ({ children }) => <span className="mr-2 rounded-md bg-ok/15 px-2 py-0.5 text-sm font-bold text-ok">{children}</span>

function Kutu({ ust, baslik, alt, vurgu }) {
  return (
    <div className={`flex-1 rounded-2xl border p-[clamp(0.7rem,2vh,1rem)] ${vurgu ? 'border-taxi/60' : 'border-night-700'} bg-night-850`}>
      <div className="text-xs font-semibold tracking-[0.15em] text-taxi-ink">{ust}</div>
      <div className="mt-1 text-[clamp(1rem,2.6vh,1.25rem)] font-bold leading-tight">{baslik}</div>
      <div className="mt-1 text-[clamp(0.85rem,2.1vh,1rem)] leading-snug text-ink-muted">{alt}</div>
    </div>
  )
}

function BolumSeritleri() {
  const ornek = 3 // 3. deneme: Haziran-Ağustos eğitim, Eylül test
  return (
    <div className="mt-[clamp(0.6rem,2vh,1rem)] rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.7rem,2vh,1rem)]">
      <div className="mb-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-ink-muted">
        <span className="font-semibold text-ink">Her bölüm bir ay. Örnek, 3. deneme (Eylül'ü tahmin et):</span>
        <span className="flex items-center gap-1.5"><i className={`h-3 w-3 rounded ${RENK.egitim}`} />eğitim</span>
        <span className="flex items-center gap-1.5"><i className={`h-3 w-3 rounded ${RENK.test}`} />test</span>
        <span className="flex items-center gap-1.5"><i className={`h-3 w-3 rounded ${RENK.yok} border border-night-600`} />okunmuyor</span>
      </div>
      <div className="grid grid-cols-3 gap-2 xl:grid-cols-6">
        {AYLAR.map(([ad, k], ayNo) => {
          const t = hucreTuru(ornek, ayNo)
          return (
            <div key={k} className={`rounded-lg px-3 py-2 ${RENK[t]} ${t === 'yok' ? 'border border-night-600 text-ink-faint' : 'text-on-taxi'}`}>
              <div className="whitespace-nowrap text-[0.7rem] font-semibold opacity-80 num">year_month={k}</div>
              <div className="text-base font-bold">{ad}</div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// Snappy hover kartı. Kaynak: VERI_GUNLUGU.md (775,10 MB CSV → 67,87 MB Parquet+Snappy), 01_csv_to_parquet.py (compression="snappy")
// Gerçek satırlar (ham CSV data/raw/2024-06_ibb_trafik.csv, 3 Haziran 2024, yerel saat)
const SATIRLAR = [['2024-06-03 11:00', 'sx7fvc', 77], ['2024-06-03 11:00', 'sx7fvb', 76], ['2024-06-03 12:00', 'sx7fvc', 65], ['2024-06-03 12:00', 'sx7fvb', 60]]
function SnappyKarti() {
  // Renkler Öğrenci 1'in disk/okuma slaytlarıyla aynı: CSV = warn (turuncu), Parquet = ok (yeşil)
  const cubuk = (mb, renk, yazi, ad) => (
    <div className="flex items-center gap-3">
      <div className={`w-40 shrink-0 text-sm font-semibold ${yazi}`}>{ad}</div>
      <div className="h-6 flex-1 overflow-hidden rounded-lg bg-night-800"><div className={`h-6 rounded-lg ${renk}`} style={{ width: `${(mb / 775.1) * 100}%` }} /></div>
      <div className={`w-20 shrink-0 text-right font-extrabold num ${yazi}`}>{mb.toLocaleString('tr-TR')} MB</div>
    </div>
  )
  return (
    <div className="space-y-4">
      <div className="text-xl font-bold">Snappy: hızlı sıkıştırma</div>
      <div className="space-y-2">
        {cubuk(775.1, 'bg-warn', 'text-warn', 'Ham CSV (6 ay)')}
        {cubuk(67.87, 'bg-ok', 'text-ok', 'Parquet + Snappy')}
      </div>
      <div className="grid grid-cols-[auto_1fr] gap-3 text-sm">
        <div className="rounded-xl border border-warn/50 bg-night-850 p-3">
          <div className="mb-2 font-semibold text-warn">CSV: satır satır</div>
          {SATIRLAR.map((r, i) => <div key={i} className="whitespace-nowrap font-mono text-xs leading-relaxed">{r.join(',')}</div>)}
        </div>
        <div className="rounded-xl border border-ok/50 bg-night-850 p-3">
          <div className="mb-2 font-semibold text-ok">Parquet: sütun sütun</div>
          {[['saat', SATIRLAR.map((r) => r[0].slice(11))], ['geohash', SATIRLAR.map((r) => r[1])], ['araç', SATIRLAR.map((r) => r[2])]].map(([ad, d]) => (
            <div key={ad} className="whitespace-nowrap font-mono text-xs leading-relaxed"><span className="text-ink-faint">{ad}:</span> {d.join(' ')}</div>
          ))}
        </div>
      </div>
      <ul className="list-disc space-y-1.5 pl-5 text-base leading-snug">
        <li><strong>Snappy</strong>, Google'ın geliştirdiği bir sıkıştırma yöntemi. Amacı en küçük dosya değil, <strong>hızlı sıkıştırıp hızlı açmak</strong>; okurken işlemciyi az yorar.</li>
        <li>Spark'ın Parquet dosyaları için <strong>varsayılan</strong> sıkıştırması.</li>
        <li>11 katın hepsi Snappy'den gelmiyor: Parquet aynı sütunun değerlerini yan yana saklar. Tekrar eden tarih ve geohash kodları böylece çok iyi sıkışır, Snappy bunun üstüne eklenir.</li>
      </ul>
    </div>
  )
}

function VeriBolunmesi() {
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">PANEL 4 · VERİ BÖLÜMLEME</div>
      <h2 className="mt-2 mb-[clamp(0.6rem,2vh,1rem)] text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">Veri ay ay saklanıyor, biz de ay ay sınıyoruz</h2>

      <div className="flex items-stretch gap-2">
        <Kutu ust="HAM VERİ" baslik="6 aylık CSV (775 MB)" alt="Her ay ayrı bir dosya." />
        <span className="self-center text-2xl text-taxi-ink" aria-hidden>→</span>
        <Kutu vurgu ust="VERİ BÖLÜMLEME" baslik="6 Parquet bölümü (68 MB)" alt={<>Ay bazlı bölümleme (year_month), <Atif kart={<SnappyKarti />} simge="ⓘ">Snappy sıkıştırma</Atif>: yaklaşık 11 kat küçüldü.</>} />
        <span className="self-center text-2xl text-taxi-ink" aria-hidden>→</span>
        <Kutu vurgu ust="BİZİM BÖLME" baslik="Ay ay, ileriye kayan" alt="Önceki aylarla eğit, sonraki ayı test et: bölüm sınırı ile bölme sınırı aynı." />
      </div>

      <BolumSeritleri />

      <h3 className="mt-[clamp(0.4rem,1.2vh,0.75rem)] mb-2 text-[clamp(1.05rem,2.8vh,1.25rem)] font-bold">Bölümleme modeli etkiliyor mu?</h3>
      <div className="grid gap-4 lg:grid-cols-2">
        <Kart baslik="Ay geçişleri" ton="text-ok">
          <OK>SORUN YOK</OK>Ay değişince "dün" bilgisi kopmuyor. 10 milyon satırda <strong>tek hata yok</strong>.
        </Kart>
        <Kart baslik="Süre kazancı" ton="text-ok">
          <OK>KAZANÇ</OK>Veri ay ay klasörlendiği için yalnız lazım olan ay okunuyor: <strong>7 kat hızlı</strong>.{' '}
          <a href="#ogrenci-1/4" title="Bölümleme ve okuma süresi: Öğrenci 1'in paneli" className="whitespace-nowrap text-sm font-semibold text-taxi-ink underline decoration-dotted underline-offset-4 hover:text-taxi">[Öğrenci 1 ↗]</a>
        </Kart>
      </div>
    </article>
  )
}


// ---- Modeli neyle eğitiyoruz? Gerçek bir satır: sx7fvb, 15 Ekim 2024 Salı 11:00 (model_panel)
const GIRDI_GRUPLARI = [
  ['Geçmiş trafik', 'text-taxi-ink', [['1 saat önce', '78'], ['Dün aynı saat', '56'], ['Geçen hafta aynı saat', '67']]],
  ['Takvim', 'text-taxi-ink', [['Saat', '11'], ['Gün', 'Salı'], ['Tatil', 'hayır'], ['Okul', 'açık']]],
  ['Olağan ortalama', 'text-taxi-ink', [['Bu hücre, hafta içi, saat 11', '69,1']]],
]

const ELENEN = [['2 saat önce', '68'], ['3 saat önce', '54'], ['Son 3 saat ort.', '66,7'], ['Son 24 saat ort.', '45,0'], ['Hafta sonu', 'hayır']]

function NeyleEgitiyoruz() {
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">PANEL 4 · MODELİN GİRDİLERİ</div>
      <h2 className="mt-2 mb-[clamp(0.6rem,2vh,1rem)] text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">Modeli neyle eğitiyoruz?</h2>
      <p className="mb-[clamp(0.6rem,2vh,1rem)] text-[clamp(1rem,2.6vh,1.2rem)] text-ink-muted">
        Gerçek bir satır (<strong className="text-ink">sx7fvb</strong>, <strong className="text-ink">15 Ekim 2024 Salı 11:00</strong>): soldaki 8 bilgi tahmin anında <strong className="text-ink">zaten biliniyor</strong>, model sağdakini tahmin ediyor.
      </p>
      <div className="flex items-stretch gap-3">
        <div className="grid flex-1 gap-3 md:grid-cols-2">
          {GIRDI_GRUPLARI.map(([baslik, ton, satirlar]) => (
            <div key={baslik} className="rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.7rem,2vh,1rem)]">
              <div className={`mb-2 flex items-baseline justify-between gap-2 text-sm font-bold uppercase tracking-[0.15em] ${ton}`}>
                <span>{baslik}</span>
              </div>
              <div className={satirlar.length > 4 ? 'grid grid-cols-2 gap-x-5' : ''}>
              {satirlar.map(([ad, v]) => (
                <div key={ad} className="flex justify-between border-b border-night-700/60 py-[clamp(0.1rem,0.6vh,0.25rem)] text-[clamp(0.95rem,2.4vh,1.1rem)] last:border-0">
                  <span className="text-ink-muted">{ad}</span><strong className="num">{v}</strong>
                </div>
              ))}
              </div>
            </div>
          ))}
          <div className="rounded-2xl border border-dashed border-warn/50 bg-night-850 p-[clamp(0.7rem,2vh,1rem)]">
            <div className="mb-2 text-sm font-bold uppercase tracking-[0.15em] text-warn">Eledik</div>
            <div className="grid grid-cols-2 gap-x-5">
            {ELENEN.map(([ad, v]) => (
              <div key={ad} className="flex justify-between border-b border-night-700/60 py-[clamp(0.1rem,0.6vh,0.25rem)] text-[clamp(0.95rem,2.4vh,1.1rem)] last:border-0">
                <span className="text-ink-muted">{ad}</span><strong className="num text-ink-muted">{v}</strong>
              </div>
            ))}
            </div>
          </div>
        </div>
        <span className="self-center text-4xl text-taxi-ink" aria-hidden>→</span>
        <div className="flex w-[clamp(11rem,22vw,16rem)] flex-col justify-center rounded-2xl border-2 border-signal/70 bg-night-850 p-5 text-center">
          <div className="text-sm font-bold uppercase tracking-[0.15em] text-signal">Hedef</div>
          <div className="mt-1 text-ink-muted">11:00'da gerçekte</div>
          <div className="text-6xl font-extrabold num">74</div>
          <div className="text-ink-muted">araç geçti</div>
        </div>
      </div>
    </article>
  )
}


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
  const min = -0.45, max = 0.65
  const X = (v) => ((v - min) / (max - min)) * 100
  const renk = (c) => (ASIL.includes(c) ? 'bg-ok' : GEREKSIZ.includes(c) ? 'bg-warn' : 'bg-taxi')
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">PANEL 4 · GİRDİLERİN KATKISI</div>
      <h2 className="mt-2 text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">Hangi girdi ne kadar işe yarıyor?</h2>
      <p className="mt-1 mb-[clamp(0.5rem,1.6vh,0.9rem)] text-[clamp(0.95rem,2.4vh,1.1rem)] text-ink-muted">
        Her girdiyi tek tek çıkarıp modeli yeniden eğittik: <strong className="text-ink">Haziran–Eylül ile eğitip Ekim'i test ettik</strong> (canlı denemedeki ayrımla aynı). Çubuk: o girdi olmadan hata <strong className="text-ink">kaç araç arttı</strong>.
      </p>
      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.7rem,2vh,1rem)]">
          <div className="relative">
            <div className="absolute inset-y-0 rounded bg-night-700/40" style={{ left: `${X(-GURULTU)}%`, width: `${X(GURULTU) - X(-GURULTU)}%` }} />
            <div className="absolute inset-y-0 w-px bg-ink-faint" style={{ left: `${X(0)}%` }} />
            {sira.map((c) => {
              const v = o.cikarinca_fark[c]
              return (
                <div key={c} className="relative flex h-[clamp(1.35rem,3.6vh,1.85rem)] items-center">
                  <div className="absolute h-[60%] rounded" style={{ left: `${X(Math.min(0, v))}%`, width: `${Math.max(0.4, Math.abs(X(v) - X(0)))}%` }}>
                    <div className={`h-full rounded ${renk(c)}`} />
                  </div>
                  <span className="absolute whitespace-nowrap text-sm" style={v >= 0 ? { right: `${100 - X(0) + 1}%` } : { left: `${X(0) + 1}%` }}>
                    {OZ_AD[c]} <strong className="num">{Math.abs(v) < 0.005 ? '0,00' : `${v > 0 ? '+' : ''}${f2(v)}`}</strong>
                  </span>
                </div>
              )
            })}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
            <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-ok" />gürültü bandının üstünde</span>
            <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-taxi" />bantta, ama kalıyor</span>
            <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-warn" />gereksiz, atıyoruz</span>
            <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-night-700" />gri bant: ±{f1(GURULTU)} ölçüm gürültüsü</span>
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
  const cekilis = o.komsusuz_mae - o.kontrol_mae
  const bilgi = o.kontrol_mae - o.komsulu_mae
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">PANEL 4 · DENEYİP ELEDİĞİMİZ</div>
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
            Anlamsız sütun eklemek bile hatayı <strong className="text-warn num">{f2(cekilis)}</strong> düşürdü (ağaçların rastgele sütun çekilişi değişti).
            Komşu bilgisinin gerçek katkısı yalnız <strong className="text-ok num">{f2(bilgi)}</strong> araç.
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
  ['Rastgele orman (%20 örnek)', 'Rastgele orman (%20)', 'agac'],
  ['XGBoost', 'XGBoost', 'agac'],
  ['LightGBM', 'LightGBM', 'agac'],
].map(([k, ad, tur]) => [ad, MK[k].mae, MK[k].egitim_sn, tur, MK[k]])
const model = (ad) => MODELLER.find((r) => r[0] === ad)
const ayMae = (ay, k) => modelKiyasi.denemeler[ay].modeller[k].mae

function OlcumNotu({ children }) {
  return (
    <div className="rounded-xl border border-night-700 px-4 py-2 text-[clamp(0.85rem,2.1vh,0.95rem)] text-ink-muted">
      {children ?? <>İleriye kayan değerlendirme: 5 deneme (Temmuz → Kasım), her ay yalnız önceki aylarla eğitildi. 8 girdi. Sayılar 5 ayın ortalaması.</>}
    </div>
  )
}

function MaeCubuk({ satirlar, renk, max = 22, sureGoster = false }) {
  return (
    <div className="grid gap-[clamp(0.4rem,1.4vh,0.75rem)]">
      {satirlar.map(([ad, mae, sn, tur]) => (
        <div key={ad}>
          <div className="flex items-baseline justify-between text-[clamp(0.95rem,2.4vh,1.1rem)]">
            <span>{ad}</span>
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
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">PANEL 4 · SORU 1</div>
      <h2 className="mt-2 mb-[clamp(0.5rem,1.6vh,0.9rem)] text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">Makine öğrenmesi gerçekten gerekli mi?</h2>
      <OlcumNotu />
      <div className="mt-[clamp(0.6rem,2vh,1rem)] grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.8rem,2.4vh,1.25rem)]">
          <MaeCubuk max={24} satirlar={[...MODELLER.slice(0, 3), xgb]} renk={(t) => (t === 'agac' ? 'bg-ok' : t === 'dogrusal' ? 'bg-taxi' : 'bg-night-600')} />
          <p className="mt-3 text-sm text-ink-muted">Hata: tahminle gerçek arasındaki ortalama fark (MAE). Küçük olan iyi.</p>
        </div>
        <div className="grid content-start gap-3">
          <Kart baslik="Evet, gerekli" ton="text-ok">
            Model, "1 saat önceki değer" tahmininin hatasını <strong>yarıya</strong> indiriyor ({f1(gecen[1])} → {f1(xgb[1])} araç).
            Olağan ortalamaya göre <strong>%{Math.round((1 - xgb[1] / olagan[1]) * 100)}</strong> daha az hata.
          </Kart>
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

function Soru2() {
  const agac = MODELLER.filter((r) => r[3] === 'agac')
  const ilk3 = agac.slice(1)
  const fark = Math.max(...ilk3.map((r) => r[1])) - Math.min(...ilk3.map((r) => r[1]))
  const sonDort = (k) => ['2024-08', '2024-09', '2024-10', '2024-11'].reduce((t, a) => t + ayMae(a, k), 0) / 4
  const maxSn = Math.max(...agac.map((r) => r[2]))
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">PANEL 4 · SORU 2</div>
      <h2 className="mt-2 mb-[clamp(0.5rem,1.6vh,0.9rem)] text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">Hangi karar ağacı modeli?</h2>
      <OlcumNotu />
      <div className="mt-[clamp(0.6rem,2vh,1rem)] grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.8rem,2.4vh,1.25rem)]">
          <div className="mb-2 flex flex-wrap gap-x-5 text-sm text-ink-muted">
            <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-ok" />hata (araç, 0–14)</span>
            <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-taxi" />eğitim süresi (sn)</span>
          </div>
          <div className="grid gap-[clamp(0.5rem,1.8vh,1rem)]">
            {agac.map(([ad, mae, sn]) => (
              <div key={ad} className="grid grid-cols-[8.5rem_1fr_5.5rem] items-center gap-x-3 gap-y-1">
                <div className="row-span-2 text-[clamp(0.95rem,2.4vh,1.1rem)] font-semibold leading-tight">{ad}</div>
                <div className="h-[clamp(0.6rem,1.6vh,0.85rem)] rounded bg-night-800"><div className="h-full rounded bg-ok" style={{ width: `${(mae / 14) * 100}%` }} /></div>
                <span className="text-sm num"><strong>{f2(mae)}</strong> araç</span>
                <div className="h-[clamp(0.6rem,1.6vh,0.85rem)] rounded bg-night-800"><div className="h-full rounded bg-taxi" style={{ width: `${(sn / maxSn) * 100}%` }} /></div>
                <span className="text-sm text-ink-muted num">{f1(sn)} sn</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-ink-muted">Rastgele orman bellek yüzünden verinin %20'siyle eğitildi. Süreler <strong>eğitim</strong> süresi: model ayda bir eğitiliyor, 20 saniye sorun değil; seçimi doğruluğa göre yapıyoruz.</p>
        </div>
        <div className="grid content-start gap-3">
          <Kart baslik="Hata: üçü aynı" ton="text-ok">
            Orman, XGBoost ve LightGBM arasında <strong>{f2(fark)} araç</strong> fark var; ölçüm gürültüsü ±0,2–0,3. Tek ağaç belirgin geride.
          </Kart>
          <Kart baslik="Veri az: orman, veri çok: boosting" ton="text-signal">
            Yalnız Haziran'la eğitilen Temmuz denemesinde orman {f1(ayMae('2024-07', 'Rastgele orman (%20 örnek)'))}, boosting {f1(ayMae('2024-07', 'XGBoost'))} araç.
            2+ ayla eğitilen Ağustos–Kasım'da boosting önde: XGBoost {f2(sonDort('XGBoost'))}, LightGBM {f2(sonDort('LightGBM'))}, orman {f2(sonDort('Rastgele orman (%20 örnek)'))}.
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
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">PANEL 4 · SORU 3</div>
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
function Sonuclar() {
  const ay = Object.entries(ileri.ileriye_kayan)
  const ort = (k) => ay.reduce((t, [, v]) => t + v.tum_ay[k], 0) / ay.length
  return (
    <article>
      <div className="text-sm font-semibold tracking-[0.2em] text-taxi-ink">PANEL 4 · SONUÇLAR</div>
      <h2 className="mt-2 mb-[clamp(0.5rem,1.6vh,0.9rem)] text-[clamp(1.6rem,4.6vh,2.25rem)] font-extrabold leading-tight">Modelimiz testte ne kadar tutturdu?</h2>
      <OlcumNotu>İleriye kayan değerlendirme, LightGBM, 8 girdi. Her ay yalnız önceki aylarla eğitilen modelle tahmin edildi.</OlcumNotu>
      <div className="mt-[clamp(0.6rem,2vh,1rem)] grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="rounded-2xl border border-night-700 bg-night-850 p-[clamp(0.8rem,2.4vh,1.25rem)]">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-night-700 text-sm text-ink-muted">
                <th className="pb-2 font-semibold">Ay</th>
                <th className="pb-2 text-right font-semibold">Gerçekte</th>
                <th className="pb-2 pl-6 text-right font-semibold text-ok">Model dedi</th>
                <th className="pb-2 pl-6 font-semibold text-ok">Model hata payı</th>
                <th className="pb-2 pl-6 font-semibold">Basit tahmin hata payı</th>
              </tr>
            </thead>
            <tbody className="text-[clamp(1rem,2.6vh,1.2rem)] [&_td]:whitespace-nowrap">
              {ay.map(([k, v]) => {
                const ad = AYLAR.find((a) => a[1] === k)?.[0] ?? k
                const t = v.tum_ay
                const wape = t.model_wape_pct ?? (t.lightgbm_mae / t.gercek_ort) * 100
                const pwape = t.profil_wape_pct ?? (t.profil_mae / t.gercek_ort) * 100
                return (
                  <tr key={k} className="border-b border-night-700/50 last:border-0">
                    <td className="py-[clamp(0.35rem,1.2vh,0.6rem)] pr-4 font-bold">{ad}</td>
                    <td className="text-right num">{Math.round(t.gercek_ort)} araç</td>
                    <td className="pl-6 text-right num">{t.model_tahmin_ort != null ? <strong className="text-ok">{Math.round(t.model_tahmin_ort)} araç</strong> : <span className="text-ink-faint">…</span>}</td>
                    <td className="pl-6 num"><strong className="text-ok">±{Math.round(t.lightgbm_mae)} araç</strong> <span className="text-ink-muted">(±%{Math.round(wape)})</span></td>
                    <td className="pl-6 text-ink-muted num">±{Math.round(t.profil_mae)} araç (±%{Math.round(pwape)})</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="mt-3 text-sm text-ink-muted">Bir hücreden bir saatte geçen araç; ayın bütün ölçülmüş saatlerinin ortalaması (~1,7 milyon satır). Hata payı: her saatte tahmin ile gerçek arasındaki farkın ortalaması; yüzde, bu farkların toplamının gerçek araç toplamına oranı (WAPE). Her ay, yalnız önceki aylarla eğitilen modelle tahmin edildi.</p>
        </div>
        <div className="grid content-start gap-3">
          <Kart baslik="Ortalama" ton="text-ok">
            Saatte ortalama <strong>{Math.round(ort('gercek_ort'))} araç</strong> geçen bir hücrede bir saat sonrasını <strong>±{f1(ort('lightgbm_mae'))} araç</strong> hatayla tahmin ediyoruz. Basit tahmin ±{f1(ort('profil_mae'))} araç yanılıyor.
          </Kart>
          <Kart baslik="Her ay geçiyor" ton="text-taxi-ink">
            5 denemenin hepsinde model basit tahminden %{f1(Math.min(...ay.map(([, v]) => v.tum_ay.iyilesme_pct)))}–{f1(Math.max(...ay.map(([, v]) => v.tum_ay.iyilesme_pct)))} daha az hata yapıyor.
          </Kart>
          <Kart baslik="Temmuz ve Kasım daha zor" ton="text-signal">
            Temmuz'u yalnız Haziran'la (bayram ayı) eğitilen model tahmin etti. Kasım'da 18'inden sonra bütün hücrelerde ~%20 düşüş var. Basit tahminin hatası da bu aylarda artıyor; modelin farkı korunuyor.
          </Kart>
        </div>
      </div>
    </article>
  )
}

export const SAYFALAR = [Amac, VeriBolunmesi, Bolme, NedenBuYontem, GirdiKatkisi, NeyleEgitiyoruz, NeyleEgitmiyoruz, Sonuclar, ModeliCalistir, Sorular, Soru1, Soru2, Soru3, Terimler]

export default function Ogrenci4({ slide = 0 }) {
  const Sayfa = SAYFALAR[slide] ?? SAYFALAR[0]
  return <Sayfa />
}
