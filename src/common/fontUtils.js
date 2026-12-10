/**
 * Returns the class name for a given target language project font.
 * @param {string} projectFont - User selected font for target Language project.
 */
export function getFontClassName(projectFont) {
  return projectFont && projectFont !== 'default' ? `${projectFont}-text` : '';
}

/**
 * Returns the target-language font size (the font-size slider value) as a percent string.
 * @param {object} toolsSettings - tool settings, keyed by namespace.
 * @param {string} [namespace='CheckArea'] - settings namespace holding `fontSize`.
 * @returns {string} for example '120%', or '100%' when no size is set.
 */
export function getTargetLanguageFontSize(toolsSettings, namespace = 'CheckArea') {
  const fontSize = toolsSettings?.[namespace]?.fontSize;
  return fontSize ? `${fontSize}%` : '100%';
}

/**
 * Returns the line-height style used for target-language titles in a project font.
 * Awami Nastaliq needs extra bottom padding so its descenders are not clipped.
 * @param {string} fontClassName - font class from getFontClassName().
 * @returns {object} style object, or {} when there is no font class.
 */
export function getTargetLanguageLineHeightStyle(fontClassName) {
  if (!fontClassName) {
    return {};
  }
  return { lineHeight: 1.4, padding: fontClassName.includes('Awami') ? '0 0 10px' : 0 };
}

/**
 * Returns the font class and size for a gateway-language lexicon, from the lexicon's config.json
 * settings that the consuming tool passes in.
 * @param {object} [lexiconConfigs] - configs keyed by lexicon id, e.g. { ugl: { font, fontSize } }.
 * @param {string} [lexiconId] - lexicon id, e.g. 'ugl' or 'uhl'.
 * @returns {{className: string, fontSize: string}} font class ('' for none) and percent size.
 */
export function getLexiconFontProps(lexiconConfigs, lexiconId) {
  const config = (lexiconId && lexiconConfigs?.[lexiconId]) || {};
  return {
    className: getFontClassName(config.font),
    fontSize: config.fontSize ? `${config.fontSize}%` : '100%',
  };
}
