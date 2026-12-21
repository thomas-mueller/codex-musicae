/** Undo steps kept per document (ANN-006, ANN-062). */
const UNDO_DEPTH = 200; // steps

/**
 * Codex Musicae tunables.
 *
 * ONE place for every number, color, icon name and key binding.
 * Rule: no magic numbers or colors elsewhere in the code base.
 * Comments name the requirement IDs (docs/requirements.md) that use a value.
 * Units: px = CSS pixels, pt = PDF points (1/72 inch), ms = milliseconds.
 */
export const TUNABLES = {
  identity: {
    appName: 'Codex Musicae', // GEN-021: web title, PWA name and the name inside the app
    labelFree: 'Codex Musicae Free', // GEN-021, STO-003: home-screen label of the free app (Android, iOS)
    labelPro: 'Codex Musicae Pro', // GEN-021, STO-003: home-screen label of the pro app
    appId: 'app.web.codexmusicaefree', // GEN-002, GEN-003, GEN-011: Capacitor appId, Android applicationId and iOS bundle ID of the FREE app
    appIdPro: 'app.web.codexmusicae', // GEN-011: the same three IDs of the PRO app (the ID of V1)
  },

  colors: {
    canvasGrey: '#B8B8B8', // GEN-008: background around/behind PDF content and filler
    overlayOpacity: 0.7, // SLD-009: opacity of canvasGrey overlay on dimmed filler
    paper: '#FFFFFF',
    // UIX-073: the colors of the app come from the icon: indigo #49487D and gold #FDB915 (option D, DEC-266)
    accent: '#363CFF', // toggled and highlighted things the app draws itself: tone 40 of the primary palette of the theme
    onAccent: '#FFFFFF',
    iconDefault: '#1B1A3D', // the darkest tone of the icon's indigo
    barBackground: '#EEEEEE', // UIX-047; bars and canvas are pure grays, serious for serious musicians (DEC-266)
    tint: '#DFDEEE', // UIX-073: the pale tint of the icon's indigo: current file, hint bubble
    sidenavBackground: '#F4F3F9', // UIX-073: the only background with a tint: the tint of the filename bars, fainter
    progressLine: '#FDB915', // UIX-020: the progress line of the full screen mode, the main gold (DEC-266)
    brandBlue: '#49487D', // UIX-073: the tile of the free icon: splash screen and web app background (docs/branding/app-icon-free.svg)
    brandGold: '#FDB915', // UIX-073: the gold of the icon: selected and open controls, bookmarks, detection progress
    progressTrack: '#49487D', // UIX-073: the dark track under gold progress, so that it reads on the light bars
    // MRK-034, MRK-053: the chips of start marks, stops and slide breaks and the lines in the gaps beside them
    markStart: '#2E7D32', // green
    markStop: '#D32F2F', // red
    markBreak: '#49487D', // the tile blue of the free icon; its line is dashed
    markerFillOpacity: 0.75, // MRK-057: 0..1 alpha of the fill of a marker chip, so the print under it shows through
    // MRK-033: bookmarks take these colors cyclically by their id
    bookmarkPalette: ['#FDB915'], // the gold of the icon; one color, more would be cycled
    unsavedMark: '#D32F2F', // FIL-022: the "*" after the name of a changed file
    orgBar: {
      minHeightPx: 1, // ORG-008: a zero-height bar is drawn as a line this thick
    },
    // ORG-028, ORG-029: the system numbers, multiplied onto the page like the highlight, so the print stays black.
    orgNumber: {
      color: '#BA8800', // the lightest gold that still reaches 3:1 on paper
    },
    // ORG-026, ORG-061: the highlight, alternating by system or by slide number; multiplied onto the page. The opacity is also that of the
    // mark areas at their outer edge (MRK-060), which are not multiplied.
    slideHighlight: {
      opacity: 0.5, // 0..1 alpha of the fills
      colors: [
        { fill: '#8ACFFF', number: '#49487D' }, // sky blue
        { fill: '#FDD77A', number: '#B08000' }, // gold; the lightest that reaches 3:1 on the highlight
      ],
    },
    markZone: '#808080', // MRK-060: the ends of the systems while a mark tool is active, candidates of a jump included
    // ORG-049: the size limits drawn on the page while the detection parameters are open.
    detectionParamsPreview: { color: '#2E7D32', opacity: 0.25 },
    jumpPalette: ['#49487D'], // ORG-018: assigned cyclically by jump id; one color (the indigo of the icon; the chosen end of a half-defined jump has it too, MRK-024), more would be cycled
    // ANN-046: the two rings around the stroke cursor, so that it shows on dark and on light content
    strokeCursor: { ringLight: '#FFFFFF', ringDark: '#202124' },
    penPresets: ['#D32F2F', '#1565C0', '#2E7D32', '#EF6C00', '#ffffff', '#212121'], // ANN-004
    highlighterPresets: ['#FDD835', '#9CCC65', '#FFA726', '#F06292', '#4FC3F7', '#BA68C8'], // ANN-004
    // ANN-020: moving the color slider of the chooser gives this saturation (percent) and keeps the lightness (percent) inside
    // these bounds, so that a black, white or gray entry visibly takes the color
    chooser: { saturation: 80, hueLightnessMin: 25, hueLightnessMax: 70 }, // percent
    // ANN-020: the check on the preview of the chooser and on the chosen color of a menu takes whichever of the two reads better on the color
    chooserCheck: { dark: '#000000', light: '#FFFFFF' },
  },

  typography: {
    // UIX-038: the device's own modern sans-serif (San Francisco, Segoe UI, Roboto, …); no font file is loaded
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', 'Helvetica Neue', Arial, sans-serif",
    scalePercent: 112.5, // UIX-066: the text size of the app as a percentage of the device's own default size (the browser's or the system's font size setting still applies)
  },

  layout: {
    barHeightPx: 48, // UIX-047
    indicatorPlaceholder: '– / –', // UIX-004: shown instead of "x / n" while no document is open
    indicatorSeparator: ' / ', // ORG-004: between the current and the total page in "x / n"
    iconSizePx: 24, // UIX-010
    pageBadgeInsetPx: 6, // DET-016: distance of the per-page processing spinner from the page's top-right corner
    strokeCursorLinePx: 1.5, // ANN-046: CSS px of the stroke cursor outline and of each of its rings
    reorderAnimationMs: 150, // FIL-053: how long the other rows take to make room
    sampleRadiusPx: 12, // ANN-020: the corners of the stroke sample in the color chooser
    fabInsetPx: 16, // UIX-004, UIX-070: distance of the floating buttons from the canvas edge
    fabIconSizePx: 34, // UIX-070: the icon of a floating button, larger than the others
    detectSpinnerPx: 36, // DET-040: the spinner around the icon of a running detection
    fabSpinnerPx: 66, // DET-040: and around the floating tool button
    minTouchTargetPx: 44, // UIX-047
    fileEntryGapPx: 8, // FIL-055: padding inside the file entry and the rows of lists
    unsavedMarkText: '*', // FIL-022: appended to the name of a file with unsaved changes
    compactMaxWidthPx: 600, // UIX-003: compact if width < this ...
    compactMaxHeightPx: 480, // ... or height < this
    toolStripSide: 'left' as 'left' | 'right', // UIX-005
    disabledOpacity: 0.38, // markers that a control cannot act on
    tooltipHoverDelayMs: 600, // UIX-049
    longPressMs: 500, // UIX-022, ORG-019, ANN-002
    tooltipTouchLingerMs: 3000, // UIX-049: how long a tooltip stays after the finger is lifted
    cursorHideMs: 2000, // UIX-019
    progressLineHeightPx: 5, // UIX-020
    detectLineHeightPx: 3, // ORG-064
    detectRailHeightPx: 4, // ORG-064: the slider's rail as a progress bar; as high as Material's rail
    ratioHighlightMs: 3000, // SLD-033: how long the shape of a slide shows after a ratio change
    ratioHighlightLinePx: 3, // SLD-033
    minSupportedWidthPx: 320, // UIX-016
    maxSupportedWidthPx: 2560, // UIX-016
    systemLabelHeightRatio: 0.8, // ORG-031: the digits of a system's number cover this share of the system height where they fit
    systemLabelDigitEm: 0.72, // ORG-031: height of a digit in em for the label font (sans-serif)
    systemLabelAdvanceEm: 0.62, // ORG-031: width of a digit in em, to tell whether a number fits the system
    slideNumberRem: 2.5, // ORG-061: the size of a slide number in rem (text is 1): the same at every zoom
    slideNumberWeight: 700, // ORG-061: the weight of a slide number, the same for every slide
    systemLabelMinFontPx: 8, // ORG-031: the floor: a number is never smaller than this, in CSS px
    // ORG-030: font weight by width / height of the system box. On the corpus 10 % of the systems are under 5.1, the median
    // is 7.1 and 10 % are over 15.4 (DEC-178). 200 is the V1 weight.
    systemLabelWeight: {
      narrow: { aspect: 5, weight: 200 }, // this shape and narrower: light
      wide: { aspect: 15, weight: 600 }, // this shape and flatter: bold
    },
    gapLinePx: 2, // MRK-053: thickness of the start, stop and slide break lines in the gaps
    chipGapPx: 8, // ORG-014: distance between the selection chip and its bar
    refineHandlePx: 12, // ORG-034: the drawn corner and edge handles of the refine rectangle
    refineHandleSlopPx: 16, // ORG-034: how far from a corner or edge a drag still takes it
    refineMinSizePx: 8, // ORG-034: a smaller drag draws nothing
    chipPaddingPx: 4, // ORG-014: padding inside the selection chip
    chipRadiusPx: 24, // ORG-014
    markerGapPx: 4, // ORG-018: gap between stacked jump markers and from the page edge
    markerPaddingPx: 3, // ORG-018: padding inside a jump marker
    markerRadiusPx: 8, // ORG-018
    markerFontPx: 11, // ORG-018
    markerIconPx: 14, // MRK-031: the icon in a chip
    markerLargeFontPx: 13, // MRK-036: start and stop chips are larger than the others
    markerLargeIconPx: 20, // MRK-036
    markerMaxWidthPx: 160, // MRK-030: a longer label wraps; a narrow page makes the limit smaller
    passPrefix: '×', // ORG-018: before the pass number in a jump label ("4 → 5 ×2")
    numberSeparator: ', ', // ORG-028: between the playing-order numbers of a system that is played more than once
    percentSign: '%', // DET-030, ORG-058: after the sizes in the detection popup and after a zoom level
    dpiUnit: 'DPI', // DET-030: after the resolution in the detection popup
    stepperGapPx: 8, // ORG-016: gap between the pass stepper's buttons and number
    jumpChipButtons: 4, // ORG-020: pass, change target, text, delete (sizes the chip for its placement)
    markChipButtons: 2, // MRK-047: text, delete (the chip of every mark but a jump)
    stepperParts: 3, // ORG-016: −, number, + (sizes the pass stepper for its placement)
    markTextWidthPx: 200, // MRK-032: width of the text field of a mark
    listArrow: '→', // ORG-018: between the previous and the next system number of a jump (markers and marks list)
    unknownNumber: '–', // ORG-018: shown where a mark has no number (not reached in the playing order, start or end of it)
    dotPx: 12, // ORG-021: diameter of the color dot of a jump in the marks list
    unreachedOpacity: 0.6, // ORG-021: entries that are never reached in the playing order are dimmed
    swatchDotPx: 36, // ANN-020: the color circle of a color in a tool menu
    toggleCellPx: 48, // UIX-047: a cell of a grid of toggles; Material makes a toggle with an icon this wide
    gapPx: 8, // UIX-056: the gap between controls on menus, sheets, dialogs and notices
    bottomBarEndPx: 12, // UIX-070: room right of the last control of the bottom bar, clear of a round screen corner
    markerRotationDeg: 180, // ORG-018: the split points toward the end of the PDF, the merge arrows come from its beginning
    sliderTick: { heightPx: 30, narrow: 0.7 }, // ORG-068: a bookmark icon on the page slider, higher than its thumb and narrowed to this fraction
    markPanelWidthPx: 280, // ORG-021: width of the marks list beside its button (expanded layouts)
    sidenavWidthPx: 540, // UIX-068: on compact layouts, never wider than the window less one touch target, so that the rest can be tapped
    sidenavWideWindowWidthPx: 460, // UIX-068: on larger windows
    sidenavWideWindowMaxPercent: 50, // UIX-068: on larger windows never more than this share of the window width
    settingsGapPx: 8, // UIX-026: padding and spacing in the settings view
  },

  i18n: {
    // I18-003: one translation file per language in src/assets/i18n/
    languages: ['en', 'de', 'es', 'fr', 'it', 'pt-BR', 'nl'],
    fallback: 'en', // I18-004: when no language of the system is available
    systemChoice: 'system', // I18-004: the value of the language setting that follows the system
  },

  /** Material Symbols (Outlined) names. The agent verifies each exists in the bundled set. UIX-010 */
  icons: {
    fullScreen: 'piano', //  'play_circle' // 'fullscreen' // UIX-067: the floating button
    mainMenu: 'menu', // UIX-077: opens and closes the sidenav (three lines)
    settings: 'settings', // UIX-077: a gear: the Settings area
    document: 'book_5', // 'description' // UIX-068: the Document area
    help: 'help_center', // 'help' // UIX-068: the Help area
    info: 'privacy_tip', // 'info' // UIX-068: the Info area
    resetSettings: 'restart_alt', // UIX-023
    pen: 'edit_line', // 'stylus_note'
    highlighter: 'format_ink_highlighter',  // 'stylus_highlighter',
    eraser: 'ink_eraser',
    textNote: 'insert_text', // 'text_fields'
    moreStamps: 'more_horiz',
    mover: 'open_with',
    stampBack: 'arrow_back',
    undo: 'undo',
    redo: 'redo',
    openFile: 'book_5', // 'file_open' // FIL-025
    previousFile: 'arrow_back', // FIL-024
    nextFile: 'arrow_forward', // FIL-024
    closeTab: 'close',
    sendTo: 'share', // FIL-055, EXP-008
    save: 'save',
    readOnly: 'lock',
    error: 'error',
    zoomIn: 'zoom_in',
    zoomOut: 'zoom_out',
    dropUp: 'arrow_drop_up', // ORG-058: marks the percentage button as a drop-down
    previous: 'chevron_left',
    next: 'chevron_right',
    showMore: 'fit_page_height', // taller slide = lower aspect ratio
    showLess: 'fit_page_width', // wider slide = higher aspect ratio
    ratioReset: 'fit_screen', // 'aspect_ratio' // SLD-030: back to the screen ratio
    jump: 'call_split', // ORG-018: also the start marker of a jump, rotated by markerRotationDeg
    jumpEnd: 'call_merge', // ORG-018: the end marker of a jump (arrows merge), rotated by markerRotationDeg
    pass: 'counter_1', // ORG-020: chip button that opens the pass stepper
    changeTarget: 'ads_click', // ORG-020
    markText: 'edit_note', // MRK-032: the user text of a mark
    plus: 'add', // ORG-016
    minus: 'remove', // ORG-016
    slideBreak: 'content_cut',
    bookmark: 'bookmark', // ORG-042: the bookmark tool
    startMark: 'logout',  // 'start' // 'flag' // ORG-042: the start tool
    stop: 'login', // 'last_page'
    delete: 'delete',
    orgTools: 'edit_square', // 'settings' // UIX-006: the floating button of the organization tools (compact): a gear
    detectPage: 'music_note', // 'audio_file' // DET-030, DET-039: detect the current page
    detectAll: 'music_note_add', // 'library_music' // DET-030, DET-039: detect all pages
    markList: 'list_alt', // ORG-021: button that opens the marks list (jumps, slide breaks, stops)
    cancel: 'close',
    confirm: 'check', // DET-014: confirmation dialog
    refineSystem: 'add_box', // ORG-034: the refine tool
    deleteSystem: 'indeterminate_check_box', // ORG-039: the delete tool, a minus beside the plus of the refine tool
    refineAsDrawn: 'crop_square', // ORG-035: save the rectangle as drawn
    refineHint: 'filter_center_focus', // ORG-035: hint mode
    penCursor: 'edit', // ANN-046: the cursor of the pen; its tip is the drawing point
    needsReopen: 'sync_problem', // FIL-003: access lost, file must be opened again
  },

  gestures: {
    tapMaxDurationMs: 250, // NAV-007
    tapMaxMovePx: 10, // NAV-007
    doubleTapMaxIntervalMs: 300, // NAV-016
    doubleTapMaxDistancePx: 30, // NAV-016
    doubleTapZoomFactor: 2, // NAV-016
    tapZones: { left: 0.3, center: 0.4, right: 0.3 }, // NAV-006 (fractions of viewport width, sum = 1)
    swipeMinDistanceFraction: 0.15, // NAV-008 (of viewport width)
    swipeMaxAngleDeg: 30, // NAV-008 (from horizontal)
    swipeMinVelocityPxPerMs: 0.3, // NAV-008
    wheel: {
      stepThresholdPx: 60, // NAV-011
      idleResetMs: 150, // NAV-011
      cooldownMs: 350, // NAV-011
      lineHeightPx: 40, // NAV-011 (deltaMode = lines)
      pageHeightPx: 800, // NAV-011 (deltaMode = pages)
      zoomSensitivity: 0.002, // NAV-013 (zoom factor = exp(-deltaY * this))
    },
    holdRepeatIntervalMs: 250, // NAV-029: between the steps of a held next or previous trigger; the first comes after longPressMs
  },

  /** KeyboardEvent.code values, optional "Shift+" prefix. NAV-002 */
  keymap: {
    next: ['PageDown', 'ArrowRight', 'ArrowDown', 'Space'],
    previous: ['PageUp', 'ArrowLeft', 'ArrowUp', 'Shift+Space'],
    first: ['Home'],
    last: ['End'],
    back: ['Escape'],
    stepBack: ['Backspace'], // NAV-038: takes back a step of the tool in use, as the Android back button does; NAV-039: previous slide in slide mode
    fullScreen: ['F11'], // UIX-067: enters and leaves full screen mode, in place of the browser's own full screen
    // NAV-033: not codes but the letters on the keys, held with Cmd (macOS, iOS) or Ctrl (elsewhere), optional "Shift+" prefix
    undo: ['z'],
    redo: ['Shift+z'],
    // NAV-033: the characters the keys type, held with Cmd or Ctrl, with or without Shift ('=' is the unshifted plus key of US layouts)
    zoomIn: ['+', '='],
    zoomOut: ['-'],
    zoomReset: ['0'], // NAV-033: back to fit (fit page in organization mode)
  },

  navigation: {
    pageScrollMs: 200, // ORG-005: duration of the previous/next page scroll (instant with reduced motion)
    deadTime: { defaultSec: 1, touchDefaultSec: 0, minSec: 0, maxSec: 3, stepSec: 0.1 }, // NAV-025, NAV-026: slide mode drops changes this soon after one (pointer input, i.e. finger, pen, mouse and wheel, has its own setting); 0 = off
    turnAnimation: { defaultStyle: 'turn', durationMs: 300, easing: 'ease-in-out', perspectiveWidths: 2.5, shade: 0.6 }, // NAV-035: how a slide change in full screen mode is animated ('none', 'push' or 'turn') and how long. Page turn: the eye is this many slide widths away, and a turned page is this bright
  },

  zoom: {
    min: 1, // 1 = fit scale (slide contained in canvas); organization mode: see ORG-003
    max: 4, // relative to the fit scale; NAV-034; organization mode: of the fit-width scale (ORG-058)
    buttonStep: 1.25, // multiplicative step of zoom +/- buttons
    fitEpsilon: 1e-6, // NAV-009: zoom counts as zoomed above 1 + this
    orgDefault: 'fitPage' as 'fitWidth' | 'fitPage', // ORG-058: zoom on open and after "fit page"
    cssPxPerPt: 96 / 72, // ORG-058: 100 % shows a page at its real size, as other PDF viewers do
    percentages: [50, 75, 100, 125, 150, 200, 300, 400], // ORG-058: the choice in organization mode; the zoom range reaches the first and the last
  },

  aspectRatio: {
    min: 0.2, // SLD-013
    max: 3.0, // SLD-013
    step: 0.1, // SLD-013
    precision: 0.01, // SLD-032: of a typed ratio
    roundDecimals: 2, // SLD-014
  },

  detection: {
    /**
     * Every run does the same detection (adaptive mean threshold, 4-connected components, pixel areas, largest-gap area
     * threshold) with the five parameters of its set (DET-004..DET-009, DET-031) and the values below that are no parameter.
     */
    fullWidthSystemRatio: 0.75, // DET-008, DET-033: components at least this wide (of the page width) are systems whatever their area
    adaptiveC: 15, // DET-033: gray levels subtracted from the neighbourhood mean of the adaptive threshold
    /** DET-030: what the parameter popup accepts; sizes as fractions of the page, the resolution in dots per inch. */
    paramLimits: {
      // step: what − and + change a value by; precision: what a typed value is rounded to
      width: { min: 0, max: 1, step: 0.05, precision: 0.01 }, // fractions of the page width (shown in percent)
      height: { min: 0, max: 1, step: 0.05, precision: 0.01 }, // fractions of the page height (shown in percent)
      dpi: { min: 50, max: 300, step: 10, precision: 1 }, // dpi; 300 dpi of an A4 page stays under the canvas cap
    },
    // DET-032: the V1 `standard` width and resolution; a system is 2 % to 50 % of the page high.
    // Widths in units of the page width, heights in units of the page height, dpi of the detection bitmap (DET-031).
    defaultParams: { minSystemWidth: 0.5, maxSystemWidth: 1, minSystemHeight: 0.02, maxSystemHeight: 0.5, dpi: 150 },
    // DET-036: a page that is one scan close to the detection resolution is detected from the scan's own pixels.
    originalResolution: {
      tolerance: 0.2, // the scan's resolution may differ from the configured dpi by this share of it
      minPageCoverage: 0.5, // share of the page's width and of its height the picture covers at least, to count as its scan
      squareTolerance: 0.01, // share by which the horizontal and vertical resolution of a scan may differ
      maxScanPixels: 130_000_000, // DET-037: pixels a scan may have to be read from its samples (a 1000 dpi scan of a page has 118 million)
    },
    // DET-037: the layout of a picture's samples; `white` also shows through its transparent parts and around it
    picture: { white: 255, bitsPerByte: 8, rgbChannels: 3, rgbaChannels: 4 },
    adaptiveBlockReference: { dpi: 150, blockSize: 47 }, // DET-033: block size in bitmap px at this dpi; scaled with the dpi, rounded to odd
    adaptiveBlockSizeMin: 3, // DET-033: smallest block the adaptive threshold accepts (odd, bitmap px)
    pointsPerInch: 72, // DET-003: PDF points per inch
    fallbackPaddingPageHeightRatio: 0.02, // DET-010: used when no spacing exists in the whole document
    retryScaleFactor: 0.6, // DET-018
    idleBeforeResumeMs: 1000, // DET-017
    doneConfirmationMs: 1000, // ORG-064: how long the full progress stays after the detection of all pages
    pauseWhenHidden: { web: false, native: true }, // DET-027, DET-028: whether detection waits while the app is hidden, per platform
    pauseOnBatterySaver: true, // DET-017 (where detectable)
    cancelRetryDelayMs: 250, // DET-017: wait before a page cancelled by foreground work is submitted again
    opencvAssetPath: 'assets/opencv/opencv.js', // NFR-012: self-hosted, loaded only inside the detection worker
    adaptiveMaxValue: 255, // DET-004: ink value in the binary image
    connectivity: 4, // DET-004: 4-connected components
    ccStat: { left: 0, top: 1, width: 2, height: 3, area: 4 }, // DET-004: cv.CC_STAT_* columns of connectedComponentsWithStats
  },

  // MRK-019: the active areas of the mark tools, at the left and right end of a system
  marks: {
    endZoneRatio: 0.2, // width of each end as a share of the system width (start value, tuned on devices)
    // MRK-025: how strongly the candidates of a half-defined jump fade with their distance in systems (start values)
    candidate: {
      fading: 'linear' as 'linear' | 'exponential' | 'constant', // how they fade: linear, exponential or constant
      fadeSystems: 10, // linear: the floor is reached at this distance
      halfSystems: 4, // exponential: the strength halves every so many systems
      floor: 0.2, // 0..1: no candidate is fainter
    },
  },

  playingOrder: {
    maxLength: 20000, // PLY-005 safety cap (jumps are finite by design)
  },

  annotation: {
    // ANN-022, ANN-023: the thickness of a tool in PDF points: what one tap on thinner or thicker changes, and its limits
    penWidth: { min: 0.5, max: 8, step: 0.5, precision: 0.5 }, // pt
    highlighterWidth: { min: 4, max: 28, step: 2, precision: 2 }, // pt
    v1WidthsPt: { pen: [0.5, 1, 2], highlighter: [8, 14, 22] }, // ANN-024: pt of the V1 width indexes 0, 1, 2; only to read stored settings
    defaultPen: { color: '#D32F2F', widthPt: 1 }, // ANN-024: pt
    defaultHighlighter: { color: '#FDD835', widthPt: 14 }, // ANN-024: pt
    cursorCrosshairBelowPx: 6, // ANN-046: a stroke thinner than this on screen (CSS px) gets a crosshair instead of a circle
    previewMs: 1200, // ANN-027: how long the stroke preview stays on a touch screen (ms)
    highlighterOpacity: 0.45, // ANN-028: 0..1 alpha of a highlighter stroke, multiplied onto the page
    eraserHitRadiusPx: 8, // ANN-005
    simplifyEpsilonPt: 0.3, // ANN-011 (Ramer-Douglas-Peucker)
    undoDepth: UNDO_DEPTH, // ANN-006; the same value as history.depth, which the app reads
  },

  history: {
    depth: UNDO_DEPTH, // ANN-062: steps kept per document
  },

  /** ANN-039…ANN-042: text annotations. Sizes are PDF points. */
  textNote: {
    size: { min: 8, max: 36, step: 2, precision: 2 }, // ANN-039: what smaller and larger change the text size by, and its limits (pt)
    defaultSizePt: 14, // ANN-039
    previewSample: 'Aa', // ANN-039: shown in the size popup, as large as a new text is on screen
    lineHeight: 1.2, // distance of two lines, in text sizes
    ascent: 0.93, // from the top of a line to its baseline, in text sizes
    unitsPerSize: 1000, // font units of the advance widths in one text size
    hitPaddingPx: 8, // ANN-042: how far beside a text (CSS px) a tap still opens it
    fontFamily: "Helvetica, Arial, 'Liberation Sans', sans-serif", // the screen font; each line is scaled to the Helvetica width
    editorFontPx: 16, // the font size of the input, scaled by a transform: under 16 px iOS zooms the page on focus
  },

  saving: {
    autosaveIdleMs: 3000, // SAV-008
    metadataFileName: 'codexmusicae.json', // SAV-001
    schemaVersion: 4, // SAV-002, SAV-015, SAV-019, SAV-022
  },

  /** SAV-006, SAV-010: how ink and the metadata attachment are written into the PDF (adapters/pdflib). */
  pdfWriter: {
    author: 'Codex Musicae', // /T of every ink annotation we write
    annotationFlags: 4, // /F: print
    privateKey: 'CodexMusicae', // DEC-201: the entry of an annotation that keeps it editable
    privateVersion: 1, // /V of that entry
    bboxPaddingPt: 1, // added to half the stroke width around the stroke bounds
    defaultInkColor: '#000000', // annotations without /C
    defaultInkWidthPt: 1, // annotations without /BS and /Border
    numberDecimals: 4, // fixed-point digits in content streams and arrays
    colorByteMax: 255, // largest value of one 8-bit color channel
    hexRadix: 16, // base of a hex color digit
    hexDigitsPerChannel: 2, // hex digits per color channel in #RRGGBB
    grayComponents: 1,
    rgbComponents: 3, // numbers in an RGB color array
    cmykComponents: 4, // numbers in a CMYK color array
    borderWidthIndex: 2, // /Border [h v width]
    embeddedFileDescription: 'Codex Musicae metadata', // SAV-001
    embeddedFileMime: 'application/json',
  },

  /** ANN-032…ANN-049: music stamps. Sizes are PDF points: the em of the music font, in which a staff is one em high. */
  stamps: {
    size: { min: 10, max: 48, step: 2, precision: 2 }, // ANN-033: what smaller and larger change the stamp size by, and its limits (pt)
    defaultSizePt: 20, // ANN-033
    recentCount: 5, // ANN-047: the places of the first menu for the latest used stamps
    tools: { min: 1, max: 8, step: 1, defaultCount: 1 }, // ANN-055: how many stamp tools the setting offers
    initial: ['glasses', 'f', 'p', 'down-bow', 'up-bow'], // ANN-047, ANN-035: what the places hold before any stamp was used
    menuSpanEm: 1.1, // the height of a menu cell in ems, so that the symbols keep their sizes relative to each other
    // ANN-058: the sharp and flat of altered note names, outlines of the music font (code points, hex) put after the letters: scale of the outline, rise of its origin above the baseline and gap before it, in ems
    accidentals: { sharp: 'E262', flat: 'E260', scale: 1.2, rise: 0.3, gap: 0.04 },
    textBox: { descent: 0.22, ascent: 0.94 }, // of a stamp made of text, in ems below and above the baseline; its middle is that of a capital
    /**
     * ANN-048, ANN-058: in the order of the full list. `glyph` is a code point (hex) of the music font, `text` is written in
     * Helvetica, `italic` as print writes words of loudness.
     */
    symbols: [
      { id: 'glasses', glyph: 'EC62' },
      { id: 'finger-0', glyph: 'ED10' },
      { id: 'finger-1', glyph: 'ED11' },
      { id: 'finger-2', glyph: 'ED12' },
      { id: 'finger-3', glyph: 'ED13' },
      { id: 'finger-4', glyph: 'ED14' },
      { id: 'finger-5', glyph: 'ED15' },
      { id: 'down-bow', glyph: 'E610' },
      { id: 'up-bow', glyph: 'E612' },
      { id: 'breath', glyph: 'E4CE' },
      { id: 'caesura', glyph: 'E4D1' },
      { id: 'arrow-up', glyph: 'EB60' },
      { id: 'arrow-down', glyph: 'EB64' },
      { id: 'arrow-left', glyph: 'EB66' },
      { id: 'arrow-right', glyph: 'EB62' },
      { id: 'rest-whole', glyph: 'E4E3' },
      { id: 'rest-half', glyph: 'E4E4' },
      { id: 'rest-quarter', glyph: 'E4E5' },
      { id: 'rest-8th', glyph: 'E4E6' },
      { id: 'rest-16th', glyph: 'E4E7' },
      { id: 'chant-virgula', glyph: 'E8F7' },
      { id: 'chant-caesura', glyph: 'E8F8' },
      { id: 'ppp', glyph: 'E52A' },
      { id: 'pp', glyph: 'E52B' },
      { id: 'p', glyph: 'E520' },
      { id: 'mp', glyph: 'E52C' },
      { id: 'mf', glyph: 'E52D' },
      { id: 'f', glyph: 'E522' },
      { id: 'ff', glyph: 'E52F' },
      { id: 'fff', glyph: 'E530' },
      { id: 'sfz', glyph: 'E539' },
      { id: 'cresc', text: 'cresc.', italic: true },
      { id: 'decresc', text: 'decresc.', italic: true },
      { id: 'accent', glyph: 'E4A0' },
      { id: 'staccato', glyph: 'E4A2' },
      { id: 'tenuto', glyph: 'E4A4' },
      { id: 'marcato', glyph: 'E4AC' },
      { id: 'fermata', glyph: 'E4C0' },
      { id: 'sharp', glyph: 'E262' },
      { id: 'flat', glyph: 'E260' },
      { id: 'natural', glyph: 'E261' },
      { id: 'double-sharp', glyph: 'E263' },
      { id: 'double-flat', glyph: 'E264' },
      { id: 'note-whole', glyph: 'E1D2' },
      { id: 'note-half', glyph: 'E1D3' },
      { id: 'note-quarter', glyph: 'E1D5' },
      { id: 'note-8th', glyph: 'E1D7' },
      { id: 'note-16th', glyph: 'E1D9' },
      { id: 'note-dot', glyph: 'E1E7' },
      { id: 'trill', glyph: 'E566' },
      { id: 'turn', glyph: 'E567' },
      { id: 'turn-inverted', glyph: 'E568' },
      { id: 'mordent', glyph: 'E56D' },
      { id: 'mordent-inverted', glyph: 'E56C' },
      { id: 'tremblement', glyph: 'E56E' },
      { id: 'clef-g', glyph: 'E050' },
      { id: 'clef-g-8vb', glyph: 'E052' },
      { id: 'clef-g-8va', glyph: 'E053' },
      { id: 'clef-c', glyph: 'E05C' },
      { id: 'clef-f', glyph: 'E062' },
      { id: 'clef-f-8vb', glyph: 'E064' },
      { id: 'clef-f-8va', glyph: 'E065' },
      { id: 'clef-percussion', glyph: 'E069' },
      { id: 'time-common', glyph: 'E08A' },
      { id: 'time-alla-breve', glyph: 'E08B' },
      // glyph 'T<top>-<bottom>': a time signature of two stacked rows of digits, put together by scripts/build-stamps.mjs
      ...['2-2', '2-4', '3-4', '4-4', '5-4', '6-4', '3-8', '6-8', '9-8', '12-8'].map((signature) => ({ id: `time-${signature}`, glyph: `T${signature}` })),
      { id: 'segno', glyph: 'E047' },
      { id: 'coda', glyph: 'E048' },
      { id: 'dc', text: 'D.C.' },
      { id: 'ds', text: 'D.S.' },
      { id: 'fine', text: 'Fine' },
      // note names: German (H, Cis, B …), English (C♯, D♭ …) and French (do ré mi …), as text; the sharp and flat are outlines of the music font after the letters
      ...['C', 'D', 'E', 'F', 'G', 'A', 'H', 'Cis', 'Des', 'Dis', 'Es', 'Fis', 'Ges', 'Gis', 'As', 'B'].map((name) => ({ id: `name-de-${name}`, text: name })),
      ...[
        ['C', 'sharp'], ['D', 'flat'], ['D', 'sharp'], ['E', 'flat'], ['F', 'sharp'], ['G', 'flat'], ['G', 'sharp'], ['A', 'flat'], ['B', 'flat'],
      ].map(([text, accidental]) => ({ id: `name-en-${text}-${accidental}`, text, accidental: accidental as 'sharp' | 'flat' })),
      ...[
        ['do', 'do'], ['re', 'ré'], ['mi', 'mi'], ['fa', 'fa'], ['sol', 'sol'], ['la', 'la'], ['si', 'si'],
      ].map(([id, text]) => ({ id: `name-fr-${id}`, text })),
      ...[
        ['do', 'do', 'sharp'], ['re', 'ré', 'flat'], ['re', 'ré', 'sharp'], ['mi', 'mi', 'flat'], ['fa', 'fa', 'sharp'],
        ['sol', 'sol', 'flat'], ['sol', 'sol', 'sharp'], ['la', 'la', 'flat'], ['si', 'si', 'flat'],
      ].map(([id, text, accidental]) => ({ id: `name-fr-${id}-${accidental}`, text, accidental: accidental as 'sharp' | 'flat' })),
      ...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ', (letter) => ({ id: `letter-${letter}`, text: letter })),
      ...Array.from('123456789', (digit) => ({ id: `number-${digit}`, text: digit })),
    ],
  },

  resources: {
    cacheBudgetDefaultBytes: 96 * 1024 * 1024, // NFR-004
    cacheBudgetByDeviceMemoryGb: {
      1: 48 * 1024 * 1024, // bytes of cache on a device with 1 GB
      2: 96 * 1024 * 1024, // bytes on 2 GB
      4: 192 * 1024 * 1024, // bytes on 4 GB
      8: 320 * 1024 * 1024, // bytes on 8 GB or more
    }, // NFR-004 (navigator.deviceMemory buckets)
    devicePixelRatioCap: 2, // NFR-005
    maxCanvasPixels: 12_000_000, // NFR-006 (also protects iOS/WebKit canvas limits)
    tileSizePx: 1024, // NFR-007
    prefetchNeighbors: 1, // NFR-003, NFR-004
    prefetchBudgetShare: 0.8, // NFR-027: fraction of the bitmap cache budget that the current slide and its prefetched neighbors may fill; the rest is for older entries, tiles and other tabs
    componentBoxesMaxPerPage: 256, // DET-034: component boxes kept per page, the largest by pixel area (owner decision, DEC-174)
    componentBoxesMaxPerDocument: 524_288, // DET-034: boxes kept per document, shared equally by its pages (16 bytes each: 8 MiB)
    recentFilesMax: 20, // FIL-008
    orgRenderPagesAround: 1, // ORG-002
    fileChunkBytes: 2 * 1024 * 1024, // PLT-008: chunk size for file transfer between the Android plugin and the WebView
    governorEscalateCooldownMs: 2000, // NFR-010: minimum time between two escalation steps
    governorRecoverMs: 60000, // NFR-010: quiet time after which the governor steps back one level
    governorLowResFactor: 0.75, // NFR-010: render scale factor at level 2 and above
    governorMaxLevel: 3, // NFR-010: 0 = normal … 3 = inactive tabs' bitmaps freed
    schedulerMaxPerClass: 1, // NFR-003: running tasks per priority class
    workingLongSidePx: 3600, // NFR-025: long side in pixels of the working raster of a page; views up to this scale never decode the source images
    workingPagesKept: 3, // NFR-025: working rasters kept per document (about 40 MB each at the canvas cap)
    sourceDecodeSlots: 1, // NFR-025: source renders (pdf.js decodes the page's images) running at once per document
    rasterProbeSize: 32, // NFR-028: px (square) of the small copy of a finished working raster that is read back to check it
    rasterMinAlpha: 250, // NFR-028: alpha (0..255) below which a probe pixel counts as transparent; a rendered page is opaque, a dropped canvas is not
    rasterFlatTolerance: 2, // NFR-028: gray levels per channel within which the probe counts as one flat colour
    rasterLostRetries: 2, // NFR-028: rebuilds of a working raster that came back transparent before the build fails with out-of-memory
    rasterRetryDelayMs: 300, // NFR-028 (ms): wait before a rebuild of a lost raster, times the number of the rebuild
  },

  files: {
    handleDbName: 'cm-files', // FIL-015: IndexedDB database for web file handles
    handleStoreName: 'handles', // FIL-015
    handleDbVersion: 1, // FIL-015
    pdfMimeType: 'application/pdf', // FIL-001
    pdfExtension: '.pdf', // FIL-001
    copySuffix: ' (annotated)', // SAV-011: "<name> (annotated).pdf"
    writeChunkBytes: 4 * 1024 * 1024, // NFR-013: large writes go out in chunks
  },

  platforms: {
    android: 'android', // PLT-007, PLT-013: the only Capacitor platform with a system back button
    appleNamePrefixes: ['Mac', 'iPhone', 'iPad', 'iPod'], // NAV-033: starts of `navigator.platform` where Cmd replaces Ctrl
  },

  ios: {
    deploymentTarget: '16.4', // PLT-012: the one iOS version the project targets (pbxproj, all four build configurations)
    pdfContentType: 'com.adobe.pdf', // PLT-012: Info.plist document type
    pdfTypeRole: 'Editor', // PLT-012: the app saves back into the file
    pdfHandlerRank: 'Alternate', // PLT-012: offered next to other PDF apps, never the default
    splashPixels: 2732, // PLT-012: placeholder launch image edge
    splashIconRatio: 0.25, // PLT-012: icon edge relative to the launch image edge
  },

  // STO-008, STO-009: sizes of the app icon, generated by scripts/build-icons.mjs from docs/branding/app-icon-*.svg and checked by
  // scripts/check-app-icons.mjs (file paths: scripts/lib/app-icons.mjs).
  appIcon: {
    minPixels: 1024, // STO-008: the largest generated icon (App Store, iOS) is at least this many pixels on an edge
    iosPixels: 1024, // STO-008: iOS app icon edge, square, without alpha
    playStorePixels: 512, // STO-008: Google Play store icon edge
    pwaPixels: [192, 512], // STO-008: web app icon edges (manifest)
    maskableRatio: 0.8, // STO-008: share of a maskable web icon that the artwork takes; the rest is tile color (W3C safe zone)
    touchIconPixels: 180, // STO-008: apple-touch-icon edge
    faviconPixels: [16, 32, 48], // STO-008: edges stored in favicon.ico
    sidenavPixels: 48, // STO-008, UIX-068: edge of the icon in the sidenav title (shown at 24 px: twice that, sharp on dense screens, small in the bundle)
    launcherDp: 48, // STO-008: Android launcher icon edge in dp (legacy and round icons)
    adaptiveDp: 108, // STO-008: Android adaptive icon layer edge in dp
    adaptiveVisibleDp: 72, // STO-008: part of the adaptive layer that every mask shows; the whole artwork is scaled into it
    densities: { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }, // STO-008: Android density buckets and their pixels per dp
  },

  pdf: {
    workerSrc: 'assets/pdfjs/pdf.worker.min.mjs', // GEN-005: pdf.js worker from our own origin, no CDN
    cMapUrl: 'assets/pdfjs/cmaps/', // GEN-005
    standardFontDataUrl: 'assets/pdfjs/standard_fonts/', // GEN-005
    wasmUrl: 'assets/pdfjs/wasm/', // GEN-005
    iccUrl: 'assets/pdfjs/iccs/', // GEN-005
    annotationModeDisable: 0, // SAV-006: pdf.js AnnotationMode.DISABLE; the app draws every stroke itself
    warmPagesByDeviceMemoryGb: {
      1: 1, // pages whose pdf.js state (parsed content, decoded images) stays warm on a device with 1 GB
      2: 1, // pages on 2 GB
      4: 2, // pages on 4 GB
      8: 3, // pages on 8 GB or more
    }, // NFR-026 (navigator.deviceMemory buckets)
    warmPagesDefault: 2, // NFR-026: pages kept warm when the device memory is unknown
  },

  rendering: {
    zoomSettleMs: 200, // SLD-018, ORG-002: wait after the last zoom change before re-rendering sharp
    orgPageGapPx: 12, // ORG-001: gap between pages in organization mode
    tileRetryMax: 3, // NFR-008: resubmissions of a tile or slide piece whose render failed or was cancelled by a higher-priority task
  },

  budgets: {
    slideChangeP95Ms: 200, // NFR-001
    drawingMaxLongTaskMs: 2000, // NFR-002 (ms): longest main-thread task; measured 189 ms (21 pages) and 161 to 1654 ms (281 pages, loaded machine) on real scans while detection runs; raised from 400 by owner decision, V2-M2 2026-11-22
    drawingMaxAddedLatencyMs: 16, // NFR-002
    initialBundleKbGzip: 1900, // NFR-014 (DEC-258)
    ciToleranceFactor: 2, // TST-008: performance tests allow this factor on CI machines
    maxJsHeapMb: 400, // NFR-016: JS heap after opening and using the reference PDF (Chromium measurement)
    openToFirstSlideMs: 12500, // NFR-016: reference PDF opened until the first slide is drawn (detection may continue); raised from 8000 after a measured 8043 ms, from 10000 after 10433 and 12037 ms
    stressSettleMs: 60_000, // TST-017 (ms): after a stress sequence every visible tile is there within this; measured at most 19 s (V2-M14 S1, 8 seeds, development build)
    stressMaxQueueLength: 200, // TST-017: scheduler tasks waiting at once during a stress run; measured at most 87
    stressMaxBitmapBytes: 320 * 1024 * 1024, // TST-017: bitmap cache bytes during a stress run (the largest cache budget); measured at most 126 MiB
  },

  persistence: {
    keyPrefix: 'cm.v1.', // FIL-015 (Preferences store: UI state and file references only)
    sessionDebounceMs: 500, // FIL-011: delay before the session snapshot is written
    sessionKey: 'session', // FIL-011: preference key of the session snapshot
    // EDN-005: which feature switch (config/features.*.ts) guards a preference key; a key is matched by `name` or `name.` prefix.
    overwriteKey: 'overwrite', // FIL-038, FIL-041: the stored "do not ask again" choices
    crossFileCloseKey: 'crossFileClose', // FIL-044: "don't show again" of the warning about closing a referenced file
    hintsKey: 'hints', // HNT-005: the memory of the first-run hints (version and ids shown)
    switchByKeyPrefix: {
      recent: 'recentFiles', // EDN-005: the list of recent files
      session: 'sessionRestore', // EDN-005: the session snapshot (open tabs and positions)
      overwrite: 'persistFileChoices', // FIL-038: "do not ask again" before overwriting a file
      hints: 'firstRunHints', // EDN-005, DEC-241: the app version of the first-run hints, stored in every edition
      'setting.overwriteAll': 'persistFileChoices', // FIL-058: "Overwrite files without asking", stored like the other per-file choices
      'setting.showHints': 'firstRunHints', // EDN-005, DEC-241: the setting "Show hints", stored in every edition
    },
    defaultKeySwitch: 'persistSettings', // EDN-005: every other preference key (tool settings, aspect ratios) is a setting
  },

  hints: {
    marginPx: 12, // HNT-007: empty space around a bubble: to the control it explains and to the window border (px)
    autoHideMs: 8000, // HNT-006: a hint bubble closes by itself after this time (ms)
    arrowPx: 8, // HNT-007: how far the triangle of a bubble reaches towards its control (px); at most marginPx
    progressAtPercent: 30, // HNT-007: where along the progress bar the hint about it points (%)
  },

  testing: {
    longTextExtraRatio: 0.4, // I18-006: the fit tests lengthen every German text by this share
    unitTestTimeoutMs: 10_000, // TST-008 (ms): Vitest timeout for tests and hooks; real-PDF specs are heavy in the parallel run (Vitest default 5000)
  },

  stylus: {
    // v1-optional (M19)
    palmRejectionGraceMs: 300, // STY-004
  },
} as const;

