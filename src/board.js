'use strict';
/* The board: its state and what each action does. React and Chakra UI v3
   draw it (src/ui/Board.jsx); this controller holds the reminders, the
   filters and the pane's size, does the writes, and tells the screen to draw
   again with emit(). Every decision about WHAT to show was made in model.js.

   mountBoard(view) keeps the shape main.js and the harnesses drive:
   { start, stop, refresh, look, ctx }.

   Keyboard focus: React keeps a focused node across a redraw, but a row that
   goes, or a menu that closes, leaves focus on <body>. Focusable nodes carry
   a stable data-key; before a redraw we note which one had focus and after it
   (Board's layout effect calls afterCommit) we put it back, or on the row
   that took its place. */

const { Notice, Menu } = require('obsidian');
const { makeStore } = require('./store');
const { SNOOZE, FILTERS, isLightLook } = require('./constants');
const D = require('./dates');
const { parseQuick } = require('./quickparse');
const { openEditor } = require('./modals');
const { mountScreen } = require('./ui/mount');
const { Board } = require('./ui/Board');
const { tonesFor } = require('./ui/theme');

const FOR_FILTER = { overdue: 1, today: 1, week: 1, someday: 1, done: 1 };
const NARROW = 720;
const COMPACT = 620;

function greeting(name) {
  const h = new Date().getHours();
  const part = h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  return name ? `${part}, ${name}` : part;
}

const isMobile = () => typeof document !== 'undefined' && !!document.body && document.body.classList.contains('is-mobile');

class BoardCtl {
  constructor(view) {
    this.view = view;
    this.plugin = view.plugin;
    this.app = this.plugin.app;
    this.store = makeStore(this.plugin);
    this.root = view.contentEl;
    this.state = {
      items: [], groups: [], lists: [], filter: 'all', group: '', query: '', tag: '', today: D.todayISO(),
      loaded: false, narrow: false, compact: false, drawer: false, naming: false, addText: '',
    };
    this.version = 0;
    this.listeners = new Set();
    /* Rows with a write in flight: 'tick' or 'untick' while toggling, 'busy' otherwise. */
    this.busy = new Map();
    this.pending = new WeakSet();
    this.focusHint = null;
    this.timer = null;
    this.sizer = null;
    this.unmount = null;
    this.addInputEl = null;
    this.searchEl = null;
  }

  /* ---- the screen subscribes here ------------------------------------ */

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  snapshot() { return this.version; }
  emit() { this.version++; for (const fn of Array.from(this.listeners)) fn(); }

  /* A redraw that may take the focused node away. `hint` stands in for the
     focus a closed menu has already taken (focus is on <body> then). */
  redraw(hint) {
    const a = typeof document !== 'undefined' ? document.activeElement : null;
    const info = this.focusInfo() || (!a || a === document.body ? hint || null : null);
    if (info) this.focusHint = info;
    this.emit();
  }

  tones() {
    const s = this.plugin.settings;
    const light = isLightLook(s.mode, !!document.body && document.body.classList.contains('theme-light'));
    return tonesFor({ tint: s.tint || 'aurora', light, plain: s.surface === 'plain', mobile: isMobile() });
  }

  layout() {
    const s = this.state;
    const on = this.plugin.settings.sidebar !== false;
    return { narrow: s.narrow, compact: s.compact, mobile: isMobile(), hasSide: !s.narrow && on, drawer: s.narrow && s.drawer };
  }

  greeting() { return greeting(this.plugin.settings.name); }

  /* ---- focus ---------------------------------------------------------- */

  focusInfo(node) {
    const a = node || document.activeElement;
    if (!a || !a.getAttribute || !this.root.contains(a)) return null;
    const key = a.getAttribute('data-key');
    if (!key) return null;
    const row = a.closest ? a.closest('.nd-row') : null;
    const rowIndex = row ? Array.prototype.indexOf.call(this.root.querySelectorAll('.nd-row'), row) : -1;
    return { key, kind: a.getAttribute('data-kind') || '', rowIndex };
  }

