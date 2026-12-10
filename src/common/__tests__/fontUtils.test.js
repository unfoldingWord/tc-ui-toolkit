/* eslint-env jest */
import {
  getFontClassName,
  getLexiconFontProps,
  getTargetLanguageFontSize,
  getTargetLanguageLineHeightStyle,
} from '../fontUtils';

describe('getFontClassName', () => {
  test('returns class for a font, empty for default or missing', () => {
    expect(getFontClassName('Awami')).toBe('Awami-text');
    expect(getFontClassName('default')).toBe('');
    expect(getFontClassName(undefined)).toBe('');
  });
});

describe('getTargetLanguageFontSize', () => {
  test('returns 100% when unset', () => {
    expect(getTargetLanguageFontSize(undefined)).toBe('100%');
    expect(getTargetLanguageFontSize({})).toBe('100%');
    expect(getTargetLanguageFontSize({ CheckArea: {} })).toBe('100%');
  });

  test('returns the set value as a percent', () => {
    expect(getTargetLanguageFontSize({ CheckArea: { fontSize: 120 } })).toBe('120%');
  });

  test('uses the given namespace', () => {
    expect(getTargetLanguageFontSize({ Other: { fontSize: 80 }, CheckArea: { fontSize: 120 } }, 'Other')).toBe('80%');
  });
});

describe('getTargetLanguageLineHeightStyle', () => {
  test('returns {} without a font class', () => {
    expect(getTargetLanguageLineHeightStyle('')).toEqual({});
  });

  test('adds bottom padding for Awami', () => {
    expect(getTargetLanguageLineHeightStyle('AwamiNastaliq-text')).toEqual({ lineHeight: 1.4, padding: '0 0 10px' });
  });

  test('no padding for other fonts', () => {
    expect(getTargetLanguageLineHeightStyle('NotoSansArabic-text')).toEqual({ lineHeight: 1.4, padding: 0 });
  });
});

describe('getLexiconFontProps', () => {
  test('missing configs or entry gives no class and 100%', () => {
    expect(getLexiconFontProps(undefined, 'ugl')).toEqual({ className: '', fontSize: '100%' });
    expect(getLexiconFontProps({ uhl: { font: 'X' } }, 'ugl')).toEqual({ className: '', fontSize: '100%' });
    expect(getLexiconFontProps({ ugl: { font: 'X' } }, undefined)).toEqual({ className: '', fontSize: '100%' });
  });

  test('default font gives no class', () => {
    expect(getLexiconFontProps({ ugl: { font: 'default', fontSize: 150 } }, 'ugl')).toEqual({ className: '', fontSize: '150%' });
  });

  test('font and size set', () => {
    expect(getLexiconFontProps({ ugl: { font: 'NotoSansArabic', fontSize: 120 } }, 'ugl'))
      .toEqual({ className: 'NotoSansArabic-text', fontSize: '120%' });
  });

  test('font set, size unset', () => {
    expect(getLexiconFontProps({ uhl: { font: 'NotoSansArabic' } }, 'uhl'))
      .toEqual({ className: 'NotoSansArabic-text', fontSize: '100%' });
  });
});
