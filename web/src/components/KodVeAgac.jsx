import agacOrnek from '../content/agac_ornek.json'

// Öğrenci 4, slayt 9 ve 10: model adının üzerine gelince açılan kartlar.
//  - KodKarti: o modeli kıyaslamada eğiten kodun kendisi (src/04_modeling/deney_model_kiyasi.py'den, sadeleştirilmiş).
//  - AgacKarti: sitedeki LightGBM'in gerçek iki ağacı (src/04_modeling/agac_ornek.py → content/agac_ornek.json).
// Atif bileşeni kartı cloneElement ile açar ve maxYuk verir; iki kart da bunu kullanmaz, kaydırma Atif'te.

const OZ = '["hour", "day_of_week", "is_holiday", "is_school_open", "lag_1h", "lag_24h", "lag_168h", "profile_veh"]'

// Anahtarlar Ogrenci4.jsx'teki MODELLER ekran adlarıyla aynı.
export const KODLAR = {
  'Basit: 1 saat önceki değer': {
    ne: 'Model yok. Bir saat önceki sayıyı olduğu gibi tahmin ediyoruz; o saat ölçülmemişse hücrenin olağan ortalamasına dönüyoruz.',
    kod: `tahmin = test["lag_1h"].fillna(test["profile_veh"])`,
  },
  'Basit: olağan ortalama': {
    ne: 'Model yok. Hücrenin aynı gün türü ve aynı saatteki geçmiş ortalaması, tahmin olarak veriliyor. Yalnız eğitim ayları, tatiller hariç.',
    kod: `# hücre x gün türü (hafta içi/sonu) x saat için eğitim ayları ortalaması
prof = egitim[egitim["is_holiday"] == 0].groupby(
    ["GEOHASH", "is_weekend", "hour"])["y"].mean()

tahmin = test["profile_veh"]   # her satıra kendi hücresinin ortalaması`,
  },
  'Doğrusal regresyon': {
    ne: 'Her girdiye tek bir çarpan: tahmin = a1·saat + a2·gün + … + b. Eksik değerler 0 ile dolduruluyor.',
    kod: `from sklearn.linear_model import LinearRegression

lin = LinearRegression().fit(egitim[OZ].fillna(0), egitim["y"])
tahmin = lin.predict(test[OZ].fillna(0))`,
  },
  'Tek karar ağacı': {
    ne: 'Tek bir ağaç: en çok 12 kat soru, her yaprakta en az 200 satır. Hedef log1p ile eğitiliyor, tahmin expm1 ile araca çevriliyor.',
    kod: `from sklearn.tree import DecisionTreeRegressor

ag = DecisionTreeRegressor(max_depth=12, min_samples_leaf=200, random_state=42)
ag.fit(egitim[OZ].fillna(-1), np.log1p(egitim["y"]))
tahmin = np.expm1(ag.predict(test[OZ].fillna(-1)))`,
  },
  XGBoost: {
    ne: 'Ağaçlar sırayla eklenir, her yeni ağaç öncekilerin hatasını düzeltir. Eğitimin son 7 günü doğrulama: 30 ağaç üst üste iyileşmezse durur.',
    kod: `from xgboost import XGBRegressor

m = XGBRegressor(n_estimators=800, learning_rate=0.1, max_depth=8,
                 subsample=0.8, colsample_bytree=0.8,
                 tree_method="hist", random_state=42,
                 early_stopping_rounds=30)
m.fit(ogret[OZ], np.log1p(ogret["y"]),
      eval_set=[(dogrula[OZ], np.log1p(dogrula["y"]))])
tahmin = np.expm1(m.predict(test[OZ]))`,
  },
  LightGBM: {
    ne: 'XGBoost ile aynı fikir; ağacı derinlik yerine en çok 127 yaprakla sınırlar, bu yüzden daha hızlı eğitilir. Sitede çalışan model bu.',
    kod: `from lightgbm import LGBMRegressor, early_stopping

m = LGBMRegressor(n_estimators=800, learning_rate=0.1, num_leaves=127,
                  min_child_samples=200, subsample=0.8, subsample_freq=1,
                  colsample_bytree=0.8, random_state=42)
m.fit(ogret[OZ], np.log1p(ogret["y"]),
      eval_set=[(dogrula[OZ], np.log1p(dogrula["y"]))],
      callbacks=[early_stopping(30)])
tahmin = np.expm1(m.predict(test[OZ]))`,
  },
  CatBoost: {
    ne: 'Yine sırayla eklenen ağaçlar; fark, her katta aynı soruyu soran simetrik ağaç kullanması. Aynı 8 girdi, aynı erken durdurma (30 ağaç).',
    kaynak: 'deney_catboost.py',
    kod: `from catboost import CatBoostRegressor

m = CatBoostRegressor(iterations=800, learning_rate=0.1, depth=8,
                      loss_function="RMSE", random_seed=42,
                      early_stopping_rounds=30)
m.fit(ogret[OZ], np.log1p(ogret["y"]),
      eval_set=(dogrula[OZ], np.log1p(dogrula["y"])))
tahmin = np.expm1(m.predict(test[OZ]))`,
  },
  'Graph WaveNet': {
    ne: 'Ağaç değil, sinir ağı. Her saat bütün şehrin (2.359 hücre) son 24 saatine bakar: zaman blokları her hücrenin kalıbını çıkarır, graf katmanı komşu hücrelerle ve öğrendiği bağlantılarla karıştırır. Olağan ortalamadan sapmayı tahmin eder. 97.805 parametre, GPU.',
    kaynak: 'graph_wavenet.py',
    oz: 'x: son 24 saat × 2.359 hücre × 7 kanal (araç, olağan ortalama, saat sin/cos, gün, tatil, okul)',
    kod: `# hücreler arası bağlantı: komşuluk + veriden öğrenilen
A_ogrenilen = softmax(relu(E1 @ E2))

for blok in range(4):              # dilation 1, 2, 4, 8
    z = tanh(conv_a(x)) * sigmoid(conv_b(x))   # zaman
    g = gconv(z, [A_komsu, A_ogrenilen])       # graf
    x = g + x                                  # artık

sapma  = cikis(x, hedef_saat_bilgisi)          # log ölçeği
tahmin = expm1(log1p(olagan_ort) + sapma)

# eğitim: AdamW, L1 kaybı, son 7 gün doğrulama,
# 4 epoch iyileşmezse dur`,
  },
}

