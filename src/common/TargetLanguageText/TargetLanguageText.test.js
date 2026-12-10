/* eslint-env jest */
import React from 'react';
import { mount } from 'enzyme';
import TargetLanguageText from './TargetLanguageText';

describe('TargetLanguageText', () => {
  test('applies font class, size and direction', () => {
    const wrapper = mount(
      <TargetLanguageText fontClassName="Awami-text" fontSize="120%" dir="rtl">word</TargetLanguageText>,
    );
    const span = wrapper.find('span');
    expect(span.prop('className')).toBe('Awami-text');
    expect(span.prop('style')).toEqual({ fontSize: '120%' });
    expect(span.prop('dir')).toBe('rtl');
    expect(span.text()).toBe('word');
  });

  test('omits class and size when not given', () => {
    const span = mount(<TargetLanguageText fontClassName="">word</TargetLanguageText>).find('span');
    expect(span.prop('className')).toBeUndefined();
    expect(span.prop('style')).toBeUndefined();
    expect(span.prop('dir')).toBeUndefined();
  });

  test('merges extra style', () => {
    const span = mount(
      <TargetLanguageText fontSize="90%" style={{ color: 'red' }}>word</TargetLanguageText>,
    ).find('span');
    expect(span.prop('style')).toEqual({ color: 'red', fontSize: '90%' });
  });
});
