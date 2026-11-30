/* The board, drawn with React and Chakra UI v3 in Nudge's glass look. Every
   decision about WHAT to show was made in model.js and every action lives on
   the controller (src/board.js); this file only arranges. The `nd-` class
   names are hooks for the tests, the focus keeper and src/styles.css; the
   look itself is in the style objects below, from the tones in
   src/ui/theme.js.

   Layout follows the pane, not the window: `narrow` (under 720px, or a
   phone) puts the sidebar in a drawer, `compact` (under 620px) stacks the
   header. `mobile` is Obsidian's is-mobile: flat rows, 44px targets.
   Hover effects that would stick after a tap sit under (hover: hover). */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Box, chakra } from '@chakra-ui/react';
import { Icon } from './Icon';

const M = require('../model');
const D = require('../dates');
const R = require('../recur');
const { parseQuick } = require('../quickparse');
const { FILTERS } = require('../constants');

const SECTIONS = [
  { key: 'overdue', label: 'Overdue' },
  { key: 'today', label: 'Today' },
  { key: 'tomorrow', label: 'Tomorrow' },
  { key: 'week', label: 'This week' },
  { key: 'later', label: 'Later' },
  { key: 'someday', label: 'Someday' },
];
const DONE_PREVIEW = 20;
const FOR_FILTER = { overdue: ['overdue'], today: ['overdue', 'today'], week: ['overdue', 'today', 'tomorrow', 'week'], someday: ['someday'], done: ['done'] };

const REDUCED = '@media (prefers-reduced-motion: reduce)';
const HOVER = '@media (hover: hover)';
const NUM = 'tabular-nums';

/* ---- the recipes ------------------------------------------------------ */

/* Obsidian styles every <button>; each of ours starts from nothing. */
const reset = t => ({
  background: 'transparent', boxShadow: 'none', borderWidth: '0', padding: '0', margin: '0',
  height: 'auto', font: 'inherit', color: 'inherit', cursor: 'pointer',
  WebkitAppearance: 'none', appearance: 'none', textAlign: 'left',
  '&:hover': { background: 'transparent', boxShadow: 'none' },
  '&:focus-visible': { outline: `2px solid ${t.accent}`, outlineOffset: '2px' },
});

const blur = t => `blur(${t.blur}) saturate(165%)`;

/* The one glass recipe, used by every surface. */
const glass = t => ({
  background: t.glass,
  WebkitBackdropFilter: blur(t), backdropFilter: blur(t),
  borderWidth: '1px', borderStyle: 'solid', borderColor: t.line,
  boxShadow: `${t.shadow}, inset 0 1px 0 ${t.shine}`,
});
const ring = t => `${t.shadow}, inset 0 1px 0 ${t.shine}, 0 0 0 2px ${t.accent}`;

/* One blurred surface per phone screen, not one per row. */
const flat = t => ({ WebkitBackdropFilter: 'none', backdropFilter: 'none', background: t.plain ? t.glass : t.solid });

const touch = { display: 'inline-flex', alignItems: 'center', minHeight: '44px' };
const square = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: '44px', minHeight: '44px' };

const merge = (...xs) => Object.assign({}, ...xs.filter(Boolean));

/* A plain text box inside a glass pill. The [type=text] lifts the rule to
   (0,3,0) under the scope, above app.css's input[type='text'] rules, :hover
   and :focus included. (`&&` would not do: under the scope it expands to
   `.nd-root .x.nd-root .x`, which matches nothing.) */
const field = (t, own) => ({
  '&[type=text], &[type=text]:hover, &[type=text]:focus, &[type=text]:active': merge({
    flex: '1 1 auto', minWidth: '0', background: 'transparent', borderWidth: '0', boxShadow: 'none',
    borderRadius: '0', outline: 'none', color: t.ink, font: 'inherit',
  }, own),
  '&[type=text]::placeholder': { color: t.faint },
});

/* ---- small pieces ----------------------------------------------------- */

function Btn({ css, className, onClick, label, tip, dataKey, kind, children, after, ...rest }) {
  return (
    <chakra.button
      type="button"
      className={className}
      data-key={dataKey}
      data-kind={dataKey ? kind : undefined}
      aria-label={tip}
      title={tip}
      onClick={e => { e.preventDefault(); e.stopPropagation(); if (onClick) onClick(e); }}
      css={css}
      {...rest}
    >
      {children}
      {label ? <span className="nd-btn-label">{label}</span> : null}
      {after}
    </chakra.button>
  );
}

