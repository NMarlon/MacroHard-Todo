# Implementation Plan — Issue #4

## Steps

1. **Core Update Engine & Settings (`packages/core`)**:
   - Create `packages/core/src/sync/updater.ts` (`compareSemver`, `parseGitHubRelease`, `selectReleaseAsset`, `parseSha256Sums`, `extractReleaseNotes`, `shouldAutoCheckUpdate`, `formatBytes`).
   - Export from `packages/core/src/index.ts`.
   - Extend `Settings` & `DEFAULT_SETTINGS` in `packages/core/src/domain/model.ts` and `normalizeDb` in `packages/core/src/store/store.ts` with `autoCheckUpdates`, `lastUpdateCheckAt`, `skippedUpdateVersion`.
   - Add EN/ZH i18n keys (`updater.*`, `settings.autoCheckUpdates`) in `packages/core/src/i18n/{zh-CN,en}.ts`.
   - Add unit tests in `packages/core/tests/updater.test.ts`.

2. **Desktop Rust Updater Module (`apps/desktop/src-tauri`)**:
   - Add `sha2 = "0.10"` to `apps/desktop/src-tauri/Cargo.toml` (already cached in `Cargo.lock`).
   - Create `apps/desktop/src-tauri/src/updater.rs` with `get_runtime_platform`, `check_latest_release`, `download_update_asset` + Rust unit tests (`validate_download_url`, `sanitize_asset_name`, `parse_expected_sha256`, `sha256_hex`).
   - Register commands in `apps/desktop/src-tauri/src/lib.rs` and typed wrappers in `apps/desktop/src/adapter/api.ts`.

3. **Desktop UI (`apps/desktop/src`)**:
   - Create `apps/desktop/src/components/settings/UpdateDialog.tsx` reusing `Modal` + `MarkdownView` with download progress, SHA-256 verification state, Skip Version, and Open Release fallback.
   - Update `apps/desktop/src/components/settings/SettingsPage.tsx` (in-app check button, status badge, `autoCheckUpdates` toggle) and `apps/desktop/src/App.tsx` (silent 24h startup check banner/modal).
   - Add minimal clean styles in `apps/desktop/src/styles.css`.

4. **Mobile In-App Update Check (`apps/mobile`)**:
   - Create `apps/mobile/src/utils/updater.ts` calling GitHub Latest Release API via `fetch` with timeout and core parsers.
   - Update `apps/mobile/app/settings/index.tsx` (in-app check button, status feedback, `autoCheckUpdates` switch, in-app update modal/alert with direct APK / Release link and Skip Version) and `apps/mobile/app/_layout.tsx` (silent 24h startup check).

5. **Linux AppImage `.zsync` in Release Workflow**:
   - Update `.github/workflows/release.yml` Linux build job to install `zsync`, repack `*.AppDir` with `appimagetool -u "gh-releases-zsync|..."`, verify `.zsync` generation, and upload both `.AppImage` (`--clobber`) and `.AppImage.zsync`.

6. **Verification**:
   - Run `npm run verify -- --coverage` and verify all TS checks, Vitest + coverage thresholds, builds, `cargo check`, and Rust unit tests pass.
   - Present Phase 3.4 commit summary for user approval.
