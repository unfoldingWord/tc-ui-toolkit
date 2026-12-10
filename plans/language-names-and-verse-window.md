# Language names and a shorter verse in the AI prompt (vi_glt_tit_book)

The prompt code, training data and scripts are in the sibling repo `../checking-tool-wrapper`. All
paths below are relative to that repo.

Started 2026-11-29. Status: **plan, waiting for the author's go-ahead**. Nothing in `src/` has
changed yet. Only the experiment variants in `__tests__/helpers/promptVariants.js` were added.

## 1. The problem reported

The author reports two things:

- The fine-tuned models (`uw-tw-qwen3-1.7b`, `uw-tw-qwen3-0.6b`) act as if they translate from the
  target language to the target language, not from the gateway language (GL).
- The prompt labels languages only by code: `TARGET VERSE (vi)`, `GATEWAY PHRASE (en)`. A small
  model may not know what `vi` or `es-419` means.

The author also asks whether the whole target verse is too much for the small models.

## 2. What was measured so far (2026-11-29, before any change)

Setup: the GGUF builds in `~/translationCore/models`, served by LM Studio's bundled `llama-server`
(build `6f311d7`) with plan D1's settings (`-np 1 -c 8192 --jinja`; 1.7B on port 8080, 0.6B on
8081). The app's prompt is variant `baseline`, at temperature 0.1. Each file has 66 cases.

| run              | vi_glt_tit_book_unfoldingWord_en | vi_glt_tit_book_es-419_gl_es-419 |
|------------------|---------------------------------:|---------------------------------:|
| algorithm        | 44%                              | 44%                              |
| 1.7B fine-tune   | 83%                              | 79%                              |
| 0.6B fine-tune   | 70%                              | 74%                              |

What the wrong answers show:

- **Most misses are span choices**, not wrong words. Examples: `thời điểm` for `vào thời điểm`,
  `Thiên Chúa` for `của Thiên Chúa`, `đức tin` for `trong đức tin`, `đáng tin cậy` for
  `là đáng tin cậy`. The expected answers themselves vary (`Thiên Chúa` in one verse, `của Thiên Chúa`
  in another), so some of these misses are noise in the data.
- **One miss matches the reported problem.** For "lovers of their children" (Titus 2:4), both models
  answer `những người yêu chồng`, the history rendering of "lovers of their *husbands*". The model
  matches target-language history text against the verse and ignores the meaning of the GL phrase.
- **The 0.6B also misspells answers** (`gợi` for `giỏi`, `niu hy vọng`), so the parser drops or
  shortens them.

Caveat: `vi_glt_tit_book` may be part of the fine-tune's training data. If so, these scores are high
and changes measured on it can mislead. Check `llmTrainingData/finetune*/manifest.json` on the
training machine; this machine has no `finetune/` or `promptEval/` folder.

## 3. Hypotheses

- **H1. GL language name.** Writing `GATEWAY PHRASE (en - English)` tells the model which language
  the phrase is in. It should then translate from the phrase's meaning rather than match it to
  target text. The target name may help too (`TARGET VERSE (vi - Vietnamese)`).
- **H2. Shorter verse.** Giving only the words near the likely answer leaves fewer wrong places to
  pick from, and the misspellings may drop with less text to copy.

Risk for both: the fine-tunes were trained on the current prompt, byte for byte (see the parity test
in `__tests__/buildFineTuneData.test.js`). Any prompt change is off their training distribution. It
may cost accuracy until the models are retrained on the new prompt (`plans/fine-tune-qwen3.md`).

## 4. Variants (in `__tests__/helpers/promptVariants.js`)

| id     | change from `baseline`                                                                  |
|--------|-----------------------------------------------------------------------------------------|
| `L1`   | GL name after the GL code, in the request and in the system prompt's examples           |
| `L2`   | `L1`, plus the target language name                                                     |
| `W8`   | verse cut to 8 words on each side of the algorithm's options; the whole verse if it has none |
| `W4`   | as `W8`, with 4 words on each side                                                      |
| `L2W8` | `L2` and `W8` together                                                                  |

Implementation notes:

- Names come from `Intl.DisplayNames` (`vi` gives Vietnamese, `es-419` gives Latin American
  Spanish). There is no hand-kept list. A code with no name (e.g. `hbo`) keeps the code alone.
  `Intl.DisplayNames` is available in Electron and Node 20.
- The window uses `request.algorithmBestSelections`, which the app already has for every AI request.
  The answer is still matched against the whole verse, so occurrences stay correct.
- A check showed `W8` with no algorithm options gives exactly the `baseline` messages.

## 5. Steps

1. **Quick screen (vi_glt_tit only, about 10 minutes).** Run the 5 variants on both fine-tunes and
   both files. Compare each with `baseline` using `scripts/compare-prompt-variants.js -a
   <file>_Algorithm.results.json`. Look for whether "lovers of their children" and the span misses
   change, and whether the 0.6B misspells less.
2. **Decide what is worth confirming.** With 66 cases a file, only a large change means anything:
   about 6 or more cases either way. Drop any variant that loses on both models.
3. **Confirm on more data.** Use the held-out sets (`npm run build:prompt-eval-cases`, then DEV and
   TEST per `plans/improve-single-prompt.md`), with 2 runs and no seed, as that plan's Step 8 does.
   Also run the stock `qwen/qwen3-4b-2507`, which was not trained on the prompt and may show the
   effect without the training mismatch.
4. **If a variant wins, or is neutral and the author wants it anyway:**
   - Put it in `buildTranslationOptionsPrompt` and the system prompts in
     `src/utils/checkingSuggestionsUtils.js`. Update `baseline`'s parity test and the fine-tune
     exporter.
   - Rebuild the fine-tune data and retrain (`plans/fine-tune-qwen3.md`), so the released models
     match the new prompt.
   - A verse window also changes the fine-tune input, so it needs retraining too.
5. **Record the results here**, adopted or not, as the other plans do.

## 6. Questions for the author

- Should the GL name go in even if it measures neutral, since you asked for it? It will need a
  retrain to be safe for the fine-tunes.
- Where did you see the target-to-target behavior: in the app with the 1.7B or the 0.6B, with or
  without history? One concrete check would let me test that exact case.
- Is the verse window worth pursuing? The misses measured so far are mostly span choices, which a
  shorter verse is unlikely to fix.
