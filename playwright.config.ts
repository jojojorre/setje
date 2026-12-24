import { defineConfig } from '@playwright/test'
// Gebruikt Edge, dat al op Windows staat. Draai eerst "npm run build".
export default defineConfig({
  testDir: 'e2e', fullyParallel: true, workers: 4, timeout: 30_000,
  use: { baseURL: 'http://localhost:4173', channel: 'msedge', viewport: { width: 390, height: 844 }, locale: 'nl-BE' },
  webServer: { command: 'npm run preview', url: 'http://localhost:4173', reuseExistingServer: false },
})
