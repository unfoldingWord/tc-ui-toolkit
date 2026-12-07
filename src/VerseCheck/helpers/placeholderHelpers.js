/** Marker passed to translate() in place of a value, so the value's position can be found. */
export const PLACEHOLDER_MARKER = '\uE000PLACEHOLDER\uE000';

/**
 * Splits a translated string on a placeholder marker, so the text around a substituted value can be
 * rendered separately from the value (for example to style the value in another font).
 * @param {string} text - translated string that may contain the marker.
 * @param {string} [marker=PLACEHOLDER_MARKER] - marker that was substituted for the value.
 * @returns {{before: string, after: string}|null} text before and after the first marker, or null if
 *   the marker is not found.
 */
export function splitOnPlaceholder(text, marker = PLACEHOLDER_MARKER) {
  if (typeof text !== 'string') {
    return null;
  }

  const index = text.indexOf(marker);

  if (index < 0) {
    return null;
  }
  return {
    before: text.substring(0, index),
    after: text.substring(index + marker.length).split(marker).join(''),
  };
}
