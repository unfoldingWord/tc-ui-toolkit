/* eslint-env jest */
import {
  buildTranslateSelectionPrompt,
  getLanguageName,
  getSelectionsText,
  SELECTION_SEPARATOR,
} from '../aiTranslateHelpers';

describe('aiTranslateHelpers.getSelectionsText', () => {
  const verseText = 'and God said to God the word';

  it('returns empty string with no selections', () => {
    expect(getSelectionsText(verseText, [])).toEqual('');
    expect(getSelectionsText(verseText, null)).toEqual('');
  });

  it('orders selections by verse position and picks the right occurrence', () => {
    const selections = [
      { text: 'the word', occurrence: 1 },
      { text: 'God', occurrence: 2 },
      { text: 'and', occurrence: 1 },
    ];

    expect(getSelectionsText(verseText, selections))
      .toEqual(['and', 'God the word'].join(SELECTION_SEPARATOR));
  });

  it('joins selections that are next to each other into one phrase', () => {
    const selections = [
      { text: 'word', occurrence: 1 },
      { text: 'the', occurrence: 1 },
      { text: 'said', occurrence: 1 },
      { text: 'God', occurrence: 1 },
    ];

    expect(getSelectionsText(verseText, selections))
      .toEqual(['God said', 'the word'].join(SELECTION_SEPARATOR));
  });

  it('does not change the selections passed in', () => {
    const selections = [{ text: ' said ', occurrence: 1 }];

    getSelectionsText(verseText, selections);
    expect(selections[0].text).toEqual(' said ');
  });

  it('adds selections not found in the verse at the end', () => {
    const selections = [
      { text: 'missing', occurrence: 1 },
      { text: 'said', occurrence: 1 },
    ];

    expect(getSelectionsText(verseText, selections))
      .toEqual(['said', 'missing'].join(SELECTION_SEPARATOR));
  });
});

describe('aiTranslateHelpers.buildTranslateSelectionPrompt', () => {
  it('asks for the selection in the gateway language, without the verse', () => {
    const { systemPrompt, prompt } = buildTranslateSelectionPrompt({
      selectionText: 'Dios',
      verseText: 'Dios dijo',
      targetLanguageDetails: { id: 'es', name: 'Español' },
      gatewayLanguageCode: 'en',
    });

    expect(systemPrompt).toBeTruthy();
    expect(prompt).toEqual('Translate this Español (es) text into English (en):\nDios');
    expect(prompt).not.toContain('dijo');
  });

  it('names the gateway language from its code', () => {
    const { prompt } = buildTranslateSelectionPrompt({ selectionText: 'x', gatewayLanguageCode: 'es-419' });

    expect(prompt).toContain('into Latin American Spanish (es-419):');
  });

  it('falls back when languages are unknown', () => {
    const { prompt } = buildTranslateSelectionPrompt({ selectionText: 'x' });

    expect(prompt).toEqual('Translate this the target language text into English:\nx');
  });
});

describe('aiTranslateHelpers.getLanguageName', () => {
  it('names known codes', () => {
    expect(getLanguageName('en')).toEqual('English');
    expect(getLanguageName('es-419')).toEqual('Latin American Spanish');
  });

  it('returns empty string for unknown or missing codes', () => {
    expect(getLanguageName('')).toEqual('');
    expect(getLanguageName('bahtraku')).toEqual('');
    expect(getLanguageName('not a code!')).toEqual('');
  });
});
