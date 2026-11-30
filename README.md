# Sakura Cross Hospital — 3D Wayfinder

A warm, anime-styled **2-floor 3D interactive hospital** built with Three.js + TypeScript for iPad classroom listening-and-wayfinding activities. Designed for zero-backend static hosting on **Bluehost**.

## Deploying to Bluehost (Static Upload)

1. Run `npm run build` (already built in the `dist/` folder).
2. Log in to **Bluehost cPanel → File Manager** (or connect via FTP).
3. Create a subfolder inside `public_html/` (for example, `public_html/hospital/`).
4. Upload **everything inside `dist/`** (`index.html` and the `assets/` folder) into `public_html/hospital/`.
5. Share `https://yourdomain.com/hospital/` with your students' iPads!

## Useful Classroom URL Options

- **Student B View (default):** `https://yourdomain.com/hospital/`
- **Student A / Nurse's Map (opens map on load):** `https://yourdomain.com/hospital/?nurse=1` (also accepts `?teacher=1`)
- **English-Only Signage (hide Japanese subtitles):** `https://yourdomain.com/hospital/?lang=en`
- **Custom Starting Spot:** `?start=main_entrance`, `?start=er_entrance`, `?start=2f_lounge`, or `?start=2f_central_elev`

## Local Development

```bash
npm install
npm run dev      # local dev server
npm run build    # TypeScript check + production static build into dist/
```
