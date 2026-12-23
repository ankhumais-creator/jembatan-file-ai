# Jembatan File AI

Ekstensi Chrome/Edge untuk memilih file atau folder di PC, lalu memasukkan isinya ke chat AI:
ditempel sebagai teks, dilampirkan sebagai satu `.txt`, dilampirkan file aslinya, atau disalin.
File biner, hasil build, file besar, dan file yang tampak rahasia (`.env`, kunci, password) tidak dicentang otomatis,
tetapi tetap periksa daftar centang sebelum mengirim.

## Cara pasang

1. Unduh zip dari https://kodokapp.com lalu ekstrak ke folder yang tetap.
2. Buka `chrome://extensions` (Edge: `edge://extensions`) dan nyalakan **Developer mode**.
3. Klik **Load unpacked**, pilih folder hasil ekstrak (yang berisi `manifest.json`).
4. Muat ulang halaman chat. Tombol **File PC** muncul di kanan layar.

Panduan lengkap ada di [PANDUAN.txt](PANDUAN.txt).

## Situs yang didukung

ChatGPT, Claude, Gemini, AI Studio, DeepSeek, Perplexity, Microsoft Copilot, Grok, Qwen, Mistral, Meta AI, Kimi, Z.ai, ChatGLM.

Ekstensi ini tidak berafiliasi dengan ChatGPT, Claude, Gemini, atau layanan lain yang disebut.

## Privasi

Ekstensi ini tidak membuat permintaan jaringan apa pun: tidak ada statistik dan tidak ada pengecekan versi.
Yang disimpan di browser hanya posisi tombol dan tanda bahwa Anda sudah berdonasi.
Isi file baru terkirim ke layanan AI saat Anda sendiri mengirimnya lewat situs tersebut; lampiran bisa langsung diunggah situs begitu dilampirkan.
Tautan saran dan donasi membuka tab kodokapp.com hanya saat diklik.

## Lisensi

GPL-3.0, lihat [LICENSE](LICENSE).