export function KodKarti({ ad }) {
  const k = KODLAR[ad]
  if (!k) return null
  return (
    <div className="space-y-3">
      <div className="text-xl font-bold">{ad}</div>
      <p className="leading-snug text-ink-muted">{k.ne}</p>
      <pre className="overflow-x-auto rounded-xl border border-night-700 bg-night-950 p-3 text-[0.9rem] leading-relaxed text-ink num" style={{ fontFamily: 'var(--font-mono, "JetBrains Mono", monospace)' }}>{k.kod}</pre>
      <p className="text-xs leading-snug text-ink-faint">
        <span className="num">{k.oz ?? `OZ = ${OZ}`}</span><br />
        egitim / ogret / dogrula / test: ileriye kayan her denemede o denemenin eğitim ve test ayları. Kod, <span className="num">{k.kaynak ?? 'deney_model_kiyasi.py'}</span>'den sadeleştirildi{k.kaynak === 'graph_wavenet.py' ? ' (katman tanımları ve veri hazırlığı çıkarıldı, ana akış bu)' : ' (çok çekirdek ve süre ölçümü satırları çıkarıldı)'}.
      </p>
    </div>
  )
}

// ---------------------------------------------------------------- ağaç görseli
const fm = (v) => v.toLocaleString('tr-TR', { maximumFractionDigits: 1 })
const AD = { hour: 'Saat', day_of_week: 'Haftanın günü', is_holiday: 'Tatil', is_school_open: 'Okul açık', lag_1h: '1 saat önceki', lag_24h: '24 saat önceki', lag_168h: '1 hafta önceki', profile_veh: 'Olağan ortalama' }
const etiket = (girdi, esik) => {
  if (girdi === 'hour') return `${AD[girdi]} ≤ ${Math.floor(esik)}`
  if (girdi === 'day_of_week') return `${AD[girdi]} ≤ ${Math.floor(esik)}`
  return `${AD[girdi]} ≤ ${fm(esik)}`
}

// Basit düzen: yapraklar soldan sağa eşit aralıklı, içteki düğümler çocuklarının ortasında.
function yerlestir(dugum, kat, sayac, liste, kenar) {
  if (!dugum.sol) {
    const x = sayac.n++
    liste.push({ dugum, kat, x })
    return x
  }
  const a = yerlestir(dugum.sol, kat + 1, sayac, liste, kenar)
  const b = yerlestir(dugum.sag, kat + 1, sayac, liste, kenar)
  const x = (a + b) / 2
  liste.push({ dugum, kat, x })
  kenar.push({ ust: [x, kat], alt: [a, kat + 1], yon: 'sol' }, { ust: [x, kat], alt: [b, kat + 1], yon: 'sag' })
  return x
}

