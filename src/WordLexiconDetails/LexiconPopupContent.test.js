/* eslint-env jest */
import React from 'react';
import { mount } from 'enzyme';
import WordLexiconDetails from './WordLexiconDetails';

const lemma = 'בָּרָא';
const senses = [
  {
    glosses: ['to create'], domains: ['Create'], definition: 'to bring into existence', references: ['gen 1:1'],
  },
  {
    glosses: ['to clear'], domains: ['Cut'], definition: 'to cut down', references: ['jos 17:15'],
  },
];
const entry = {
  brief: 'to create, to clear', long: '(a) to bring', lemma, partOfSpeech: ['verb'], source: 'UBS Dictionary of Biblical Hebrew v0.9.4', senses,
};
const verb = {
  text: 'בָּרָ֣א', lemma, morph: 'He,Vqp3ms', strong: 'H1254a',
};
const reference = {
  bookId: 'gen', chapter: 1, verse: 1,
};

const show = (wordObject, entries, props) => mount(
  <div>
    <WordLexiconDetails wordObject={wordObject} lexiconData={{ uhl: entries }} translate={key => key} isHebrew={true}
      reference={reference} {...props}/>
  </div>,
);

describe('LexiconPopupContent', () => {
  it('shows the word, the sense for the verse, the other senses and the source', () => {
    const content = show(verb, { 1254: entry });
    const text = content.text();
    expect(text.startsWith(`${verb.text}to create, to clear · verbLemma: ${lemma}`)).toBe(true);
    expect(text).toContain('Strongs: H1254a');
    expect(content.find('[data-test="lexicon-verse-sense"]').text())
      .toEqual('Listed for this verseto create · Createto bring into existence');
    expect(content.find('li').map(sense => sense.text())).toEqual(['to clear · Cut']);
    expect(text).toContain('Other senses');
    expect(text).not.toContain('more');
    expect(text).not.toContain('(a)');
    expect(text.endsWith('UBS Dictionary of Biblical Hebrew')).toBe(true);
  });

  it('highlights nothing without a matching verse', () => {
    [{ ...reference, verse: 2 }, undefined].forEach(reference => {
      const content = show(verb, { 1254: entry }, { reference });
      expect(content.find('[data-test="lexicon-verse-sense"]')).toHaveLength(0);
      expect(content.text()).not.toContain('Other senses');
      expect(content.text()).toContain('Senses');
      expect(content.find('li')).toHaveLength(2);
    });
  });

  it('leaves out the short gloss when it is the same as a sense', () => {
    const text = show(verb, { 1254: { ...entry, brief: 'to clear' } }).text();
    expect(text.split('to clear')).toHaveLength(2);
  });

  it('shows the main part of a Hebrew word before its prefix', () => {
    const word = {
      ...verb, text: 'וַ\u2060יִּבְרָ֨א', morph: 'He,C:Vqw3ms', strong: 'c:H1254a',
    };
    const parts = show(word, { 1254: entry }).find('bdi').map(part => part.text());
    expect(parts[0]).toEqual('יִּבְרָ֨א');
    expect(parts[parts.length - 1]).toEqual('וַ');
  });

  it('says so when a part of the word has no entry', () => {
    const word = {
      ...verb, text: 'בָּרָ֣א\u2060וֹ', strong: 'H1254a:H9999',
    };
    expect(show(word, { 1254: entry }).text()).toContain('No entry for this word');
    expect(show(verb, {}).text()).toContain('No entry for this word');
    expect(show(verb, { 1254: entry }).text()).not.toContain('No entry');
  });

  it('uses the translations of the app, and shows text as text', () => {
    const translate = (key, params) => (key === 'lexicon_popup.more_senses' ? `y ${params.count} más` : key);
    const many = Array.from({ length: 8 }, (_, i) => ({ glosses: [`<b>${i}</b>`] }));
    const text = show(verb, { 1254: { ...entry, senses: many } }, { translate }).text();
    expect(text).toContain('y 3 más');
    expect(text).toContain('<b>0</b>');
    expect(show(verb, { 1254: { ...entry, senses: many } }).text()).toContain('and 3 more');
  });

  it('uses the font, size and direction of the lexicon for its text only', () => {
    const lexiconConfigs = {
      uhl: {
        font: 'NotoSansArabic', fontSize: 120, direction: 'rtl',
      },
    };
    const content = show(verb, { 1254: entry }, { lexiconConfigs });
    const styled = content.find('[dir="rtl"]');
    expect(styled).toHaveLength(3); // short gloss, sense for the verse and other senses
    styled.forEach(item => {
      expect(item.prop('className')).toEqual('NotoSansArabic-text');
      expect(item.prop('style')).toEqual({ fontSize: '120%' });
      expect(item.text()).not.toContain('Listed for this verse');
    });
  });

  it('still shows the block of text of older lexicons, with its html', () => {
    const content = show(verb, { 1254: { brief: 'create', long: '<b>Meaning:</b> to create' } });
    expect(content.text()).toContain('lexicon createMeaning: to create');
    expect(content.find('[data-test="lexicon-other-senses"]')).toHaveLength(0);
  });
});
