import { corpusCases, runCorpusCase } from '../../e2e/support/corpus-case';
import { EMULATOR_SLOWDOWN, test } from '../support/device';

// Native part 2, the detection (TST-019, TST-024, DET-013, NFR-025): the corpus entries of the detection suite, opened as "Open with" in the app on an
// Android tablet, with the counts of engine `android` (a deviation in expected.json where the emulator differs from desktop Chromium). Each case starts
// the app afresh (fixture `app`); one worker, one case after the other.
for (const corpusCase of corpusCases()) {
  test(`TST-019 TST-024 DET-013 NFR-025 native corpus ${corpusCase.entry.file} (${corpusCase.profile})`, async ({ app }) => {
    await runCorpusCase(app.page, corpusCase, {
      engine: 'android',
      slowdown: EMULATOR_SLOWDOWN,
      open: (_page, file, bytes) => app.open(file, bytes),
    });
  });
}
