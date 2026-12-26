const {defineConfig} = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests/browser',
  snapshotPathTemplate: '{testDir}/../visual/{arg}{ext}',
  updateSnapshots: 'none',
  expect: {toHaveScreenshot: {animations: 'disabled', threshold: .3, maxDiffPixelRatio: .025}},
  workers: 2,
  use: {
    baseURL: 'http://127.0.0.1:61874/',
    viewport: {width: 390, height: 844},
    locale: 'ru-RU'
  },
  webServer: {
    command: 'python3 -B scripts/preview.py --port 61874',
    url: 'http://127.0.0.1:61874/',
    timeout: 15000
  },
  reporter: 'list'
});
