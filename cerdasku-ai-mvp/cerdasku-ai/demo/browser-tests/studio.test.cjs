// Real-browser coverage for the Studio simulation and the student feed.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const puppeteer = require('puppeteer-core');

const root = path.resolve(__dirname, '../..');
const mime = { '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.png':'image/png', '.jpg':'image/jpeg', '.ico':'image/x-icon', '.webmanifest':'application/manifest+json' };
const feedFixture = {enabled:true, materials:[{id:'sample',revision:1,title:'<img src=x onerror="window.injected=1">',subject:'Bahasa',level:'SMA',body:'<script>window.injected=2</script> teks contoh',source_name:'Sumber contoh',source_url:'javascript:alert(1)',rights:'Hak pakai contoh.'},{id:'sample2',revision:2,title:'Materi yang aman',subject:'Fisika',level:'X',body:'Isi dari penerbitan manusia.',source_name:'Sumber sah',source_url:'https://example.org/source',rights:'Izin untuk contoh.'}]};
async function serve({configured = false, holdFeed = false} = {}) {
  const requests = [];
  const serverItems = [];
  let releaseFeed = () => {}, markFeedRequested = () => {};
  const feedGate = holdFeed ? new Promise(resolve => { releaseFeed = resolve; }) : Promise.resolve();
  const feedRequested = new Promise(resolve => { markFeedRequested = resolve; });
  const server = http.createServer(async (req, res) => {
    const record = {url:req.url, headers:req.headers}; requests.push(record);
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (pathname === '/studio-status') { res.writeHead(200, {'Content-Type':'application/json'}); res.end(JSON.stringify({configured,model_configured:false})); return; }
      if (pathname.startsWith('/api/studio/') && configured) {
        const chunks = []; for await (const chunk of req) chunks.push(chunk);
        const body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); record.body = body;
        if (req.headers.authorization !== 'Bearer mock-staff-token') { res.writeHead(401).end(); return; }
        res.writeHead(200, {'Content-Type':'application/json'});
        if (pathname === '/api/studio/state') res.end(JSON.stringify({actor:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',roles:['editor'],items:serverItems,tasks:[],audit:[]}));
        else if (pathname === '/api/studio/create') {
          const id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
          serverItems.unshift({id,revision:1,status:'draft',created_by:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',author_id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',payload:body.content,published:null,latest_review:null});
          res.end(JSON.stringify({id,revision:1}));
        } else res.end(JSON.stringify({ok:true}));
        return;
      }
      if (pathname === '/published/materials') { markFeedRequested(); await feedGate; res.writeHead(200, {'Content-Type':'application/json'}); res.end(JSON.stringify(feedFixture)); return; }
      const section = pathname.startsWith('/studio/') ? 'admin-dashboard' : pathname.startsWith('/demo/') ? 'demo' : null;
      if (!section) { res.writeHead(404).end(); return; }
      const relative = pathname.slice(pathname.indexOf('/',1) + 1) || 'index.html';
      const base = path.join(root,section), file = path.resolve(base, relative);
      if (!file.startsWith(base + path.sep)) { res.writeHead(403).end(); return; }
      const body = await fs.readFile(file);
      const headers = {'Content-Type':mime[path.extname(file)] || 'application/octet-stream','Cache-Control':'no-store'};
      if (section === 'admin-dashboard') headers['Content-Security-Policy'] = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://*.supabase.co; object-src 'none'; base-uri 'none'; form-action 'self'";
      res.writeHead(200,headers); res.end(body);
    } catch (_) { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  return {server,requests,feedRequested,releaseFeed,origin:`http://127.0.0.1:${server.address().port}`};
}
async function browserStart() {
  assert.ok(process.env.CHROME_PATH, 'Set CHROME_PATH to an installed Chrome or Chromium');
  return puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
}
async function selectPersona(page, role) { await page.select('#persona',role); }
async function openItem(page, id) { await page.click(`[data-action="detail"][data-id="${id}"]`); await page.waitForSelector('#modal[open]'); }
async function waitForStatus(page, id, status) {
  await page.waitForFunction((id,status) => JSON.parse(localStorage.getItem('cerdasku-studio-simulation-v1')).items.find(i => i.id === id)?.status === status, {}, id, status);
}

test('simulated editorial journey requires three human roles, persists locally, and never calls server API', async () => {
  const {server,requests,origin} = await serve(), browser = await browserStart();
  const page = await browser.newPage(), errors = [];
  page.on('pageerror',error=>errors.push(error.message)); page.on('dialog',dialog=>dialog.accept());
  try {
    await page.setViewport({width:1280,height:900});
    await page.goto(`${origin}/studio/`,{waitUntil:'networkidle0'});
    assert.match(await page.$eval('#modeBanner',n=>n.textContent),/simulasi/i);
    await page.click('[data-action="create"]');
    await page.type('#draftTitle','<img src=x onerror=alert(1)> Draf contoh');
    await page.type('#draftSubject','Fisika');
    await page.type('#draftBody','Isi materi contoh yang perlu ditinjau.');
    await page.click('#editorForm button[type="submit"]');
    await page.waitForSelector('#modal:not([open])');
    const id = await page.evaluate(()=>JSON.parse(localStorage.getItem('cerdasku-studio-simulation-v1')).items[0].id);
    await page.click('#mainNav [data-page="content"]');
    await openItem(page,id);
    assert.match(await page.$eval('#modalTitle',n=>n.textContent),/<img src=x/);
    assert.equal(await page.$('#modalContent img'),null,'title is rendered as text');
    await page.click('#modalContent [data-action="submit-review"]');
    await page.waitForFunction(()=>document.querySelector('#modalError')?.textContent.includes('sumber'));
    assert.equal(await page.evaluate(id=>JSON.parse(localStorage.getItem('cerdasku-studio-simulation-v1')).items.find(i=>i.id===id).status,id),'draft');
    await page.click('#modalContent [data-action="edit"]');
    await page.type('#draftSourceName','Tim contoh');
    await page.type('#draftRights','Draf internal untuk pengujian saja.');
    await page.click('#editorForm button[type="submit"]');
    await page.waitForSelector('#modal:not([open])');
    await openItem(page,id);
    await page.click('#modalContent [data-action="history"]');
    await page.waitForFunction(()=>document.querySelector('#modalTitle')?.textContent.includes('Riwayat'));
    assert.match(await page.$eval('#modalContent',node=>node.textContent),/Versi 2[\s\S]*Versi 1/);
    await page.click('#modalContent [data-action="detail"]');
    await page.click('#modalContent [data-action="submit-review"]');
    await waitForStatus(page,id,'review');
    await selectPersona(page,'reviewer');
    await openItem(page,id);
    await page.click('#modalContent [data-action="open-review"]');
    await page.type('#reviewNote','Isi dan sumber telah diperiksa untuk contoh ini.');
    await page.click('#reviewForm button[value="approve"]');
    await page.waitForFunction(()=>document.querySelector('#modalError')?.textContent.includes('Semua pemeriksaan'));
    for (const name of ['accuracy','curriculum','source_rights','child_safety']) await page.click(`#reviewForm input[name="${name}"]`);
    await page.click('#reviewForm button[value="approve"]');
    await waitForStatus(page,id,'approved');
    await selectPersona(page,'publisher');
    await openItem(page,id);
    await page.click('#modalContent [data-action="publish"]');
    await waitForStatus(page,id,'published');
    await openItem(page,id);
    await page.click('#modalContent [data-action="open-withdraw"]');
    await page.type('#withdrawReason','Perlu koreksi pada materi contoh.');
    await page.click('#withdrawForm button[type="submit"]');
    await waitForStatus(page,id,'withdrawn');
    await page.reload({waitUntil:'networkidle0'});
    assert.equal(await page.evaluate(id=>JSON.parse(localStorage.getItem('cerdasku-studio-simulation-v1')).items.find(i=>i.id===id).status,id),'withdrawn');
    assert.equal(requests.filter(r=>r.url.startsWith('/api/studio/')).length,0,'simulation must not reach the real API');
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); await new Promise(resolve=>server.close(resolve)); }
});

// Puppeteer can hand CDP an out-of-range touch id after many taps in one page.
// Retry that single, environment-level failure once instead of hiding real errors.
async function tapWithRetry(page, selector) {
  try {
    await page.tap(selector);
  } catch (error) {
    if (!/out of valid range/i.test(String(error && error.message))) throw error;
    await new Promise(resolve => setTimeout(resolve, 150));
    await page.tap(selector);
  }
}

test('simulation labels analytics, AI template and certificate; layouts remain usable on narrow screens', async () => {
  const {server,requests,origin} = await serve(), browser = await browserStart();
  const page = await browser.newPage(), errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  try {
    for (const viewport of [{width:320,height:568},{width:390,height:844},{width:640,height:320}]) {
      await page.setViewport({...viewport,deviceScaleFactor:1,isMobile:true,hasTouch:true});
      await page.goto(`${origin}/studio/`,{waitUntil:'networkidle0'});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true,JSON.stringify(viewport));
      for (const destination of ['analytics','assistant','certificate','governance','content']) {
        const selector = `#mainNav [data-page="${destination}"]`;
        await page.$eval(selector,node=>node.scrollIntoView({block:'nearest',inline:'nearest'}));
        await tapWithRetry(page, selector);
        assert.equal(await page.$eval(selector,n=>n.getAttribute('aria-current')),'page');
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true,`${destination} ${JSON.stringify(viewport)}`);
      }
      await page.$eval('#mainNav [data-page="analytics"]',node=>node.scrollIntoView({inline:'nearest'}));
      await page.tap('#mainNav [data-page="analytics"]');
      assert.match(await page.$eval('#pageContent',n=>n.textContent),/Seluruh angka.*simulasi/i);
      assert.ok(await page.$('svg[role="img"][aria-label*="Simulasi"]'));
      await page.$eval('#mainNav [data-page="assistant"]',node=>node.scrollIntoView({inline:'nearest'}));
      await page.tap('#mainNav [data-page="assistant"]');
      await tapWithRetry(page, '#assistantForm button[type="submit"]');
      assert.match(await page.$eval('.assistant-result',n=>n.textContent),/TEMPLATE MANUAL · BUKAN AI/);
      await page.$eval('#mainNav [data-page="certificate"]',node=>node.scrollIntoView({inline:'nearest'}));
      await page.tap('#mainNav [data-page="certificate"]');
      assert.match(await page.$eval('.certificate',n=>n.textContent),/CONTOH.*BELUM DITERBITKAN/);
      assert.match(await page.$eval('#pageContent',n=>n.textContent),/bukan ijazah/i);
      await page.$eval('#mainNav [data-page="content"]',node=>node.scrollIntoView({inline:'nearest'}));
      await page.tap('#mainNav [data-page="content"]');
      await tapWithRetry(page, '[data-action="create"]');
      const layout = await page.$eval('#modal',node=>{const r=node.getBoundingClientRect(); return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};});
      assert.ok(layout.left>=0 && layout.right<=viewport.width && layout.top>=0 && layout.bottom<=viewport.height,JSON.stringify({viewport,layout}));
      await tapWithRetry(page, '[data-action="close-dialog"]');
    }
    assert.equal(requests.filter(r=>r.url.startsWith('/api/studio/')).length,0);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); await new Promise(resolve=>server.close(resolve)); }
});

