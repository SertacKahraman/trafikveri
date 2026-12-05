// KALIP: kendi ekibinin bilgisini buraya yaz. Ad ve numara boşken "Öğrenci N" görünür.
export const MEMBERS = [
  { name: '', no: '' }, // Öğrenci 1
  { name: '', no: '' }, // Öğrenci 2
  { name: '', no: '' }, // Öğrenci 3
  { name: '', no: '' }, // Öğrenci 4
  { name: '', no: '' }, // Öğrenci 5
]

export const STUDENTS = MEMBERS.map((m, i) => ({ n: i + 1, role: `Öğrenci ${i + 1}`, name: m.name || `Öğrenci ${i + 1}`, no: m.no }))
