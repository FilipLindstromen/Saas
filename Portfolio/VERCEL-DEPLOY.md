# Portfolio on Vercel

Production: https://portfolio-phi-rust-51.vercel.app/

Project: filiplindstromens-projects/portfolio. Private Blob store: folio-portfolios, Stockholm region. Server storage uses the project storage environment variables; never copy them into frontend files.

Copy index.html, app.js, library.js, undo.js, style.css, package.json, package-lock.json and api/ from Portfolio into .deploy/portfolio, preserving the existing .vercel project link. Then deploy:

```powershell
npx --yes vercel@latest --cwd .deploy/portfolio --prod --scope filiplindstromens-projects
```

The deployment config uses framework null, empty buildCommand, outputDirectory '.', trailingSlash true, and api/portfolios.mjs maxDuration 60. Automatic Git deployments are disconnected because the repository root builds the SaaS hub.

Name a portfolio and click Save to server. Select any saved portfolio in the picker. Edits automatically save to the server after a brief pause. Save now flushes pending edits. Library access codes are generated using 256 random bits and saved in browser localStorage. Copy the code under Library access to reopen the same library on another device. Anyone with the code can read and edit that library; there is no account recovery if the code is lost. The server hashes library codes for storage paths and keeps Blob credentials server-side.

Portfolio JSON including embedded images uploads in chunks; the manifest changes only after all chunks arrive. Concurrent saves use last completed save wins. Old versions remain stored. Each save supports at most 50 million JSON characters. All reads bypass storage cache.

Verified live: saving, listing, opening two portfolios, embedded image data round trip, rejection of missing credentials, and isolation between library codes. Local interaction tests also cover transparent frame backgrounds.

Autosave serializes uploads, retries failures, and finishes pending saves before portfolio switching. Wait for “All changes saved to server” before closing. Ctrl+Z undoes canvas edits; Ctrl+Shift+Z redoes them. Text fields keep native undo. Undo history is limited to 30 changes and resets when opening another portfolio.
