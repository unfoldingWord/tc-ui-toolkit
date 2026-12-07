import React from 'react';
import PropTypes from 'prop-types';

/**
 * Renders target-language text with the project font class and the user's font size, so that
 * pairing lives in one place.
 */
const TargetLanguageText = ({
  children, fontClassName, fontSize, dir, style,
}) => (
  <span
    className={fontClassName || undefined}
    style={fontSize ? { ...style, fontSize } : style}
    dir={dir}
  >
    {children}
  </span>
);

TargetLanguageText.propTypes = {
  children: PropTypes.node,
  fontClassName: PropTypes.string, // from getFontClassName()
  fontSize: PropTypes.string, // percent string, e.g. '120%'
  dir: PropTypes.string, // 'ltr' or 'rtl'
  style: PropTypes.object, // extra styles
};

export default TargetLanguageText;