  afterCommit() {
    const info = this.focusHint;
    if (!info) return;
    this.focusHint = null;
    const a = document.activeElement;
    if (a && a !== document.body && this.root.contains(a) && a.getAttribute('data-key') === info.key) return;
    const put = n => { if (n && n.focus) { try { n.focus({ preventScroll: true }); } catch (e) { n.focus(); } } return !!n; };
    const all = Array.prototype.slice.call(this.root.querySelectorAll('[data-key]'));
    if (put(all.find(n => n.getAttribute('data-key') === info.key))) return;
    if (info.rowIndex >= 0) {
      const rows = this.root.querySelectorAll('.nd-row');
      if (rows.length) {
        const r = rows[Math.min(info.rowIndex, rows.length - 1)];
        if (put(r.querySelector('[data-kind="' + info.kind + '"]') || r.querySelector('[data-kind="check"]'))) return;
      }
    }
    put(this.root.querySelector('.nd-chip'));
  }

  /* ---- the sidebar ------------------------------------------------------ */

  /* Beside the board when the pane is wide and the setting is on; a drawer
     over it when the pane is narrow, opened and closed per visit. The width
     that matters is the pane's, not the window's: Obsidian splits panes. */
  measure() {
    const w = this.root.clientWidth || 0;
    const narrow = w < NARROW || isMobile();
    const compact = w < COMPACT;
    if (narrow === this.state.narrow && compact === this.state.compact) return;
    this.state.narrow = narrow;
    this.state.compact = compact;
    if (!narrow) this.state.drawer = false;
    this.emit();
  }

  async toggleSide() {
    if (this.state.narrow) { this.state.drawer = !this.state.drawer; this.emit(); return; }
    this.plugin.settings.sidebar = this.plugin.settings.sidebar === false;
    this.emit();
    await this.plugin.saveSettings();
  }

  closeDrawer() { this.state.drawer = false; this.emit(); }

  pick(filter, group) {
    this.state.filter = filter;
    this.state.group = group;
    this.state.drawer = false;
    this.redraw();
  }

  startNaming() { this.state.naming = true; this.redraw(); }

  async finishNaming(commit, name) {
    this.state.naming = false;
    if (commit && String(name || '').trim()) {
      const r = await this.store.addList(name);
      if (r.ok) { this.state.group = r.name; this.state.filter = 'all'; }
      await this.reload();
    } else this.emit();
  }

  setQuery(q) { this.state.query = q; this.redraw(); }
  clearSearch() {
    this.state.query = '';
    this.emit();
    if (this.searchEl) this.searchEl.focus();
  }
  toggleTag(g) { this.state.tag = this.state.tag === g ? '' : g; this.redraw(); }
  setAddText(v) { this.state.addText = v; this.emit(); }

  /* ---- data ----------------------------------------------------------- */

  async reload(hint) {
    const s = this.state;
    const r = await this.store.load();
    s.items = r.items;
    s.groups = r.groups;
    s.lists = r.lists || r.groups;
    /* The list on screen was renamed or removed in the note. */
    if (s.group && s.lists.indexOf(s.group) === -1) s.group = '';
    /* The tag on screen no longer sits on any reminder: its chip is gone, so
       the filter must go with it. */
    if (s.tag && !s.items.some(i => (i.tags || []).indexOf(s.tag) !== -1)) s.tag = '';
    s.today = D.todayISO();
    s.loaded = true;
    this.redraw(hint && hint.key ? hint : null);
  }

  /* ---- actions --------------------------------------------------------- */

  /* A second click on the same row (a double-click, a held Enter) would
     otherwise act on the stale copy and, for a repeating reminder, complete
     two occurrences. Rows come back from a fresh read when the write is done,
     so a later click gets a new object and is let through. */
  async once(it, fn) {
    if (this.pending.has(it)) return undefined;
    this.pending.add(it);
    try { return await fn(); } finally { this.pending.delete(it); }
  }

  /* A write that found nothing to change: the line moved or went while the
     board was open. Said aloud, because the change would otherwise vanish. */
  gone(r, what) {
    if (!r || r.ok !== false) return false;
    new Notice(`Nudge: that reminder has moved or gone from the note (or could not be read), so ${what}.`);
    return true;
  }

