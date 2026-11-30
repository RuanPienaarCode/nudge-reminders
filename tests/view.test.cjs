'use strict';
/* The React board against a fake vault, in happy-dom (tests/_react-env.cjs).
   Every write goes through the real store, so the note is what the plugin
   would write. Covers: the screen draws once it has read the note, its
   styles stay under .nd-root; buckets in order; quick add with its hint,
   Enter, Escape, and the text given back when nothing was written; search
   and its empty state; tag chips; picking a list and back; New list; ticking
   (one write per row, however fast the clicks); the sidebar beside the board
   and as a drawer; light, dark, plain and the tint; focus kept across a
   redraw; the editor; and the screen leaving nothing behind when it stops. */
const assert = require('node:assert');
const { win, stub, load, sleep, text, all, type, click, key, emotionCss } = require('./_react-env.cjs');
const D = require('../src/dates');
const { DEFAULT_SETTINGS } = require('../src/constants');

/* Obsidian's Menu and Modal, enough to drive them. */
const menus = [];
stub.Menu = class Menu {
  constructor() { this.items = []; menus.push(this); }
  addItem(fn) {
    const it = { title: '', cb: null, setTitle(t) { this.title = t; return this; }, setIcon() { return this; }, onClick(f) { this.cb = f; return this; } };
    fn(it); this.items.push(it); return this;
  }
  showAtMouseEvent(e) { this.at = e; }
  showAtPosition(p) { this.at = p; }
  pick(title) { const it = this.items.find(i => i.title === title); return it.cb(); }
};
const modals = [];
stub.Modal = class Modal {
  constructor(app) { this.app = app; this.modalEl = document.createElement('div'); this.contentEl = document.createElement('div'); this.modalEl.appendChild(this.contentEl); }
  open() { modals.push(this); document.body.appendChild(this.modalEl); this.onOpen(); }
  close() { if (this.onClose) this.onClose(); this.modalEl.remove(); }
};

const { mountBoard } = load('src/board.js');

const T = D.todayISO();
const d = n => D.addDays(T, n);
const NOTE = [
  '# Reminders', '',
  '## Home',
  `- [ ] Fix the leaking garden tap 📅 ${d(-3)} ⏫ #home`,
  `- [ ] Phone the plumber ⏰ 09:30 #home 📅 ${T}`,
  `- [x] Buy light bulbs 📅 ${d(-4)} ✅ ${d(-4)} #home`,
  '',
  '## Admin',
  `- [ ] Pay the rates 📅 ${d(5)} 🔁 every month`,
  '- [ ] One day, sort out the garage',
  '',
].join('\n');

function fakePlugin(note, over) {
  const files = new Map([['Reminders.md', note]]);
  const fileOf = p => ({ path: p, name: p.split('/').pop(), basename: p.replace(/\.md$/, ''), extension: 'md' });
  const opened = [];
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
    workspace: { getLeaf: () => ({ openFile: async f => opened.push(f.path) }), on: () => ({}) },
    metadataCache: { on: () => ({}) },
  };
  let saves = 0;
  const plugin = { app, settings: Object.assign({}, DEFAULT_SETTINGS, { name: 'Sam', showDone: true }, over || {}), files, opened, async saveSettings() { saves++; }, get saves() { return saves; } };
  return plugin;
}

const tick = () => sleep(25);
const lines = p => p.files.get('Reminders.md').split('\n');

