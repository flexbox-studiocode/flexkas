# Catat di Excel, impor ke FlexKas

Buka **Excel / Rekap** dari catatan kas atau **Buku kas tim**.
Bendahara dapat mengunduh template kosong dan mengimpor. Anggota dapat
mengunduh rekap, sedangkan penyimpanan kas tetap membutuhkan akun bendahara.

## Alur bendahara

1. Unduh **template kosong** dari aplikasi agar nama anggota dan periode
   sesuai dengan kas yang sedang digunakan.
2. Isi tab **Transaksi**, satu baris untuk satu transaksi. Jangan ubah header.
3. Simpan sebagai `.xlsx`, lalu pilih **Impor catatan Excel**.
4. Periksa jumlah transaksi baru, duplikat, total masuk/keluar, saldo akhir,
   dan contoh baris pada pratinjau. Baris salah membatalkan seluruh impor.
5. Klik **Tambahkan transaksi**. Cadangan JSON sebelum impor akan diunduh.

| Kolom | Ketentuan | Contoh |
| --- | --- | --- |
| Tanggal | Wajib, tanggal Excel atau `YYYY-MM-DD`, 2000–2100 | `2026-12-11` |
| Jenis | Wajib, Pemasukan atau Pengeluaran | `Pemasukan` |
| Keterangan | Wajib, sumber/tujuan uang, maksimal 1.000 karakter | `Iuran Adit` |
| Kategori | Wajib, misalnya Iuran, Donasi, Konsumsi atau Operasional | `Iuran` |
| Nominal (Rp) | Wajib, angka bulat positif, tanpa `Rp`, titik, atau koma | `5000` |
| Anggota | Wajib untuk pemasukan Iuran. Pilih nama dari tab Anggota | `Adit` |
| Periode Iuran | Wajib untuk pemasukan Iuran. Salin kode dari tab Periode Iuran | `2026-W08` |
| Pencatat | Opsional, penanggung jawab transaksi | `Fakhri` |
| Catatan | Opsional, rincian/nomor bukti, maksimal 5.000 karakter | `Nota 001` |
| ID Transaksi | Kosongkan untuk catatan baru. Pertahankan ID pada hasil ekspor | Otomatis dari FlexKas |

`2026-W08` adalah kode jadwal FlexKas, bukan nomor minggu ISO. Lihat tanggal
mulai/selesai pada tab Periode Iuran. Pembayaran di muka tetap diarahkan ke
minggu tujuannya. Anggota dan Periode Iuran wajib diisi hanya untuk Iuran;
kosongkan periode pada transaksi lain. Jangan mengimpor saldo awal sebagai
transaksi: saldo awal kas tetap mengikuti pengaturan FlexKas.

## Penjagaan data

- Impor baru **menambahkan** transaksi, tidak mengganti riwayat, anggota,
  saldo awal, atau pengaturan iuran.
- Baris dengan ID yang sudah ada dan rincian sama dilewati. Jika rincian ID
  lama berubah, perbaiki file atau edit transaksi melalui aplikasi.
- Tanpa ID, baris yang seluruh rinciannya identik dilewati. Untuk dua
  pembayaran yang benar-benar berbeda, bedakan Catatan/nomor bukti, atau
  gunakan ID unik yang berbeda. ID boleh huruf, angka, tanda `-` dan `_`.
- Tanggal tidak valid, nominal salah, anggota/periode tidak dikenali,
  rumus pada tab Transaksi, saldo akhir negatif, dan data terlalu besar
  membatalkan impor sebelum kas disimpan. Gunakan Paste Values untuk rumus.
- Maksimal file 5 MB, 10.000 baris per impor, 20.000 transaksi total dan
  ukuran state kas 2 MB sesuai batas server. Isian yang terlalu panjang
  dapat mencapai batas lebih cepat.
- Pratinjau lama tidak dapat disimpan jika aplikasi telah memuat revision
  berbeda. Server juga menolak revision yang sudah berubah, termasuk ketika
  bendahara memakai dua perangkat sekaligus.

## Ekspor dan rekap

**Ekspor semua transaksi .xlsx** mencakup seluruh tanggal, tidak mengikuti
filter layar. Tab Transaksi memuat data dengan nominal numerik, ID asli,
anggota, periode dan catatan. Ringkasan memuat saldo awal, pemasukan,
pengeluaran dan saldo akhir. Rekap Bulanan merangkum arus kas tiap bulan.
Anggota, Periode Iuran dan Petunjuk menyediakan referensi pengisian.

Ringkasan menghitung sampai baris 10.001 atau seluruh baris ekspor jika lebih
panjang. Rekap Bulanan menyediakan tahun saat ekspor, tahun jadwal iuran,
dan tahun transaksi. Jika mencatat tahun baru yang belum ada di rekap,
impor lalu ekspor ulang untuk membuat rekap tahun tersebut.
Tab selain Transaksi tidak mengubah kas saat impor baru.

Ekspor CSV dan rekap tahunan yang sebelumnya ada tetap tersedia.
Workbook lama bertab Kas Tim dan Catatan Pembayaran masih dapat dibuka
melalui **Workbook kas format lama**. Perhatikan bahwa alur lama mengganti
seluruh data kas dan memiliki validasi/template yang berbeda.
