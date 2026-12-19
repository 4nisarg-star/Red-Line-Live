import { describe, expect, it } from 'vitest';
import { applyTheme, resolveTheme, THEME_COLOR, type ThemeTarget } from './theme';

describe('resolveTheme', () => {
  it('follows the device when set to system', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('stays light or dark whatever the device says', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('light', false)).toBe('light');
    expect(resolveTheme('dark', true)).toBe('dark');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('treats a missing or unknown setting as system', () => {
    expect(resolveTheme(undefined, true)).toBe('dark');
    expect(resolveTheme('sepia' as never, false)).toBe('light');
  });
});

describe('applyTheme', () => {
  const page = () => {
    const metas = [
      { attrs: new Map([['content', '#f2f2f7'], ['media', '(prefers-color-scheme: light)']]) },
      { attrs: new Map([['content', '#000000'], ['media', '(prefers-color-scheme: dark)']]) },
    ].map((m) => ({
      ...m,
      setAttribute: (k: string, v: string) => void m.attrs.set(k, v),
      removeAttribute: (k: string) => void m.attrs.delete(k),
    }));
    const doc: ThemeTarget = {
      documentElement: { dataset: {} as DOMStringMap, style: { colorScheme: '' } },
      querySelectorAll: (sel) => (sel === 'meta[name="theme-color"]' ? metas : []),
    };
    return { doc, metas };
  };

  it('marks the page and tells the browser which scheme to draw its own controls in', () => {
    const { doc } = page();
    applyTheme('dark', doc);
    expect(doc.documentElement.dataset.theme).toBe('dark');
    expect(doc.documentElement.style.colorScheme).toBe('dark');
    applyTheme('light', doc);
    expect(doc.documentElement.dataset.theme).toBe('light');
    expect(doc.documentElement.style.colorScheme).toBe('light');
  });

  it('gives every theme-color tag the theme own colour and drops the device-based conditions', () => {
    const { doc, metas } = page();
    applyTheme('light', doc);
    for (const m of metas) expect(Object.fromEntries(m.attrs)).toEqual({ content: THEME_COLOR.light });
    applyTheme('dark', doc);
    for (const m of metas) expect(Object.fromEntries(m.attrs)).toEqual({ content: THEME_COLOR.dark });
  });
});
