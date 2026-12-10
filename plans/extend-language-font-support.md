# Plan: extend language font support

## Status (2026-12-06)
- Part 1: implemented, with unit and component tests. `npm test` passes. Not yet checked by hand in the harness.
- Part 2: implemented, with tests. Existing snapshots unchanged. Not yet checked by hand in the harness.
- Part 3: not started (in checking-tool-wrapper and translationCore, after a beta of this package is published).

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

# Part 2: Gateway-language lexicon font, size and direction in the lexicon popover (tc-ui-toolkit)

## Context

Clicking an original-language word opens a lexicon popover. In the Scripture Pane this goes through
`onWordClick` in `src/ScripturePane/helpers/htmlElementsHelpers.js`. wordAlignment renders
`<WordLexiconDetails>` itself in `PrimaryToken.js`.
- Title and lemma: original language (fixed `1.2em`, or `1.7em` for Hebrew). No change.
- Labels and morphology text: localized UI text. No change.
- The **lexicon** entry (`generateDataSegment(translate('lexicon'), lexicon, true)` in `generateWordPart`,
  `src/WordLexiconDetails/WordLexiconDetails.js`): **gateway language**, but currently has no font class,
  a fixed `1.0em`, and no direction (so RTL gateway languages such as `ar` or `fa` inherit the popover's LTR
  direction, which misplaces punctuation and aligns wrapped lines on the wrong side).

The toolkit never reads resource files and has no language table. The tools (checking-tool-wrapper and
wordAlignment) read each gateway-language lexicon's `config.json` (Part 3) and pass the settings in as props.
The direction comes from the gateway language id, not from `config.json`: translationCore already looks it up
with `LanguageHelpers.getLanguageByCode(gatewayLanguageCode).ltr` (`ToolContainer.js` and
`ProjectLoadingActions.makeToolProps`) and passes it to every tool as `tc.gatewayLanguageDirection`
(`'ltr'`/`'rtl'`). checking-tool-wrapper reads it with the `getGatewayLanguageDirection(ownProps)` selector. The popover is drawn
outside the pane, so CSS sizes don't carry into it, and the values have to be set explicitly.

## New prop: `lexiconConfigs`

The config is per lexicon (Greek `ugl` and Hebrew `uhl` can differ), so it's one object keyed by lexicon id:

```js
lexiconConfigs: {
  ugl: { font: 'NotoSansArabic', fontSize: 120, direction: 'rtl' }, // font/fontSize from config.json (Part 3)
  uhl: { font: 'NotoSansArabic', fontSize: 120, direction: 'rtl' }, // direction from the GL id (Part 3)
}
```

`direction` is the same for every entry (it belongs to the gateway language), but carrying it in each entry
keeps a single prop through the Scripture Pane plumbing below instead of adding a second one.

It's optional. A missing entry means no font class, `100%` and no `dir` (inherit), so current output and
snapshots don't change.
`WordLexiconDetails` is a public export used directly by wordAlignment, so it must keep working without it.

## Changes
1. `src/common/fontUtils.js`: add `getLexiconFontProps(lexiconConfigs, lexiconId)`, which returns
   `{ className: getFontClassName(cfg.font), fontSize: cfg.fontSize ? `${cfg.fontSize}%` : '100%',
   direction: cfg.direction === 'rtl' || cfg.direction === 'ltr' ? cfg.direction : undefined }`.
   It reuses `getFontClassName`. Any other `direction` value is ignored (inherit).
2. `WordLexiconDetails`: accept `lexiconConfigs` (PropTypes object, optional).
   - `generateWordLexiconDetails` already gets the per-part strong's number. Use
     `lexiconHelpers.lexiconIdFromStrongs(strong)` (already in `getStrongsAndLexicon`) to pick that part's
     config, so a word whose parts are Greek and Hebrew gets the right font for each.
   - Pass the result to `generateWordPart` as one trailing options object (it's a callback/test seam, so keep
     the positional arguments as they are).
   - `generateDataSegment`: add an optional trailing options object `{ className, direction }` for the value,
     used only for the lexicon line:
     - `className` goes on the value `<span>`.
     - When `direction` is given, the value gets `dir="auto"`, so the browser picks each entry's direction from
       its first strong character. Gateway-language text then reads in the gateway language's direction, and an
       English fallback entry (see the limitation below) stays LTR, without the tools having to mark fallbacks.
     - The GL `direction` chooses the layout. Inline `dir` alone only reorders the text; it doesn't change which
       side wrapped lines align to. So when `direction === 'rtl'`, render the value as a block under the label
       (`<div dir="auto" style={{ fontSize, textAlign: 'start' }}>`). `start` follows the resolved direction,
       so RTL entries align right and English fallback entries align left. The localized `Lexicon:` label keeps
       the UI direction.
     - When `direction` is `'ltr'`, keep today's inline `<span>` and add `dir="auto"`. When `direction` is
       missing, render exactly as today (no `dir`), so output and snapshots without the prop don't change.
