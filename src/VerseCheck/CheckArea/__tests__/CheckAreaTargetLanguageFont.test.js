/* eslint-env jest */
import React from 'react';
import { mount } from 'enzyme';
import { act } from 'react-dom/test-utils';
import CheckArea from '../index';
import InstructionsAreaTextSelection from '../../InstructionsAreaTextSelection';

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

/** translate mock that interpolates {name} values like translationCore's locale strings */
function translate(key, values) {
  const strings = {
    'suggestions.suggestion_item': '{number}. {selections} ({confidence}%)',
    'suggestions.source_ai': 'AI',
  };
  const text = strings[key] || key;
  return text.replace(/{(\w+)}/g, (match, name) => (values && name in values ? values[name] : match));
}

const verseText = 'Tenemos la fe.';

const contextId = {
  reference: {
    bookId: 'tit', chapter: 1, verse: 1,
  },
  groupId: 'faith',
  quote: 'πίστιν',
  occurrence: 1,
};

async function mountCheckArea(overrides = {}) {
  const props = {
    mode: 'select',
    tags: [],
    comment: '',
    verseText,
    unfilteredVerseText: verseText,
    translate,
    contextId,
    selections: [],
    newSelections: [{
      text: 'fe', occurrence: 1, occurrences: 1,
    }],
    invalidated: false,
    targetBible: {},
    bookDetails: { id: 'tit' },
    alignedGLText: 'faith',
    handleComment: jest.fn(),
    toolsSettings: { CheckArea: { fontSize: 130 } },
    isVerseChanged: false,
    nothingToSelect: false,
    openAlertDialog: jest.fn(),
    handleEditVerse: jest.fn(),
    setToolSettings: jest.fn(),
    maximumSelections: 10,
    handleTagsCheckbox: jest.fn(),
    validateSelections: jest.fn(),
    checkIfVerseChanged: jest.fn(),
    checkIfCommentChanged: jest.fn(),
    targetLanguageFont: 'AwamiNastaliq',
    targetLanguageDetails: { id: 'ur', direction: 'rtl' },
    changeSelectionsInLocalState: jest.fn(),
    getSuggestions: jest.fn(() => Promise.resolve({
      contextId,
      bestSelections: [{
        selections: [{
          text: 'Tenemos', occurrence: 1, occurrences: 1,
        }, {
          text: 'fe', occurrence: 1, occurrences: 1,
        }],
        confidence: 90,
      }],
      model: 'test-model',
    })),
    saveSettingsForChecking: jest.fn(),
    readSettingsForChecking: () => ({ suggestionsEnabled: true, llmQueryUrl: 'http://example.test/v1' }),
    getModelsForChecking: jest.fn(() => Promise.resolve({ models: [], error: false })),
    getAiResponse: jest.fn(() => Promise.resolve({ response: 'faith' })),
    ...overrides,
  };
  let wrapper;

  await act(async () => {
    wrapper = mount(<CheckArea {...props} />);
    await flush();
    await new Promise(resolve => setTimeout(resolve, 100));
  });
  wrapper.update();
  return wrapper;
}

describe('CheckArea target-language font and size', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    console.log.mockRestore();
  });

  test('suggestion words use the font class and size, keeping the surrounding text', async () => {
    const wrapper = await mountCheckArea({ newSelections: [] });
    const span = wrapper.find('TargetLanguageText').filterWhere(node => node.text() === 'Tenemos, fe');

    expect(span).toHaveLength(1);
    expect(span.prop('fontClassName')).toBe('AwamiNastaliq-text');
    expect(span.prop('fontSize')).toBe('130%');
    expect(span.prop('dir')).toBe('rtl');
    expect(wrapper.text()).toContain('1. Tenemos, fe (90%) AI');
  });

  test('suggestion falls back to the plain string when the locale has no {selections}', async () => {
    const plainTranslate = (key, values) => (key === 'suggestions.suggestion_item' ? `#${values.number}` : translate(key, values));
    const wrapper = await mountCheckArea({ newSelections: [], translate: plainTranslate });

    expect(wrapper.find('TargetLanguageText')).toHaveLength(0);
    expect(wrapper.text()).toContain('#1 AI');
  });

  test('translate dialog source text uses the font class and size, not fontFamily', async () => {
    const wrapper = await mountCheckArea();

    await act(async () => {
      wrapper.find('button').filterWhere(button => button.text() === 'suggestions.translate_selection').simulate('click');
      await flush();
    });
    wrapper.update();

    const span = wrapper.find('TargetLanguageText').filterWhere(node => node.text() === 'fe');
    expect(span).toHaveLength(1);
    expect(span.prop('fontClassName')).toBe('AwamiNastaliq-text');
    expect(span.prop('fontSize')).toBe('130%');
    expect(wrapper.html()).not.toContain('font-family');
  });
});

describe('InstructionsAreaTextSelection font size', () => {
  test('applies the target-language size to its container', () => {
    const wrapper = mount(
      <InstructionsAreaTextSelection
        verseText={verseText}
        selections={[{
          text: 'fe', occurrence: 1, occurrences: 1,
        }]}
        targetLanguageFont="AwamiNastaliq"
        targetLanguageFontSize="130%"
      />,
    );
    const div = wrapper.find('div').first();
    expect(div.prop('style').fontSize).toBe('130%');
    expect(wrapper.find('strong').first().prop('className')).toBe('AwamiNastaliq-text');
  });

  test('no size when not given', () => {
    const wrapper = mount(
      <InstructionsAreaTextSelection verseText={verseText} selections={[{
        text: 'fe', occurrence: 1, occurrences: 1,
      }]} />,
    );
    expect(wrapper.find('div').first().prop('style').fontSize).toBeUndefined();
  });
});
