/** Membaca CSV buatan aplikasi ini menjadi objek per baris. */
export function bacaCsv(teks) {
  const baris = [['']]
  let dikutip = false
  for (let i = 0; i < teks.length; i++) {
    const huruf = teks[i]
    const sel = baris.at(-1)
    if (dikutip) {
      if (huruf !== '"') sel[sel.length - 1] += huruf
      else if (teks[i + 1] === '"') sel[sel.length - 1] += teks[++i]
      else dikutip = false
    } else if (huruf === '"') dikutip = true
    else if (huruf === ',') sel.push('')
    else if (huruf === '\n') baris.push([''])
    else if (huruf !== '\r') sel[sel.length - 1] += huruf
  }
  const [kepala, ...isi] = baris.filter((sel) => sel.length > 1)
  return isi.map((sel) => Object.fromEntries(kepala.map((nama, i) => [nama, sel[i]])))
}
