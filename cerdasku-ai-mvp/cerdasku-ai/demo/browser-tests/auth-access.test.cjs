'use strict';
// Real Chromium coverage for static-site routing and the sensitive email landing page.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const puppeteer = require('puppeteer-core');
const root = path.resolve(__dirname,'../..');
const prefix = '/CerdasKu-AI/cerdasku-ai-mvp/cerdasku-ai/';
const mime = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.ico':'image/x-icon','.webmanifest':'application/manifest+json'};

async function serve(observe=()=>{}) {
  const server=http.createServer(async(req,res)=>{
    observe(req);
    try {
      const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      if (!pathname.startsWith(prefix)) { res.writeHead(404).end(); return; }
      if (pathname === `${prefix}demo/csp-eval-probe.js`) {
        // Serve a same-origin script: DevTools-injected evaluation can bypass
        // CSP's unsafe-eval restriction and would give a misleading result.
        res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});
        res.end("try { eval('window.cspProbe = true'); } catch (_) { window.evalWasBlocked = true; } window.evalProbeDone = true;");
        return;
      }
      const relative=pathname.slice(prefix.length) + (pathname.endsWith('/') ? 'index.html' : '');
      const file=path.resolve(root,relative);
      if (!file.startsWith(root+path.sep)) { res.writeHead(403).end(); return; }
      const data=await fs.readFile(file);
      res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}); res.end(data);
    } catch (_) { res.writeHead(404).end(); }
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return server;
}
async function browserStart() {
  assert.ok(process.env.CHROME_PATH, 'Set CHROME_PATH to an installed Chrome or Chromium');
  return puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
}

