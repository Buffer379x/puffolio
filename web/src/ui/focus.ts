/**
 * Focus rules (DESIGN_SYSTEM.md, "Fokusführung"):
 * - when an action removes the focused element, focus goes to its neighbour in the list,
 *   else to the page heading, never to <body>;
 * - after "Rückgängig", focus goes to the restored element.
 * Elements that open a liquid carry data-open="<id>".
 */
export const openSel = (id: string) => `[data-open="${CSS.escape(id)}"]`;

export function focusLater(selectors: (string | null | undefined)[]) {
  // Two frames: the removal and any dialog that returns focus have to happen first.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      for (const sel of selectors) {
        if (!sel) continue;
        const el = document.querySelector<HTMLElement>(sel);
        if (el) return el.focus();
      }
      (document.querySelector<HTMLElement>('main h1[tabindex]') ?? document.getElementById('main'))?.focus();
    }),
  );
}

/** The item to focus after `removed` leave `list`: the next one that stays, else the previous. */
export function neighbour<T extends { id: string }>(list: T[], removed: string[]) {
  const last = Math.max(...removed.map((id) => list.findIndex((x) => x.id === id)));
  const after = list.slice(last + 1).find((x) => !removed.includes(x.id));
  const before = list
    .slice(0, Math.max(0, last))
    .reverse()
    .find((x) => !removed.includes(x.id));
  return (after ?? before)?.id;
}

/** "Strg" on Windows and Linux, "⌘" on Apple platforms. */
export const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Strg';
