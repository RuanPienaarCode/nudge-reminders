/* Screenshots of the board under Obsidian's own app.css, in a headless
   Chromium: every preset in light and dark. A fake plugin host whose vault
   holds one real Reminders.md; every write goes through the real store, and
   nothing touches a vault on disk.

     node scripts/preview.mjs [outDir]       (default: _preview/shots/)

   Borrows playwright-core and Obsidian's app.css the way Storage Compare
   does: PW_FROM (a package.json whose node_modules has playwright-core),
   APP_CSS (a copy of Obsidian's app.css; by default the newest one a sibling
   plugin keeps in _preview/), PW_EXE (a Chromium to drive). Icons come from
   the harness's obsidian stub (_preview/obsidian-stub.js), which draws a
   stroke path the size lucide occupies. Motion is reduced so two runs
   compare frame for frame, and the clock reads 10:00 so the greeting does
   too. ONLY=board,list picks presets. */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import * as esbuild from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] || join(root, '_preview/shots'));
mkdirSync(out, { recursive: true });

const siblings = readdirSync(resolve(root, '..')).map(d => resolve(root, '..', d, '_preview/obsidian-app.css')).filter(existsSync)
  .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
const appCss = process.env.APP_CSS || siblings[0] || '';
if (!existsSync(appCss)) { console.error(`missing Obsidian app.css: ${appCss} (set APP_CSS)`); process.exit(1); }
const pwFrom = process.env.PW_FROM || join(homedir(), 'Herd/React_Laravel_Template/package.json');
const { chromium } = createRequire(pwFrom)('playwright-core');
const PW_CACHE = join(homedir(), 'Library/Caches/ms-playwright');
const shells = existsSync(PW_CACHE) ? readdirSync(PW_CACHE).filter(d => /^chromium_headless_shell-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1], 10) - parseInt(a.split('-')[1], 10)) : [];
const exe = process.env.PW_EXE || (shells.length ? join(PW_CACHE, shells[0], 'chrome-headless-shell-mac-arm64/chrome-headless-shell') : '');

const entry = `
const { mountBoard } = require('./src/board');
const { DEFAULT_SETTINGS } = require('./src/constants');
const D = require('./src/dates');
const T = '2026-11-30';
const d = n => D.addDays(T, n);
D.todayISO = () => T;
/* The greeting follows the hour: shots taken at any time read "Good morning". */
Date.prototype.getHours = function () { return 10; };
const NOTE = [
  '# Reminders', '', 'The things I must not forget.', '',
  '## Home',
  '- [ ] Fix the leaking garden tap 📅 ' + d(-3) + ' ⏫ #home',
  '- [ ] Phone the plumber about the quote ⏰ 09:30 #home 📅 ' + T,
  '- [ ] Collect the parcel from the post office 📅 ' + T + ' 🔺 #home #errands',
  '- [x] Buy light bulbs 📅 ' + d(-4) + ' ✅ ' + d(-4) + ' #home',
  '',
  '## Admin',
  '- [ ] Renew the licence disc 📅 ' + d(1) + ' #car',
  '- [ ] Pay the rates 📅 ' + d(5) + ' 🔁 every month',
  '- [ ] Book the car service 📅 ' + d(47) + ' 🔽 #car',
  '- [ ] One day, sort out the garage',
  '',
  '## Work',
  '- [ ] Send the quarterly invoice ⏰ 16:00 #work 📅 ' + d(2) + ' 🔼',
  '- [ ] Water the office plants 📅 ' + d(-1) + ' 🔁 every week #work',
  '',
].join('\\n');
window.boot = async (opts) => {
  const files = new Map([['Reminders.md', opts.empty ? '# Reminders\\n\\n' : NOTE]]);
  const fileOf = p => ({ path: p, name: p.split('/').pop(), basename: p.replace(/\\.md$/, ''), extension: 'md' });
  const app = {
    vault: {
      getFileByPath: p => (files.has(p) ? fileOf(p) : null),
      getFolderByPath: p => (p === '' ? { path: '', children: [] } : null),
      read: async f => files.get(f.path), cachedRead: async f => files.get(f.path),
      modify: async (f, t) => { files.set(f.path, t); },
      process: async (f, fn) => { const t = fn(files.get(f.path)); files.set(f.path, t); return t; },
      create: async (p, t) => { files.set(p, t); return fileOf(p); },
      createFolder: async () => {},
      adapter: { write: async (p, t) => { files.set(p, t); }, exists: async p => files.has(p) },
      on: () => ({}),
    },
    workspace: { getLeaf: () => ({ openFile: async () => {} }), on: () => ({}) },
    metadataCache: { on: () => ({}) },
  };
  const settings = Object.assign({}, DEFAULT_SETTINGS, { name: 'Sam', showDone: true }, opts.settings || {});
  const plugin = { app, settings, _lastWrite: 0, async saveSettings() {}, refreshViews() { ctl.refresh(); } };
  const view = { plugin, contentEl: document.getElementById('mount'), registerEvent() {}, registerInterval() {} };
  const ctl = mountBoard(view);
  window.__nd = { ctl, plugin, files };
  await ctl.start();
};
`;
const built = await esbuild.build({
  stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, write: false, format: 'iife', platform: 'browser', target: 'safari15',
  jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, alias: { obsidian: join(root, '_preview/obsidian-stub.js') }, logLevel: 'error',
});
const js = built.outputFiles[0].text;
const css = readFileSync(join(root, 'styles.css'), 'utf8');
const app = readFileSync(appCss, 'utf8');