test('nested static-site mobile menu opens the real Studio simulation instead of a missing root route',async()=>{
  const server=await serve(); let browser;
  try {
    browser=await browserStart();
    const page=await browser.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
    const origin=`http://127.0.0.1:${server.address().port}`;
    await page.goto(`${origin}${prefix}demo/`,{waitUntil:'load'});
    await page.tap('#mobileMore');
    const link=await page.$eval('#mobileMenu .admin-mobile-link',a=>new URL(a.href).pathname);
    assert.equal(link,`${prefix}admin-dashboard/index.html`);
    await page.$eval('#mobileMenu .admin-mobile-link',a=>a.scrollIntoView({block:'nearest'}));
    await Promise.all([page.waitForNavigation({waitUntil:'load'}),page.tap('#mobileMenu .admin-mobile-link')]);
    await page.waitForFunction(()=>document.querySelector('#modeBanner')?.textContent.includes('simulasi'));
    assert.match(await page.$eval('#modeBanner',n=>n.textContent),/simulasi/i);
    assert.match(await page.title(),/Studio CerdasKu/);
    assert.deepEqual(errors,[]);
  } finally { if (browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
});

test('recovery page honors its CSP, clears secrets from the URL and updates only through Auth',async()=>{
  const server=await serve(); let browser;
  try {
    browser=await browserStart();
    const page=await browser.newPage(), errors=[], calls=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',msg=>{ if (msg.type()==='error' && /Content Security Policy|Refused to/.test(msg.text())) errors.push(msg.text()); });
    await page.setRequestInterception(true);
    page.on('request',request=>{
      if (!request.url().startsWith('https://fjofliedfngkipqotbhn.supabase.co/auth/v1/')) { request.continue(); return; }
      const method=request.method(), url=request.url();
      calls.push({method,url,body:request.postData(),authorization:request.headers().authorization});
      const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, PUT, POST, OPTIONS','Access-Control-Allow-Headers':'apikey, authorization, content-type, accept','Content-Type':'application/json'};
      if (method==='OPTIONS') request.respond({status:204,headers});
      else if (method==='GET') request.respond({status:200,headers,body:JSON.stringify({id:'11111111-1111-4111-8111-111111111111'})});
      else if (method==='PUT') request.respond({status:200,headers,body:'{}'});
      else request.respond({status:204,headers});
    });
    await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
    const origin=`http://127.0.0.1:${server.address().port}`;
    await page.goto(`${origin}${prefix}demo/auth-callback.html?ignored=private#access_token=head.payload.signature&refresh_token=private-refresh&type=recovery`,{waitUntil:'load'});
    await page.waitForSelector('#recoveryForm:not([hidden])');
    assert.equal(await page.evaluate(()=>location.search+location.hash),'');
    await page.tap('.visibility');
    assert.equal(await page.$eval('#newPassword',node=>node.type),'text');
    await page.type('#newPassword','new-secure-password'); await page.type('#confirmPassword','new-secure-password');
    await page.tap('#savePassword');
    await page.waitForFunction(()=>document.querySelector('#title').textContent.includes('berhasil diperbarui'));
    const write=calls.find(call=>call.method==='PUT');
    assert.deepEqual(JSON.parse(write.body),{password:'new-secure-password'});
    assert.equal(write.authorization,'Bearer head.payload.signature');
    assert.ok(calls.some(call=>call.method==='POST' && call.url.endsWith('/logout?scope=local')));
    assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
    assert.deepEqual(errors,[]);
  } finally { if (browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
});

test('static callback refuses framed recovery before contacting Auth',async()=>{
  const server=await serve(); let browser;
  try {
    browser=await browserStart();
    const page=await browser.newPage(), calls=[];
    await page.setRequestInterception(true);
    page.on('request',request=>{
      if (request.url().startsWith('https://fjofliedfngkipqotbhn.supabase.co/auth/v1/')) {
        calls.push(request.url()); request.abort();
      } else request.continue();
    });
    const origin=`http://127.0.0.1:${server.address().port}`;
    await page.goto(`${origin}${prefix}demo/`,{waitUntil:'load'});
    await page.evaluate(src=>{
      const frame=document.createElement('iframe'); frame.src=src; document.body.appendChild(frame);
    },`${origin}${prefix}demo/auth-callback.html#access_token=head.payload.signature&type=recovery`);
    await page.waitForFunction(()=>document.querySelector('iframe')?.contentDocument?.querySelector('#title')?.textContent.includes('Buka tautan di browser'));
    assert.deepEqual(calls,[]);
    const frame=page.frames().find(f=>f.url().includes('auth-callback.html'));
    assert.ok(frame); assert.equal(await frame.$eval('#recoveryForm',f=>f.hidden),true);
    assert.equal(await frame.evaluate(()=>location.hash),'');
  } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
});

test('student page enforces script CSP while its controls still work',async()=>{
  const referrers=[];
  const server=await serve(request=>{ if (request.url.endsWith('/progress.js')) referrers.push(request.headers.referer); }); let browser;
  try {
    browser=await browserStart();
    const page=await browser.newPage(), pageErrors=[];
    page.on('pageerror', error=>pageErrors.push(error.message));
    const origin=`http://127.0.0.1:${server.address().port}`;
    await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
    await page.goto(`${origin}${prefix}demo/`,{waitUntil:'load'});
    assert.ok(referrers.length >= 1);
    assert.ok(referrers.every(value=>value === undefined), 'static assets should not receive a referrer');
    await page.tap('#mobileMore');
    await page.tap('#mobileMenu [data-view="account"]');
    await page.waitForSelector('#accountForm');
    await page.tap('.password-toggle');
    assert.equal(await page.$eval('#accountPassword',e=>e.type),'text');
    await page.tap('#mobileNav [data-view="tutor"]');
    await page.waitForSelector('.chat-suggestions .suggestion');
    await page.tap('.chat-suggestions .suggestion');
    assert.match(await page.$eval('#chatMessages',e=>e.textContent),/persamaan kuadrat/i);

    // Simulate an HTML injection: neither an inline script element nor an
    // inline handler may execute, even though both nodes enter the document.
    await page.evaluate(()=>{
      window.cspProbe = false; window.cspViolations = [];
      document.addEventListener('securitypolicyviolation',e=>window.cspViolations.push(e.violatedDirective));
      const script=document.createElement('script'); script.textContent='window.cspProbe = true'; document.body.appendChild(script);
      const button=document.createElement('button'); button.setAttribute('onclick','window.cspProbe = true');
      document.body.appendChild(button); button.click();
      const external=document.createElement('script'); external.src='csp-eval-probe.js'; document.body.appendChild(external);
    });
    await page.waitForFunction(()=>window.cspViolations.length >= 3 && window.evalProbeDone, {timeout:5000});
    assert.equal(await page.evaluate(()=>window.cspProbe),false);
    assert.equal(await page.evaluate(()=>window.evalWasBlocked),true);
    const violations=await page.evaluate(()=>window.cspViolations);
    assert.ok(violations.every(v=>v.startsWith('script-src')));
    assert.deepEqual(pageErrors,[]);
  } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
});

test('bundled demo still opens from a file URL in Chromium',async()=>{
  let browser;
  try {
    browser=await browserStart();
    const page=await browser.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.setViewport({width:1200,height:800});
    await page.goto(pathToFileURL(path.join(root,'demo/index.html')).href,{waitUntil:'load'});
    await page.click('#sideNav [data-view="practice"]');
    await page.waitForSelector('.question-text');
    assert.match(await page.$eval('#view h1',node=>node.textContent),/Latihan/);
    assert.deepEqual(errors,[]);
  } finally { if(browser) await browser.close(); }
});

test('the student shell loads with a strict CSP and no inline style fallback',async()=>{
  const server=await serve(); let browser;
  try {
    browser=await browserStart();
    const page=await browser.newPage(), errors=[], cspErrors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',msg=>{ if(msg.type()==='error'&&/Content Security Policy|Refused to/.test(msg.text())) cspErrors.push(msg.text()); });
    const origin=`http://127.0.0.1:${server.address().port}`;
    await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
    await page.goto(`${origin}${prefix}demo/`,{waitUntil:'load'});
    await page.waitForSelector('#heroTitle');
    // Rendering itself must not need inline styles, and progress bars must still
    // be sized by the quantised utility classes.
    const rendered=await page.evaluate(()=>({
      styled:[...document.querySelectorAll('[style]')].map(node=>node.outerHTML.slice(0,80)),
      bars:[...document.querySelectorAll('.mini-bar i, .goal-meter i')].map(node=>({
        cls:node.className, width:getComputedStyle(node).width,
      })),
    }));
    assert.deepEqual(rendered.styled,[],'no rendered element may carry a style attribute');
    assert.ok(rendered.bars.length>=1,'progress bars are rendered');
    assert.ok(rendered.bars.every(bar=>/^fill-\d+$/.test(bar.cls)),'bars use quantised classes: '+JSON.stringify(rendered.bars));
    // A quantised class must win over the component's own default width.
    const painted=await page.evaluate(()=>{
      const box=document.createElement('div');
      box.className='goal-meter';
      const bar=document.createElement('i');
      bar.className='fill-40';
      box.appendChild(bar);
      document.body.appendChild(box);
      const width=bar.getBoundingClientRect().width;
      const full=box.getBoundingClientRect().width;
      box.remove();
      return {width,full};
    });
    assert.ok(painted.full>0);
    assert.ok(Math.abs(painted.width/painted.full-0.4)<0.03,`fill-40 must paint 40% (got ${painted.width}/${painted.full})`);
    assert.deepEqual(cspErrors,[],'the unmodified page raises no CSP error');

    // Simulate an HTML injection: a style attribute and an inline <style> must
    // both be refused under style-src 'self' + style-src-attr 'none'.
    const violations=await page.evaluate(async()=>{
      const seen=[];
      document.addEventListener('securitypolicyviolation',e=>seen.push((e.effectiveDirective||e.violatedDirective||'').toString()));
      const probe=document.createElement('div');
      probe.setAttribute('style','width:123px');
      document.body.appendChild(probe);
      const sheet=document.createElement('style');
      sheet.textContent='.csp-inline-probe{height:7px}';
      document.body.appendChild(sheet);
      const deadline=Date.now()+5000;
      while(seen.length<2&&Date.now()<deadline) await new Promise(resolve=>setTimeout(resolve,50));
      return {seen,painted:getComputedStyle(probe).width};
    });
    assert.ok(violations.seen.includes('style-src-attr'),'style attributes are refused: '+violations.seen.join(' | '));
    assert.ok(violations.seen.some(v=>v==='style-src'||v==='style-src-elem'),'inline <style> is refused: '+violations.seen.join(' | '));
    assert.notEqual(violations.painted,'123px','the blocked attribute must not take effect');
    assert.deepEqual(errors,[]);
  } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
});

test('the demo keeps working offline after the worker has cached the shell',async()=>{
  const server=await serve(); let browser;
  try {
    browser=await browserStart();
    const page=await browser.newPage(), errors=[];
    // Offline reloads go through the worker's short network timeout.
    page.setDefaultTimeout(45000);
    page.on('pageerror',error=>errors.push(error.message));
    const origin=`http://127.0.0.1:${server.address().port}`;
    await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
    await page.goto(`${origin}${prefix}demo/`,{waitUntil:'load'});
    await page.waitForFunction(()=>navigator.serviceWorker.controller!==null,{timeout:20000});
    const online=await page.evaluate(()=>window.CerdasKuOffline.start());
    assert.equal(online.saved,true,'the shell must be cached before going offline');

    // Reload fully from the worker with the network stack switched off.
    await page.setOfflineMode(true);
    await page.reload({waitUntil:'load'});
    await page.waitForSelector('#heroTitle');
    assert.match(await page.$eval('#heroTitle',node=>node.textContent),/Mulai dari satu soal/);
    assert.match(await page.evaluate(()=>window.CerdasKuOffline.offlineNotice(true)),/Mode offline/);
    // The cached page stays interactive: the mobile menu still opens offline.
    await page.tap('#mobileMore');
    assert.equal(await page.$eval('#mobileMenu',node=>node.hidden),false);
    await page.setOfflineMode(false);
    assert.deepEqual(errors,[]);
  } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
});
