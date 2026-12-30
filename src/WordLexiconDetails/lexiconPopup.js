/**
 * What the lexicon popup shows for a word, from its lexicon entry (same as src/utils/lexiconPopup.js in gateway-edit).
 */

export const MAX_OTHER_SENSES = 5;

const toArray = value => (Array.isArray(value) ? value : [value]).filter(Boolean);

const joinText = values => [...new Set(toArray(values))].join(', ');

/** 'UBS Dictionary of Biblical Hebrew v0.9.4' => 'UBS Dictionary of Biblical Hebrew' */
const removeVersion = source => source?.replace(/\s+v\d[\d.]*$/, '') || '';

/** definition of a basic entry, or '' if it only repeats the short gloss ('nativity, birth' and 'nativity, birth.') */
const getBasicText = ({ brief, long }) => (long?.replace(/\.$/, '') === brief?.replace(/\.$/, '') ? '' : long || '');

/**
 * gets a verse the way lexicon entries refer to it
 * @param {object} reference - verse can be a number, a span such as `2-3`, or `front` (such as the title of a psalm)
 * @return {string[]} such as ['gen 1:2'], with one for each verse of a span
 */
export function getLexiconReferences({
  bookId, chapter, verse,
} = {}) {
  if (!bookId || !chapter || !verse) {
    return [];
  }

  const getReference = verse_ => `${bookId.toLowerCase()} ${chapter}:${verse_}`;
  const [, first, last] = String(verse).match(/^(\d+)-(\d+)$/) || [];

  if (!first) {
    return [getReference(verse)];
  }

  const count = Math.max(Number(last) - Number(first) + 1, 0);
  return Array.from({ length: count }, (_, i) => getReference(Number(first) + i));
}

/**
 * converts the references of a sense in the es-419 lexicons
 * @param {object} refs - such as { GEN: '1:1,3;10:10' }
 * @return {string[]} such as ['gen 1:1', 'gen 1:3', 'gen 10:10']
 */
function convertEsRefs(refs) {
  return Object.keys(refs || {}).flatMap(book => refs[book].split(';').flatMap(chapterRefs => {
    const [chapter, verses = ''] = chapterRefs.split(':');
    return verses.split(',').filter(Boolean).map(verse => `${book.toLowerCase()} ${chapter.trim()}:${verse.trim()}`);
  }));
}

/**
 * converts an entry of the es-419 lexicons, which have their own format, to the format of the other lexicons
 * @param {object} entry - has the words of the Strong's number in `entries`
 * @return {object} entries of other lexicons are returned unchanged
 */
function convertEsEntry(entry) {
  if (!toArray(entry.entries).length) {
    return entry;
  }

  const [word, ...otherEntries] = entry.entries.map(({
    lemma, pos, senses,
  }) => ({
    lemma,
    partOfSpeech: pos,
    senses: toArray(senses).map(({
      definition, glosses, domain, refs,
    }) => ({
      definition: (definition || '').replace(/^=\s*/, ''), // many of the Hebrew definitions start with this mark
      glosses,
      domains: toArray(domain),
      references: convertEsRefs(refs),
    })),
  }));
  return {
    brief: entry.brief, long: entry.long, ...word, otherEntries,
  };
}

/** gets the senses of a word that have something to show */
const getSenses = word => toArray(word.senses).filter(({ glosses, definition }) => joinText(glosses) || definition);

/**
 * gets what to show for a word: its details, the sense that the lexicon lists for the verse, and its other senses.
 *
 * Some Strong's numbers cover several words. The others are in `otherEntries`, and if the verse is listed for one of
 * those, the details are of that word.
 * @param {object} lexiconEntry - lexicon entry as it is in the lexicon repo
 * @param {object} reference - { bookId, chapter, verse } of the word
 * @return {null|{
 *   lemma: string,
 *   partOfSpeech: string,
 *   brief: string,
 *   text: string,
 *   verseSense: null|{ glosses: string, topic: string, definition: string },
 *   otherSenses: { glosses: string, topic: string, lemma: string }[],
 *   hiddenSensesCount: number,
 *   source: string,
 * }} null if there is no entry. Text that the entry doesn't have is ''.
 *   - text: the definition of a basic entry, which has no senses; '' if it only repeats brief
 *   - verseSense: null if the verse is not listed for any sense, or is listed for several
 *   - otherSenses: at most MAX_OTHER_SENSES; lemma is '' unless the sense is of another word than the details
 *   - hiddenSensesCount: how many more senses there are
 */
export function getLexiconPopupData(lexiconEntry, reference) {
  if (!lexiconEntry) {
    return null;
  }

  const entry = convertEsEntry(lexiconEntry);
  const otherEntries = toArray(entry.otherEntries).map(item => ({ source: entry.otherEntriesSource || entry.source, ...item }));
  const senses = [entry, ...otherEntries].flatMap(word => getSenses(word).map(sense => ({ word, sense })));
  const verseReferences = getLexiconReferences(reference);
  const verseSenses = senses.filter(({ sense }) => (
    toArray(sense.references).some(item => verseReferences.includes(item))
  ));
  const verseSense = verseSenses.length === 1 ? verseSenses[0] : null;
  const shownWord = verseSense?.word || entry;

  // the senses of the word shown come before those of the other words
  const isShownWord = ({ word }) => word === shownWord;
  const remainingSenses = senses.filter(item => item !== verseSense);
  const otherSenses = [
    ...remainingSenses.filter(isShownWord),
    ...remainingSenses.filter(item => !isShownWord(item)),
  ];

  const getSense = ({ sense }) => ({
    glosses: joinText(sense.glosses) || sense.definition || '',
    topic: joinText(sense.domains),
  });

  return {
    lemma: shownWord.lemma || '',
    partOfSpeech: joinText(verseSense?.sense.partOfSpeech) || joinText(shownWord.partOfSpeech),
    brief: shownWord.brief || '',
    text: getSenses(shownWord).length ? '' : getBasicText(shownWord),
    verseSense: verseSense && {
      ...getSense(verseSense),
      definition: joinText(verseSense.sense.glosses) ? verseSense.sense.definition || '' : '', // not shown twice
    },
    otherSenses: otherSenses.slice(0, MAX_OTHER_SENSES).map(item => ({
      ...getSense(item),
      lemma: isShownWord(item) ? '' : item.word.lemma || '',
    })),
    hiddenSensesCount: Math.max(otherSenses.length - MAX_OTHER_SENSES, 0),
    source: removeVersion(shownWord.source),
  };
}

/**
 * checks if any of the entries has senses, which LexiconPopupContent needs. Older lexicons only have brief and long.
 * @param {object} lexiconData - { [lexiconId]: { [entryId]: entry } }
 * @return {boolean}
 */
export function hasLexiconSenses(lexiconData) {
  return Object.values(lexiconData || {}).some(entries => (
    Object.values(entries || {}).some(entry => !!entry && [entry, ...toArray(entry.entries)].some(word => getSenses(word).length > 0))
  ));
}
