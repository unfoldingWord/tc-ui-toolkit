import {
  getLexiconPopupData,
  getLexiconReferences,
  hasLexiconSenses,
  MAX_OTHER_SENSES,
} from './lexiconPopup';

// shortened entries of en_uhal v0.3.1 and en_ugl v0.6
const HEBREW_SOURCE = 'UBS Dictionary of Biblical Hebrew v0.9.4';

const spirit = { // H7307
  brief: 'Spirit, breeze',
  long: '(a) a manifestation of God; (b) an invisible being',
  lemma: 'רוּחַ',
  partOfSpeech: ['noun f'],
  senses: [
    {
      definition: 'a manifestation of God', glosses: ['Spirit'], domains: ['Deities'], references: ['gen 1:2', 'gen 6:3'],
    },
    {
      definition: 'an invisible being', glosses: ['spirit'], domains: ['Spirits'], references: ['1sa 16:14'],
    },
    {
      definition: 'inner person', glosses: ['(human) spirit', 'mind'], domains: ['Body Parts'], references: ['gen 26:35'],
    },
    {
      definition: 'movement of air', glosses: ['breeze', 'wind'], domains: ['Air'], references: ['gen 1:2', 'gen 3:8'],
    },
  ],
  source: HEBREW_SOURCE,
};

const alive = { // H2416
  brief: 'alive, raw',
  long: '(a) state of being alive; (b) state of raw meat',
  lemma: 'חַי',
  partOfSpeech: ['adj'],
  senses: [
    {
      definition: 'state of being alive', glosses: ['alive', 'living'], domains: ['Alive'], references: ['gen 1:24'],
    },
    {
      definition: 'state of raw meat', glosses: ['raw', 'fresh'], domains: ['Stage'], references: ['1sa 2:15'],
    },
  ],
  otherEntries: [
    {
      brief: 'living creature',
      long: 'any land animal',
      lemma: 'חַיָּה',
      partOfSpeech: ['noun f'],
      senses: [
        {
          definition: 'any land animal', glosses: ['living creature', 'beast'], domains: ['Animals'], references: ['gen 1:24', 'gen 1:28'],
        },
        {
          definition: 'desire for food', glosses: ['appetite', 'hunger'], domains: ['Needs'], references: ['job 38:39'],
        },
      ],
    },
  ],
  source: HEBREW_SOURCE,
};

const getData = (entry, bookId, chapter, verse) => getLexiconPopupData(entry, {
  bookId, chapter, verse,
});

describe('getLexiconReferences', () => {
  it('gets verses, spans and psalm titles', () => {
    expect(getLexiconReferences({
      bookId: 'GEN', chapter: 1, verse: 2,
    })).toEqual(['gen 1:2']);
    expect(getLexiconReferences({
      bookId: 'gen', chapter: '1', verse: '2-4',
    })).toEqual(['gen 1:2', 'gen 1:3', 'gen 1:4']);
    expect(getLexiconReferences({
      bookId: 'psa', chapter: '60', verse: 'front',
    })).toEqual(['psa 60:front']);
  });

  it('is empty without a verse', () => {
    expect(getLexiconReferences()).toEqual([]);
    expect(getLexiconReferences({ bookId: 'gen', chapter: '1' })).toEqual([]);
  });
});