  async commitQuickAdd() {
    const s = this.state;
    const raw = s.addText.trim();
    if (!raw) return;
    const q = parseQuick(raw, s.today);
    if (!q.title) { new Notice('Nudge: give the reminder something to say.'); return; }
    /* Emptied BEFORE the write: a second Enter or click while it is in flight
       finds nothing to add instead of adding the same reminder again. */
    const typed = s.addText;
    this.setAddText('');
    let r;
    try {
      r = await this.store.add({
        title: q.title, due: q.due, time: q.time, priority: q.priority,
        repeat: q.repeat, tags: q.tags, group: s.group || this.plugin.settings.defaultGroup || '',
      });
    } catch (e) {
      console.error('nudge add', e);
      r = { ok: false };
    }
    if (r && r.ok === false) {
      /* Give the text back, unless the user has already started another. */
      if (!s.addText) this.setAddText(typed);
      new Notice('Nudge: that reminder could not be added — nothing was written.');
      return;
    }
    await this.reload();
    await this.maybeExport();
  }

  tick(it) {
    return this.once(it, async () => {
      this.busy.set(it, it.done ? 'untick' : 'tick');
      this.emit();
      try {
        const r = await this.store.toggle(it, D.todayISO());
        if (!r.ok) { new Notice(tickRefused(r)); await this.reload(); return; }
        if (r.rolled) new Notice(`Nudge: next one ${D.relative(r.rolled.due, this.state.today).toLowerCase()}.`);
        await this.reload();
        await this.maybeExport();
      } finally {
        this.busy.delete(it);
      }
    });
  }

  /* A menu steals focus and gives it back to nobody: remember where it came
     from so the redraw after its action can put focus there. */
  openedFrom(e) { return this.focusInfo(e && e.currentTarget) || this.focusInfo(); }

  snoozeMenu(it, e) {
    const from = this.openedFrom(e);
    const m = new Menu();
    for (const sz of SNOOZE) {
      m.addItem(i => i.setTitle(sz.label).setIcon('alarm-clock').onClick(() => this.once(it, async () => {
        const r = await this.store.snooze(it, sz.days, D.todayISO());
        this.gone(r, 'it was not snoozed');
        await this.reload(from);
        await this.maybeExport();
      })));
    }
    m.addItem(i => i.setTitle('Pick a date…').setIcon('calendar-days').onClick(() => this.edit(it)));
    showMenu(m, e);
  }

  rowMenu(it, e) {
    const from = this.openedFrom(e);
    const m = new Menu();
    m.addItem(i => i.setTitle('Edit').setIcon('pencil').onClick(() => this.edit(it)));
    m.addItem(i => i.setTitle(it.done ? 'Mark as not done' : 'Mark as done').setIcon('check').onClick(() => this.once(it, async () => {
      const r = await this.store.toggle(it, D.todayISO());
      if (!r.ok) new Notice(tickRefused(r));
      await this.reload(from); await this.maybeExport();
    })));
    m.addItem(i => i.setTitle('Open in the note').setIcon('pencil').onClick(() => this.openNote(it)));
    m.addItem(i => i.setTitle('Delete').setIcon('trash-2').onClick(() => this.once(it, async () => {
      const r = await this.store.remove(it);
      if (r && r.ok === false) this.gone(r, 'nothing was deleted');
      else new Notice(`Nudge: removed "${it.title}".`);
      await this.reload(from);
      await this.maybeExport();
    })));
    showMenu(m, e);
  }

  edit(it) {
    openEditor(this.app, {
      item: it,
      groups: this.state.groups,
      today: this.state.today,
      onSave: fields => this.once(it, async () => {
        const r = await this.store.update(it, fields);
        this.gone(r, 'your changes were not saved');
        await this.reload(); await this.maybeExport();
      }),
      onDelete: () => this.once(it, async () => {
        const r = await this.store.remove(it);
        this.gone(r, 'nothing was deleted');
        await this.reload(); await this.maybeExport();
      }),
    });
  }