3. Scripture Pane plumbing: `ScripturePane.js` accepts `lexiconConfigs` and passes it to `Panes` and
   `ExpandedScripturePaneModal` → `ChapterView` → `VerseRow`, then to `verseArray(...)`. `verseArray` is a
   public export (`verseHelpers`), so it gets one **trailing** optional parameter. `onWordClick` gets the same
   trailing parameter and passes `lexiconConfigs` to `<WordLexiconDetails>`.

Known limitation: tools fall back to the English lexicon **per entry** when the gateway-language lexicon
lacks one, and that English text would still get the gateway-language font. That's acceptable because
gateway-language fonts generally include Latin script. Direction is handled by `dir="auto"`, so fallback
entries stay LTR. If the font matters, a later change could have `getLexiconData` mark fallback entries so they
skip the config.

`dir="auto"` caveat: it uses the first strong character of the entry. An RTL entry that starts with a Greek
word, a Latin abbreviation or a transliteration would resolve to LTR. Check real `ar` and `fa` lexicon entries
during manual testing. If many entries start that way, fall back to `dir={direction}` for the GL text and
accept that English fallback entries are mis-aligned.

## Critical files
- `src/WordLexiconDetails/WordLexiconDetails.js` (+ test), `src/common/fontUtils.js` (+ test)
- `src/ScripturePane/helpers/htmlElementsHelpers.js`, `src/ScripturePane/helpers/verseHelpers.js`
- `src/ScripturePane/ScripturePane.js`, `Panes/index.js`, `ExpandedScripturePaneModal/index.js`,
  `.../ChapterView/index.js`, `.../ChapterView/VerseRow/index.js`

## Verification
1. `WordLexiconDetails.test.js`: with `lexiconConfigs`, the lexicon span has the class and size, and
   lemma/morphology are unchanged. With `direction: 'rtl'`, the lexicon value is a block with `dir="auto"` and
   the label is unchanged. With `'ltr'`, it stays an inline span with `dir="auto"`. Without a direction, there
   is no `dir`. A mixed Greek/Hebrew
   multipart word uses each lexicon's own config. Without the prop, output matches the existing snapshot.
2. `fontUtils` test for `getLexiconFontProps`: missing config, `'default'` font, size set and unset, and
   direction `'rtl'`, `'ltr'`, missing and invalid (→ `undefined`).
3. `npm test`. Snapshots should not change; review any diff before running `npx jest -u`.
4. Manual: in the `tc-ui-toolkit-test` harness, pass `lexiconConfigs` with a distinctive font and 150%,
   click a Greek word, and confirm only the lexicon text changes. Repeat with `direction: 'rtl'` and Arabic
   lexicon text: it should be right-aligned with correct punctuation placement, and the label should stay in
   the UI direction. An English entry with the same config should stay left-aligned.

---

# Part 3: Read lexicon `config.json` in the tools (checking-tool-wrapper, wordAlignment)

## config.json

Packaging: `config.json` goes at the **root of the lexicon resource's `contents.zip`**, next to the
`content/` folder (for example `tcResources/es-419/lexicons/ugl/v0.1_Door43-Catalog/contents.zip`).
translationCore's `extractZippedResourceContent` (`src/js/helpers/ResourcesHelpers.js`) already unzips
`contents.zip` into the version folder with `extractAllTo(versionPath)`, so no extraction changes are needed.
After install, the file is at:
`resources/<lang>/lexicons/<ugl|uhl>/<version>/config.json`

Don't put it inside `content/`: that folder holds only the numbered entry files (`<entryId>.json`).

```json
{ "font": "NotoSansArabic", "fontSize": 120 }
```
- `font`: a font name in the same form as the project font (rendered via the `<font>-text` CSS class that
  translationCore defines). Missing or `"default"` means no class.
