import { useEffect } from 'react';
import { Platform } from 'react-native';

const STYLE_ELEMENT_ID = 'lineagetree-focus-ring';

/** Pure so it can be unit-tested; see useWebFocusRing. */
export function buildFocusRingCss(color: string) {
  return [
    // Keyboard focus gets a clear ring on every interactive element...
    `[role="button"]:focus-visible, [role="tab"]:focus-visible, [role="link"]:focus-visible, [role="menuitem"]:focus-visible,`,
    `[role="checkbox"]:focus-visible, [role="switch"]:focus-visible, button:focus-visible, a:focus-visible, [data-focus-ring]:focus-visible {`,
    `  outline: 3px solid ${color} !important; outline-offset: 2px !important;`,
    `}`,
    // ...while mouse and touch focus stay ring-free.
    `[role="button"]:focus:not(:focus-visible), [role="tab"]:focus:not(:focus-visible), [data-focus-ring]:focus:not(:focus-visible) { outline: none; }`,
  ].join('\n');
}

/**
 * Web only: shows a visible focus ring for keyboard navigation (:focus-visible) on navigation,
 * tree switcher, menu and canvas controls. Replaces the old per-control outlineWidth: 0 reset,
 * which hid focus entirely. No-op on native.
 */
export function useWebFocusRing(color: string) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let element = document.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement | null;
    if (!element) {
      element = document.createElement('style');
      element.id = STYLE_ELEMENT_ID;
      document.head.appendChild(element);
    }
    element.textContent = buildFocusRingCss(color);
  }, [color]);
}
