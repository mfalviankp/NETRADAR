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
- Audit source notifikasi memeriksa sinkronisasi pengaturan tersimpan dan pencegahan replay ketika snapshot awal diterima, koneksi kembali aktif, atau identitas engine berganti. Pengiriman notifikasi OS dan izin browser belum diuji langsung.
- Build image Docker belum diverifikasi karena perintah Docker tidak tersedia pada host. Startup saat login belum didaftarkan karena akan mengubah konfigurasi Windows. Peluncur lulus uji HTTP frontend, health, settings, status SQLite, dan shutdown writer dengan port loopback yang dialokasikan khusus untuk uji serta data sementara.

## Publikasi

Versi frontend dan API sudah diselaraskan ke 1.0.0. Catatan ini disiapkan di checkout lokal. Sebelum publikasi, verifikasi build image Docker di host yang memiliki Docker, verifikasi pemicu startup saat login bila akan dipakai, dan uji notifikasi desktop pada profil browser yang memang dipakai untuk pengujian.
