# Agent instructions

## Wealthfolio addon packaging

Do not assume that a build or GitHub Actions artifact is an installable addon
package.

Before implementation or any release change:

1. Inspect the bundling and release scripts in the existing Wealthfolio addons
   in the user's account, especially Renta 4 and DeGiro.
2. Confirm `manifest.json.main` equals `addon.js`.
3. Build an archive containing these entries at the ZIP root:
   - `manifest.json`
   - `addon.js`
   - `README.md`, if included
4. Do not place the entry files under `dist/`, `dist/package/`, or an outer
   Actions artifact directory.
5. Use a tagged GitHub Release asset for direct distribution; an
   `actions/upload-artifact` wrapper is not the addon ZIP delivered to users.
   GitHub Actions downloads always add an outer artifact ZIP. CI may upload
   `dist/manifest.json`, `dist/addon.js`, and `dist/README.md` as build
   diagnostics, but never present that wrapper as an installable addon.
6. Verify the package before committing or tagging by opening the exact ZIP and
   checking:
   - `manifest.json` exists at the archive root.
   - `addon.js` exists at the archive root.
   - `manifest.main` equals `addon.js`.
   - the manifest JSON is valid UTF-8 without a BOM.
7. Add CI checks for root manifest and entry-file paths. If a release workflow
   publishes the ZIP, verify the direct release asset rather than only the
   Actions artifact.
