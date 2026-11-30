'use strict';
/* Chakra's styles, kept inside Nudge's own boxes. Emotion writes one class
   per style (specificity 0,1,0), which loses to Obsidian's own
   `button:not(.clickable-icon)` and `input[type='text']` rules (0,1,1). Every
   rule emotion writes is put under `.nd-root ` (0,2,0 and up) so Chakra wins
   inside the board and the editor and touches nothing outside them. That
   includes Chakra's page rules: `html` becomes `.nd-root html`, which matches
   nothing. Keyframe steps are left as they are.

   A nested `&` expands to the parent's selector AFTER this plugin has scoped
   it, so `.nd-row:hover &` arrives as `.nd-row:hover .nd-root .ndk-x`, and
   `&&` as `.nd-root .ndk-x.nd-root .ndk-x`: both would need a second
   .nd-root inside the first and match nothing. So every `.nd-root ` already
   in a selector is taken out and the root put back once, in front. The class
   key `ndk` keeps emotion's class names apart from the plugin's own `nd-`
   names.

   No prefixer runs (a custom plugin list replaces emotion's default), so a
   rule that needs a -webkit- twin on iOS 15 spells it out itself. */

const createCache = require('@emotion/cache').default;

const ROOT = '.nd-root';
const INNER = /\.nd-root\s+/g;

function scopeRules(element) {
  if (element.type !== 'rule') return;
  for (let p = element.parent; p; p = p.parent) if (p.type === '@keyframes') return;
  element.props = element.props.map(s => `${ROOT} ${s.replace(INNER, '').trim()}`);
}

function makeCache(container) {
  return createCache({ key: 'ndk', container: container || document.head, stylisPlugins: [scopeRules], prepend: false });
}

/* Remove what the cache wrote when the last screen closes. */
function dropCache(cache) {
  try { cache.sheet.flush(); } catch (e) { /* already gone */ }
}

module.exports = { makeCache, dropCache, scopeRules, ROOT };
