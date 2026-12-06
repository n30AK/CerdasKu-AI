'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const demo = path.resolve(__dirname, '..');
const res = path.resolve(demo, '../android/app/src/main/res');
const read = (...parts) => fs.readFileSync(path.join(...parts));
function pngSize(file) {
  const data = fs.readFileSync(file);
  assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${file} must be PNG`);
  assert.equal(data.toString('ascii', 12, 16), 'IHDR');
  return [data.readUInt32BE(16), data.readUInt32BE(20)];
}

// Minimal decoder for the committed 8-bit RGB/RGBA PNGs. This checks the safe
// area from actual pixels, rather than trusting filenames or a generator comment.
function decodePng(file) {
  const data = fs.readFileSync(file), chunks = [];
  const [width, height] = pngSize(file);
  const depth = data[24], type = data[25], interlace = data[28];
  assert.equal(depth, 8); assert.ok(type === 2 || type === 6); assert.equal(interlace, 0);
  const bpp = type === 6 ? 4 : 3;
  for (let pos = 8; pos < data.length;) {
    const len = data.readUInt32BE(pos), name = data.toString('ascii', pos + 4, pos + 8);
    if (name === 'IDAT') chunks.push(data.subarray(pos + 8, pos + 8 + len));
    pos += 12 + len;
    if (name === 'IEND') break;
  }
  const raw = zlib.inflateSync(Buffer.concat(chunks)), stride = width * bpp;
  assert.equal(raw.length, (stride + 1) * height);
  const pixels = Buffer.alloc(stride * height);
  function paeth(a, b, c) {
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  }
  let offset = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[offset++]; assert.ok(filter <= 4);
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x, left = x >= bpp ? pixels[i - bpp] : 0;
      const above = y ? pixels[i - stride] : 0, aboveLeft = y && x >= bpp ? pixels[i - stride - bpp] : 0;
      const predicted = filter === 0 ? 0 : filter === 1 ? left : filter === 2 ? above :
        filter === 3 ? Math.floor((left + above) / 2) : paeth(left, above, aboveLeft);
      pixels[i] = (raw[offset++] + predicted) & 255;
    }
  }
  return {width, height, bpp, pixels};
}

function assertDarkOwlInsideSafeCircle(image, radius) {
  let inside = 0, outside = 0;
  for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
    const i = (y * image.width + x) * image.bpp;
    const [r, g] = [image.pixels[i], image.pixels[i + 1]];
    const alpha = image.bpp === 4 ? image.pixels[i + 3] : 255;
    // Brown/blue parts of the owl are distinguishable from the gold background.
    if (alpha > 128 && r < 200 && g < 150) {
      const distance = Math.hypot((x + .5) / image.width - .5, (y + .5) / image.height - .5);
      if (distance > radius) outside++; else inside++;
    }
  }
  assert.ok(inside > 1000, 'the recognizable dark parts of the owl are present');
  assert.equal(outside, 0, 'ears and dark features must fit inside the safe circle');
}

test('chosen owl is used by both desktop/mobile branding and browser/install icons', () => {
  const html = read(demo, 'index.html').toString('utf8');
  for (const cls of ['brandmark', 'topbar-mark']) {
    assert.match(html, new RegExp(`<img class="${cls}"[^>]*src="assets/icons/icon-96.png"[^>]*alt=""`));
  }
  assert.match(html, /CerdasKu/);
  assert.match(html, /rel="manifest" href="manifest.webmanifest"/);
  assert.match(html, /rel="apple-touch-icon"[^>]*icon-180\.png/);
  assert.match(html, /rel="icon"[^>]*favicon\.ico/);
  assert.deepEqual(pngSize(path.join(demo, 'assets/cerdasku-logo.png')), [1600, 1600]);
  for (const size of [16, 32, 96, 180, 192, 512])
    assert.deepEqual(pngSize(path.join(demo, `assets/icons/icon-${size}.png`)), [size, size]);
  const manifest = JSON.parse(read(demo, 'manifest.webmanifest'));
  assert.equal(manifest.start_url, './'); assert.equal(manifest.scope, './');
  assert.ok(manifest.icons.some(icon => icon.sizes === '192x192' && icon.purpose === 'any'));
  assert.ok(manifest.icons.some(icon => icon.sizes === '512x512' && icon.purpose === 'any'));
  assert.ok(manifest.icons.some(icon => icon.sizes === '512x512' && icon.purpose === 'maskable'));
  for (const icon of manifest.icons) {
    assert.match(icon.src, /^assets\/icons\/[a-z0-9-]+\.png$/);
    const [width, height] = icon.sizes.split('x').map(Number);
    assert.deepEqual(pngSize(path.join(demo, icon.src)), [width, height]);
  }
  assertDarkOwlInsideSafeCircle(decodePng(path.join(demo, 'assets/icons/icon-maskable-512.png')), .4);
});

test('Nara uses a proportionate circular portrait and small decorative avatars on web and Android', () => {
  const html = read(demo, 'index.html').toString('utf8') + read(demo, 'app.js').toString('utf8');
  const tutor = read(demo, 'tutor-ui.js').toString('utf8');
  const css = read(demo, 'design.css').toString('utf8');
  for (const cls of ['coach-avatar', 'tutor-avatar']) {
    assert.match(html, new RegExp(`<img class="${cls}"[^>]*src="assets/nara-tutor.jpg"[^>]*alt=""`));
  }
  assert.match(tutor, /<img src="assets\/nara-tutor\.jpg" width="768" height="768" alt="Nara, burung hantu tutor dengan buku" class="nara-hero-image">/);
  const heroStyle = css.match(/\.nara-hero-image\s*\{([^}]+)\}/)[1];
  assert.match(heroStyle, /aspect-ratio\s*:\s*1/);
  assert.match(heroStyle, /border-radius\s*:\s*50%/);
  assert.match(heroStyle, /object-fit\s*:\s*cover/);
  assert.doesNotMatch(heroStyle, /mask-image|position\s*:\s*absolute/);
  const native = read(res, '../java/id/cerdasku/ui/NaraScreen.kt').toString('utf8');
  assert.match(native, /R\.drawable\.nara_tutor[\s\S]*?Modifier\.size\(108\.dp\)\.clip\(CircleShape\)/);
  assert.match(native, /contentDescription = "Nara, burung hantu tutor dengan buku"/);
});

test('Android manifest and Compose use the owl, with adaptive and legacy assets at every density', () => {
  const android = path.resolve(res, '..');
  const manifest = read(android, 'AndroidManifest.xml').toString('utf8');
  assert.match(manifest, /android:icon="@mipmap\/ic_launcher"/);
  assert.match(manifest, /android:roundIcon="@mipmap\/ic_launcher_round"/);
  assert.match(read(android, 'java/id/cerdasku/MainActivity.kt').toString('utf8'), /painterResource\(R\.drawable\.cerdasku_logo\)/);
  assert.deepEqual(read(res, 'drawable-nodpi/cerdasku_logo.png'), read(demo, 'assets/icons/icon-192.png'));
  for (const name of ['ic_launcher', 'ic_launcher_round']) {
    const xml = read(res, `mipmap-anydpi-v26/${name}.xml`).toString('utf8');
    assert.match(xml, /<adaptive-icon/);
    assert.match(xml, /@color\/launcher_background/);
    assert.match(xml, /@mipmap\/ic_launcher_foreground/);
  }
  for (const [density, size, fg] of [['mdpi',48,108],['hdpi',72,162],['xhdpi',96,216],['xxhdpi',144,324],['xxxhdpi',192,432]]) {
    for (const name of ['ic_launcher', 'ic_launcher_round'])
      assert.deepEqual(pngSize(path.join(res, `mipmap-${density}/${name}.png`)), [size, size]);
    assert.deepEqual(pngSize(path.join(res, `mipmap-${density}/ic_launcher_foreground.png`)), [fg, fg]);
  }
  const foreground = decodePng(path.join(res, 'mipmap-xxxhdpi/ic_launcher_foreground.png'));
  assert.equal(foreground.bpp, 4);
  assert.equal(foreground.pixels[3], 0, 'adaptive foreground has a transparent outer edge');
  assertDarkOwlInsideSafeCircle(foreground, 66 / 108 / 2);
});