function pillCss(t) {
  return {
    display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '999px',
    fontSize: '12.5px', lineHeight: '1.2', background: t.glass2,
    borderWidth: '1px', borderStyle: 'solid', borderColor: t.line, color: t.dim,
    whiteSpace: 'nowrap', maxWidth: '100%', minWidth: '0', overflow: 'hidden',
    '& > span': { minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis' },
  };
}

/* ---- the screen ------------------------------------------------------- */

export function Board({ ctrl }) {
  const s = ctrl.state;
  const t = ctrl.tones();
  const ui = ctrl.layout();
  useLayoutEffect(() => { ctrl.afterCommit(); });

  return (
    <Box
      className={'nd-app' + (t.light ? ' light is-light' : ' dark') + (t.plain ? ' is-plain' : '') + (ui.narrow ? ' is-narrow' : '') + (ui.hasSide ? ' has-side' : '') + (ui.drawer ? ' is-drawer' : '')}
      data-tint={ctrl.plugin.settings.tint || 'aurora'}
      css={{
        position: 'relative', height: '100%', overflow: 'hidden', background: t.ground, color: t.ink,
        fontFamily: 'body', fontSize: '15px', lineHeight: '1.35', WebkitFontSmoothing: 'antialiased', colorScheme: t.scheme,
      }}
    >
      {t.plain ? null : <Field t={t} />}
      <Box className="nd-shell" css={{ position: 'absolute', top: '0', left: '0', right: '0', bottom: '0', display: 'flex' }}>
        <Side ctrl={ctrl} t={t} ui={ui} />
        <Box
          className="nd-scrim"
          onClick={() => ctrl.closeDrawer()}
          css={ui.drawer
            ? { display: 'block', position: 'absolute', top: '0', left: '0', right: '0', bottom: '0', zIndex: 2, background: t.scrim }
            : { display: 'none' }}
        />
        <Box className="nd-scroll" css={{ position: 'relative', flex: '1 1 auto', minWidth: '0', height: '100%', overflowY: 'auto', overflowX: 'hidden', WebkitOverflowScrolling: 'touch' }}>
          <Box
            className="nd-page"
            css={merge(
              { position: 'relative', maxWidth: '860px', margin: '0 auto', padding: '42px 26px 56px', display: 'flex', flexDirection: 'column', gap: '18px' },
              (ui.compact || ui.mobile) && { padding: '26px 16px 48px' },
              ui.mobile && { paddingBottom: 'calc(96px + var(--view-bottom-spacing, 0px))' },
            )}
          >
            <Header ctrl={ctrl} t={t} ui={ui} />
            <QuickAdd ctrl={ctrl} t={t} ui={ui} />
            <FilterBar ctrl={ctrl} t={t} ui={ui} />
            <Tags ctrl={ctrl} t={t} ui={ui} />
            <ListHead ctrl={ctrl} t={t} ui={ui} />
            <List ctrl={ctrl} t={t} ui={ui} />
            <Foot ctrl={ctrl} t={t} ui={ui} s={s} />
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

/* The slow field of colour behind the glass, and the veil over it. */
function Field({ t }) {
  return (
    <>
      <Box
        className="nd-bg"
        css={{
          position: 'absolute', top: '-20%', left: '-20%', right: '-20%', bottom: '-20%', pointerEvents: 'none',
          background: `radial-gradient(42% 38% at 18% 22%, ${t.a} 0%, transparent 68%), radial-gradient(38% 34% at 82% 14%, ${t.b} 0%, transparent 66%), radial-gradient(46% 42% at 62% 88%, ${t.c} 0%, transparent 70%)`,
          opacity: t.bgStrength, filter: 'blur(30px)',
          animation: 'nd-drift 48s ease-in-out infinite alternate', willChange: 'transform',
          [REDUCED]: { animation: 'none' },
        }}
      />
      <Box className="nd-veil" css={{ position: 'absolute', top: '0', left: '0', right: '0', bottom: '0', pointerEvents: 'none', background: t.veil }} />
    </>
  );
}

/* ---- the sidebar -------------------------------------------------------- */

/* Beside the board when the pane is wide and the setting is on; a drawer
   over it when the pane is narrow. Hidden otherwise. */
function Side({ ctrl, t, ui }) {
  const s = ctrl.state;
  const b = M.board(s.items, s.today);
  const n = M.viewCounts(b);
  const css = merge(
    {
      display: ui.hasSide || ui.narrow ? 'flex' : 'none', flex: '0 0 240px', height: '100%', overflowY: 'auto', overflowX: 'hidden',
      WebkitOverflowScrolling: 'touch', flexDirection: 'column', gap: '2px', padding: '38px 12px 24px',
      background: t.glass, WebkitBackdropFilter: blur(t), backdropFilter: blur(t),
      borderRightWidth: '1px', borderRightStyle: 'solid', borderRightColor: t.line, boxShadow: `inset -1px 0 0 ${t.shine}`,
    },
    ui.narrow && {
      position: 'absolute', top: '0', bottom: '0', left: '0', zIndex: 3, width: '280px', maxWidth: '84%', paddingTop: '26px',
      background: t.sideSolid, boxShadow: '0 0 48px rgba(0, 0, 0, 0.28)',
      WebkitTransform: ui.drawer ? 'none' : 'translate3d(-105%, 0, 0)', transform: ui.drawer ? 'none' : 'translate3d(-105%, 0, 0)',
      transition: 'transform 240ms cubic-bezier(0.2, 0.8, 0.2, 1)', visibility: ui.drawer ? 'visible' : 'hidden',
      [REDUCED]: { transition: 'none' },
    },
    ui.mobile && { WebkitBackdropFilter: 'none', backdropFilter: 'none', paddingBottom: 'calc(72px + var(--view-bottom-spacing, 0px))' },
  );
  const lists = M.listCounts(s.items, s.lists);
  return (
    <chakra.aside className="nd-side" aria-label="Lists" css={css}>
      <chakra.nav className="nd-side-group" css={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
        {FILTERS.map(f => (
          <SideItem key={f.key} t={t} ui={ui} label={f.label} icon={f.icon} n={n[f.key]} on={!s.group && s.filter === f.key} onClick={() => ctrl.pick(f.key, '')} dataKey={'side:' + f.key} />
        ))}
      </chakra.nav>
      <Box className="nd-side-label" css={{ padding: '18px 10px 6px', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', color: t.faint }}>Lists</Box>
      <chakra.nav className="nd-side-group" css={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
        {lists.map(l => (
          <SideItem key={l.name} t={t} ui={ui} label={l.name} icon={l.name === 'Inbox' ? 'inbox' : 'list'} n={l.open} on={s.group === l.name} onClick={() => ctrl.pick('all', l.name)} dataKey={'list:' + l.name} />
        ))}
      </chakra.nav>
      {s.naming
        ? <NewList ctrl={ctrl} t={t} ui={ui} />
        : <SideItem t={t} ui={ui} add label="New list" icon="folder-plus" onClick={() => ctrl.startNaming()} dataKey="side-new" />}
    </chakra.aside>
  );
}

function SideItem({ t, ui, label, icon, n, on, onClick, dataKey, add }) {
  const css = merge(reset(t), {
    display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: '10px', width: '100%',
    padding: '8px 10px', borderRadius: '11px', fontSize: '14px', color: t.dim,
    borderWidth: '1px', borderStyle: 'solid', borderColor: 'transparent', whiteSpace: 'nowrap',
    transition: 'background 140ms ease, color 140ms ease, border-color 140ms ease',
    '& .nd-icon': { color: on ? t.accent : t.faint, transition: 'color 140ms ease' },
    '& .nd-btn-label': { flex: '1 1 auto', minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis', textAlign: 'left' },
    '&:hover': { background: t.glass2, color: add ? t.faint : t.ink, boxShadow: 'none' },
  },
  on && {
    background: t.glass3, borderColor: t.line, color: t.ink, fontWeight: '600', boxShadow: `inset 0 1px 0 ${t.shine}`,
    '&:hover': { background: t.glass3, color: t.ink, boxShadow: `inset 0 1px 0 ${t.shine}` },
  },
  add && { marginTop: '8px', color: t.faint },
  ui.mobile && { display: 'flex', alignItems: 'center', minHeight: '44px' });
  return (
    <Btn
      className={'nd-side-item' + (on ? ' is-on' : '') + (add ? ' nd-side-add' : '')} css={css} onClick={onClick} label={label} dataKey={dataKey} kind="side" aria-current={add ? undefined : (on ? 'true' : 'false')}
      after={add ? null : <chakra.span className="nd-side-n" css={{ flex: 'none', fontSize: '12px', color: t.faint, fontVariantNumeric: NUM, fontWeight: '500' }}>{n ? n : ''}</chakra.span>}
    >
      <Icon name={icon} />
    </Btn>
  );
}

/* Naming a new list: Enter or leaving the box adds it, Escape doesn't. */
function NewList({ ctrl, t, ui }) {
  const ref = useRef(null);
  const done = useRef(false);
  useEffect(() => { const id = setTimeout(() => { if (ref.current) ref.current.focus(); }, 0); return () => clearTimeout(id); }, []);
  const finish = commit => {
    if (done.current) return;
    done.current = true;
    ctrl.finishNaming(commit, ref.current ? ref.current.value : '');
  };
  return (
    <Box
      className="nd-side-new"
      css={merge({
        display: 'flex', alignItems: 'center', gap: '10px', marginTop: '8px', padding: '4px 10px', borderRadius: '11px',
        background: t.glass2, borderWidth: '1px', borderStyle: 'solid', borderColor: t.line2, color: t.faint,
        '&:focus-within': { boxShadow: `0 0 0 2px ${t.accent}` },
      }, ui.mobile && { minHeight: '44px' })}
    >
      <Icon name="folder-plus" />
      <chakra.input
        ref={ref}
        type="text"
        className="nd-side-input"
        placeholder="List name"
        aria-label="New list name"
        css={field(t, { height: '30px', padding: '0', fontSize: '14px' })}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); finish(true); }
          if (e.key === 'Escape') { e.preventDefault(); finish(false); }
        }}
        onBlur={() => finish(true)}
      />
    </Box>
  );
}

/* ---- header --------------------------------------------------------------- */

function Header({ ctrl, t, ui }) {
  const s = ctrl.state;
  const b = M.board(s.items, s.today);
  const n = b.counts.due;
  const tone = b.counts.overdue ? 'is-late' : n ? 'is-due' : 'is-clear';
  const heading = { margin: '0', color: t.ink, fontFamily: 'body', fontStyle: 'normal', fontVariant: 'normal', textTransform: 'none' };
  return (
    <chakra.header
      className="nd-head"
      css={merge(
        { display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '16px', padding: '0 4px 2px' },
        ui.compact && { flexDirection: 'column', alignItems: 'flex-start', gap: '10px' },
      )}
    >
      <div className="nd-head-text">
        <Box className="nd-head-line" css={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Btn
            className="nd-side-toggle"
            tip="Show or hide the sidebar"
            aria-expanded={String(ui.narrow ? ui.drawer : ctrl.plugin.settings.sidebar !== false)}
            onClick={() => ctrl.toggleSide()}
            css={merge(reset(t), {
              flex: 'none', display: 'inline-flex', padding: '7px', borderRadius: '10px', color: t.faint,
              transition: 'background 140ms ease, color 140ms ease',
              '&:hover': { background: t.glass2, color: t.ink, boxShadow: 'none' },
            }, ui.mobile && square)}
          >
            <Icon name="panel-left" size="19px" />
          </Btn>
          <chakra.h1
            className="nd-greet"
            css={merge(heading, {
              fontSize: ui.compact || ui.mobile ? '26px' : '32px', fontWeight: '600', letterSpacing: '-0.022em', lineHeight: '1.1', textShadow: t.lift,
            })}
          >
            {ctrl.greeting()}
          </chakra.h1>
        </Box>
        <Box className="nd-sub" css={{ marginTop: '7px', fontSize: '14px', color: t.dim }}>{M.summary(b)}</Box>
      </div>
      <Box
        className="nd-head-right"
        css={ui.compact
          ? { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '10px' }
          : { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}
      >
        <div className="nd-count">
          <Box
            className={'nd-pill nd-pill-count ' + tone}
            css={merge(pillCss(t),
              { padding: '6px 13px', fontSize: '13px', fontWeight: '600', color: t.ink, '& .nd-icon': { width: '13px', height: '13px' }, '& .nd-icon svg': { width: '13px', height: '13px' } },
              tone === 'is-late' && { background: t.lateSoft, borderColor: t.lateLine, color: t.late },
              tone === 'is-due' && { borderColor: t.line2 },
              tone === 'is-clear' && { color: t.faint, fontWeight: '500' })}
          >
            <Icon name={b.counts.overdue ? 'bell-ring' : 'bell'} size="13px" />
            <span>{n ? `${n} to do` : 'Clear'}</span>
          </Box>
        </div>
        <Box className="nd-date" css={{ fontSize: '12.5px', color: t.faint, letterSpacing: '0.02em' }}>{D.shortDate(s.today, s.today)}</Box>
      </Box>
    </chakra.header>
  );
}

/* ---- quick add ------------------------------------------------------------ */

function QuickAdd({ ctrl, t, ui }) {
  const s = ctrl.state;
  const raw = s.addText.trim();
  const bits = [];
  if (raw) {
    const q = parseQuick(raw, s.today);
    if (q.due) bits.push(D.relative(q.due, s.today));
    if (q.time) bits.push(q.time);
    if (q.priority !== 'normal') bits.push(q.priority);
    if (q.repeat) bits.push(R.describe(q.repeat).toLowerCase());
    for (const g of q.tags) bits.push(g);
  }
  const hintOn = bits.length > 0;
  return (
    <Box
      className="nd-add nd-glass"
      css={merge(glass(t), {
        position: 'relative', display: 'flex', alignItems: 'center', gap: '10px',
        padding: '4px 6px 4px 14px', borderRadius: '20px', minHeight: '54px',
        '&:focus-within': { boxShadow: ring(t) },
      })}
    >
      <Icon name="plus" className="nd-add-icon" css={{ color: t.faint }} />
      <chakra.input
        ref={el => { ctrl.addInputEl = el; }}
        type="text"
        className="nd-add-input"
        /* The long placeholder teaches the syntax; on a phone it only truncates. */
        placeholder={ui.mobile ? 'Add a reminder…' : 'Renew the car licence tomorrow at 9am !high #admin'}
        aria-label="Add a reminder"
        value={s.addText}
        onChange={e => ctrl.setAddText(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); ctrl.commitQuickAdd(); }
          if (e.key === 'Escape') ctrl.setAddText('');
        }}
        css={field(t, { fontSize: '15.5px', padding: '10px 0', height: 'auto' })}
      />
      {/* What the parser understood, announced as it changes. */}
      <Box
        className={'nd-add-hint' + (hintOn ? ' is-on' : '')}
        aria-live="polite"
        aria-atomic="true"
        css={merge(
          { position: 'absolute', left: '41px', right: '96px', bottom: '-19px', display: hintOn ? 'flex' : 'none', flexWrap: hintOn ? 'wrap' : undefined, gap: '6px', fontSize: '11.5px', color: t.faint, pointerEvents: 'none' },
          ui.compact && { position: 'static', margin: '0 0 6px 4px' },
        )}
      >
        {bits.map((x, i) => (
          <chakra.span key={i} className="nd-hint-bit" css={{ padding: '1px 7px', borderRadius: '999px', background: t.glass2, borderWidth: '1px', borderStyle: 'solid', borderColor: t.line }}>{x}</chakra.span>
        ))}
      </Box>
      <Btn
        className="nd-add-go"
        label="Add"
        tip="Add this reminder"
        onClick={() => ctrl.commitQuickAdd()}
        css={merge(reset(t), {
          flex: 'none', padding: '9px 16px', borderRadius: '12px', fontSize: '14px', fontWeight: '600',
          background: t.glass3, borderWidth: '1px', borderStyle: 'solid', borderColor: t.line2, color: t.ink,
          transition: 'background 140ms ease, transform 140ms ease',
          '&:hover': { background: t.goHover, boxShadow: 'none', transform: 'translateY(-1px)' },
        }, ui.mobile && merge(touch, { justifyContent: 'center' }))}
      />
    </Box>
  );
}

/* ---- filter bar ----------------------------------------------------------- */

function FilterBar({ ctrl, t, ui }) {
  const s = ctrl.state;
  const n = M.viewCounts(M.board(s.items, s.today));
  return (
    <Box
      className="nd-bar"
      css={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginTop: '12px', justifyContent: ui.hasSide ? 'flex-end' : undefined }}
    >
      {/* The sidebar carries the views; the chips would only repeat them. */}
      <Box className="nd-chips" css={{ display: ui.hasSide ? 'none' : 'flex', gap: '7px', flexWrap: 'wrap', flex: '1 1 auto' }}>
        {FILTERS.map(f => {
          const on = !s.group && s.filter === f.key;
          return (
            <Btn
              key={f.key}
              className={'nd-chip' + (on ? ' is-on' : '')}
              label={f.label}
              aria-pressed={on ? 'true' : 'false'}
              dataKey={'chip:' + f.key}
              kind="chip"
              onClick={() => ctrl.pick(f.key, '')}
              after={n[f.key] ? <chakra.span className="nd-chip-n" css={{ fontSize: '11px', opacity: 0.62, fontVariantNumeric: NUM }}>{n[f.key]}</chakra.span> : null}
              css={merge(reset(t), glass(t), {
                display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', borderRadius: '999px',
                fontSize: '13px', color: t.dim, transition: 'color 140ms ease, background 140ms ease, border-color 140ms ease',
                '& .nd-icon, & .nd-icon svg': { width: '14px', height: '14px' },
                '&:hover': { color: t.ink, background: t.glass2, boxShadow: 'none' },
              },
              ui.mobile && merge(flat(t), touch),
              on && {
                color: t.ground, background: t.ink, borderColor: 'transparent', fontWeight: '600',
                '&:hover': { color: t.ground, background: t.ink, boxShadow: 'none' },
              })}
            >
              <Icon name={f.icon} size="14px" />
            </Btn>
          );
        })}
      </Box>
      <Box
        className="nd-search nd-glass"
        css={merge(glass(t), {
          display: 'flex', alignItems: 'center', gap: '8px', padding: '0 8px 0 12px', borderRadius: '999px', height: '36px', minWidth: '200px',
          '&:focus-within': { boxShadow: ring(t) },
        },
        (ui.compact || ui.mobile) && { width: '100%' },
        ui.mobile && { height: 'auto', minHeight: '44px', paddingRight: '0' })}
      >
        <Icon name="search" className="nd-search-icon" css={{ color: t.faint }} />
        <chakra.input
          ref={el => { ctrl.searchEl = el; }}
          type="text"
          className="nd-search-input"
          placeholder="Search reminders"
          aria-label="Search reminders"
          value={s.query}
          onChange={e => ctrl.setQuery(e.target.value)}
          css={field(t, { fontSize: '13.5px', height: '34px', padding: 'var(--input-padding)' })}
        />
        <Btn
          className="nd-search-clear"
          tip="Clear the search"
          onClick={() => ctrl.clearSearch()}
          css={merge(reset(t), {
            display: 'inline-flex', padding: '5px', borderRadius: '999px', color: t.faint,
            '&:hover': { background: t.glass2, color: t.ink, boxShadow: 'none' },
          }, ui.mobile && { alignItems: 'center', justifyContent: 'center', minWidth: '44px', minHeight: '44px' })}
        >
          <Icon name="x" />
        </Btn>
      </Box>
    </Box>
  );
}

function Tags({ ctrl, t, ui }) {
  const s = ctrl.state;
  const tags = M.tagsOf(s.items);
  /* Only the twelve busiest tags get a chip, but the one filtering the
     board always does, or there would be no way to switch it off. */
  const shown = tags.slice(0, 12);
  if (s.tag && shown.indexOf(s.tag) === -1) shown.push(s.tag);
  return (
    <Box className={'nd-tags' + (tags.length ? '' : ' is-hidden')} css={{ display: tags.length ? 'flex' : 'none', gap: '6px', flexWrap: 'wrap', padding: '0 2px' }}>
      {tags.length ? shown.map(g => {
        const on = s.tag === g;
        return (
          <Btn
            key={g}
            className={'nd-tag' + (on ? ' is-on' : '')}
            label={g}
            aria-pressed={on ? 'true' : 'false'}
            dataKey={'tag:' + g}
            kind="tag"
            onClick={() => ctrl.toggleTag(g)}
            css={merge(reset(t), glass(t), {
              display: 'inline-flex', alignItems: 'center', maxWidth: '100%', padding: '3px 10px', borderRadius: '999px', fontSize: '12px', color: t.faint,
              '& .nd-btn-label': { minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
              '&:hover': { color: t.ink, background: 'transparent', boxShadow: 'none' },
            },
            ui.mobile && merge(flat(t), { position: 'relative', '&::after': { content: '""', position: 'absolute', top: '-11px', right: '-3px', bottom: '-11px', left: '-3px', borderRadius: '999px' } }),
            on && { color: t.accent, borderColor: t.accent, '&:hover': { color: t.accent, background: 'transparent', boxShadow: 'none' } })}
          />
        );
      }) : null}
    </Box>
  );
}

/* Which list is on screen and, with the sidebar hidden, the way back. */
function ListHead({ ctrl, t, ui }) {
  const g = ctrl.state.group;
  return (
    <Box className={'nd-list-head' + (g ? '' : ' is-hidden')} css={{ display: g ? 'flex' : 'none', alignItems: 'center', gap: '10px', padding: '6px 4px 0' }}>
      {g ? (
        <>
          <Icon name={g === 'Inbox' ? 'inbox' : 'list'} size="20px" className="nd-list-head-icon" css={{ color: t.accent }} />
          <chakra.h2
            className="nd-list-title"
            css={{ margin: '0', fontSize: '21px', fontWeight: '600', letterSpacing: '-0.015em', color: t.ink, fontFamily: 'body', fontStyle: 'normal', fontVariant: 'normal', textTransform: 'none' }}
          >
            {g}
          </chakra.h2>
          <Btn
            className="nd-list-clear"
            label="All reminders"
            tip="Back to every reminder"
            dataKey="list-clear"
            kind="clear"
            onClick={() => ctrl.pick('all', '')}
            css={merge(reset(t), {
              marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px',
              borderRadius: '999px', fontSize: '12.5px', color: t.faint,
              '&:hover': { background: t.glass2, color: t.ink, boxShadow: 'none' },
            }, ui.mobile && touch)}
          >
            <Icon name="x" size="13px" />
          </Btn>
        </>
      ) : null}
    </Box>
  );
}

/* ---- the list ------------------------------------------------------------- */

function SecHead({ t, title, n, children }) {
  return (
    <Box className="nd-sec-head" css={{ display: 'flex', alignItems: 'baseline', gap: '8px', padding: '0 6px 2px' }}>
      <chakra.span className="nd-sec-title" css={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.1em', color: t.faint }}>{title}</chakra.span>
      <chakra.span className="nd-sec-n" css={{ fontSize: '11.5px', color: t.faint, fontVariantNumeric: NUM }}>{n}</chakra.span>
      {children}
    </Box>
  );
}

const rowsCss = { display: 'flex', flexDirection: 'column', gap: '8px' };
const secCss = { display: 'flex', flexDirection: 'column', gap: '8px' };

function List({ ctrl, t, ui }) {
  const s = ctrl.state;
  const listCss = { display: 'flex', flexDirection: 'column', gap: '24px', marginTop: '4px' };
  if (!s.loaded) {
    return <Box className="nd-list" css={listCss}><Box className="nd-empty" css={emptyCss}>Reading your reminders…</Box></Box>;
  }
  const filtered = M.filterItems(s.items, { query: s.query, tag: s.tag, group: s.group });
  const b = M.board(filtered, s.today);
  const keys = FOR_FILTER[s.filter] || SECTIONS.map(x => x.key);
  const out = [];
  let shown = 0;
  for (const key of keys) {
    const items = key === 'done' ? b.done : b[key];
    if (!items || !items.length) continue;
    shown += items.length;
    out.push(
      <chakra.section key={key} className="nd-sec" css={secCss}>
        <SecHead t={t} title={key === 'done' ? 'Done' : (SECTIONS.find(x => x.key === key) || {}).label} n={items.length} />
        <Box className="nd-rows" css={rowsCss}>{items.map(it => <Row key={rowKey(it)} ctrl={ctrl} it={it} t={t} ui={ui} />)}</Box>
      </chakra.section>,
    );
  }
  /* Done is a record, not a queue: it stays out of the way unless asked for. */
  if (s.filter === 'all' && ctrl.plugin.settings.showDone && b.done.length) {
    const part = b.done.slice(0, DONE_PREVIEW);
    shown += b.done.length;
    out.push(
      <chakra.section key="done-preview" className="nd-sec is-muted" css={secCss}>
        <SecHead t={t} title="Done" n={part.length < b.done.length ? `${part.length} of ${b.done.length}` : b.done.length}>
          {/* Twenty rows are all this section shows; the rest are one click away. */}
          {part.length < b.done.length ? (
            <Btn
              className="nd-link nd-sec-more"
              label={`Show all ${b.done.length}`}
              tip="Show every ticked-off reminder"
              dataKey="done-more"
              kind="more"
              onClick={() => ctrl.pick('done', '')}
              css={merge(reset(t), linkCss(t), {
                marginLeft: 'auto', padding: '0 4px', fontSize: '12px', color: t.dim, textDecoration: 'underline', borderRadius: '6px',
                '&:hover': { color: t.ink, background: 'transparent', boxShadow: 'none' },
              }, ui.mobile && merge(touch, { marginTop: '-12px', marginBottom: '-12px' }))}
            />
          ) : null}
        </SecHead>
        <Box className="nd-rows" css={rowsCss}>{part.map(it => <Row key={rowKey(it)} ctrl={ctrl} it={it} t={t} ui={ui} />)}</Box>
      </chakra.section>,
    );
  }
  return <Box className="nd-list" css={listCss}>{shown ? out : <Empty ctrl={ctrl} t={t} />}</Box>;
}

const rowKey = it => `${it.line}`;

const emptyCss = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '7px', padding: '46px 26px', borderRadius: '20px', textAlign: 'center' };

function Empty({ ctrl, t }) {
  const s = ctrl.state;
  let icon; let title; let sub;
  if (s.query || s.tag) { icon = 'search'; title = 'Nothing matches'; sub = 'Try a different word, or clear the filters.'; }
  else if (s.group && s.filter === 'all') { icon = 'list'; title = `Nothing in ${s.group} yet`; sub = 'Anything you add above goes into this list.'; }
  else if (!s.items.length) { icon = 'bell'; title = 'Nothing on the list yet'; sub = 'Type what you must not forget in the box above — "Renew the car licence tomorrow at 9am".'; }
  else {
    icon = 'check';
    title = s.filter === 'done' ? 'Nothing ticked off yet' : 'All clear here';
    sub = s.filter === 'done' ? 'Ticked reminders collect here.' : 'Nothing in this list needs you right now.';
  }
  return (
    <Box className="nd-empty nd-glass" css={merge(glass(t), emptyCss)}>
      <Icon name={icon} svg="26px" className="nd-empty-icon" css={{ color: t.ghost }} />
      <Box className="nd-empty-title" css={{ fontSize: '16px', fontWeight: '600' }}>{title}</Box>
      <Box className="nd-empty-sub" css={{ fontSize: '13.5px', color: t.faint, maxWidth: '42ch' }}>{sub}</Box>
    </Box>
  );
}

const PRIORITY_RIM = { highest: 'late', high: 'warn', medium: 'accent', low: 'ghost', lowest: 'ghost' };

function Row({ ctrl, it, t, ui }) {
  const s = ctrl.state;
  const late = M.overdueDays(it, s.today);
  const busy = ctrl.busy.get(it);
  const rim = PRIORITY_RIM[it.priority] ? t[PRIORITY_RIM[it.priority]] : 'transparent';
  const iconSm = { '& .nd-icon, & .nd-icon svg': { width: '13px', height: '13px' } };
  const pill = (cls, extra) => merge(pillCss(t), iconSm, extra);
  const isToday = it.due && !late && D.diffDays(s.today, it.due) === 0;

  const rowCss = merge(glass(t), {
    position: 'relative', display: 'flex', alignItems: 'flex-start', gap: '12px',
    padding: '13px 12px 13px 16px', borderRadius: '14px', overflow: 'hidden',
    transition: 'transform 160ms ease, background 160ms ease, border-color 160ms ease, opacity 220ms ease',
    animation: 'nd-rise 320ms ease both',
    /* Priority is a rim of light on the leading edge, not a badge to read. */
    '&::before': { content: '""', position: 'absolute', left: '0', top: '0', bottom: '0', width: '3px', background: rim, transition: 'background 160ms ease', opacity: it.done ? 0.4 : undefined },
    [HOVER]: { '&:hover': merge({ transform: 'translateY(-1px)' }, late ? null : { background: t.glass2, borderColor: t.line2 }) },
    [REDUCED]: { animation: 'none', '&:hover': { transform: 'none' } },
  },
  late && { background: t.lateSoft, borderColor: t.lateRim },
  ui.mobile && flat(t),
  ui.mobile && late && { background: t.plain ? t.lateSoft : t.solidLate },
  ui.mobile && it.done && { background: t.solidDone },
  busy === 'tick' && { opacity: 0.35, transform: 'scale(0.995)' },
  busy && { pointerEvents: 'none' });

  const checkCss = merge(reset(t), {
    flex: 'none', width: '22px', height: '22px', marginTop: '1px', borderRadius: '50%',
    borderWidth: '1.6px', borderStyle: 'solid', borderColor: t.line2, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    color: 'transparent', transition: 'background 160ms ease, border-color 160ms ease, color 160ms ease, transform 160ms ease',
    '& .nd-icon, & .nd-icon svg': { width: '13px', height: '13px' },
    [HOVER]: { '&:hover': { borderColor: it.done ? t.ok : late ? t.lateRing : t.ink, transform: 'scale(1.08)' } },
  },
  late && { borderColor: t.lateRing },
  it.done && { background: t.ok, borderColor: t.ok, color: t.okInk, '&:hover': { background: t.ok, boxShadow: 'none' } },
  ui.mobile && { position: 'relative', '&::after': { content: '""', position: 'absolute', top: '-11px', right: '-11px', bottom: '-11px', left: '-11px', borderRadius: '50%' } });

  const actCss = merge(reset(t), {
    padding: '7px', borderRadius: '9px', color: t.faint,
    '&:hover': { background: t.glass3, color: t.ink, boxShadow: 'none' },
  }, ui.mobile && merge(square, { padding: '9px' }));

  return (
    <Box
      className={'nd-row' + (it.done ? ' is-done' : '') + (late ? ' is-late' : '') + (busy === 'tick' ? ' is-ticking' : busy === 'untick' ? ' is-unticking' : '')}
      data-priority={it.priority || 'normal'}
      aria-busy={busy ? 'true' : undefined}
      css={rowCss}
    >
      <Btn
        className="nd-check"
        tip={it.done ? 'Mark as not done' : 'Mark as done'}
        aria-pressed={it.done ? 'true' : 'false'}
        dataKey={'row-check:' + it.line}
        kind="check"
        onClick={() => ctrl.tick(it)}
        css={checkCss}
      >
        <Icon name="check" size="13px" className="nd-check-mark" />
      </Btn>
      <Box className="nd-row-main" css={{ flex: '1 1 auto', minWidth: '0', display: 'flex', flexDirection: 'column', gap: '7px' }}>
        <Btn
          className={'nd-row-title' + (it.done ? ' is-done' : '')}
          label={it.title || '(untitled)'}
          tip="Edit this reminder"
          dataKey={'row-title:' + it.line}
          kind="title"
          onClick={() => ctrl.edit(it)}
          css={merge(reset(t), {
            fontSize: '15px', lineHeight: '1.34', color: it.done ? t.dim : t.ink, wordBreak: 'break-word',
            padding: '0', borderRadius: '4px', transition: 'color 140ms ease',
            display: 'block', width: '100%', textAlign: 'left', justifyContent: 'flex-start', whiteSpace: 'normal',
            textDecoration: it.done ? 'line-through' : undefined,
            '&:hover': { color: it.done ? t.dim : t.accent, background: 'transparent', boxShadow: 'none' },
          })}
        />
        <Box className="nd-row-meta" css={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          {it.due ? (
            <chakra.span
              className={'nd-pill nd-due' + (late ? ' is-late' : isToday ? ' is-today' : '')}
              css={pill('due', late ? { background: t.lateSoft, borderColor: t.lateLine, color: t.late } : isToday ? { color: t.ink, borderColor: t.line2 } : null)}
            >
              <Icon name={late ? 'flag' : 'calendar'} size="13px" />
              <span>{D.relative(it.due, s.today)}</span>
              {late > 0 ? <chakra.span className="nd-late-n" css={{ fontWeight: '400', display: ui.narrow ? 'none' : undefined }}>{late === 1 ? '1 day late' : `${late} days late`}</chakra.span> : null}
            </chakra.span>
          ) : null}
          {it.time ? <chakra.span className="nd-pill nd-time" css={pill('time')}><Icon name="clock" size="13px" /><span>{it.time}</span></chakra.span> : null}
          {it.repeat ? <chakra.span className="nd-pill nd-repeat" css={pill('repeat')}><Icon name="repeat" size="13px" /><span>{R.describe(it.repeat) || it.repeat}</span></chakra.span> : null}
          {/* A long tag or list name ends in an ellipsis instead of pushing the row wider. */}
          {it.group ? <chakra.span className="nd-pill nd-group" css={pill('group', { display: 'block', textOverflow: 'ellipsis', color: t.faint, background: 'transparent' })}>{it.group}</chakra.span> : null}
          {(it.tags || []).map(g => <chakra.span key={g} className="nd-pill nd-tagpill" css={pill('tag', { display: 'block', textOverflow: 'ellipsis', color: t.accent, background: 'transparent' })}>{g}</chakra.span>)}
          {it.done && it.doneDate ? <chakra.span className="nd-pill nd-donepill" css={pill('done', { color: t.ok, background: 'transparent', borderColor: 'transparent' })}>{`Done ${D.relative(it.doneDate, s.today).toLowerCase()}`}</chakra.span> : null}
        </Box>
      </Box>
      <Box
        className="nd-row-acts"
        css={{
          display: 'flex', alignItems: 'center', gap: '2px', flex: 'none', opacity: ui.mobile || ui.compact ? 1 : 0, transition: 'opacity 140ms ease',
          '.nd-row:hover &, .nd-row:focus-within &': { opacity: 1 },
          /* No hover to reveal them on a touch screen, whatever the pane. */
          '@media (hover: none)': { opacity: 1 },
        }}
      >
        {it.done ? null : (
          <Btn className="nd-act" tip="Snooze" dataKey={'row-snooze:' + it.line} kind="snooze" onClick={e => ctrl.snoozeMenu(it, e)} css={actCss}>
            <Icon name="alarm-clock" />
          </Btn>
        )}
        <Btn className="nd-act" tip="More" dataKey={'row-more:' + it.line} kind="more" onClick={e => ctrl.rowMenu(it, e)} css={actCss}>
          <Icon name="more-horizontal" />
        </Btn>
      </Box>
    </Box>
  );
}

/* ---- footer --------------------------------------------------------------- */

const linkCss = t => ({
  display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: t.faint, padding: '5px 8px', borderRadius: '8px',
  '& .nd-icon, & .nd-icon svg': { width: '13px', height: '13px' },
  '&:hover': { color: t.ink, background: t.glass2, boxShadow: 'none' },
});

function Foot({ ctrl, t, ui, s }) {
  const b = M.board(s.items, s.today);
  const css = merge(reset(t), linkCss(t), ui.mobile && touch);
  return (
    <chakra.footer
      className="nd-foot"
      css={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', padding: '16px 6px 0', marginTop: '8px', borderTopWidth: '1px', borderTopStyle: 'solid', borderTopColor: t.line }}
    >
      <Btn className="nd-link" label="Open the note" tip="Open Reminders.md" onClick={() => ctrl.openNote()} css={css}><Icon name="pencil" size="13px" /></Btn>
      <Btn className="nd-link" label="Export to calendar" tip="Write the .ics file your phone can import" onClick={() => ctrl.exportICS()} css={css}><Icon name="download" size="13px" /></Btn>
      <Box className="nd-foot-note" css={{ marginLeft: 'auto', fontSize: '11.5px', color: t.faint, display: ui.mobile ? 'none' : undefined }}>
        {`${b.counts.open} open · ${b.counts.done} done · ${ctrl.store.path()}`}
      </Box>
    </chakra.footer>
  );
}
