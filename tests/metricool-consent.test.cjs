const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'consent.js'), 'utf8');

function runConsent(choice) {
  const appended = [];
  const listeners = {};
  const storage = new Map();
  if (choice) storage.set('bc_marketing_consent', choice);

  const document = {
    readyState: 'complete',
    head: { appendChild(node) { appended.push(node); } },
    body: { appendChild(node) { appended.push(node); } },
    createElement(tagName) {
      return {
        tagName,
        style: {},
        addEventListener(name, handler) { listeners[this.id + ':' + name] = handler; },
        remove() {},
        setAttribute() {},
      };
    },
    getElementById(id) {
      return {
        id,
        addEventListener(name, handler) { listeners[id + ':' + name] = handler; },
        remove() {},
      };
    },
    addEventListener() {},
  };
  const localStorage = {
    getItem(key) { return storage.get(key) || null; },
    setItem(key, value) { storage.set(key, value); },
  };
  const window = {};

  vm.runInNewContext(source, { document, localStorage, window });
  return { appended, listeners, storage, window };
}

function metricoolScripts(result) {
  return result.appended.filter((node) => node.src === 'https://tracker.metricool.com/resources/be.js');
}

test('Metricool does not load before a visitor chooses', () => {
  const result = runConsent();
  assert.equal(metricoolScripts(result).length, 0);
  assert.ok(result.appended.some((node) => node.id === 'bcConsentBar'));
});

test('Metricool loads after stored analytics consent', () => {
  const result = runConsent('granted');
  const scripts = metricoolScripts(result);
  assert.equal(scripts.length, 1);

  let trackedHash = null;
  result.window.beTracker = { t(value) { trackedHash = value.hash; } };
  scripts[0].onload();
  assert.equal(trackedHash, '1a941411ee6f4538c083c02221119c36');
});

test('Metricool never loads after analytics consent is denied', () => {
  const result = runConsent('denied');
  assert.equal(metricoolScripts(result).length, 0);
  assert.equal(result.appended.length, 0);
});
