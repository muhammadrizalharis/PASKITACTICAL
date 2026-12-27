import { PageBody } from '../base/Shell.tsx'
import { Card } from '../base/ui.tsx'

const LIST = 'grid list-disc gap-2 pl-5'

export function Help() {
  return (
    <PageBody title="Bantuan">
      <Card title="Penonton">
        <ul className={LIST}>
          <li>Papan skor memperbarui diri. Yang tampil hanya nilai yang sudah diumumkan panitia.</li>
          <li>Selama belum semua peserta diumumkan, peringkatnya masih sementara.</li>
          <li>Punya kertas berita acara? Cocokkan sidiknya di menu <b>Periksa</b>.</li>
        </ul>
      </Card>
      <Card title="Juri">
        <ul className={LIST}>
          <li>Aktifkan akun dengan kode dari panitia. Kodenya hanya bisa dipakai sekali.</li>
          <li>Pilih peserta, lalu tekan angkanya. Nilai langsung tersimpan, dan bisa diganti sebelum diserahkan.</li>
          <li>Bila koneksi putus, teruskan saja. Nilai disimpan di HP dan terkirim sendiri setelah tersambung. Jangan menutup atau memuat ulang halamannya selama itu.</li>
          <li>Setelah <b>Serahkan nilai</b> ditekan, lembarnya terkunci. Hanya panitia yang bisa membukanya.</li>
          <li>Anda tidak bisa melihat nilai juri lain.</li>
        </ul>
      </Card>
      <Card title="Operator">
        <ul className={LIST}>
          <li>Mendaftarkan peserta, menandai yang tidak tampil, dan mencatat pelanggaran beserta alasannya.</li>
          <li>Memantau lembar yang belum diserahkan. Isi nilainya memang tidak ditampilkan.</li>
        </ul>
      </Card>
      <Card title="Panitia">
        <ul className={LIST}>
          <li>Menyusun kategori, aspek, bobot, dan juri, lalu memulai penilaian.</li>
          <li>Membuka kunci lembar, mengumumkan nilai, mengesahkan hasil, dan mencetak berita acara.</li>
          <li>Setiap tindakan yang mengubah hasil meminta alasan, dan alasannya masuk riwayat.</li>
        </ul>
      </Card>
      <Card title="Bagaimana peringkat ditentukan">
        <ol className="grid list-decimal gap-2 pl-5">
          <li>Nilai akhir tertinggi. Dibandingkan dengan pecahan tepat, bukan angka yang sudah dibulatkan.</li>
          <li>Bila sama: pengurangan paling sedikit.</li>
          <li>Bila masih sama: nilai aspek (atau kategori) mulai dari bobot terbesar.</li>
          <li>Bila semuanya sama: peringkat dipakai bersama dan ditandai seri.</li>
        </ol>
      </Card>
    </PageBody>
  )
}