test('student feed renders published data as text and rejects unsafe links', async () => {
  const {server,requests,origin} = await serve(), browser = await browserStart();
  const page = await browser.newPage(), errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  try {
    await page.goto(`${origin}/demo/`,{waitUntil:'load'});
    await page.evaluate(()=>setView('literacy'));
    await page.waitForSelector('.studio-material');
    assert.equal(await page.$$eval('.studio-material',nodes=>nodes.length),2);
    assert.match(await page.$eval('.studio-material',node=>node.textContent),/<script>window.injected/);
    assert.equal(await page.$('.studio-material img'),null);
    assert.equal(await page.$('.studio-material script'),null);
    assert.equal(await page.evaluate(()=>window.injected),undefined);
    assert.equal(await page.$eval('.studio-material:first-child',node=>node.querySelector('a')),null);
    assert.equal(await page.$eval('.studio-material:nth-child(2) a',node=>node.href),'https://example.org/source');
    assert.match(await page.$eval('.studio-material:nth-child(2) a',node=>node.rel),/noopener/);
    const request = requests.find(r=>r.url==='/published/materials');
    assert.ok(request); assert.equal(request.headers.authorization,undefined); assert.equal(request.headers.cookie,undefined);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); await new Promise(resolve=>server.close(resolve)); }
});

