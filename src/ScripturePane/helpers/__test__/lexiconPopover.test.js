/* eslint-env jest */
import React from 'react';
import { mount } from 'enzyme';
import { verseArray } from '../verseHelpers';
import VerseRow from '../../ExpandedScripturePaneModal/ChapterView/VerseRow';

const verseData = {
  verseObjects: [{
    type: 'word', text: 'θεὸς', tag: 'w', lemma: 'θεός', strong: 'G23160', morph: 'Gr,N,,,,,NMS,',
  }],
};
const contextId = {
  reference: {
    bookId: 'jhn', chapter: 3, verse: 16,
  },
};
const senses = [{ glosses: ['God'], references: ['jhn 3:17'] }];
const getLexiconData = entry => () => ({ ugl: { 2316: entry } });
const translate = key => key;

describe('lexicon popover', () => {
  it('gives the verse of the check, and leaves the word out of the title when the details show it', () => {
    const showPopover = jest.fn();

    const click = entry => {
      const words = verseArray(verseData, 'ugnt', contextId, getLexiconData(entry), showPopover, translate);
      mount(<div>{words}</div>).find('span[onClick]').first().simulate('click');
      return showPopover.mock.calls.pop();
    };

    const [title, details] = click({
      brief: 'God', long: 'God', senses,
    });
    expect(title).toBeNull();
    expect(details.props.reference).toEqual(contextId.reference);
    expect(click({ brief: 'God', long: 'God' })[0].props.children).toEqual('θεὸς');
  });

  it('gives the verse of the row in the expanded pane', () => {
    const showPopover = jest.fn();
    const row = mount(
      <VerseRow chapter={3} currentVerseNumber={'17'} contextId={contextId} selections={[]} translate={translate}
        currentPaneSettings={[{
          languageId: 'originalLanguage', bibleId: 'ugnt', owner: 'uW',
        }]}
        bibles={{ 'originalLanguage_uW': { ugnt: { 3: { 17: verseData }, manifest: { direction: 'ltr', language_id: 'el-x-koine' } } } }}
        onEditTargetVerse={jest.fn()} getLexiconData={getLexiconData({
          brief: 'God', long: 'God', senses,
        })}
        showPopover={showPopover}/>,
    );
    row.find('span[onClick]').first().simulate('click');
    expect(showPopover.mock.calls[0][1].props.reference).toEqual({
      bookId: 'jhn', chapter: 3, verse: '17',
    });
  });
});
