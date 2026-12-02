// @ts-check
/**
 * The AI Timeline: a static site (ADR-001). Built pages must hold no inline
 * script or style and no style attribute, so the strict Content Security Policy
 * (script-src 'self'; style-src 'self') holds without exceptions. Phase 2 starts
 * with a spike that proves these settings in three browser engines.
 *
 * Astro's anonymous telemetry must be off for every Astro command: CI sets
 * ASTRO_TELEMETRY_DISABLED=1 for every step (.github/workflows/ci.yml), and the
 * Phase 2 npm scripts set it too; locally, export it before running astro.
 * Nothing leaves the machine without the operator's approval.
 */
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://ai.lloydbriantech.cloud',
  output: 'static',
  trailingSlash: 'always',
  build: {
    format: 'directory',
    // Never inline CSS into a <style> block.
    inlineStylesheets: 'never',
  },
  vite: {
    build: {
      // Never inline small scripts or assets as data: URLs or inline code.
      assetsInlineLimit: 0,
    },
  },
  devToolbar: { enabled: false },
});
