// Run with CHROME_PATH pointing to an installed Chrome/Chromium executable.
// Unlike jsdom, this exercises real fixed positioning, scrolling and touch input.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const puppeteer = require('puppeteer-core');

const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

async function serveDemo() {
  const server = http.createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
      if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
      const body = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(body);
    } catch (_) { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return server;
}

const destinations = [
  ['ptn', /PTN.*SNBT/], ['osn', /OSN/], ['tricks', /Trik/],
  ['literacy', /literasi/i], ['progress', /Progres/i], ['account', /Akun/i],
];
const viewports = [
  { width: 320, height: 568 }, { width: 390, height: 844 },
  { width: 640, height: 320 }, { width: 320, height: 240 },
];

test('Jelajahi menu remains usable by touch on portrait and short landscape screens', async () => {
  assert.ok(process.env.CHROME_PATH, 'Set CHROME_PATH to an installed Chrome or Chromium executable');
  const server = await serveDemo();
  let browser;
  try {
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    for (const viewport of viewports) {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.setViewport({ ...viewport, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'load' });
      await page.tap('#mobileMore');
      const layout = await page.evaluate(() => {
        const menu = document.querySelector('#mobileMenu'), rect = menu.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom, navTop: document.querySelector('#mobileNav').getBoundingClientRect().top,
          height: window.innerHeight, scrollHeight: menu.scrollHeight, clientHeight: menu.clientHeight,
          overflow: getComputedStyle(menu).overflowY, focus: document.activeElement.dataset.view };
      });
      assert.ok(layout.top >= 0 && layout.bottom <= layout.navTop && layout.bottom <= layout.height, JSON.stringify({ viewport, layout }));
      assert.equal(layout.overflow, 'auto');
      assert.equal(layout.focus, 'ptn');
      if (viewport.height <= 320) assert.ok(layout.scrollHeight > layout.clientHeight, 'short menu must scroll');
      await page.evaluate(() => syncNav()); // Simulate a background account/sync refresh.
      assert.deepEqual(await page.evaluate(() => [document.querySelector('#mobileMenu').hidden,
        document.querySelector('#mobileMore').getAttribute('aria-expanded'), document.activeElement.dataset.view]), [false, 'true', 'ptn']);
      await page.keyboard.press('Escape');
      assert.equal(await page.$eval('#mobileMenu', node => node.hidden), true);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'mobileMore');
      for (const [id, heading] of destinations) {
        await page.tap('#mobileMore');
        const selector = `#mobileMenu [data-view="${id}"]`;
        await page.$eval(selector, node => node.scrollIntoView({ block: 'nearest' }));
        const visible = await page.$eval(selector, node => {
          const rect = node.getBoundingClientRect(), menu = document.querySelector('#mobileMenu').getBoundingClientRect();
          const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
          return rect.top >= menu.top && rect.bottom <= menu.bottom && (hit === node || node.contains(hit));
        });
        assert.ok(visible, `${id} must be reachable after scrolling at ${viewport.width}×${viewport.height}`);
        await page.tap(selector);
        assert.match(await page.$eval('#view h1', node => node.textContent), heading);
        assert.equal(await page.$eval('#mobileMenu', node => node.hidden), true);
        assert.equal(await page.$eval('#mobileMore', node => node.classList.contains('active')), true);
        if (id === 'literacy') {
          // The featured action may start below the viewport or underneath the
          // fixed bottom nav. Scroll as a user would, then verify the real hit.
          const action = '.literacy-spot .btn-primary';
          await page.$eval(action, node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
          const hittable = await page.$eval(action, node => {
            const rect = node.getBoundingClientRect();
            const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
            return hit === node || node.contains(hit);
          });
          assert.ok(hittable, 'featured practice action must not be covered after scrolling');
          await page.tap(action);
          assert.match(await page.$eval('#view', node => node.textContent), /Siswa yang tidur cukup/);
        }
      }
      // Moving to a desktop layout closes the menu rather than leaving a hidden open state.
      await page.tap('#mobileMore');
      await page.setViewport({ width: 1000, height: 700, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await page.waitForFunction(() => document.querySelector('#mobileMenu').hidden);
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});
