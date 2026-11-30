/* Puts a React screen into one of Nudge's boxes, on Chakra UI v3. The system
   (src/ui/theme.js) has no reset and no cascade layers and keeps its tokens on
   the screen's own .nd-app box; emotion's rules are scoped under .nd-root
   (src/ui/scope.js), which the host element carries. The controller is a
   plain class with subscribe()/snapshot(): the screen draws again whenever it
   emits. One style cache serves every open screen (the board, the editor) and
   is removed when the last one closes. */
import React, { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { CacheProvider } from '@emotion/react';
import { ChakraProvider } from '@chakra-ui/react';
import { system } from './theme';
import { makeCache, dropCache, ROOT } from './scope';

let shared = null;
let users = 0;

function Root({ ctrl, Screen }) {
  useSyncExternalStore(ctrl.subscribe.bind(ctrl), ctrl.snapshot.bind(ctrl));
  return (
    <CacheProvider value={shared}>
      <ChakraProvider value={system}>
        <Screen ctrl={ctrl} />
      </ChakraProvider>
    </CacheProvider>
  );
}

export function mountScreen(el, ctrl, Screen) {
  if (!shared) shared = makeCache();
  users++;
  el.classList.add(ROOT.slice(1));
  const root = createRoot(el);
  /* Drawn now, not on React's next tick: the view never opens empty. */
  flushSync(() => root.render(<Root ctrl={ctrl} Screen={Screen} />));
  let done = false;
  return () => {
    if (done) return;
    done = true;
    root.unmount();
    el.classList.remove(ROOT.slice(1));
    users--;
    if (users <= 0 && shared) { dropCache(shared); shared = null; users = 0; }
  };
}
