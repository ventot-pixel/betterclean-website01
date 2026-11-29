// Pages must use the prebuilt /tailwind.css, never the Tailwind CDN (dev-only, slow, console warning).
// ponytail: doesn't detect a stale build; after adding new Tailwind classes run `npm run build:css`.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pages = fs.readdirSync(root).filter((f) => f.endsWith('.html'));

test('every page links the built Tailwind CSS and not the CDN', () => {
  assert.ok(fs.statSync(path.join(root, 'tailwind.css')).size > 1000, 'tailwind.css missing — run npm run build:css');
  for (const page of pages) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    assert.ok(!html.includes('cdn.tailwindcss.com'), `${page} still loads the Tailwind CDN`);
    assert.ok(html.includes('href="/tailwind.css'), `${page} does not link /tailwind.css`);
  }
});
