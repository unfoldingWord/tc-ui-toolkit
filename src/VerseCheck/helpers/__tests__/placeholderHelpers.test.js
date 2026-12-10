/* eslint-env jest */
import { PLACEHOLDER_MARKER, splitOnPlaceholder } from '../placeholderHelpers';

describe('splitOnPlaceholder', () => {
  test('splits around the marker', () => {
    expect(splitOnPlaceholder(`1. ${PLACEHOLDER_MARKER} (90%)`)).toEqual({ before: '1. ', after: ' (90%)' });
  });

  test('marker at start', () => {
    expect(splitOnPlaceholder(`${PLACEHOLDER_MARKER} (90%)`)).toEqual({ before: '', after: ' (90%)' });
  });

  test('marker at end', () => {
    expect(splitOnPlaceholder(`1. ${PLACEHOLDER_MARKER}`)).toEqual({ before: '1. ', after: '' });
  });

  test('returns null when marker missing or text not a string', () => {
    expect(splitOnPlaceholder('1. (90%)')).toBeNull();
    expect(splitOnPlaceholder(undefined)).toBeNull();
  });

  test('drops repeated markers after the first', () => {
    expect(splitOnPlaceholder(`a${PLACEHOLDER_MARKER}b${PLACEHOLDER_MARKER}c`)).toEqual({ before: 'a', after: 'bc' });
  });

  test('custom marker', () => {
    expect(splitOnPlaceholder('x@@y', '@@')).toEqual({ before: 'x', after: 'y' });
  });
});
