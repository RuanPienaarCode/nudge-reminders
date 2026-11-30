/* One of Obsidian's lucide icons in a span React never fills itself:
   setIcon draws the svg after each commit that changes the name. `size` is
   the box, `svg` the drawing (they differ only for the empty state's icon,
   whose 26px drawing sits in a 17px box, as it always has). */
import React, { useLayoutEffect, useRef } from 'react';
import { chakra } from '@chakra-ui/react';
import { setIcon } from 'obsidian';

export function Icon({ name, size, svg, className, css }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const n = ref.current;
    if (!n) return;
    while (n.firstChild) n.removeChild(n.firstChild);
    try { setIcon(n, name); } catch (e) { /* no lucide here */ }
  }, [name]);
  const box = size || '17px';
  const draw = svg || box;
  return (
    <chakra.span
      ref={ref}
      aria-hidden="true"
      className={'nd-icon' + (className ? ' ' + className : '')}
      css={Object.assign({
        display: 'inline-flex', width: box, height: box, alignItems: 'center', justifyContent: 'center', flex: 'none',
        '& svg': { width: draw, height: draw, display: 'block' },
      }, css || {})}
    />
  );
}
