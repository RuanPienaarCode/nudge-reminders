'use strict';
/* A browser for the React screens under plain node: happy-dom's window as
   the globals, and a src/ entry bundled by esbuild (JSX, Chakra, React) into
   a temporary CommonJS file the test can require. `obsidian` stays external
   and is routed to tests/_stub.cjs, whose setIcon draws a plain <svg>. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const esbuild = require('esbuild');
const { Window } = require('happy-dom');
const stub = require('./_stub.cjs');

const win = new Window({ url: 'http://localhost/', width: 1400, height: 1000 });
for (const key of Object.getOwnPropertyNames(win)) {
  if (key in globalThis) continue;
  try { globalThis[key] = win[key]; } catch (e) { /* read-only */ }
}
globalThis.window = win;
globalThis.document = win.document;
Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = false;

stub.setIcon = (node, name) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('data-icon', name);
  node.appendChild(svg);
};

function load(entry) {
  const root = path.join(__dirname, '..');
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nd-test-')), 'bundle.cjs');
  esbuild.buildSync({
    entryPoints: [path.join(root, entry)], outfile: out, bundle: true, format: 'cjs', platform: 'browser', target: 'es2020',
    external: ['obsidian'], jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error',
  });
  return require(out);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const text = n => n.textContent.replace(/ /g, ' ');
const all = (root, sel) => Array.from(root.querySelectorAll(sel));

/* React watches an input's value setter: go through the prototype so it sees the change. */
function type(input, value) {
  Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new win.Event('input', { bubbles: true }));
}
function click(n) { n.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true })); }
function key(n, k) { n.dispatchEvent(new win.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); }

/* Every rule emotion has written, as text. */
function emotionCss() {
  return all(document, 'style[data-emotion]').map(s => s.textContent + Array.from((s.sheet && s.sheet.cssRules) || []).map(r => r.cssText).join('\n')).join('\n');
}

module.exports = { win, stub, load, sleep, text, all, type, click, key, emotionCss };
