// Proje 9 — Şehir Trafik ve GPS Büyük Veri Analizi ekip listesi
export const MEMBERS = [
  { name: 'Sertaç Kahraman', no: '233311083' }, // Öğrenci 1
  { name: 'Sertaç Kahraman', no: '233311083' }, // Öğrenci 2
  { name: 'Ahmet Çalışıcı', no: '233311042' },  // Öğrenci 3
  { name: 'Hamza Başkan', no: '233311134' },    // Öğrenci 4
  { name: 'Buğra Can Salar', no: '223311146' }, // Öğrenci 5
]

export const STUDENTS = MEMBERS.map((m, i) => ({
  n: i + 1,
  role: `Öğrenci ${i + 1}`,
  name: m.name || `Öğrenci ${i + 1}`,
  no: m.no,
}))
