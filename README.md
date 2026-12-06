# MYROOTS Dashboard dan Kanban

Prototipe data dummy untuk peninjauan internal. Dari folder repositori, jalankan perintah berikut dengan Node.js 22 atau lebih baru.

```powershell
npm.cmd start
```

Buka http://localhost:4173. Alur demo memakai satu browser dan satu tab. Gunakan alamat yang sama saat kembali agar browser membaca data terakhir yang disimpan.

- Browser bersih mulai dengan 3 aktif, 1 terlambat, 1 selesai.
- Tambah tugas bertenggat kemarin, lalu pindah ke Selesai. Angka berubah menjadi 4/2/1 lalu 3/1/2.
- Muat ulang halaman. Angka dan kartu harus tetap sama.
- Tanggal tenggat memakai kalender WIB. Stok dan HR tampil sebagai pratinjau.

Jalankan uji lokal dengan `npm.cmd test`.