  add(prefill) {
    openEditor(this.app, {
      item: Object.assign({ title: '', due: '', time: '', priority: 'normal', repeat: '', tags: [], group: this.state.group || this.plugin.settings.defaultGroup || '' }, prefill || {}),
      groups: this.state.groups,
      today: this.state.today,
      isNew: true,
      onSave: async fields => {
        const r = await this.store.add(fields);
        if (r && r.ok === false) { new Notice('Nudge: that reminder could not be added — nothing was written.'); return; }
        await this.reload(); await this.maybeExport();
      },
    });
  }

  async openNote(it) {
    const app = this.app;
    const f = app.vault.getFileByPath(this.store.path()) || await this.store.ensureFile();
    const leaf = app.workspace.getLeaf('tab');
    await leaf.openFile(app.vault.getFileByPath(this.store.path()) || f);
    if (it && leaf.view && leaf.view.editor) {
      try { leaf.view.editor.setCursor({ line: it.line, ch: 0 }); } catch (e) { /* not an editor view */ }
    }
  }

  async exportICS() {
    const r = await this.store.exportICS();
    new Notice(`Nudge: ${r.count} reminder${r.count === 1 ? '' : 's'} written to ${r.path}. Open it on your phone to add them to your calendar.`);
  }

  async maybeExport() {
    if (!this.plugin.settings.autoExport) return;
    try { await this.store.exportICS(); } catch (e) { console.error('nudge export', e); }
  }

  focusAdd() { if (this.addInputEl) this.addInputEl.focus(); }
  setFilter(key) { if (FOR_FILTER[key] || key === 'all') this.pick(key, ''); }

  /* ---- lifecycle ------------------------------------------------------- */

  async start() {
    this.root.classList.add('nd-view');
    this.unmount = mountScreen(this.root, this, Board);
    this.measure();
    if (typeof ResizeObserver === 'function') { this.sizer = new ResizeObserver(() => this.measure()); this.sizer.observe(this.root); }
    await this.store.ensureFile();
    await this.reload();
    /* The date can change while the board is open; so can the greeting. */
    this.timer = setInterval(() => {
      const t = D.todayISO();
      if (t !== this.state.today) this.state.today = t;
      this.redraw();
    }, 60000);
    if (this.view.registerInterval) this.view.registerInterval(this.timer);
  }

  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.sizer) { this.sizer.disconnect(); this.sizer = null; }
    if (this.unmount) { this.unmount(); this.unmount = null; }
    this.root.classList.remove('nd-view');
  }
}

/* Why a tick didn't happen. A repeat we can't read is left open on purpose:
   ticking it would end the series without a word. */
function tickRefused(r) {
  if (r && r.reason === 'repeat') return `Nudge: can't work out when "🔁 ${r.repeat}" comes round next, so it was left open. Edit the repeat, or tick it off in the note.`;
  /* The line was only found by its look-alike on a repeating reminder: the
     board was out of date, so ticking could have closed the wrong occurrence. */
  if (r && r.reason === 'stale') return 'Nudge: that reminder changed since the board last read the note, so nothing was ticked. Here it is as it stands now.';
  return 'Nudge: that line is no longer in the note.';
}

function showMenu(m, e) {
  if (e && e.clientX !== undefined && m.showAtMouseEvent) m.showAtMouseEvent(e.nativeEvent || e);
  else if (m.showAtPosition) m.showAtPosition({ x: 0, y: 0 });
}

function mountBoard(view) {
  const c = new BoardCtl(view);
  const ctx = {
    reload: h => c.reload(h), add: p => c.add(p), focusAdd: () => c.focusAdd(), setFilter: k => c.setFilter(k),
    exportICS: () => c.exportICS(), openNote: it => c.openNote(it), store: c.store, state: c.state,
  };
  return {
    start: () => c.start(),
    stop: () => c.stop(),
    refresh: h => c.reload(h),
    /* Obsidian switched light/dark, or the theme changed. */
    look: () => { c.measure(); c.emit(); },
    ctx,
    ctl: c,
  };
}

module.exports = { mountBoard, greeting, BoardCtl, FILTERS };
