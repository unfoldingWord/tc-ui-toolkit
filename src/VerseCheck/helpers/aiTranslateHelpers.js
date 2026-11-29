import { optimizeSelections, selectionsToRanges } from './selectionHelpers';

/** separator placed between selections that are not next to each other in the verse */
export const SELECTION_SEPARATOR = ' … ';

/**
 * Gets the text of the selections in the order they appear in the verse. Selections next to each
 * other (e.g. single words selected one at a time) are joined into one phrase; phrases that are
 * apart are joined with `SELECTION_SEPARATOR`. Selections that can't be found in the verse are
 * added at the end in the order given.
 * @param {string} verseText - target-language verse text
 * @param {Array<{text: string, occurrence: number}>} selections - check selections
 * @returns {string} - '' when there are no selections
 */
export function getSelectionsText(verseText, selections) {
  if (!selections?.length) {
    return '';
  }

  const found = [];
  const notFound = [];

  selections.forEach(selection => {
    if (selection?.text && selectionsToRanges(verseText, [selection]).length) {
      found.push({ ...selection }); // copied, since optimizeSelections changes the objects
    } else if (selection?.text) {
      notFound.push(selection.text.trim());
    }
  });

  const phrases = found.length ? optimizeSelections(verseText, found).map(selection => selection.text) : [];
  return [...phrases, ...notFound].filter(Boolean).join(SELECTION_SEPARATOR);
}

/**
 * Gets the English name of a language from its code, e.g. 'es-419' -> 'Latin American Spanish'.
 * @param {string} [code] - language code
 * @returns {string} - '' when the name isn't known (no code, or no Intl.DisplayNames)
 */
export function getLanguageName(code) {
  if (!code || typeof Intl === 'undefined' || !Intl.DisplayNames) {
    return '';
  }

  try {
    const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(code);
    // an unknown code comes back unchanged
    return name && name.toLowerCase() !== code.toLowerCase() ? name : '';
  } catch (e) {
    return ''; // not a valid language code
  }
}

/**
 * Describes a language for a prompt, e.g. 'Spanish (es)', or just the code when there is no name.
 * @param {string} [name] - language name
 * @param {string} [code] - language code
 * @param {string} fallback - used when there is neither a name nor a code
 * @returns {string}
 */
function describeLanguage(name, code, fallback) {
  if (name && code && name !== code) {
    return `${name} (${code})`;
  }
  return name || code || fallback;
}

/**
 * Builds the system prompt and user prompt asking the AI to translate selected target-language text
 * into the gateway language. The verse is deliberately not sent: the uw-tw fine-tuned models were
 * trained to answer with words of a target-language verse, so with the verse in the prompt they tend
 * to repeat the selection untranslated (checking-tool-wrapper plans/translate-selection-prompt.md).
 * @param {object} params
 * @param {string} params.selectionText - selected target-language text to translate
 * @param {object} [params.targetLanguageDetails] - target language details with `id` and `name`
 * @param {string} [params.gatewayLanguageCode] - gateway language code, e.g. 'en'
 * @returns {{systemPrompt: string, prompt: string}}
 */
export function buildTranslateSelectionPrompt({
  selectionText,
  targetLanguageDetails,
  gatewayLanguageCode,
}) {
  const targetLanguage = describeLanguage(targetLanguageDetails?.name, targetLanguageDetails?.id,
    'the target language');
  const gatewayLanguage = describeLanguage(getLanguageName(gatewayLanguageCode), gatewayLanguageCode,
    'English');

  const systemPrompt = 'You are a careful translation assistant. You translate text accurately ' +
    'and literally, keeping the meaning. Answer with only the translation, with no ' +
    'notes or explanation.';

  const prompt = `Translate this ${targetLanguage} text into ${gatewayLanguage}:\n` +
    `${selectionText}`;

  return { systemPrompt, prompt };
}
