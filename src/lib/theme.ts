import type { Appearance } from './types';

export type Theme = 'light' | 'dark';

/** The colour of the browser's own chrome (the iOS status bar, an Android address bar) in each theme. */
export const THEME_COLOR: Record<Theme, string> = { light: '#f2f2f7', dark: '#000000' };

/**
 * Which theme to show. A forced light or dark wins; otherwise the device decides.
 * index.html runs the same rule before first paint, so keep the two in step.
 */
export function resolveTheme(appearance: Appearance | undefined, systemDark: boolean): Theme {
  if (appearance === 'light') return 'light';
  if (appearance === 'dark') return 'dark';
  return systemDark ? 'dark' : 'light';
}

/** The slice of `document` that applyTheme touches, so it can be tested without a browser. */
export interface ThemeTarget {
  documentElement: { dataset: DOMStringMap; style: { colorScheme: string } };
  querySelectorAll(selector: string): Iterable<{ setAttribute(name: string, value: string): void; removeAttribute(name: string): void }>;
}

/**
 * Puts a theme on the page. The styles key off `data-theme`, and the theme-color meta tags are set to one colour
 * (their `media` conditions follow the device, which would be wrong when the theme is forced).
 */
export function applyTheme(theme: Theme, doc: ThemeTarget = document): void {
  const root = doc.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  for (const meta of doc.querySelectorAll('meta[name="theme-color"]')) {
    meta.setAttribute('content', THEME_COLOR[theme]);
    meta.removeAttribute('media');
  }
}
