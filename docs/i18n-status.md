# Translation status

`src/testing/i18n-files.spec.ts` (I18-003) reads the two lists below. Every key of `en.json` exists in all seven files of `src/assets/i18n/`. A milestone that adds a string adds it to `en` and `de`, and puts the English text under the same key into every file listed as a copy.

| Language | State | Reviewer |
|---|---|---|
| en | source | owner |
| de | drafted by the agent in V2-M5 S3 (formal "Sie"); the Help and Info texts and page-break labels written by the owner | owner review pending |
| es, fr, it, pt-BR, nl | machine-assisted translation of V2-M18 S1 from English and German (formal address, terminology below); **native review pending (M19)** | none yet |

## Copies of English

Files that are still whole copies of `en.json`. None: V2-M18 S1 translated all five.

## Same as English by design

Keys whose value may equal the English one in a translated file. This list is permanent; the test fails when an entry is no longer needed. A final `*` stands for any ending.

- `settings.language.names.*` (every language is shown under its own name)
- `mark.page` (Spanish, French, Italian, Portuguese "p.")
- `a11y.text` (German "Text")
- `a11y.toolColor` (Spanish "Color")
- `a11y.mainMenu` (French, Italian, Portuguese, Dutch "Menu")
- `tooltip.mainMenu` (as `a11y.mainMenu`)
- `a11y.pen` (Dutch "Pen")
- `tooltip.pen` (as `a11y.pen`)
- `a11y.help` (Dutch "Help")
- `a11y.markText` (French "Description")
- `tooltip.markText` (as `a11y.markText`)
- `a11y.detectionParams` (Dutch "Parameters")
- `settings.groups.general` (Spanish "General")
- `settings.slideMode.deadTime.touch` (Italian "Touch, mouse")
- `help.info.privacy.title` (Italian, Dutch "Privacy")
- `tooltip.text` (German "Text")
- `help.info.title` (German "Info")
- `help.info.version` (a version string)
- `help.info.editionShort.*` (the names of the editions)
- `settings.slideMode.turnAnimation.label` (German "Animation")
- `settings.unit.seconds` (the unit symbol)

## Terminology

The words for the app's own concepts, used the same way in the help, hints, tooltips and labels of every language. English and German are the source; the other five are a proposal of V2-M18 S1 that the native-speaker reviewers may overrule in M19 (I18-007). The title of the section is not read by any test.

| English | Deutsch | Español | Français | Italiano | Português (Brasil) | Nederlands |
|---|---|---|---|---|---|---|
| music book | Notenheft | libro de partituras | recueil | libro di spartiti | caderno de partituras | muziekboek |
| sheet | Notenblatt | hoja | feuille | foglio | folha | blad |
| music system | Notensystem | sistema | système | sistema | sistema | systeem |
| jump | Sprung | salto | saut | salto | salto | sprong |
| sheet break | Blattumbruch | salto de hoja | saut de feuille | interruzione di foglio | quebra de folha | bladbreuk |
| mark | Markierung | marca | repère | segno | marca | markering |
| bookmark | Lesezeichen | marcador | signet | segnalibro | marcador | bladwijzer |
| turn the page | Blättern | pasar la página | tourner la page | girare pagina | virar a página | omslaan |
| full screen mode | Vollbildmodus | pantalla completa | plein écran | schermo intero | tela cheia | volledig scherm |
| pen | Stift | lápiz | stylo | penna | caneta | pen |
| highlighter | Textmarker | resaltador | surligneur | evidenziatore | marca-texto | markeerstift |
| stamp | Stempel | sello | tampon | timbro | carimbo | stempel |
| eraser | Radierer | borrador | gomme | gomma | borracha | gum |
| annotation | Notiz, Anmerkung | anotación | annotation | annotazione | anotação | aantekening |
| undo / redo | Rückgängig / Wiederholen | deshacer / rehacer | annuler / rétablir | annulla / ripristina | desfazer / refazer | ongedaan maken / opnieuw |
| pedal | Pedal | pedal | pédale | pedale | pedal | pedaal |
| stylus | Stift | lápiz óptico | stylet | stilo | caneta stylus | stylus |

Anything not in the table uses the common word of the language's music-app and PDF-reader world. Formal address in every language (I18-009).

## Store texts

The listing files of `docs/store/` (V2-M19 S3). Native review of the five languages is pending (I18-007).

| Language | State | Reviewer |
|---|---|---|
| en | drafted by the agent from the Overview text | owner review pending |
| de | drafted by the agent from the Overview text | owner review pending |
| es, fr, it, pt-BR, nl | machine-assisted, Overview paragraphs as in the app | none yet |
