const {defineConfig} = require('@playwright/test');

// macOS creates protected Library folders here. Keep them outside Playwright's cleaned output.
const firefoxOptions = {};
if (process.platform === 'darwin') {
  const home = require('node:path').resolve(__dirname, 'output/playwright/firefox-home');
  require('node:fs').mkdirSync(home, {recursive: true});
  const {HOME, PATH, TMPDIR, LANG} = process.env;
  firefoxOptions.env = {HOME, PATH, TMPDIR, LANG, CFFIXED_USER_HOME: home};
}

module.exports = defineConfig({
  testDir: './tests/browser',
  snapshotPathTemplate: '{testDir}/../visual/{arg}{ext}',
  updateSnapshots: 'none',
  expect: {toHaveScreenshot: {animations: 'disabled', threshold: .3, maxDiffPixelRatio: .025}},
  workers: 2,
  projects: [
    {name: 'chromium', use: {browserName: 'chromium'}},
    ...['webkit', 'firefox'].map(browserName => ({
      name: browserName,
      use: {browserName, launchOptions: browserName === 'firefox' ? firefoxOptions : {}},
      testMatch: ['**/engines.spec.js', '**/responsive.spec.js']
    }))
  ],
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