const html = (theme, mobile) => `<!doctype html><html><head><meta charset="utf-8"><style>${app}</style><style>${css}</style>
<style>html,body{height:100%;margin:0} .workspace-leaf-content{height:100vh;display:flex;flex-direction:column}</style></head>
<body class="${theme} mod-macos${mobile ? ' is-mobile' : ''}"><div class="workspace-leaf-content" data-type="nudge-reminders-view"><div class="view-content" id="mount"></div></div></body></html>`;

/* [name, width, height, boot options, then what to do before the shot] */
const PRESETS = [
  ['board', 1200, 1250, {}, null],
  ['narrow', 520, 1500, {}, null],
  ['drawer', 520, 1000, {}, async p => { await p.click('.nd-side-toggle'); }],
  ['list', 1200, 900, {}, async p => { await p.click('.nd-side-item:has-text("Home")'); await p.fill('.nd-add-input', 'Call mom tomorrow at 9am !high #family every week'); }],
  ['plain', 1200, 1250, { settings: { surface: 'plain' } }, null],
  ['dusk', 1200, 1250, { settings: { tint: 'dusk', sidebar: false } }, null],
  ['empty', 900, 800, { empty: true }, null],
  ['search', 900, 700, { settings: { sidebar: false } }, async p => { await p.fill('.nd-search-input', 'zebra'); }],
  ['mobile', 390, 1600, { mobile: true }, null],
  ['hover', 900, 700, { settings: { sidebar: false } }, async p => { await p.hover('.nd-row >> nth=2'); }],
  ['hoverchip', 900, 400, { settings: { sidebar: false } }, async p => { await p.hover('.nd-chip >> nth=1'); }],
  ['focus', 900, 400, { settings: { sidebar: false } }, async p => { await p.focus('.nd-add-input'); await p.keyboard.press('Tab'); }],
];

const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const browser = await chromium.launch(existsSync(exe) ? { executablePath: exe } : {});
const shots = [];
for (const theme of ['theme-dark', 'theme-light']) {
  for (const [name, w, h, opts, act] of PRESETS) {
    if (only && !only.includes(name)) continue;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.setContent(html(theme, opts.mobile));
    await page.addScriptTag({ content: js });
    await page.evaluate(o => window.boot(o), opts);
    await page.waitForTimeout(300);
    await page.mouse.move(0, h - 1);
    if (act) await act(page);
    await page.waitForTimeout(400);
    /* DUMP='<selector>' prints each match's box and type metrics: two runs compare to 0.01px. */
    if (process.env.DUMP) console.log(name, theme, JSON.stringify(await page.evaluate(sel => Array.from(document.querySelectorAll(sel)).map(n => {
      const r = n.getBoundingClientRect(); const c = getComputedStyle(n);
      return [n.tagName, String(n.getAttribute('class') || '').split(' ').filter(x => /^nd-/.test(x)).join('.'), r.x.toFixed(2), r.y.toFixed(2), r.width.toFixed(2), r.height.toFixed(2), c.transform, c.lineHeight, c.fontSize];
    }), process.env.DUMP)));
    const file = join(out, `${name}-${theme.replace('theme-', '')}.png`);
    await page.screenshot({ path: file });
    shots.push(file);
    if (errors.length) console.log(`${name} ${theme}: ${errors.join(' | ')}`);
    await ctx.close();
  }
}
await browser.close();
console.log(shots.join('\n'));
