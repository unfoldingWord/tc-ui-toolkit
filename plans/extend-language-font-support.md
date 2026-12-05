# Plan: extend language font support

# Part 1: Target-language font and size in VerseCheck UI

## Context

Target-language text should render with the project font (`targetLanguageFontClassName`, from
`getFontClassName(targetLanguageFont)` in `src/common/fontUtils.js`) and the user's size setting
(`targetLanguageFontSize`, a percent string built from `toolsSettings.CheckArea.fontSize`, set by the
ThreeDotMenu `FontSizeSlider`). Today only some areas honor both:

- AI suggestions list (`CheckArea` `showSuggestion`): suggested words are interpolated into a plain
  translated string, so they get neither the font class nor the size.
- Translate-selection dialog (`CheckArea`, ~line 1682): uses `style={{ fontFamily: targetLanguageFont }}`,
  which bypasses the font class (and turns `'default'` into `font-family: default`). The size is ignored.
- Instructions area (`InstructionsAreaTextSelection`): has the font class but not the size.
- Duplication and bugs: the size lookup is copied in `CheckArea` (`|| 100`), `DefaultArea` and
  `SelectionArea` (no default, so they pass `"undefined%"` to `MyLanguageModal`). The Awami line-height
  rule is copied in `DefaultArea` and `SelectionArea`.

Goal: one shared way to get the class and size, applied to all target-language text in VerseCheck.

## Approach

### 1. Shared helpers in `src/common/fontUtils.js`
Keep `getFontClassName` unchanged and add:
- `getTargetLanguageFontSize(toolsSettings, namespace = 'CheckArea')`: returns `` `${fontSize}%` ``,
  or `'100%'` when unset. Replaces the 3 copies and fixes `"undefined%"`.
- `getTargetLanguageLineHeightStyle(fontClassName)`: returns
  `{ lineHeight: 1.4, padding: className.includes('Awami') ? '0 0 10px' : 0 }`, or `{}` when there is no class.
- A small `TargetLanguageText` component (new folder `src/common/TargetLanguageText/` per the repo's folder
  convention): a `<span>` with `className={fontClassName}`, `style={{ fontSize }}` and an optional `dir`.
  Used by the suggestion list, the translate dialog and `InstructionsAreaTextSelection`, so the class+size
  pairing lives in one place.

These are internal and won't be exported from `src/index.js`.

### 2. Use the helpers in existing code
- `src/VerseCheck/CheckArea/index.js`: compute `targetLanguageFontClassName` and
  `targetLanguageFontSize` once near the top of the component, using the helpers. Use them in the `edit`
  case, replacing the inline `var fontSize`.
- `src/VerseCheck/DefaultArea/index.js` and `src/VerseCheck/SelectionArea/index.js`: replace the inline
  size and Awami logic with the helpers, and pass the helper's size to `MyLanguageModal` (no more `undefined%`).

### 3. Suggestions list (`showSuggestion` in CheckArea)
`suggestions.suggestion_item` is a translationCore locale string, so keep using it to preserve word order.
Call `translate` with `selections` set to a unique placeholder marker, split the result on the marker, and
render `[before, <TargetLanguageText>{joined selections}</TargetLanguageText>, after]`. If the marker isn't
found (a locale without `{selections}`), fall back to today's plain string. Put this in a small pure helper
(for example `splitOnPlaceholder` in `src/VerseCheck/helpers/`) with its own unit test.

### 4. Translate-selection dialog (CheckArea ~line 1682)
Replace the `fontFamily` span with `<TargetLanguageText>` (font class, size, `targetLanguageDirection`).
Leave `translation.response` unstyled, because it's in the gateway language.

### 5. Instructions area
- `InstructionsArea` accepts `targetLanguageFontSize` and passes it to `InstructionsAreaTextSelection`.
- `InstructionsAreaTextSelection` wraps its output in the size (via `TargetLanguageText`, or `fontSize` on
  its existing container div), keeping the accent color and the break-character rendering.
- CheckArea passes `targetLanguageFontSize` to both `InstructionsArea` usages (select and default modes).

## Critical files
- `src/common/fontUtils.js` (+ new `src/common/__tests__/fontUtils.test.js`)
- `src/common/TargetLanguageText/` (new: `TargetLanguageText.js`, `index.js`, test)
- `src/VerseCheck/CheckArea/index.js`
- `src/VerseCheck/DefaultArea/index.js`, `src/VerseCheck/SelectionArea/index.js`
- `src/VerseCheck/InstructionsArea/index.js`, `src/VerseCheck/InstructionsAreaTextSelection/index.js`
- New helper + test under `src/VerseCheck/helpers/` for the placeholder split

Out of scope: ScripturePane (it has its own per-pane `fontSize`) and `VerseEditor` (already correct).

## Verification
1. Unit tests: `fontUtils` (default `'100%'`, set value, Awami and non-Awami line-height, empty class),
   `TargetLanguageText`, and the placeholder-split helper (marker found, missing, at start or end).
2. Component tests: extend `src/VerseCheck/CheckArea/__tests__` to assert that suggestion words and the
   translate dialog source render with the font class and size. Add InstructionsArea size coverage.
