// Eğitilmiş ağaç modelini (LightGBM) tarayıcıda çalıştırır.
// Dosyalar src/04_modeling/site_modeli.py ile üretilir: public/data/model/
//   agaclar.json  her ağaç: f (girdi no), t (eşik), l/r (sol/sağ çocuk; negatifse yaprak), d (boşsa sola mı), v (yaprak değeri)
//   hucreler.json hücre listesi + saat takvimi;  y.bin Uint16 araç sayısı (65535 = ölçüm yok);  profil.bin Float32 olağan ortalama

const BASE = import.meta.env?.BASE_URL ?? "./"
const YOK = 65535
let yukleme = null

export function modelYukle() {
  yukleme ??= (async () => {
    const al = (ad) => fetch(`${BASE}data/model/${ad}`).then((r) => { if (!r.ok) throw new Error(`${ad}: ${r.status}`); return r })
    const [agac, hucre, y, profil] = await Promise.all([
      al('agaclar.json').then((r) => r.json()),
      al('hucreler.json').then((r) => r.json()),
      al('y.bin').then((r) => r.arrayBuffer()),
      al('profil.bin').then((r) => r.arrayBuffer()),
    ])
    return { ...agac, ...hucre, y: new Uint16Array(y), profil: new Float32Array(profil) }
  })()
  return yukleme
}

// Bir satırın ham tahmini: her ağacın yaprağını bul, değerleri topla (model log1p ölçeğinde öğrendi).
export function agacTopla(agaclar, x) {
  let top = 0
  for (const a of agaclar) {
    if (a.f.length === 0) { top += a.v[0]; continue }
    let n = 0
    while (n >= 0) {
      const v = x[a.f[n]]
      n = Number.isNaN(v) ? (a.d[n] ? a.l[n] : a.r[n]) : v <= a.t[n] ? a.l[n] : a.r[n]
    }
    top += a.v[-n - 1]
  }
  return top
}

// Her ağacın bu satıra katkısı (yaprak değeri). Toplamı agacTopla ile aynı; animasyon için ağaç ağaç gösterilir.
export function agacKatkilari(agaclar, x) {
  return agaclar.map((a) => {
    if (a.f.length === 0) return a.v[0]
    let n = 0
    while (n >= 0) {
      const v = x[a.f[n]]
      n = Number.isNaN(v) ? (a.d[n] ? a.l[n] : a.r[n]) : v <= a.t[n] ? a.l[n] : a.r[n]
    }
    return a.v[-n - 1]
  })
}

// Hücre c, saat k için girdiler (Python'daki sırayla). Ölçülmemiş saat: olağan ortalamayla doldurulur.
export function girdiler(m, c, k) {
  const n = m.saat_sayisi
  const prof = (j) => m.profil[c * 48 + m.is_weekend[j] * 24 + m.hour[j]]
  const yf = (j) => { const v = m.y[c * n + j]; return v === YOK ? prof(j) : v }
  const f = Math.fround
  return [m.hour[k], m.day_of_week[k], m.is_holiday[k], m.is_school_open[k], f(yf(k - 1)), f(yf(k - 24)), f(yf(k - 168)), f(prof(k))]
}

// Bir günün 24 saati: gerçek, model tahmini, olağan ortalama. gun = Kasım'ın kaçıncı günü (1..30).
export function gunuTahminEt(m, c, gun) {
  const n = m.saat_sayisi
  const t0 = performance.now()
  const saatler = []
  for (let s = 0; s < 24; s++) {
    const k = m.gecmis + (gun - 1) * 24 + s
    const x = girdiler(m, c, k)
    const ham = m.y[c * n + k]
    saatler.push({ saat: m.hour[k], gercek: ham === YOK ? null : ham, tahmin: Math.max(0, Math.expm1(agacTopla(m.agaclar, x))), olagan: x[7] })
  }
  const olc = saatler.filter((r) => r.gercek !== null)
  const mae = (k) => (olc.length ? olc.reduce((t, r) => t + Math.abs(r[k] - r.gercek), 0) / olc.length : NaN)
  return { saatler, modelHata: mae('tahmin'), olaganHata: mae('olagan'), sure: performance.now() - t0, olcum: olc.length }
}