describe('getLexiconPopupData', () => {
  it('puts the sense listed for the verse apart from the others', () => {
    expect(getData(spirit, 'gen', '3', '8')).toEqual({
      lemma: 'רוּחַ',
      partOfSpeech: 'noun f',
      brief: 'Spirit, breeze',
      text: '',
      verseSense: {
        glosses: 'breeze, wind', topic: 'Air', definition: 'movement of air',
      },
      otherSenses: [
        {
          glosses: 'Spirit', topic: 'Deities', lemma: '',
        },
        {
          glosses: 'spirit', topic: 'Spirits', lemma: '',
        },
        {
          glosses: '(human) spirit, mind', topic: 'Body Parts', lemma: '',
        },
      ],
      hiddenSensesCount: 0,
      source: 'UBS Dictionary of Biblical Hebrew',
    });
  });

  it.each([
    ['none', '5', '1'],
    ['several', '1', '2'],
  ])('lists every sense in order when %s are listed for the verse', (_, chapter, verse) => {
    const { verseSense, otherSenses } = getData(spirit, 'gen', chapter, verse);
    expect(verseSense).toBeNull();
    expect(otherSenses.map(({ topic }) => topic)).toEqual(['Deities', 'Spirits', 'Body Parts', 'Air']);
  });

  it('finds the sense of a verse span', () => {
    expect(getData(spirit, 'gen', '3', '7-9').verseSense.topic).toEqual('Air');
  });

  it('shows the other word of the Strong\'s number when the verse is listed for that one', () => {
    expect(getData(alive, 'gen', '1', '28')).toEqual({
      lemma: 'חַיָּה',
      partOfSpeech: 'noun f',
      brief: 'living creature',
      text: '',
      verseSense: {
        glosses: 'living creature, beast', topic: 'Animals', definition: 'any land animal',
      },
      otherSenses: [
        {
          glosses: 'appetite, hunger', topic: 'Needs', lemma: '',
        },
        {
          glosses: 'alive, living', topic: 'Alive', lemma: 'חַי',
        },
        {
          glosses: 'raw, fresh', topic: 'Stage', lemma: 'חַי',
        },
      ],
      hiddenSensesCount: 0,
      source: 'UBS Dictionary of Biblical Hebrew',
    });
  });

  it('does not choose between two words listed for the same verse', () => {
    const {
      lemma, verseSense, otherSenses,
    } = getData(alive, 'gen', '1', '24');
    expect(verseSense).toBeNull();
    expect(lemma).toEqual('חַי');
    expect(otherSenses.map(sense => sense.lemma)).toEqual(['', '', 'חַיָּה', 'חַיָּה']);
  });

  it('limits the other senses and counts the rest', () => {
    const senses = Array.from({ length: 12 }, (_, i) => ({ glosses: [`gloss ${i + 1}`], references: [`gen 1:${i + 1}`] }));
    const {
      verseSense, otherSenses, hiddenSensesCount,
    } = getData({ lemma: 'x', senses }, 'gen', '1', '10');
    expect(verseSense.glosses).toEqual('gloss 10');
    expect(otherSenses).toHaveLength(MAX_OTHER_SENSES);
    expect(hiddenSensesCount).toEqual(11 - MAX_OTHER_SENSES);
  });

  it('uses the definition once when a sense has no glosses, and the part of speech of the sense', () => {
    const sense = {
      definition: 'marker of a question', partOfSpeech: ['particle'], references: ['jhn 1:1'],
    };
    const data = getData({
      lemma: 'x', partOfSpeech: ['adv.'], senses: [sense],
    }, 'jhn', '1', '1');

    expect(data.verseSense).toEqual({
      glosses: 'marker of a question', topic: '', definition: '',
    });
    expect(data.partOfSpeech).toEqual('particle');
  });

  it('shows the text of a basic entry, unless it repeats the short gloss', () => {
    const long = 'Meaning: "Beth-Ashtaroth", a place in Palestine.';
    const source = 'Strong\'s (Open Scriptures)';

    expect(getData({
      brief: 'Beth-Ashtaroth', long, source,
    }, 'gen', '1', '1')).toEqual({
      lemma: '', partOfSpeech: '', brief: 'Beth-Ashtaroth', text: long, verseSense: null, otherSenses: [], hiddenSensesCount: 0, source,
    });
    expect(getData({ brief: 'nativity, birth', long: 'nativity, birth.' }, 'mat', '1', '1').text).toEqual('');
  });

  it('returns null without an entry, and does not need a reference', () => {
    expect(getLexiconPopupData(null, {
      bookId: 'gen', chapter: '1', verse: '1',
    })).toBeNull();
    expect(getLexiconPopupData(undefined)).toBeNull();
    expect(getLexiconPopupData(spirit).otherSenses).toHaveLength(4);
  });
});

describe('entries of the es-419 lexicons', () => {
  const makeWord = (lemma, gloss, refs) => ({
    strong: 'H7225',
    lemma,
    pos: ['sust. f.'],
    senses: [{
      definition: `= definición de ${gloss}`, glosses: [gloss], domain: 'Empezar', domainCode: '002', refs,
    }],
  });
  const entry = {
    brief: 'principio',
    long: '1) = punto en el tiempo: principio',
    entries: [makeWord('רֵאשִׁית', 'principio', { 'GEN': '1:1,3;10:10', '1SA': '2:4' }), makeWord('חַיָּה', 'animal', { JOB: '8:7' })],
  };

  it('are shown like the others, without being changed', () => {
    const before = JSON.stringify(entry);

    expect(getData(entry, 'gen', 1, 3)).toEqual({
      lemma: 'רֵאשִׁית',
      partOfSpeech: 'sust. f.',
      brief: 'principio',
      text: '',
      verseSense: {
        glosses: 'principio', topic: 'Empezar', definition: 'definición de principio',
      },
      otherSenses: [{
        glosses: 'animal', topic: 'Empezar', lemma: 'חַיָּה',
      }],
      hiddenSensesCount: 0,
      source: '',
    });
    expect(JSON.stringify(entry)).toEqual(before);
  });

  it.each([['gen', 10, 10, 'principio'], ['1sa', 2, 4, 'principio'], ['job', 8, 7, 'animal']])('finds %s %s:%s', (book, chapter, verse, gloss) => {
    expect(getData(entry, book, chapter, verse).verseSense.glosses).toEqual(gloss);
  });

  it('finds no sense for a verse that is not listed', () => {
    expect(getData(entry, 'gen', 1, 2).verseSense).toBeNull();
    expect(hasLexiconSenses({ uhl: { 7225: entry } })).toBe(true);
  });
});

describe('hasLexiconSenses', () => {
  it('is true only when an entry has senses', () => {
    expect(hasLexiconSenses({ uhl: { 7307: spirit } })).toBe(true);
    expect(hasLexiconSenses({ uhl: { 1: { brief: 'a', long: 'b' }, 2: undefined } })).toBe(false);
    expect(hasLexiconSenses({ uhl: { 1: { long: 'b', senses: [] } } })).toBe(false);
    expect(hasLexiconSenses({ uhl: { 1: { long: 'b', senses: [{ id: '1' }] } } })).toBe(false); // nothing to show
    expect(hasLexiconSenses({})).toBe(false);
    expect(hasLexiconSenses(null)).toBe(false);
  });
});
