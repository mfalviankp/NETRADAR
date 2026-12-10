# Persiapan rilis NETRADAR v1.0.0

## Perubahan

- Pengaturan retensi 7, 14, atau 30 hari terhubung ke background writer. Dashboard menampilkan kondisi database dan antrean. Pembersihan manual dan hapus semua riwayat memerlukan konfirmasi serta header aksi.
- Pembersihan dijalankan terpisah dari kolektor dan diserialisasi dengan batch penulisan. Hapus semua riwayat membuang batch yang masih antre setelah transaksi penghapusan berhasil. Alert aktif di memori mengikuti siklus hidupnya dan telemetri baru tetap dikumpulkan.
- Dashboard menerapkan tema dari pengaturan tersimpan. Mode Sistem mengikuti perubahan preferensi OS.
- Peluncur PowerShell menjalankan frontend statis bersama API di loopback. Dockerfile mengemas frontend, dengan kolektor berjalan native di Windows.

## Hasil verifikasi

- 77 tes backend lulus, termasuk pengujian pengaturan atomik, siklus hidup alert, freshness dengan interval maksimum, guard HTTP/WebSocket, serta pemeliharaan SQLite sementara melalui API.
- TypeScript dan build Vite lulus. Lint lulus dengan 8 peringatan yang sudah ada. Vite melaporkan satu chunk JavaScript di atas 500 kB.
- Browser lokal menampilkan koneksi WebSocket, opsi retensi 7/14/30 hari, database siap, writer aktif, ukuran database, jumlah record, dan pilihan tema. Pengamatan browser bersifat baca saja.
- Tes Chrome pada Windows memakai profil sementara dan alert sintetis. Browser melaporkan event `show` untuk alert kritis. Tes juga memeriksa pencegahan replay saat snapshot awal dan restart engine, penapisan warning, penanganan pemulihan, serta penolakan pengiriman tanpa izin.
- GitHub Actions berhasil membangun image frontend Docker dan memuat halaman serta aset JavaScript dari port loopback.
- Runner Windows berhasil mendaftarkan pemicu logon, menjalankan aksi Task Scheduler sesuai permintaan, dan memeriksa health API serta halaman dashboard. Tes peluncur lokal dengan SQLite sementara juga memverifikasi shutdown writer. Task Scheduler pada perangkat pengguna perlu dikonfigurasi jika fitur startup saat login akan digunakan.

[Hasil verifikasi GitHub Actions](https://github.com/mfalviankp/NETRADAR/actions/workflows/verify-release.yml)
