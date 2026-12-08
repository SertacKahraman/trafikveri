// Kasım 2024: sitedeki modelin (web/src/lib/agacModel.js, tarayıcıdakiyle aynı kod) her hücre x her saat
// tahmini ile gerçek değerini yazar, sonra farkları aralıklara göre sayar.
//
// Çalıştırma (repo kökünden):  node src/04_modeling/kasim_tahmin_tablosu.mjs
// Çıktılar:
//   data/processed/kasim_tum_tahminler.csv     tüm hücre-saatler (Excel 1.048.576 satırdan fazlasını açamaz)
//   report/04_kasim_buyuk_hatalar.csv           yalnız %100+ yanılınan satırlar (Excel'de açılır)
//   report/04_kasim_hata_dagilimi.txt           aralık tabloları
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const KOK = process.cwd()
const { girdiler, agacTopla } = await import(pathToFileURL(path.join(KOK, 'web/src/lib/agacModel.js')).href)
const dir = path.join(KOK, 'web/public/data/model')
const oku = (f) => fs.readFileSync(path.join(dir, f))
const agac = JSON.parse(oku('agaclar.json'))
const hucre = JSON.parse(oku('hucreler.json'))
const yb = oku('y.bin'), pb = oku('profil.bin')
const m = { ...agac, ...hucre,
  y: new Uint16Array(yb.buffer, yb.byteOffset, yb.length / 2),
  profil: new Float32Array(pb.buffer, pb.byteOffset, pb.length / 4) }
const ilce = Object.fromEntries(m.hucreler) // hucreler.json: [[geohash, ilçe], ...]
const YOK = 65535
const n = m.saat_sayisi, C = m.hucreler.length

// Aralıklar: yüzde hata = |tahmin - gerçek| / gerçek x 100 ; araç farkı = |tahmin - gerçek|
const YUZDE = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400, 500, 600, 700, 800]
const ARAC = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400, 500, 600, 700, 800]
const kovaAdi = (sinirlar, v, birim) => {
  let alt = 0
  for (const s of sinirlar) { if (v < s) return `${birim === '%' ? '%' : ''}${alt}-${s}${birim === '%' ? '' : ' araç'}`; alt = s }
  return `${birim === '%' ? '%' : ''}${alt}+${birim === '%' ? '' : ' araç'}`
}
const kovaListesi = (sinirlar, birim) => [...sinirlar.map((s, i) => kovaAdi(sinirlar, (i ? sinirlar[i - 1] : 0), birim)), kovaAdi(sinirlar, 1e12, birim)]

fs.mkdirSync(path.join(KOK, 'data/processed'), { recursive: true })
const tum = fs.openSync(path.join(KOK, 'data/processed/kasim_tum_tahminler.csv'), 'w')
const buyuk = fs.openSync(path.join(KOK, 'report/04_kasim_buyuk_hatalar.csv'), 'w')
const BASLIK = 'hucre,ilce,tarih_saat,gercek,tahmin,fark,mutlak_fark,yuzde_hata,yuzde_araligi,arac_araligi\n'
fs.writeSync(tum, '﻿' + BASLIK); fs.writeSync(buyuk, '﻿' + BASLIK)

const yuzdeSay = {}, aracSay = {}, yuzdeHucre = {}
let olcumYok = 0, gercekSifir = 0, toplam = 0, satirlar = []
for (let c = 0; c < C; c++) {
  const gh = m.hucreler[c][0]
  satirlar = []
  for (let k = m.gecmis; k < n; k++) {
    const y = m.y[c * n + k]
    const p = Math.round(Math.max(0, Math.expm1(agacTopla(m.agaclar, girdiler(m, c, k)))))
    if (y === YOK) { olcumYok++; satirlar.push(`${gh},${ilce[gh] ?? ''},${m.yerel[k]}:00,,${p},,,,ölçüm yok,ölçüm yok`); continue }
    toplam++
    const fark = p - y, mf = Math.abs(fark)
    const ak = kovaAdi(ARAC, mf, 'arac'); aracSay[ak] = (aracSay[ak] || 0) + 1
    let yk = 'gerçek 0', yh = ''
    if (y === 0) gercekSifir++
    else {
      const r = mf / y * 100; yh = r.toFixed(1); yk = kovaAdi(YUZDE, r, '%')
      ;(yuzdeHucre[yk] ??= {})[gh] = ((yuzdeHucre[yk] ??= {})[gh] || 0) + 1
    }
    yuzdeSay[yk] = (yuzdeSay[yk] || 0) + 1
    const satir = `${gh},${ilce[gh] ?? ''},${m.yerel[k]}:00,${y},${p},${fark},${mf},${yh},${yk},${ak}`
    satirlar.push(satir)
    if (y > 0 && mf / y >= 1) fs.writeSync(buyuk, satir + '\n')
  }
  fs.writeSync(tum, satirlar.join('\n') + '\n')
}
fs.closeSync(tum); fs.closeSync(buyuk)

// ---------------------------------------------------------------- tablolar
const cikti = []
const yaz = (s = '') => { cikti.push(s); console.log(s) }
const tablo = (baslik, sayac, kovalar, ek) => {
  yaz(baslik)
  yaz('aralık            saat sayısı     pay   birikimli')
  let bir = 0
  for (const k of kovalar) {
    const v = sayac[k] || 0; bir += v
    yaz(`${k.padEnd(16)} ${String(v).padStart(11)}  %${(v / toplam * 100).toFixed(2).padStart(6)}  %${(bir / toplam * 100).toFixed(2).padStart(6)}${ek ? '   ' + ek(k) : ''}`)
  }
  yaz()
}
yaz(`Sitedeki model (LightGBM, ${m.agaclar.length} ağaç, eğitim ${m.egitim.join(', ')}), test ayı ${m.test}`)
yaz(`${C} hücre x ${n - m.gecmis} saat = ${C * (n - m.gecmis)} hücre-saat; ölçülen ${toplam}, ölçüm yok ${olcumYok} (İBB yayınlamamış ya da kesinti), gerçeği 0 olan ${gercekSifir}`)
yaz()
const enCok = (k) => Object.entries(yuzdeHucre[k] || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g, s]) => `${g} ${ilce[g] ?? ''} (${s})`).join(', ')
tablo('YÜZDE HATA  (|tahmin - gerçek| / gerçek)  — en sık görülen 3 hücre', yuzdeSay, [...kovaListesi(YUZDE, '%'), 'gerçek 0'], enCok)
tablo('ARAÇ FARKI  (|tahmin - gerçek|)', aracSay, kovaListesi(ARAC, 'arac'))
fs.writeFileSync(path.join(KOK, 'report/04_kasim_hata_dagilimi.txt'), '﻿' + cikti.join('\n'), 'utf8')