3. `npm test` (eslint + jest). Update snapshots with `npx jest -u` only after reviewing that each diff is
   just the expected class/size changes (e.g. `undefined%` → `100%`).
4. Manual: `npm start` in the `tc-ui-toolkit-test` harness, with a project font (e.g. Awami) and a
   non-100% slider value. Check the suggestions list, the translate dialog, and the select/default
   instructions text. Also check that "default" font shows no `font-family: default`.

---

# Part 2: Gateway-language font and size in the lexicon popover

## Context

Clicking an original-language word in the Scripture Pane (`onWordClick` in
`src/ScripturePane/helpers/htmlElementsHelpers.js`) opens a popover via translationCore's `showPopover`:
- Title and lemma: original language (fixed `1.2em`, or `1.7em` for Hebrew). No change.
- Labels (lemma, morphology, strongs, lexicon) and morphology text: localized UI text. No change.
- The **lexicon** entry (`generateDataSegment(translate('lexicon'), lexicon, true)` in `generateWordPart`,
  `src/WordLexiconDetails/WordLexiconDetails.js`): **gateway language**, but currently has no font class and
  a fixed `1.0em`.

Nothing in the toolkit knows about a gateway-language font today, so translationCore has to pass one in.
Because the popover is drawn outside the pane, CSS sizes don't carry into it, so both values must be set
explicitly on the lexicon text.

## Approach

### New props, mirroring the target-language pair
- `gatewayLanguageFont` (raw font name, same form as `targetLanguageFont`; turned into a class with the
  existing `getFontClassName` from `src/common/fontUtils.js`).
- `gatewayLanguageFontSize` (percent string such as `'120%'`, same form as `targetLanguageFontSize`).

Both are optional and default to no class and `'100%'`, so current callers and snapshots behave the same
when they're not supplied. `WordLexiconDetails` is a public export, so it must keep working without them.

### Plumbing (ScripturePane → popover)
1. `src/ScripturePane/ScripturePane.js`: accept `gatewayLanguageFont` and `gatewayLanguageFontSize`
   (propTypes, JSDoc), and pass them to `Panes` and `ExpandedScripturePaneModal`.
2. `src/ScripturePane/Panes/index.js` and `ExpandedScripturePaneModal/index.js` → `ChapterView/index.js` →
   `ChapterView/VerseRow/index.js`: pass them down to the `verseArray(...)` calls.
3. `verseArray` in `src/ScripturePane/helpers/verseHelpers.js`: this is a public export via `verseHelpers`, so
   add one **trailing** optional parameter, `lexiconFontSettings = {}` (`{ gatewayLanguageFont,
   gatewayLanguageFontSize }`), instead of reordering arguments. Forward it to `onWordClick`.
4. `onWordClick`: add the same trailing parameter, compute
   `gatewayLanguageFontClassName = getFontClassName(gatewayLanguageFont)`, and pass
   `gatewayLanguageFontClassName` and `gatewayLanguageFontSize` to `<WordLexiconDetails>`.

### WordLexiconDetails
- New optional props `gatewayLanguageFontClassName` (string) and `gatewayLanguageFontSize` (string,
  default `'100%'`).
- Thread them through `generateWordLexiconDetails` → `generateWordPart`. The function is passed in as a
  callback (a test seam), so add the values as one trailing options object to keep the positional signature
  stable.
- `generateDataSegment`: add an optional `className` parameter applied to the value `<span>`. Use it only for
  the lexicon line: `generateDataSegment(translate('lexicon'), lexicon, true, gatewayLanguageFontSize,
  gatewayLanguageFontClassName)`. The lemma, morphology and strongs lines are unchanged.

## Critical files
- `src/WordLexiconDetails/WordLexiconDetails.js` (+ `WordLexiconDetails.test.js`)
- `src/ScripturePane/helpers/htmlElementsHelpers.js`, `src/ScripturePane/helpers/verseHelpers.js`
- `src/ScripturePane/ScripturePane.js`, `src/ScripturePane/Panes/index.js`
- `src/ScripturePane/ExpandedScripturePaneModal/index.js`, `.../ChapterView/index.js`,
  `.../ChapterView/VerseRow/index.js`

Follow-up in translationCore (not this repo): supply `gatewayLanguageFont` and `gatewayLanguageFontSize`
to `ScripturePane`.

## Verification
1. `WordLexiconDetails.test.js`: with the new props, the lexicon span has the class and `font-size`, and
   lemma/morphology are unchanged. Without them, the output matches the current snapshot.
2. A test for `onWordClick` (with a mocked `showPopover`) checking that the details element receives the
   class and size, including `'default'` font → no class.
3. `npm test`. Existing snapshots should not change, because the defaults match current output. Review any
   snapshot diff before running `npx jest -u`.
4. Manual: in `tc-ui-toolkit-test`, render `ScripturePane` with a UGNT pane, `gatewayLanguageFont` set to a
   distinctive font, and `gatewayLanguageFontSize='150%'`. Click a Greek word and confirm only the lexicon
   text changes.