function AgacCizim({ agac }) {
  const liste = [], kenar = [], sayac = { n: 0 }
  yerlestir(agac.kok, 0, sayac, liste, kenar)
  const dx = 104, dy = 66, kw = 98, kh = 40, ust = 6
  const W = sayac.n * dx, H = ust + 3 * dy + kh + 6
  const px = (x) => x * dx + dx / 2
  const py = (k) => ust + k * dy
  const birim = agac.tur === 'ilk' ? 'araç' : '%'
  const yaz = (d) => (d.alt
    ? [`${d.alt} yaprak`, agac.tur === 'ilk' ? `${fm(d.en_az)}–${fm(d.en_cok)} araç` : `${fm(d.en_az)} … ${d.en_cok > 0 ? '+' : ''}${fm(d.en_cok)} %`]
    : [`${fm(d.yaprak)} ${birim}`, ''])
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${agac.sira}. ağaç`}>
      {kenar.map((e, i) => (
        <g key={i}>
          <line x1={px(e.ust[0])} y1={py(e.ust[1]) + kh} x2={px(e.alt[0])} y2={py(e.alt[1])} stroke="var(--color-night-600)" strokeWidth="1.5" />
          <text x={(px(e.ust[0]) + px(e.alt[0])) / 2 + (e.yon === 'sol' ? -8 : 8)} y={(py(e.ust[1]) + kh + py(e.alt[1])) / 2 + 3} textAnchor={e.yon === 'sol' ? 'end' : 'start'} fontSize="10" fill="var(--color-ink-muted)">{e.yon === 'sol' ? 'evet' : 'hayır'}</text>
        </g>
      ))}
      {liste.map(({ dugum, kat, x }, i) => {
        const ic = Boolean(dugum.sol)
        const [s1, s2] = ic ? [etiket(dugum.girdi, dugum.esik), ''] : yaz(dugum)
        return (
          <g key={i}>
            <rect x={px(x) - kw / 2} y={py(kat)} width={kw} height={kh} rx="8"
              fill={ic ? 'var(--color-night-800)' : 'var(--color-night-950)'} stroke={ic ? 'var(--color-taxi)' : 'var(--color-night-600)'} strokeWidth={ic ? 1.5 : 1} strokeDasharray={ic ? '' : '4 3'} />
            <text x={px(x)} y={py(kat) + (s2 ? 17 : 24)} textAnchor="middle" fontSize={ic ? 11 : 11.5} fontWeight="700" fill="var(--color-ink)">{s1}</text>
            {s2 && <text x={px(x)} y={py(kat) + 32} textAnchor="middle" fontSize="10.5" fill={agac.tur === 'ilk' ? 'var(--color-ok)' : 'var(--color-signal)'}>{s2}</text>}
          </g>
        )
      })}
    </svg>
  )
}

export function AgacKarti() {
  const [ilk, duzeltme] = agacOrnek.agaclar
  return (
    <div className="space-y-2">
      <div className="text-xl font-bold">Ağaçların içi: sitedeki LightGBM'in gerçek iki ağacı</div>
      <p className="leading-snug text-ink-muted">
        Model {agacOrnek.agac_sayisi} ağaçtan oluşuyor; ağaç başına {ilk.yaprak_sayisi} yaprak var. Burada her ağacın yalnız ilk 3 katı görünüyor, kesik çizgili kutular aşağıda kalan dalları özetliyor (kaç yaprak, hangi değer aralığı).
      </p>
      <div className="rounded-xl border border-night-700 bg-night-850 p-3">
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
          <div className="font-bold text-ok">1. ağaç: ilk tahmin</div>
          <div className="text-sm text-ink-muted">Satır önce hücrenin olağan ortalamasına göre bir dala düşüyor; yaprak, araç sayısı tahminini veriyor.</div>
        </div>
        <AgacCizim agac={ilk} />
      </div>
      <div className="rounded-xl border border-night-700 bg-night-850 p-3">
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
          <div className="font-bold text-signal">4. ağaç: düzeltme</div>
          <div className="text-sm text-ink-muted">Bu ağaç tahmini yeniden hesaplamıyor; bir saat önceki, dünkü ve geçen haftaki sayıya bakıp mevcut tahmini yüzde olarak artırıyor ya da azaltıyor.</div>
        </div>
        <AgacCizim agac={duzeltme} />
      </div>
      <p className="text-sm leading-snug text-ink-muted">
        <strong className="text-ink">Boosting böyle çalışıyor:</strong> son tahmin, {agacOrnek.agac_sayisi} ağacın verdiği değerlerin toplamı. Boosting her ağacı öncekilerin bıraktığı hatayı düzeltmek için ekler; ağaçlar bağımsız değil, sırayla eğitilir.
      </p>
    </div>
  )
}