(async () => {
  document.body.className = 'theme-dark';
  const plugin = fakePlugin(NOTE);
  const contentEl = document.body.appendChild(document.createElement('div'));
  const view = { plugin, contentEl, registerInterval() {} };
  const board = mountBoard(view);
  const ctl = board.ctl;
  await board.start();
  await tick();
  const q = sel => contentEl.querySelector(sel);
  const qa = sel => all(contentEl, sel);
  const by = (sel, t) => qa(sel).find(n => text(n).trim() === t);
  const side = t => qa('.nd-side-item').find(n => text(n.querySelector('.nd-btn-label')) === t);

  /* ---- drawn, and scoped -------------------------------------------- */
  assert.ok(contentEl.classList.contains('nd-root') && contentEl.classList.contains('nd-view'), 'the view carries the scope');
  const app = q('.nd-app');
  assert.ok(app, 'the board is drawn');
  assert.ok(app.classList.contains('dark') && !app.classList.contains('is-light'), 'dark follows Obsidian');
  assert.strictEqual(app.getAttribute('data-tint'), 'aurora');
  assert.ok(q('.nd-bg') && q('.nd-veil'), 'glass brings its field of colour');
  const css = emotionCss();
  assert.ok(/\.nd-root \.ndk-/.test(css), 'emotion rules sit under .nd-root');
  assert.ok(!/(^|})\s*(body|html|:root)\s*\{/.test(css), 'no page-wide rule');
  assert.ok(/-webkit-backdrop-filter/.test(css), 'the glass carries its -webkit- twin for iOS 15');
  assert.ok(/\.nd-root \.ndk-[\w-]+\[type=text\]/.test(css), 'text fields outrank app.css input rules');
  assert.ok(!/@layer/.test(css), 'no cascade layers');
  assert.ok(/\.nd-root \.nd-row:hover \.ndk-/.test(css), 'a row shows its actions on hover: a nested & keeps one .nd-root, in front');
  assert.ok(!/\.nd-root [^{,}]*\.nd-root /.test(css), 'no selector carries .nd-root twice');

  /* ---- the buckets ---------------------------------------------------- */
  assert.deepStrictEqual(qa('.nd-sec-title').map(text), ['Overdue', 'Today', 'This week', 'Someday', 'Done']);
  assert.strictEqual(text(q('.nd-greet')).indexOf(', Sam') > 0, true, 'greets by name');
  assert.ok(text(q('.nd-sub')).includes('1 overdue'), 'the summary');
  const count = q('.nd-pill-count');
  assert.ok(count.classList.contains('is-late') && text(count).includes('2 to do'), 'the count pill says what is due and that something is late');
  const late = qa('.nd-row')[0];
  assert.ok(late.classList.contains('is-late') && late.getAttribute('data-priority') === 'high');
  assert.ok(text(late).includes('3 days late'));
  assert.ok(qa('.nd-row.is-done .nd-row-title.is-done').length === 1, 'the done row is struck through');
  assert.ok(q('.nd-row .nd-icon svg[data-icon="flag"]'), 'icons come from setIcon');
  assert.ok(text(q('.nd-foot-note')).includes('4 open · 1 done · Reminders.md'));

  /* A done row is told apart by tick and strikethrough, never by fading it. */
  const doneRow = q('.nd-row.is-done');
  const doneCls = Array.from(doneRow.classList).filter(c => /^ndk-/.test(c));
  const doneRules = css.split('}').filter(r => doneCls.some(c => r.includes('.' + c)) && !/::before/.test(r));
  assert.ok(doneRules.length && !doneRules.some(r => /(^|[;{\s])opacity\s*:/.test(r)), 'no opacity on a done row');

  /* ---- quick add ------------------------------------------------------ */
  const input = q('.nd-add-input');
  type(input, 'Renew the licence tomorrow at 9am !high #car');
  await tick();
  assert.strictEqual(q('.nd-add-input'), input, 'typing keeps the field (same node)');
  const hint = q('.nd-add-hint');
  assert.ok(hint.classList.contains('is-on'));
  assert.deepStrictEqual(qa('.nd-hint-bit').map(text), ['Tomorrow', '09:00', 'high', '#car'], 'shows what it understood');
  assert.strictEqual(hint.getAttribute('aria-live'), 'polite');
  key(input, 'Escape');
  await tick();
  assert.strictEqual(input.value, '', 'Escape clears');
  assert.ok(!q('.nd-add-hint').classList.contains('is-on'));

  type(input, 'Renew the licence tomorrow at 9am !high #car');
  key(input, 'Enter');
  await tick();
  assert.strictEqual(input.value, '', 'emptied when added');
  assert.ok(lines(plugin).some(l => /^- \[ \] Renew the licence ⏰ 09:00 #car 📅 \d{4}-\d{2}-\d{2} ⏫$/.test(l)), 'written with ⏰ before the Tasks fields');
  assert.ok(qa('.nd-row-title').some(n => text(n) === 'Renew the licence'), 'and drawn');

  /* Nothing written: the text comes back. */
  const realAdd = ctl.store.add;
  ctl.store.add = async () => ({ ok: false });
  type(input, 'Will not land');
  click(q('.nd-add-go'));
  await tick();
  assert.strictEqual(input.value, 'Will not land', 'the text is given back');
  assert.ok(stub.notices.some(n => /could not be added/.test(n)));
  ctl.store.add = realAdd;
  type(input, '');
  await tick();

  /* ---- search and tags -------------------------------------------------- */
  const search = q('.nd-search-input');
  type(search, 'plumber');
  await tick();
  assert.deepStrictEqual(qa('.nd-row-title').map(text), ['Phone the plumber']);
  type(search, 'zebra');
  await tick();
  assert.strictEqual(text(q('.nd-empty-title')), 'Nothing matches');
  click(q('.nd-search-clear'));
  await tick();
  assert.strictEqual(search.value, '');
  assert.strictEqual(document.activeElement, search, 'clearing puts you back in the box');
  assert.ok(qa('.nd-row').length > 3);

  const carTag = by('.nd-tag', '#car');
  click(carTag);
  await tick();
  assert.strictEqual(by('.nd-tag', '#car').getAttribute('aria-pressed'), 'true');
  assert.deepStrictEqual(qa('.nd-row-title').map(text), ['Renew the licence']);
  click(by('.nd-tag', '#car'));
  await tick();

  /* ---- lists ------------------------------------------------------------ */
  click(side('Home'));
  await tick();
  assert.strictEqual(text(q('.nd-list-title')), 'Home');
  assert.ok(qa('.nd-row-title').map(text).every(t => ['Fix the leaking garden tap', 'Phone the plumber', 'Buy light bulbs'].includes(t)));
  assert.strictEqual(side('Home').getAttribute('aria-current'), 'true');
  assert.strictEqual(text(side('Home').querySelector('.nd-side-n')), '2', 'the list counts what is open in it');
  click(q('.nd-list-clear'));
  await tick();
  assert.ok(q('.nd-list-head').classList.contains('is-hidden'));

  click(q('.nd-side-add'));
  await tick();
  await tick();
  const nameBox = q('.nd-side-input');
  assert.ok(nameBox, 'New list asks for a name');
  assert.strictEqual(document.activeElement, nameBox, 'and has focus');
  type(nameBox, 'Errands');
  key(nameBox, 'Enter');
  await tick();
  assert.ok(lines(plugin).includes('## Errands'), 'the list is a ## heading in the note');
  assert.strictEqual(text(q('.nd-list-title')), 'Errands', 'and is the list on screen');
  assert.strictEqual(q('.nd-side-input'), null);
  click(q('.nd-list-clear'));
  await tick();

  /* ---- ticking ---------------------------------------------------------- */
  const rates = () => qa('.nd-row').find(r => text(r.querySelector('.nd-row-title')) === 'Pay the rates');
  const check = rates().querySelector('.nd-check');
  click(check);
  click(check);
  await tick();
  await tick();
  const rateLines = lines(plugin).filter(l => l.includes('Pay the rates'));
  assert.strictEqual(rateLines.length, 2, 'a double click completes one occurrence, not two');
  assert.ok(rateLines.some(l => l.startsWith('- [x]')) && rateLines.some(l => l.startsWith('- [ ]')), 'one done, the next one open');
  assert.ok(stub.notices.some(n => /next one/.test(n)), 'says when the next one is');

  /* Snooze through Obsidian's menu, and focus comes back to the row. */
  const fix = () => qa('.nd-row').find(r => text(r.querySelector('.nd-row-title')) === 'Fix the leaking garden tap');
  const snoozeBtn = fix().querySelector('.nd-act');
  snoozeBtn.focus();
  click(snoozeBtn);
  const menu = menus[menus.length - 1];
  assert.deepStrictEqual(menu.items.map(i => i.title).slice(0, 2), ['Tomorrow', 'In 2 days']);
  document.activeElement.blur();
  await menu.pick('Tomorrow');
  await tick();
  assert.ok(lines(plugin).some(l => l.startsWith('- [ ] Fix the leaking garden tap') && l.includes(d(1))), 'snoozed to tomorrow');
  assert.strictEqual(document.activeElement && document.activeElement.getAttribute('data-key'), snoozeBtn.getAttribute('data-key'), 'focus comes back to where the menu opened');

  /* ---- focus across a redraw --------------------------------------------- */
  const chipNamed = t => qa('.nd-chip').find(n => text(n.querySelector('.nd-btn-label')) === t);
  const chip = chipNamed('Today');
  chip.focus();
  click(chip);
  await tick();
  assert.strictEqual(chipNamed('Today').getAttribute('aria-pressed'), 'true');
  assert.strictEqual(document.activeElement, chip, 'the chip keeps focus when the board redraws');
  click(chipNamed('All'));
  await tick();

  /* ---- the sidebar ------------------------------------------------------- */
  /* happy-dom has no layout: clientWidth 0 is a narrow pane. */
  assert.ok(app.classList.contains('is-narrow') && !app.classList.contains('has-side'));
  click(q('.nd-side-toggle'));
  await tick();
  assert.ok(q('.nd-app').classList.contains('is-drawer'), 'narrow: the toggle opens the drawer');
  assert.strictEqual(q('.nd-side-toggle').getAttribute('aria-expanded'), 'true');
  click(q('.nd-scrim'));
  await tick();
  assert.ok(!q('.nd-app').classList.contains('is-drawer'), 'the scrim closes it');
  Object.defineProperty(contentEl, 'clientWidth', { configurable: true, get: () => 1100 });
  board.look();
  await tick();
  assert.ok(q('.nd-app').classList.contains('has-side'), 'wide: the sidebar sits beside the board');
  click(q('.nd-side-toggle'));
  await tick();
  assert.strictEqual(plugin.settings.sidebar, false, 'wide: the toggle is the setting');
  assert.strictEqual(plugin.saves, 1, 'and saves it');
  assert.ok(!q('.nd-app').classList.contains('has-side'));
  click(q('.nd-side-toggle'));
  await tick();

  /* ---- light, dark, plain ------------------------------------------------ */
  document.body.className = 'theme-light';
  board.look();
  await tick();
  assert.ok(q('.nd-app').classList.contains('is-light'), 'Obsidian went light (css-change): so does the glass');
  plugin.settings.mode = 'dark';
  board.look();
  await tick();
  assert.ok(!q('.nd-app').classList.contains('is-light'), 'a pinned mode wins over the theme');
  plugin.settings.mode = 'auto';
  plugin.settings.surface = 'plain';
  plugin.settings.tint = 'dusk';
  await board.refresh();
  await tick();
  assert.ok(q('.nd-app').classList.contains('is-plain'), 'plain');
  assert.strictEqual(q('.nd-bg'), null, 'plain draws no field of colour');
  assert.strictEqual(q('.nd-app').getAttribute('data-tint'), 'dusk');
  assert.ok(/var\(--background-primary\)/.test(emotionCss()), 'plain borrows Obsidian\'s colours');

  /* ---- the editor -------------------------------------------------------- */
  click(qa('.nd-row-title').find(n => text(n) === 'Phone the plumber'));
  await tick();
  const m = modals[modals.length - 1];
  const title = m.contentEl.querySelector('.nd-in-title');
  assert.strictEqual(title.value, 'Phone the plumber');
  title.value = 'Phone the plumber back';
  title.dispatchEvent(new win.Event('input', { bubbles: true }));
  click(all(m.contentEl, 'button').find(b => text(b).trim() === 'Save'));
  await tick();
  assert.ok(lines(plugin).some(l => l.startsWith('- [ ] Phone the plumber back')), 'saved through the store');
  assert.ok(qa('.nd-row-title').some(n => text(n) === 'Phone the plumber back'), 'and redrawn');

  /* ---- stop -------------------------------------------------------------- */
  board.stop();
  assert.strictEqual(contentEl.childNodes.length, 0, 'nothing left in the view');
  assert.ok(!contentEl.classList.contains('nd-root') && !contentEl.classList.contains('nd-view'));
  assert.strictEqual(emotionCss().trim(), '', 'the style cache goes with the last screen');

  console.log('view OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
