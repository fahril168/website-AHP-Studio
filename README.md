# AHP Studio — Super Decisions Web Modeler

Aplikasi Sistem Pendukung Keputusan (SPK) metode **Analytic Hierarchy Process (AHP)** berbasis web statis (**HTML + CSS + Vanilla JS**, tanpa build step atau `node_modules`) bergaya **Super Decisions**, dilengkapi kanvas modeler **Goal → Kriteria → Alternatif**, kalkulator perbandingan berpasangan **4-mode (`Matrix`, `Questionnaire`, `Graphical`, `Verbal`)**, serta parser **Group AHP (AIJ)** & **Strict Data Cleaning** untuk kuesioner Google Form.

## Cara Menjalankan
- **Langsung di Browser (Offline)**: Klik dua kali [index.html](index.html) untuk membukanya langsung di Chrome/Edge. Preset studi kasus *Pemilihan Aplikasi Ojek Online Mahasiswa TI UHO Angkatan 2024* langsung termuat otomatis.
- **Via Server Lokal (Opsional)**: Jalankan `python -m http.server 8080` di dalam folder `ahp-studio/`, lalu buka `http://localhost:8080`.

## 7 Modul Workspace
1. **Model Builder**: Kanvas cluster interaktif (`goal`, `kriteria`, `alternatives`) dengan tambah/edit/hapus node langsung dan *Node Inspector* di sisi kanan.
2. **Pairwise & Ratings**: Kalkulator perbandingan berpasangan 4-mode (`Matrix` dengan arah panah `←`/`↑` persis Super Decisions, `Questionnaire`, `Graphical`, `Verbal`) + `Ratings Mode` skala 1–5 + *Inconsistency Helper*.
3. **Dashboard & Synthesis**: Ringkasan hasil akhir (5 kartu KPI pastel, *Radar Profil Alternatif*, *Kontribusi Kriteria*, *Skor per Kriteria*, tabel *Synthesis* Ideals/Normals/Raw).
4. **Sensitivity Lab**: *Dynamic Sensitivity* (slider bobot real-time) + *Gradient Sensitivity* interaktif dengan deteksi titik kritis *Rank Reversal*.
5. **Supermatrix**: Matriks *Unweighted*, *Weighted*, dan *Limit Supermatrix* ($9 \times 9$).
6. **Import Excel & Audit**: Upload `.xlsx`/`.xls`/`.csv`, audit *Strict Data Cleaning* (`65` sel ditolak, `1` baris non-target, `20` baris kosong), grafik demografi, dan inspeksi CR individu.
7. **Export & Jurnal**: Export laporan Excel multi-sheet, gambar grafik `.png`/`.svg`, tabel Markdown & LaTeX, serta simpan/muat proyek `.json`.

## Verifikasi Otomatis Engine
```powershell
node ahp-studio\tests\verify-engine.mjs
```
