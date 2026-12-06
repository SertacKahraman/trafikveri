import { useState } from 'react'
import d from '../content/ogrenci2.json'

const fmt = (v, dec = 0) =>
  v == null ? '—' : Number(v).toLocaleString('tr-TR', { minimumFractionDigits: dec, maximumFractionDigits: dec })

function Tabs({ value, onChange, options }) {
  return (
    <div className="inline-flex flex-wrap rounded-xl bg-night-800 p-1">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            value === v ? 'bg-taxi text-on-taxi shadow-sm' : 'text-ink-muted hover:text-ink'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

function Not({ children }) {
  return (
    <p className="mt-5 border-l-4 border-taxi pl-4 text-base leading-relaxed text-ink-muted">
      {children}
    </p>
  )
}

/* ---------------- SLAYT 0: YAPISAL DENETİM & 4 GİZLİ SORUN ---------------- */
function YapisalDenetim() {
  const s1 = d.step1
  const s2 = d.step2
  const s3 = d.step3
  const s4 = d.step4

  const checks = [
    ['NULL', '0'],
    ['Tekrar Kayıt', '0'],
    ['Mantık Hatası', '0'],
    ['MIN_SPEED = 0', `${fmt(s1.logic.zero_min_speed)} kayıt`],
  ]

  const issues = [
    [
      '01',
      'Sistemik & Kısmi Kesintiler',
      `${s2.systemic_outages.missing_hours} tam + ${s4.cleaning_rules.partial_hours_flagged} kısmi saat`,
      'Haziran (72s) ve Ağustos (23s) kesintileri ile 9 gizli düşük kapsamlı saat.',
      'text-danger',
    ],
    [
      '02',
      'Örtük Panel Eksikleri (MNAR)',
      `${fmt(s2.panel_completeness.active_hours_implicit_missing_cells)} hücre (%${fmt(s2.panel_completeness.active_hours_implicit_missing_pct, 2)})`,
      'Aktif saatlerdeki boşluklar rastgele değil; gece 03:00’te ve kırsalda yoğun.',
      'text-warn',
    ],
    [
      '03',
      'GPS Sıçramaları & Düşük Örneklem',
      `${fmt(s3.thresholds.max_gt_180.count)} kayıt > 180 km/s`,
      `Tavan ${s1.logic.global_max_speed_max} km/s (max) ve ${s1.logic.global_avg_speed_max} km/s (ort.); tek araçlı ölçüm 3,7× oynak.`,
      'text-signal',
    ],
    [
      '04',
      'İl Dışı Sınır Taşması',
      `${s1.outside_summary.geohash_count} hücre · %${fmt(s4.cleaning_rules.removed_outside_istanbul_pct, 2)}`,
      `${fmt(s4.cleaning_rules.removed_outside_istanbul_rows)} satır İstanbul sınırının ${fmt(s1.outside_summary.min_km_outside, 1)}–${fmt(s1.outside_summary.max_km_outside, 1)} km dışında.`,
      'text-taxi-ink',
    ],
  ]

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.2em] text-taxi-ink">VERİ KALİTESİ VE TEMİZLEME</div>
      <h1 className="mt-2 text-4xl font-extrabold leading-tight">
        <span className="num">NULL = 0</span> — Ama Veri Gerçekten Temiz mi?
      </h1>

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-muted">
        {checks.map(([label, val]) => (
          <span key={label} className="inline-flex items-center gap-1.5">
            <span className="font-bold text-ok">✓</span>
            <span>{label}:</span>
            <strong className="text-ink num">{val}</strong>
          </span>
        ))}
      </div>

      <div className="mt-6 divide-y divide-night-700 rounded-2xl border border-night-700 bg-night-850">
        {issues.map(([no, title, stat, desc, tone]) => (
          <div key={no} className="grid items-center gap-x-6 gap-y-1 px-6 py-4 md:grid-cols-[42px_1.2fr_1fr_1.6fr]">
            <span className={`text-lg font-extrabold num ${tone}`}>{no}</span>
            <span className="font-bold text-ink">{title}</span>
            <span className={`font-bold num ${tone}`}>{stat}</span>
            <span className="text-sm text-ink-muted">{desc}</span>
          </div>
        ))}
      </div>

      <Not>
        Standart şema kontrolleri kusursuz görünse de, derin uzamsal-zamansal denetim <strong>4 kritik gizli kalite sorunu</strong> ortaya çıkardı.
      </Not>
    </article>
  )
}

