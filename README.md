# LČ telpu-O 2026 · interactive route guide

Step-by-step route guide with real splits for the Latvian indoor orienteering championship
(Babīte, 29.11.2026). One self-contained static page: `index.html` (no build step, no server).

Splits: LOF results, lof.lv. Distances are measured on the map and are approximate.
Marked/drawn routes and pasted splits are stored only in each visitor's own browser.

## Deploy
- **Cloudflare Pages**: Workers & Pages → Create → Pages → Connect to Git → pick this repo →
  build command empty, output directory `/`.  (Or "Upload assets": drag this folder in.)
- **GitHub Pages**: Settings → Pages → Deploy from branch → `main` / root.