test('a pending Studio feed survives catalogue filtering without a duplicate request', {timeout:30000}, async () => {
  const {server,origin,requests,feedRequested,releaseFeed} = await serve({holdFeed:true});
  const browser = await browserStart(), page = await browser.newPage();
  try {
    await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
    await page.goto(`${origin}/demo/`, {waitUntil:'load'});
    await page.click('#mobileMore');
    await page.click('#mobileMenu [data-view="literacy"]');
    await feedRequested;
    await page.evaluate(() => { window.__testStudioNode = document.getElementById('studioMaterials'); });
    await page.type('.bank-search input','kata sandi unik');
    await page.click('.bank-search button');
    assert.equal(await page.evaluate(() => window.__testStudioNode === document.getElementById('studioMaterials')), true);
    assert.match(await page.$eval('[data-studio-status]',node=>node.textContent), /Memuat/);
    releaseFeed();
    await page.waitForFunction(() => document.querySelectorAll('.studio-material').length === 2);
    assert.equal(requests.filter(r => r.url === '/published/materials').length, 1);
    assert.equal(await page.$eval('.bank-search input',node=>node.value), 'kata sandi unik');
    assert.ok(await page.$('[data-material-id="bacaan-materi-kata-sandi"]'));
  } finally { releaseFeed(); await browser.close(); await new Promise(resolve=>server.close(resolve)); }
});

