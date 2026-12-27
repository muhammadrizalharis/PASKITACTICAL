// Dijalankan sebelum halaman digambar, supaya tidak berkedip saat dibuka.
// Pilihannya disimpan oleh src/base/theme.ts. Bawaannya terang, karena HP juri sering dipakai di lapangan terbuka.
document.documentElement.dataset.tema = localStorage.getItem('tema') ?? 'terang'
