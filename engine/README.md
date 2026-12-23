# dzz private engine (Privacy Rings) — source of assets/dark.js

`dark-entry.js` (+ `ring-entry.js`) build to `../assets/dark.js`:

    npm install
    npx esbuild dark-entry.js --bundle --format=esm --minify --outfile=../assets/dark.js

Then bump `/assets/dark.js?v=` in app/index.html. Moved here from D:\cooks\guise\build on 2026-12-23 (it was built from another project's folder).