test('server-mode login and draft requests use verified-role API contract without storing credentials', async () => {
  const {server,requests,origin} = await serve({configured:true}), browser = await browserStart();
  const page = await browser.newPage(), authRequests = [], errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request', request => {
    if (!request.url().startsWith('https://fjofliedfngkipqotbhn.supabase.co/auth/v1/')) return request.continue();
    const cors = {'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS','Content-Type':'application/json'};
    if (request.method() === 'OPTIONS') return request.respond({status:204,headers:cors,body:''});
    authRequests.push({url:request.url(),method:request.method(),body:request.postData(),headers:request.headers()});
    if (request.url().includes('/token?')) return request.respond({status:200,headers:cors,body:JSON.stringify({access_token:'mock-staff-token',refresh_token:'mock-refresh-never-stored'})});
    return request.respond({status:204,headers:cors,body:''});
  });
  try {
    await page.goto(`${origin}/studio/`,{waitUntil:'networkidle0'});
    await page.click('#accountButton');
    await page.type('#staffEmail','editor@example.test'); await page.type('#staffPassword','test-password');
    await page.click('#loginForm [data-action="toggle-password"]');
    assert.equal(await page.$eval('#staffPassword',node=>node.type),'text');
    assert.equal(await page.$eval('#loginForm [data-action="toggle-password"]',node=>node.getAttribute('aria-pressed')),'true');
    await page.click('#loginForm [data-action="toggle-password"]');
    assert.equal(await page.$eval('#staffPassword',node=>node.type),'password');
    await page.click('#loginForm button[type="submit"]');
    await page.waitForFunction(()=>document.querySelector('#environmentLabel').textContent.includes('Server pilot'));
    assert.match(await page.$eval('#modeBanner',node=>node.textContent),/Peran: Editor/);
    assert.equal(await page.$eval('#rolePickerLabel',node=>node.hidden),true);
    await page.click('[data-action="create"]');
    await page.type('#draftTitle','Draf pada server uji'); await page.type('#draftSubject','Fisika');
    await page.type('#draftBody','Materi uji yang cukup panjang.');
    await page.click('#editorForm button[type="submit"]');
    await page.waitForSelector('#modal:not([open])');
    const create = requests.find(r=>r.url==='/api/studio/create');
    assert.ok(create); assert.equal(create.headers.authorization,'Bearer mock-staff-token');
    assert.equal(create.body.content.title,'Draf pada server uji'); assert.equal(create.body.user_id,undefined);
    const storage = await page.evaluate(()=>JSON.stringify({local:Object.entries(localStorage),session:Object.entries(sessionStorage)}));
    for (const secret of ['mock-staff-token','mock-refresh-never-stored','test-password']) assert.ok(!storage.includes(secret));
    assert.equal(authRequests.filter(r=>r.url.includes('/token?')).length,1);
    assert.ok(!authRequests.some(r=>r.url.includes('test-password') || r.url.includes('mock-staff-token')));
    await Promise.all([page.waitForResponse(response=>response.url().endsWith('/auth/v1/logout') && response.request().method()==='POST'),page.click('#accountButton')]);
    await page.waitForFunction(()=>document.querySelector('#environmentLabel').textContent.includes('Simulasi'));
    assert.ok(authRequests.some(r=>r.url.endsWith('/auth/v1/logout')));
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); await new Promise(resolve=>server.close(resolve)); }
});

