# Foto bukti transaksi

Setiap anggota dapat membuka **Foto bukti** pada setiap transaksi di Buku kas tim,
aktivitas terakhir, atau laporan. Setelah menyimpan transaksi baru, dialog
bukti juga terbuka. Unggah bersifat opsional: transaksi tetap berhasil dicatat
jika tidak ada foto atau jika unggahan gagal. Pilih foto, periksa pratinjau,
lalu klik **Simpan foto**. Unggahan berikutnya mengganti satu foto sebelumnya.
Anggota lain dapat membuka **Lihat bukti** setelah login.

JPEG, PNG, dan WebP didukung; foto HEIC perlu diubah menjadi JPEG lebih dulu.
Foto asli maksimal 10 MB dan 20 megapiksel. Browser memperkecil foto hingga
1.800 piksel dan maksimal 2 MB sebelum mengunggah. Server memvalidasi isi
gambar, memperkecil ulang, menghapus metadata, dan menyimpan JPEG.
Jika tulisan pada nota menjadi kurang jelas, ambil foto lebih dekat.

API memerlukan sesi anggota untuk membaca foto. Anggota dapat mengunggah, mengganti, atau menghapus bukti transaksi yang
dialokasikan ke namanya sendiri melalui memberId. Fakhri dapat mengelola
semua transaksi. Transaksi tanpa alokasi anggota hanya dapat dikelola Fakhri.
Nominal kas tetap hanya dapat diubah bendahara. Bukti hanya dilayani jika ID transaksi
masih ada di kas. Tidak ada URL gambar publik atau file gambar dalam Git.
Menghapus foto tidak mengubah nominal maupun status iuran.

## Penyimpanan VPS

Deploy ulang image API dan web dari commit fitur ini. Compose menambahkan
volume **flexkas-receipts** pada `/app/.local-data/receipts`. Direktori dimiliki
user `node` pada image. Jika menjalankan API di luar Compose, atur
`RECEIPTS_DIR` ke direktori privat yang persisten dan dapat ditulis user API.
Jangan memetakannya sebagai direktori public nginx.

Cadangkan volume gambar bersama database PostgreSQL. Backup SQL, JSON,
CSV, dan Excel **tidak menyertakan foto**. Gambar dihubungkan melalui ID
transaksi; saat memulihkan data, pertahankan ID dan pulihkan volume gambar
yang sama. Jangan menjalankan `docker compose down -v`, karena dapat menghapus
volume database dan foto. Pada instalasi yang sudah ada, pastikan volume baru
berhasil dipasang sebelum mengizinkan unggahan.

Bukti transaksi yang dihapus dari kas tidak dapat dibuka melalui API. File
lamanya tetap disimpan di volume untuk keperluan pemulihan; penghapusan file
arsip perlu dilakukan operator sesuai kebijakan retensi tim. Satu foto dibatasi
2 MB, tetapi pemakaian disk total tetap perlu dipantau operator VPS.
