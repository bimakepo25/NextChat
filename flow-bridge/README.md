# Jembatan Google Flow untuk NextChat

## Sekali setup di PC Windows
1. Install Node.js LTS dari nodejs.org
2. Di folder ini: `npm install` lalu `npx playwright install chromium`
3. Buat token acak, lalu jalankan:
   `set FLOW_BRIDGE_TOKEN=token-rahasia-kamu && node bridge.mjs`
4. Jendela Chromium khusus terbuka — login akun Google yang ada paket Flow-nya, buka Flow, buat satu project. Login tersimpan di folder `flow-profile`.
5. Agar NextChat di Vercel bisa menjangkau PC ini, expose port 8791 lewat Cloudflare Tunnel:
   `cloudflared tunnel --url http://localhost:8791`
   Salin URL https yang muncul.
6. Di Vercel project ai-nextchat, tambah env:
   - `FLOW_BRIDGE_URL` = URL tunnel tadi
   - `FLOW_BRIDGE_TOKEN` = token yang sama
   Lalu redeploy.

## Pakai
Di NextChat pilih model **[Gambar Premium] Google Flow**, ketik prompt gambar.
Permintaan antre satu-satu dengan jeda 15 detik antar-generate.

## Catatan
- Ini otomasi antarmuka web, bukan API resmi Google. Pakai wajar, jeda longgar.
- Kalau tampilan Flow berubah, selector di bridge.mjs mungkin perlu disesuaikan.
- PC dan bridge harus menyala saat dipakai.