test('reading, linked practice, searchable tricks and Studio access work on desktop and a small phone', async () => {
  const {server,origin,requests} = await serve(), browser = await browserStart();
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  async function openView(name, mobile) {
    if (mobile) {
      await page.click('#mobileMore');
      await page.$eval(`#mobileMenu [data-view="${name}"]`, node => node.scrollIntoView({block:'nearest'}));
      await page.click(`#mobileMenu [data-view="${name}"]`);
    } else await page.click(`#sideNav [data-view="${name}"]`);
  }
  try {
    for (const viewport of [{width:1440,height:900}, {width:320,height:568}]) {
      const mobile = viewport.width <= 800;
      await page.setViewport({...viewport, isMobile:mobile, hasTouch:mobile});
      await page.goto(`${origin}/demo/`, {waitUntil:'load'});
      await openView('literacy',mobile);
      await page.waitForFunction(() => document.querySelectorAll('.studio-material').length === 2);
      await page.click('.studio-material summary');
      await page.evaluate(() => { window.__testStudioNode = document.getElementById('studioMaterials'); });
      const feedRequests = requests.filter(r => r.url === '/published/materials').length;
      assert.match(await page.$eval('#bankMaterials', node=>node.textContent), /50 bacaan/);
      assert.equal(await page.$$eval('.material-card', nodes=>nodes.length), 12);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), true, `reading ${JSON.stringify(viewport)}`);
      await page.click('.reading-jump');
      await page.waitForFunction(() => { const r = document.querySelector('#bankMaterials').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; });
      await page.click('.bank-search input');
      await page.type('.bank-search input', 'kata sandi unik');
      await page.click('.bank-search button');
      assert.equal(await page.evaluate(() => window.__testStudioNode === document.getElementById('studioMaterials')), true, 'keep the feed while filtering');
      assert.equal(requests.filter(r => r.url === '/published/materials').length, feedRequests, 'do not refetch on search');
      assert.equal(await page.$eval('.studio-material', node => node.open), true, 'keep expanded feed item open');
      await page.$eval('[data-material-id="bacaan-materi-kata-sandi"]', node => node.scrollIntoView({block:'center',behavior:'instant'}));
      await page.click('[data-material-id="bacaan-materi-kata-sandi"]');
      assert.match(await page.$eval('#lessonHeading',node=>node.textContent), /kata sandi unik/);
      const id = 'bacaan-soal-kata-sandi';
      const option = await page.evaluate(id => window.CerdasKuExamBank.questions.find(q=>q.id===id).answer.charCodeAt(0)-65, id);
      await page.click(`[data-bank-action="select"][data-question-id="${id}"][data-option="${option}"]`);
      await page.click(`[data-bank-action="check"][data-question-id="${id}"]`);
      assert.match(await page.$eval('.bank-answer',node=>node.textContent), /Tepat!/);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), true, `lesson ${JSON.stringify(viewport)}`);
      await page.click(`[data-bank-action="trick"][data-question-id="${id}"]`);
      assert.match(await page.$eval('#view',node=>node.textContent), /kata sandi berbeda/i);
      // Clear active context so the independent strategy catalogue is visible.
      await page.evaluate(()=>clearActiveQuestion());
      assert.match(await page.$eval('#trickLibrary',node=>node.textContent), /153 strategi/);
      await page.select('.trick-filter select','osn');
      await page.type('.trick-filter input','Paralaks bintang');
      await page.click('.trick-filter button');
      assert.match(await page.$eval('#trickLibrary',node=>node.textContent), /1 strategi/);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), true, `tricks ${JSON.stringify(viewport)}`);
      await page.click('.trick-library-card button');
      assert.match(await page.$eval('#lessonHeading',node=>node.textContent), /Paralaks bintang/);
      await page.click('[data-bank-action="materials"]');
      assert.equal(await page.evaluate(()=>document.activeElement?.dataset.materialId), 'osn-baru-materi-paralaks');
      if (mobile) {
        await page.click('#mobileMore');
        await page.$eval('.admin-mobile-link',node=>node.scrollIntoView({block:'nearest'}));
      }
      const link = mobile ? '.admin-mobile-link' : '.admin-nav-link';
      assert.equal(await page.$eval(link,node=>new URL(node.href).pathname), '/studio/');
      await Promise.all([page.waitForNavigation({waitUntil:'load'}),page.click(link)]);
      assert.match(await page.$eval('#modeBanner',node=>node.textContent), /simulasi/i);
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); await new Promise(resolve=>server.close(resolve)); }
});