- `fontSize`: a percent number, like the font-size slider's value. Missing means 100.
- Unknown keys are ignored. A missing or unparsable file means no settings, with a `console.warn`.

Because the file ships inside `contents.zip`, every lexicon version that should be styled must include it when its zip is built. A new version without one falls back to no class and 100%. Add `config.json` to the existing es-419 and ar `ugl` and `uhl` zips in `translationCore/tcResources` as part of this work. Lexicons are not downloaded by `tc-source-content-updater`; they ship only in `translationCore/tcResources`, so those zips are the only place `config.json` needs to be added. No updater changes are needed.

## Loader (both copies of `lexiconHelpers.js`)
- `checking-tool-wrapper/src/helpers/lexiconHelpers.js`
- `translationCore/src/tC_apps/wordAlignment/src/utils/lexiconHelpers.js`

Add next to the existing `readLexiconEntry` (reusing its `USER_RESOURCES_PATH` + `getLatestVersion` path
resolution):
- `readLexiconConfig(languageId, lexiconId)`: reads `config.json` from the latest version folder of that
  language's lexicon, and returns `{ font, fontSize }` or `{}`. Memoized by version path, so it's read once
  per session per lexicon version.
- `getLexiconConfigsForLanguage(languageId, direction)`: returns `{ ugl: { ...readLexiconConfig(languageId,
  'ugl'), direction }, uhl: { ...readLexiconConfig(languageId, 'uhl'), direction } }`. `direction` is the
  gateway language's direction (below). It is added even when there is no `config.json`, so RTL lexicons get
  the right direction without a config file. Don't mutate the memoized config objects.

### Gateway-language direction
Don't read direction from `config.json` or from the lexicon's `manifest`. Use the GL direction that
translationCore already looks up from the language id (`LanguageHelpers.getLanguageByCode(code).ltr`) and
passes as `tc.gatewayLanguageDirection`:
- checking-tool-wrapper: the existing `getGatewayLanguageDirection(ownProps)` selector
  (`src/selectors/index.js`, defaults to `'ltr'`).
- wordAlignment: add `getGatewayLanguageDirection = (ownProps) => ownProps.tc.gatewayLanguageDirection ||
  'ltr'` next to `getGatewayLanguageCode` in `src/state/selectors.js`.
Neither tool needs its own language table.

## Passing the configs to the toolkit
- checking-tool-wrapper `src/components/ScripturePaneWrapper.js`: add `gatewayLanguageDirection` to
  `mapStateToProps` (from the selector), memoize `getLexiconConfigsForLanguage(gatewayLanguageCode,
  gatewayLanguageDirection)` on both values (like `getLexiconData`), and pass `lexiconConfigs` to
  `<ScripturePane>`.
- wordAlignment `containers/ScripturePaneContainer.js`: same, passed to `<ScripturePane>`.
- wordAlignment `components/AlignmentGrid.js` → `PrimaryToken.js`: compute it alongside the cached
  `getLexiconData(gatewayLanguageCode)` (cache key includes the direction), pass it down, and add
  `lexiconConfigs` to the `<WordLexiconDetails>` it renders.

## Ordering
1. Publish tc-ui-toolkit Part 2 (beta bump).
2. Update the tc-ui-toolkit dependency in checking-tool-wrapper and translationCore, then land the Part 3
   changes in each.

## Verification
- Unit tests in each repo for `readLexiconConfig`: file present, missing, bad JSON, latest version chosen,
  memoized (fs is read once). For `getLexiconConfigsForLanguage`: `direction` is added to both entries with
  and without a `config.json`, and the memoized objects aren't mutated.
- Manual in translationCore: add `config.json` to the root of `tcResources/es-419/lexicons/ugl/<latest>/contents.zip`, delete the user copy under `~/translationCore/resources/es-419/lexicons/ugl` so it re-copies and unzips, confirm `config.json` lands in the version folder, open a
  translationWords check and wordAlignment with gateway language es-419, click a Greek word in the Scripture
  Pane and in the alignment grid, and confirm the lexicon text uses the configured font and size. Repeat with
  gateway language `ar` (RTL), with and without `config.json`, and confirm the lexicon text is right-to-left.
  Also find an entry that falls back to English and confirm it is left-to-right, and look through several real
  entries for ones that start with Greek or Latin text (the `dir="auto"` caveat).
