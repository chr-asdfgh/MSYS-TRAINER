'use strict';
// Every script loaded by index.html must parse (the view files are not required by other tests).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);

test('index.html loads scripts that all exist and parse', () => {
  assert.ok(scripts.length > 20);
  for (const src of scripts) {
    const file = path.join(ROOT, src);
    assert.ok(fs.existsSync(file), `${src} exists`);
    assert.doesNotThrow(() => new vm.Script(fs.readFileSync(file, 'utf8'), { filename: src }), `${src} parses`);
  }
});