/* ---------------- SLAYT 1: SİSTEMİK VE KISMİ SAAT KESİNTİLERİ ---------------- */
const MONTH_TICKS = [
  [0, 'Haz'],
  [30, 'Tem'],
  [61, 'Ağu'],
  [92, 'Eyl'],
  [122, 'Eki'],
  [153, 'Kas'],
]

function KesintiAnalizi() {
  const [tab, setTab] = useState('timeline')
  const days = d.step2.daily_coverage
  const sys = d.step2.systemic_outages
  const partialHours = d.step4.cleaning_rules.partial_hours
  const [hoverIdx, setHoverIdx] = useState(24)
  const activeDay = days[hoverIdx] || days[0]

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.2em] text-taxi-ink">ZAMANSAL KESİNTİ DENETİMİ</div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-extrabold">Sistemik ve Gizli Kısmi Kesintiler</h2>
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            ['timeline', `183 Günlük Takvim (${sys.missing_hours}s)`],
            ['partial', `${partialHours.length} Gizli Kısmi Saat`],
          ]}
        />
      </div>

      <div className="mt-5 rounded-2xl border border-night-700 bg-night-850 p-6">
        {tab === 'timeline' ? (
          <>
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-ink-muted">
                <span>Beklenen: <strong className="text-ink num">{fmt(sys.expected_hours)}s</strong></span>
                <span>Aktif: <strong className="text-ok num">{fmt(sys.active_hours)}s</strong></span>
                <span>Tam Kesinti: <strong className="text-danger num">{sys.missing_hours}s (%{fmt(sys.missing_hours_pct, 2)})</strong></span>
              </div>
              <span className="text-xs font-semibold text-ink-muted num">
                {activeDay.date} · {activeDay.present_hours}/24 saat · ort. {fmt(activeDay.avg_active_geohashes, 0)} hücre
              </span>
            </div>

            <svg
              viewBox="0 0 915 155"
              className="w-full overflow-visible"
              role="img"
              aria-label="183 günlük saat kapsam grafiği"
              onMouseLeave={() => setHoverIdx(24)}
            >
              {[0, 12, 24].map((h) => {
                const y = 122 - (h / 24) * 102
                return (
                  <g key={h}>
                    <line x1="0" x2="915" y1={y} y2={y} stroke="currentColor" className="text-night-700" strokeDasharray="3 4" />
                    <text x="-6" y={y + 4} textAnchor="end" className="fill-ink-faint text-[9px]">{h}s</text>
                  </g>
                )
              })}
              {days.map((day, i) => {
                const x = i * 5
                const h = (day.present_hours / 24) * 102
                const y = 122 - h
                const isFull = day.present_hours === 0
                const isPart = day.present_hours > 0 && day.present_hours < 24
                const isHover = i === hoverIdx
                const fill = isFull
                  ? 'fill-danger'
                  : isPart
                    ? 'fill-warn'
                    : isHover
                      ? 'fill-ink'
                      : 'fill-taxi/70'
                return (
                  <g key={day.date} onMouseEnter={() => setHoverIdx(i)} className="cursor-pointer">
                    {isFull ? (
                      <rect x={x} y={20} width={3.6} height={102} rx={1} className="fill-danger/25 stroke-danger/70" strokeWidth={0.6} />
                    ) : (
                      <rect x={x} y={y} width={3.6} height={h} rx={1} className={fill} />
                    )}
                  </g>
                )
              })}
              {MONTH_TICKS.map(([idx, lbl]) => (
                <text key={lbl} x={idx * 5 + 4} y={142} className="fill-ink-muted text-[11px] font-semibold">{lbl}</text>
              ))}
            </svg>

            <div className="mt-5 flex flex-wrap gap-x-8 gap-y-2 border-t border-night-700 pt-4 text-sm">
              <span><strong className="text-danger">14 Haz:</strong> 24 saat (tam gün)</span>
              <span><strong className="text-danger">25–26 Haz:</strong> 48 saat (2 tam gün)</span>
              <span><strong className="text-warn">7–10 Ağu akşamları:</strong> 23 saat (17:00–23:00)</span>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-ink-muted">
              Takvimde var görünüp aktif hücre sayısı normalin çok altına düşen{' '}
              <strong className="text-ink num">{partialHours.length} saat</strong> ({fmt(d.step4.after_cleaning.partial_hour_rows)} satır){' '}
              <code className="text-xs">is_partial_hour</code> ile işaretlendi:
            </p>
            <div className="mt-5 grid gap-y-3 gap-x-8 sm:grid-cols-3">
              {partialHours.map((ts, idx) => (
                <div key={ts} className="flex items-baseline justify-between border-b border-night-700 pb-2 text-sm">
                  <span className="font-bold text-warn num">0{idx + 1}</span>
                  <span className="font-mono font-semibold text-ink">{ts}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <Not>
        <strong>Neden eksik?</strong> Resmi İBB kesinti duyurusu veya elektrik kesintisi yok; kaynak taraflı veri akışı kesintisi. Tam bloklar uydurulmadı, kısmi saatler bayraklanıp gecikmelerde maskelendi.
      </Not>
    </article>
  )
}

/* ---------------- SLAYT 2: MNAR KANITI (SAAT & İLÇE) ---------------- */
function MnarKaniti() {
  const [tab, setTab] = useState('hour')
  const hours = d.step2.missing_by_hour
  const [hoverHour, setHoverHour] = useState(3)
  const activeH = hours[hoverHour] || hours[3]

  const topMissing = d.step2.top10_missing_districts.filter((r) => r.DISTRICT !== 'Il Siniri Disi').slice(0, 5)
  const topComplete = [...d.step2.top5_complete_districts].reverse()

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.2em] text-taxi-ink">EKSİK SATIRLARIN NEDENİ</div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-extrabold">Araç Geçmeyen Bölgelerin Satırı Yok — Neden? <span className="text-taxi-ink">(MNAR)</span></h2>
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            ['hour', 'Kanıt 1: Gece vs. Gündüz'],
            ['district', 'Kanıt 2: Kırsal vs. Merkez'],
          ]}
        />
      </div>

      <p className="mt-2 text-sm text-ink-muted">
        Bir saatte bir bölgeden <strong>hiç GPS’li araç geçmezse</strong> o satır tabloya yazılmıyor (<span className="num">338.674</span> satır, <span className="num">%3,20</span>). Bunun arıza değil <strong>araç yokluğu</strong> olduğunun iki kanıtı:
      </p>

      <div className="mt-4 rounded-2xl border border-night-700 bg-night-850 p-6">
        {tab === 'hour' ? (
          <>
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-ink-muted">
                <span>Gece yarısı zirve: <strong className="text-danger num">03:00 (%7,55)</strong></span>
                <span>Gündüz en düşük: <strong className="text-ok num">14:00 (%2,11)</strong></span>
                <span>Gece / Gündüz: <strong className="text-taxi-ink num">3,5× daha fazla eksik</strong></span>
              </div>
              <span className="rounded-lg bg-night-800 px-3 py-1 text-xs font-semibold text-ink num">
                Saat {String(activeH.hour).padStart(2, '0')}:00 → %{fmt(activeH.missing_pct, 2)} eksik ({fmt(activeH.missing_cells)} hücre)
              </span>
            </div>

            <svg viewBox="0 0 820 220" className="w-full overflow-visible" role="img" aria-label="24 saatlik eksik hücre oranı grafiği">
              {/* Gece (01:00–05:00) vurgulu arka plan bandı */}
              <rect x={44 + 1 * 31.5 - 3} y={14} width={5 * 31.5 + 2} height={172} rx={8} className="fill-warn/10" />
              <text x={44 + 3.5 * 31.5} y={29} textAnchor="middle" className="fill-warn text-[11px] font-bold">
                Gece (01:00–05:00)
              </text>

              {/* Y ekseni çizgileri (%0 - %8) */}
              {[0, 2, 4, 6, 8].map((v) => {
                const y = 186 - (v / 8) * 148
                return (
                  <g key={v}>
                    <line x1={40} x2={804} y1={y} y2={y} stroke="currentColor" className="text-night-700" strokeDasharray={v === 0 ? undefined : '3 4'} />
                    <text x={32} y={y + 4} textAnchor="end" className="fill-ink-faint text-[11px] font-medium">
                      %{v}
                    </text>
                  </g>
                )
              })}

              {/* 24 saatlik çubuklar */}
              {hours.map((h) => {
                const x = 44 + h.hour * 31.5
                const barH = (h.missing_pct / 8) * 148
                const y = 186 - barH
                const isNight = h.hour >= 1 && h.hour <= 5
                const isSel = h.hour === hoverHour
                const fill = isSel ? 'fill-danger' : isNight ? 'fill-warn' : 'fill-taxi/75'
                const showVal = isSel || h.hour === 3 || h.hour === 14
                return (
                  <g key={h.hour} onMouseEnter={() => setHoverHour(h.hour)} onClick={() => setHoverHour(h.hour)} className="cursor-pointer">
                    <rect x={x} y={y} width={22} height={barH} rx={4} className={`${fill} transition-opacity hover:opacity-100`} />
                    {showVal && (
                      <text
                        x={x + 11}
                        y={y - 6}
                        textAnchor="middle"
                        className={`text-[11px] font-bold ${h.hour === 14 && !isSel ? 'fill-ok' : 'fill-danger'}`}
                      >
                        %{fmt(h.missing_pct, 1)}
                      </text>
                    )}
                    <text
                      x={x + 11}
                      y={204}
                      textAnchor="middle"
                      className={`text-[11px] ${isSel ? 'fill-ink font-bold' : 'fill-ink-faint'}`}
                    >
                      {String(h.hour).padStart(2, '0')}
                    </text>
                  </g>
                )
              })}
            </svg>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-night-700 pt-3 text-xs text-ink-faint">
              <span>X ekseni: Günün saati (00:00 → 23:00) · Çubuk üzerine gelerek detayı gör</span>
              <span className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-warn/85" />Gece (01:00–05:00)</span>
                <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-taxi/70" />Diğer saatler</span>
              </span>
            </div>
          </>
        ) : (
          <div className="grid gap-8 md:grid-cols-2">
            <div>
              <div className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-danger">Az Trafikli / Kırsal İlçeler (Çok Eksik)</div>
              <div className="space-y-3.5">
                {topMissing.map((r) => (
                  <div key={r.DISTRICT}>
                    <div className="flex justify-between text-sm">
                      <span className="font-semibold">{r.DISTRICT}</span>
                      <span className="font-bold text-danger num">%{fmt(r.missing_pct, 2)}</span>
                    </div>
                    <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-night-800">
                      <div className="h-full rounded-full bg-danger/85" style={{ width: `${(r.missing_pct / 12) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-ok">Yoğun Merkez İlçeler (Neredeyse Tam)</div>
              <div className="space-y-3.5">
                {topComplete.map((r) => (
                  <div key={r.DISTRICT}>
                    <div className="flex justify-between text-sm">
                      <span className="font-semibold">{r.DISTRICT}</span>
                      <span className="font-bold text-ok num">%{fmt(r.missing_pct, 3)}</span>
                    </div>
                    <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-night-800">
                      <div className="h-full rounded-full bg-ok" style={{ width: `${Math.max(4, (r.missing_pct / 0.05) * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-xs text-ink-muted">
                Şile (<span className="num">%11,71</span>) ile Bahçelievler (<span className="num">%0,020</span>) arasında <strong className="text-ink num">585×</strong> fark var.
              </p>
            </div>
          </div>
        )}
      </div>

      <Not>
        <strong>Sonuç (MNAR = Rastgele Olmayan Eksiklik):</strong> Gece 03:00’te Şile’de satır olmaması arıza değil, <strong>yolda araç olmamasıdır</strong>. Araç yokken hız ölçülemez; bu boşlukları ortalamayla doldurmak boş yolu yoğun gösterir.
      </Not>
    </article>
  )
}

/* ---------------- SLAYT 3: TEMİZLEME HATTI (ÖNCESİ / SONRASI) ---------------- */
const TIER_META = {
  HIGH: ['Yüksek Güvenilirlik (HIGH)', 'bg-ok'],
  LOW_SAMPLE: ['Düşük Örneklem (≤ 5 araç)', 'bg-warn'],
  CLIPPED: ['Hız Kırpılmış (GPS Sıçrama)', 'bg-signal'],
  PARTIAL_HOUR: ['Kısmi Kesinti Saati', 'bg-danger/80'],
  LOW_SAMPLE_AND_CLIPPED: ['Düşük Örneklem + Kırpılmış', 'bg-danger'],
}

function TemizlemeHatti() {
  const [tab, setTab] = useState('compare')
  const s4 = d.step4
  const b = s4.before_cleaning
  const a = s4.after_cleaning

  const compRows = [
    ['Toplam Kayıt', fmt(b.rows), fmt(a.rows), `İl dışı 47 hücre (-${fmt(s4.cleaning_rules.removed_outside_istanbul_rows)}) çıkarıldı · İstanbul kapsamı`],
    ['MAX_SPEED Tavanı', `${b.max_speed_max} km/s`, `${a.max_speed_max} km/s`, `255 = tünel/köprü GPS sıçraması (8-bit tavan) · ${fmt(a.clipped_rows)} kayıt kırpıldı`],
    ['AVG_SPEED Tavanı', `${b.avg_speed_max} km/s`, `${a.avg_speed_max} km/s`, 'Tek araçlı GPS sıçraması · otoyol ortalama sınırı'],
    ['MIN_SPEED Tabanı', `${b.min_speed_min} km/s`, `${a.min_speed_min} km/s`, '8 adet sıfır hız kaydı 1 km/s tabanına çekildi'],
    ['Ortalama Hız', `${fmt(b.avg_speed_mean, 2)} km/s`, `${fmt(a.avg_speed_mean, 2)} km/s`, 'Şehir hız dağılımı bozulmadan uç gürültü temizlendi'],
    ['Ortalama Araç', fmt(b.veh_mean, 2), fmt(a.veh_mean, 2), `Araç sayısı ve zaman akışı korundu · ${s4.num_columns} sütun (${fmt(s4.output_parquet_size_mb, 1)} MB)`],
  ]

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.2em] text-taxi-ink">TEMİZLEME VE BAYRAKLAMA</div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-extrabold">Temizleme Hattı: Öncesi ve Sonrası</h2>
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            ['compare', 'Öncesi → Sonrası Tablo'],
            ['tiers', '5 Kalite Katmanı (%90,6 HIGH)'],
          ]}
        />
      </div>

      <div className="mt-5 rounded-2xl border border-night-700 bg-night-850 p-6">
        {tab === 'compare' ? (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-night-700 text-xs uppercase tracking-[0.12em] text-ink-faint">
                <th className="pb-3 pr-4">Metrik</th>
                <th className="pb-3 pr-4">Ham Veri</th>
                <th className="pb-3 pr-4">Temiz Veri</th>
                <th className="pb-3">Uygulanan Kural / Etki</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-night-700/70">
              {compRows.map(([m, before, after, note]) => (
                <tr key={m}>
                  <td className="py-3 pr-4 font-semibold">{m}</td>
                  <td className="py-3 pr-4 text-ink-muted num">{before}</td>
                  <td className="py-3 pr-4 font-bold text-taxi-ink num">{after}</td>
                  <td className="py-3 text-ink-muted">{note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="space-y-4">
            {s4.quality_tiers.map((t) => {
              const [label, color] = TIER_META[t.quality_tier] || [t.quality_tier, 'bg-taxi']
              return (
                <div key={t.quality_tier} className="grid items-center gap-3 md:grid-cols-[260px_1fr_180px]">
                  <span className="text-sm font-semibold">{label}</span>
                  <div className="h-3.5 overflow-hidden rounded-full bg-night-800">
                    <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(2, t.pct)}%` }} />
                  </div>
                  <span className="text-right text-sm font-bold num">
                    %{fmt(t.pct, 2)} <span className="text-xs font-normal text-ink-muted">({fmt(t.rows)})</span>
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <Not>
        <strong>Neden silmedik, kırptık?</strong> Satır silmek o saatteki araç sayısını ve zaman sürekliliğini bozar; kırpma (<em>winsorization</em>) ile gürültü törpülendi, ham hızlar <code className="text-xs">RAW_*</code> sütunlarında korundu.
      </Not>
    </article>
  )
}

/* ---------------- SLAYT 4: 3 SENARYOLU IMPUTATION BENCHMARK ---------------- */
function ImputationKarari() {
  const bm = d.step4.imputation_benchmarks

  const scenarios = [
    ['MCAR · %2 Rastgele Maskeleme', bm.mcar_random_2pct],
    ['48 Saatlik Blok Kesinti (15–16 Eki)', bm.block_outage_48h],
    ['Gece & Kırsal (MNAR, 00–05)', bm.mnar_night_rural],
  ]

  const maxAll = Math.max(...scenarios.map(([, s]) => s.veh_a_mae))

  return (
    <article>
      <div className="text-xs font-bold tracking-[0.2em] text-taxi-ink">IMPUTATION TESTİ VE NİHAİ KARAR</div>
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-3xl font-extrabold">Neden Sentetik Satır Eklemedik?</h2>
        <span className="text-sm font-semibold text-ink-muted">Araç Sayısı Tahmin Hatası (MAE · araç / hücre·saat)</span>
      </div>

      <div className="mt-5 rounded-2xl border border-night-700 bg-night-850 p-6">
        <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-sm bg-ink-faint/60" />Yöntem A · İlçe × Saat Ortalaması</span>
          <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-sm bg-taxi" />Yöntem B · Hücre × Gün Tipi × Saat Medyanı</span>
        </div>

        <div className="divide-y divide-night-700">
          {scenarios.map(([title, s]) => {
            const aVal = s.veh_a_mae
            const bVal = s.veh_b_mae
            const imp = s.veh_mae_improvement_pct
            return (
              <div key={title} className="grid items-center gap-4 py-4 md:grid-cols-[260px_1fr_110px]">
                <div>
                  <div className="text-sm font-bold">{title}</div>
                  <div className="text-xs text-ink-faint num">{fmt(s.test_rows)} test satırı</div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-night-800">
                      <div className="h-full rounded-full bg-ink-faint/60" style={{ width: `${(aVal / maxAll) * 100}%` }} />
                    </div>
                    <span className="w-24 text-right text-xs text-ink-muted num">{fmt(aVal, 1)} araç</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-night-800">
                      <div className="h-full rounded-full bg-taxi" style={{ width: `${(bVal / maxAll) * 100}%` }} />
                    </div>
                    <span className="w-24 text-right text-xs font-bold text-taxi-ink num">{fmt(bVal, 1)} araç</span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="inline-block rounded-lg bg-ok/15 px-2.5 py-1 text-xs font-extrabold text-ok num">
                    -%{fmt(imp, 1)}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <Not>
        Hücre medyanı (Yöntem B) araç yoğunluğu tahmininde <strong>%65–%85</strong> daha düşük hata verse de bu test yalnızca yöntem kıyaslamasıdır; MNAR (araç yokluğu) ve kaynak kesintisi nedeniyle temiz veriye <strong>0 sentetik satır</strong> eklendi.
      </Not>
    </article>
  )
}

export const SAYFALAR = [
  'Yapısal Denetim: NULL = 0 ama Temiz mi?',
  'Sistemik ve Gizli Kısmi Kesintiler',
  'Araç Geçmeyen Bölgelerin Satırı Yok (MNAR)',
  'Temizleme Hattı ve Kalite Katmanları',
  '3 Senaryolu Imputation Testi ve Karar',
]

export default function Ogrenci2({ slide = 0 }) {
  return (
    <>
      {slide === 0 && <YapisalDenetim />}
      {slide === 1 && <KesintiAnalizi />}
      {slide === 2 && <MnarKaniti />}
      {slide === 3 && <TemizlemeHatti />}
      {slide === 4 && <ImputationKarari />}
    </>
  )
}
