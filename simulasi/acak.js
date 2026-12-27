/** Pembangkit acak berbenih, supaya simulasi selalu menghasilkan angka yang sama di komputer mana pun. */
export function pembangkit(benih) {
  let keadaan = benih >>> 0
  /** Bilangan pecahan 0 sampai kurang dari 1 (mulberry32). */
  function pecahan() {
    keadaan = (keadaan + 0x6d2b79f5) >>> 0
    let t = keadaan
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
  return {
    pecahan,
    /** Bilangan bulat 0 sampai kurang dari `batas`. */
    bulat: (batas) => Math.floor(pecahan() * batas),
    /** Sebaran normal, dari jumlah dua belas bilangan acak. Dipilih karena hasilnya tidak bergantung pada Math.log. */
    normal(tengah, sebaran) {
      let jumlah = -6
      for (let i = 0; i < 12; i++) jumlah += pecahan()
      return tengah + sebaran * jumlah
    },
  }
}