test('standalone demo opens the local Studio simulation without a server route', async () => {
  const browser = await browserStart();
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.setViewport({width:1280,height:900});
    await page.goto(pathToFileURL(path.join(root, 'demo/index.html')).href, {waitUntil:'load'});
    const expected = pathToFileURL(path.join(root, 'admin-dashboard/index.html')).href;
    assert.equal(await page.$eval('.admin-nav-link', node=>node.href), expected);
    await page.click('#sideNav [data-view="literacy"]');
    assert.equal(await page.$eval('#studioMaterials a.studio-link', node=>node.href), expected);
    await Promise.all([page.waitForNavigation({waitUntil:'load'}),page.click('.admin-nav-link')]);
    assert.match(await page.$eval('#modeBanner',node=>node.textContent), /simulasi/i);
    await page.setViewport({width:320,height:568, isMobile:true, hasTouch:true});
    await page.goto(pathToFileURL(path.join(root, 'demo/index.html')).href, {waitUntil:'load'});
    await page.click('#mobileMore');
    await page.$eval('.admin-mobile-link', node=>node.scrollIntoView({block:'nearest'}));
    assert.equal(await page.$eval('.admin-mobile-link', node=>node.href), expected);
    await Promise.all([page.waitForNavigation({waitUntil:'load'}),page.click('.admin-mobile-link')]);
    assert.match(await page.$eval('#modeBanner',node=>node.textContent), /simulasi/i);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
