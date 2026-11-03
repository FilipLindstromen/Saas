# Folio — Portfolio Studio

Run `node Portfolio/server.cjs` from the repository root and open http://127.0.0.1:4173.

- Upload or drop multiple images; additions keep existing boxes and positions.
- Select a box to edit its type, headline/body, colors, text size, size, image fit, and frame.
- Drag one box onto another to swap content while preserving the slot sizes. Move buttons provide a keyboard and touch alternative.
- Layout presets rearrange box sizes only when you explicitly select one.
- Drafts, including uploaded images, are stored locally in IndexedDB. They are specific to the browser and origin. Export a webpage to keep a portable copy.
- Export PDF opens the browser print dialog; choose **Save as PDF**. Enable background graphics if your browser disables them. Long portfolios can span multiple pages.
- Export webpage downloads a standalone HTML file with all images embedded. Poppins uses Google Fonts and requires an internet connection; system sans-serif is the offline fallback.
- **systeme.io code** opens a dialog with one HTML snippet (images embedded, styles scoped to the portfolio so they don't affect the host page). In the systeme.io page builder, add a custom HTML element, paste the code, and save. To export only part of the portfolio, select boxes (Shift-click for several) and choose **Export selected for systeme.io** in Box settings, or pick *Selected boxes only* in the dialog. You get just those boxes in their bento layout, with no title or footer and a transparent background. Re-export after changes. Large images make the code big; use fewer or smaller images if systeme.io won't save it.
- Images stay in your browser. No upload service or API key is required. Uploaded images are resized to a maximum edge of 2400px for manageable drafts and exports.

The tool is linked from the hub and included in the Vercel and GitHub Pages copy steps. No dependencies or build step are required.

Checks: `node --check Portfolio/app.js` and `node --test Portfolio/app.test.cjs Portfolio/systeme.test.cjs`.

## Saved portfolios

On the Vercel deployment, enter a name and choose **Save to server**. Use **Saved portfolios** to switch between collections, or **New** to start an empty portfolio. Editing automatically saves a browser draft and updates the server copy after a brief pause. Under **Library access**, copy your private access code to reopen the same library on another device. Keep the code safe: it grants access to that library. See VERCEL-DEPLOY.md for storage and deployment details.

Framed images use a transparent bento background in the editor and exports. Removing the frame restores the box color.
`nEach box also has Hide background and Hide frame controls. These preserve the selected color and image-frame settings so they can be restored, and apply to previews and exports.

Autosave serializes uploads, retries failures, and finishes pending saves before portfolio switching. Wait for “All changes saved to server” before closing. Ctrl+Z undoes canvas edits; Ctrl+Shift+Z redoes them. Text fields keep native undo. Undo history is limited to 30 changes and resets when opening another portfolio.

Project sections: select the first image of a project, then click **Project headline**. A full-width heading is inserted before it with no background or frame. It can be dragged to a different position and stays full-width when layout presets change.

**Extra large** spans the full canvas width and is about 25% taller than Large. New uploads use WebP at up to a 2400px long edge, preserving enough detail for wide boxes without upscaling smaller images. Previously compressed images cannot regain lost detail; replace them with the original if needed.

To reposition an image inside its frame, hold **Alt/Option** and drag. Regular dragging still rearranges boxes. On a touch device, choose **Reposition image** or use the horizontal/vertical sliders; **Center image** resets the crop. Crop positions are saved and included in PDF and webpage exports.

Adjust Project headline spacing in the left menu: Top padding and Bottom padding independently control every project headline (0–160px). The global values are saved with the portfolio and included in exports. Headlines sit at their natural content height between bento sections, without extra grid-row space.
