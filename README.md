# Nudge Reminders

A glass board for the things you must not forget, inside Obsidian.

Reminders live as plain checkbox lines in **one note**. Nothing is locked in a
plugin database: the Tasks plugin reads them, a search finds them, and you can
edit them by hand on any device.

```markdown
## Home
- [ ] Renew the car licence ⏰ 09:00 #admin 📅 2026-09-20 ⏫ 🔁 every year
```

## What it does

- **Buckets, not a pile.** Overdue, Today, Tomorrow, This week, Later, Someday —
  each answers a different question, so they never share a list.
- **One typed line.** `Renew the car licence tomorrow at 9am !high #admin` becomes
  a dated, prioritised, tagged reminder. It shows you what it understood before
  you commit, and it never eats a word it didn't understand.
- **Repeats that behave.** `🔁 every month` rolls the next one out when you tick
  the last, clamps month ends (the 31st stays month-end, it doesn't spill into
  the 3rd), and catches up past today rather than handing back another overdue
  date. `when done` counts from the day you ticked it — a chore, not a deadline.
- **Snooze** to tomorrow, three days, next week — counted from today, not from a
  date that has already passed.
- **Groups** are your own `##` headings. A `#` title is a title, not a group.
- **A count on the bell** in the ribbon: what is overdue or due today.

## Being told

Two mechanisms, because one of them cannot reach a locked phone:

1. **Notices in Obsidian** — while Obsidian is open. Timed reminders speak a
   settable number of minutes ahead; everything else, and anything overdue, is
   raised once at a daily hour you choose.
2. **A calendar file** — `Reminders.ics`, written into your vault. Open it on
   your phone and Apple Calendar adds the reminders with their alarms, which
   fire whether or not Obsidian is running. **This is one way**: ticking a
   reminder off in Calendar does not tick it off in the vault. Each reminder
   keeps the same event id from one export to the next, so a calendar that
   honours updates replaces its old event rather than adding a second. A
   repeating reminder goes out as its next occurrence only, and a reminder
   with a time but no date is not exported, so re-export after ticking or
   rescheduling.

## The line format

Obsidian Tasks' emoji vocabulary, used as-is:

| Token | Means |
|---|---|
| `📅 2026-09-20` | due |
| `⏰ 09:00` | a clock time (Nudge's one addition; Tasks reads it as description text, so Nudge always writes it before the Tasks fields — Tasks reads fields from the end of the line and stops at the first thing that isn't one) |
| `🔺 ⏫ 🔼 🔽 ⏬` | highest, high, medium, low, lowest |
| `🔁 every month` | repeat — `every day / week / month / year`, `every 3 days`, `every weekday`, `every monday`, `every week on Monday, Thursday`, `every month on the 1st` / `on the last` / `on the second Tuesday`, any of them `when done`. A repeat Nudge can't read is left open when you tick it, never silently ended |
| `✅ 2026-09-21` | ticked on |
| `➕ 🛫 ⏳ 🆔 ⛔` | read, kept and written back. The board doesn't show them; a repeat moves `🛫` and `⏳` along with its due date, and other plugins can move them through the store (below) |

Anything Nudge doesn't drive the UI from still round-trips, so a reminder edited
here never comes back smaller than it went in.

Earlier builds wrote `⏰` after `📅`, which hides the due date from Tasks. Run
**Nudge Reminders: Fix timed reminders for the Tasks plugin** once to move the time in
every such line; nothing else on the line changes. Editing a reminder fixes it
too.

## What it reads and writes

- **Your reminders note** (`Reminders.md` by default, set in the plugin's
  settings). Opening the board creates it if it doesn't exist. Nudge edits
  only the reminder lines it is asked to change; prose, headings and other
  plugins' tasks are left byte for byte as they were.
- **The calendar file** (`Reminders.ics` by default), only when you export it
  or turn on automatic export.

Nothing else in the vault is touched. Nudge makes **no network requests** and
collects no telemetry; the only clipboard use is the *Copy the deep link*
command, when you run it.

## For other plugins

The store is Nudge's API. Read and change reminders through it rather than
parsing or patching the note yourself: its writes follow the board's rules (one
line changed, the rest of the note left byte for byte, `⏰` kept in front of the
Tasks fields), queue behind each other, and refresh an open board.

```js
const store = app.plugins.plugins['nudge-reminders']?.store;
```

| Call | Does | Resolves to |
|---|---|---|
| `load()` | reads the note | `{ text, items, groups, lists }` |
| `add(fields)` | adds a reminder from `title`, `due`, `time`, `priority`, `repeat`, `tags`, `group`, … | the line written, or `{ ok: false }` |
| `addList(name)` | adds a `##` list | `{ ok, name, existed }` |
| `toggle(item, today?)` | ticks or unticks; ticking a `🔁` leaves the next one open | `{ ok, rolled, reason? }` — `reason` is `'repeat'` (a repeat Nudge can't read, left open) or `'stale'` |
| `update(item, fields)` | re-spells the line; a new `group` moves it to that list | `{ ok, moved? }` |
| `snooze(item, days, today?)` | sets `📅` to today plus `days` | `{ ok }` |
| `setDate(item, field, date)` | moves one date and no other: `field` is `'due'` (`📅`), `'scheduled'` (`⏳`) or `'start'` (`🛫`); `date` is `YYYY-MM-DD`, or `''` / `null` to clear it | `{ ok }` |
| `setDue(item, date)` | `setDate(item, 'due', date)` | `{ ok }` |
| `remove(item)` | deletes the line | `{ ok }` |

`item` is one of `load().items`, passed back as it came: the store finds the
line again by its text and list, even when lines above it have moved. A call it
can't carry out — an unknown field, a date that isn't a real date, a reminder
that is no longer in the note — writes nothing and resolves to `{ ok: false }`.
Tick through `toggle`: it is what rolls a repeat forward.

## Building it

```bash
./build.sh            # bundle src/ into main.js, copy styles, run the guard suite
./scripts/deploy.sh   # install into the vault and prove the bytes match
npm run preview       # browser harness: python3 -m http.server 8822 → /_preview/preview.html
node scripts/preview.mjs <dir>   # screenshots under Obsidian's app.css, light and dark
```

`main.js` and the root `styles.css` are **build output** — edit `src/` only. The
build targets `safari15`, the real engine floor on iOS, not `minAppVersion`.

The board is drawn with React 18 on Chakra UI v3 (`src/ui/`): `theme.js` holds
the colours (no reset, no cascade layers), `scope.js` keeps every style rule
under `.nd-root` so it outranks app.css and touches nothing outside the board,
and `Board.jsx` draws what `src/board.js` (a plain controller) holds. The
editor modal, menus, notices and the settings tab stay Obsidian's own. A change
to the board is checked by pixels: take `scripts/preview.mjs` shots before and
after. `tests/view.test.cjs` drives the board in happy-dom.

## Licence

AGPL-3.0-only.
