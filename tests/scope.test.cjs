'use strict';
/* The style scoping (src/ui/scope.js): every emotion rule sits under
   .nd-root exactly once, so Chakra's rules outrank Obsidian's app.css inside
   the board and touch nothing outside it. A nested `&` arrives already
   scoped (`.nd-row:hover &`, `&&`); without the clean-up those selectors
   carry .nd-root twice and match nothing: the row actions never appeared on
   hover. */
const assert = require('node:assert');
const { scopeRules } = require('../src/ui/scope');

const rule = (props, parent) => ({ type: 'rule', props, parent: parent || null });
const scoped = (props, parent) => { const e = rule(props, parent); scopeRules(e); return e.props; };

assert.deepStrictEqual(scoped(['.ndk-a', '.ndk-a:hover']), ['.nd-root .ndk-a', '.nd-root .ndk-a:hover']);
assert.deepStrictEqual(scoped(['.nd-root .nd-app']), ['.nd-root .nd-app'], 'already scoped: left as it was');
assert.deepStrictEqual(scoped([':root', 'html']), ['.nd-root :root', '.nd-root html'], 'page rules match nothing');
assert.deepStrictEqual(scoped(['.nd-row:hover .nd-root .ndk-a', '.nd-row:focus-within .nd-root .ndk-a']), ['.nd-root .nd-row:hover .ndk-a', '.nd-root .nd-row:focus-within .ndk-a'], 'an ancestor & keeps one root, in front');
assert.deepStrictEqual(scoped(['.nd-root .ndk-a.nd-root .ndk-a']), ['.nd-root .ndk-a.ndk-a'], '&& doubles the class, not the root');
assert.deepStrictEqual(scoped(['.ndk-a'], { type: '@media', parent: null }), ['.nd-root .ndk-a'], 'inside @media still scoped');
assert.deepStrictEqual(scoped(['0%', '100%'], { type: '@keyframes', parent: null }), ['0%', '100%'], 'keyframe steps left alone');
const decl = { type: 'decl', props: 'color', parent: null };
scopeRules(decl);
assert.strictEqual(decl.props, 'color', 'declarations untouched');
console.log('scope OK');
