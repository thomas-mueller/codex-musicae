import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideEnvironmentInitializer,
  provideZonelessChangeDetection,
  inject,
  InjectionToken,
  isDevMode,
  effect,
  untracked,
} from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { provideHttpClient } from '@angular/common/http';
import { Capacitor } from '@capacitor/core';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { provideRouter } from '@angular/router';
import { TUNABLES } from '../config/tunables';
// EDN-007: the build replaces this file with features.native.ts for the native editions (angular.json fileReplacements).
import { FEATURES } from '../config/features.web';
import { resolveFeatures } from '../config/edition';
import type { Edition } from '../config/edition';
import type { EditionName } from './core';
import { EDITION_NAME } from './ports/edition-name';
import { FEATURE_FLAGS } from './ports/feature-flags';
import type { FeatureFlags } from './ports/feature-flags';
import type { FileAccess } from './ports/file-access';
import { FeatureFileAccess, persistsFileHandles } from './adapters/feature/feature-file-access';
import { createPreferences } from './adapters/feature/feature-preferences';
import { showLanguage } from './adapters/web/ui-language';
import { webHostPlatform } from './adapters/web/web-host-platform';
import { webSystemLanguages } from './adapters/web/web-system-languages';
import { LanguageStore } from './state/language.store';
import { OverwriteChoices } from './state/overwrite-choices';
import { SlideDeadTimeStore } from './state/slide-dead-time.store';
import { SlideTurnStore } from './state/slide-turn.store';
import { AnnotationSettingsStore } from './state/annotation-settings.store';
import { HOST_PLATFORM } from './ports/host-platform';
import { SYSTEM_LANGUAGES } from './ports/system-languages';
import { MemoryHandleStore } from './adapters/web/memory-handle-store';
import { cacheBudgetFor } from './core/cache-budget';
import { componentBoxRects } from './core/component-boxes';
import { adaptiveBlockSizeFor } from './core/detection-params';
import { tunablesToCssVars } from './state/css-vars';
import { DetectionService } from './state/detection.service';
import { Scheduler } from './state/scheduler';
import { APP_VERSION_DISPLAY, APP_VERSION_FULL as APP_VERSION_FULL_VALUE } from '../config/version.generated';
import { APP_VERSION, APP_VERSION_FULL } from './ports/app-version';

import sprite from '../assets/icons/sprite.svg' with { loader: 'text' };
import { provideSvgIcons } from './ui/icons/svg-icons';
import { provideTooltipDefaults } from './ui/tooltip-defaults';
import { provideAppIdentity } from './adapters/web/app-identity';
import { AppTranslocoLoader } from './adapters/web/transloco-loader';
import { PwaUpdatePolicy } from './adapters/web/pwa-update-policy';
import { OpenCvDetectionEngine } from './adapters/opencv/opencv-detection-engine';
import { PdfJsRenderer } from './adapters/pdfjs/pdfjs-renderer';
import { WorkingResolutionRenderer } from './adapters/pdfjs/working-resolution-renderer';
import { CapSendFile } from './adapters/capacitor/cap-send-file';
import { SEND_FILE } from './ports/send-file';
import { installDebugHook } from './adapters/web/debug-hook';
import type { DebugHost } from './adapters/web/debug-hook';
import { BitmapCache } from './state/bitmap-cache';
import { SessionStore } from './state/session.store';
import { TileProbe } from './state/tile-probe';
import { WebAppLifecycle } from './adapters/web/web-app-lifecycle';
import { WebDeviceInfo } from './adapters/web/web-device-info';
import { DocumentAccess } from './adapters/capacitor/document-access-plugin';
import type { DocumentAccessApi } from './adapters/capacitor/document-access-plugin';
import { CapFileAccess } from './adapters/capacitor/cap-file-access';
import { CapOpenWith } from './adapters/capacitor/cap-open-with';
import { CapBackButton } from './adapters/capacitor/cap-back-button';
import { CapImmersiveFullscreen } from './adapters/capacitor/cap-immersive-fullscreen';
import { CapWakeLock } from './adapters/capacitor/cap-wake-lock';
import { WebOpenWith } from './adapters/web/web-open-with';
import { WebFullscreen } from './adapters/web/web-fullscreen';
import { WebWakeLock } from './adapters/web/web-wake-lock';
import { WebFileAccess } from './adapters/web/web-file-access';
import { WebPreferences } from './adapters/web/web-preferences';
import { APP_LIFECYCLE } from './ports/app-lifecycle';
import { DETECTION_ENGINE } from './ports/detection-engine';
import { PICTURE_RASTERIZER } from './ports/picture-rasterizer';
import { DEVICE_INFO } from './ports/device-info';
import { OPEN_WITH } from './ports/open-with';
import { SessionPersistence } from './state/session-persistence';
import { IncomingFilesService } from './state/incoming-files.service';
import { BACK_BUTTON } from './ports/back-button';
import { FULLSCREEN } from './ports/fullscreen';
import { WAKE_LOCK } from './ports/wake-lock';
import { FILE_ACCESS } from './ports/file-access';
import { PdfLibWriter } from './adapters/pdflib/pdflib-pdf-writer';
import { PDF_RENDERER } from './ports/pdf-renderer';
import { PDF_WRITER } from './ports/pdf-writer';
import { PREFERENCES } from './ports/preferences';
import { KeyboardInput } from './input/keyboard-input';
import { NavigationHandler } from './input/navigation-handler';
import { routes } from './app.routes';

/** The platform file access before the feature switches are applied; only the OPEN_WITH adapter needs the concrete class. */
const RAW_FILE_ACCESS = new InjectionToken<FileAccess>('RAW_FILE_ACCESS');

declare const ngDevMode: boolean | object | undefined;
/** EDN-010: build constant set by the build configuration (angular.json `define`): 'paid' only for native-paid. */
declare const EDITION: Edition;

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideHttpClient(),
    { provide: APP_VERSION, useValue: APP_VERSION_DISPLAY },
    { provide: APP_VERSION_FULL, useValue: APP_VERSION_FULL_VALUE },
    // UIX-076: web has no EDITION constant, the native builds have one
    { provide: EDITION_NAME, useValue: editionNameOf(typeof EDITION === 'undefined' ? 'free' : EDITION, Capacitor) },
    { provide: FEATURE_FLAGS, useValue: resolveFeatures(FEATURES, typeof EDITION === 'undefined' ? 'free' : EDITION) },
    provideServiceWorker('ngsw-worker.js', {
      enabled: shouldRegisterServiceWorker(isDevMode(), Capacitor),
      registrationStrategy: 'registerWhenStable:30000',
    }),
    provideEnvironmentInitializer(() => applyTunablesToCss(document.documentElement)),
    // UIX-010: bundled, so the icons are there from the first frame and a first visit's service worker holds no request.
    provideSvgIcons(sprite, TUNABLES.icons),
    provideTooltipDefaults(), // UIX-049
    provideEnvironmentInitializer(() => {
      inject(KeyboardInput);
      inject(NavigationHandler);
    }),
    // PLT-007: one handler at priority 0 runs the Back chain; nothing handled means the app is minimized.
    provideEnvironmentInitializer(() => {
      const navigation = inject(NavigationHandler);
      inject(BACK_BUTTON, { optional: true })?.register(0, () => navigation.handleSystemBack());
    }),
    provideEnvironmentInitializer(() => {
      inject(IncomingFilesService);
    }),
    // FIL-011: reopen the previous tabs, then start writing the session (organization mode is the default).
    provideEnvironmentInitializer(() => {
      inject(SessionPersistence);
      void inject(SessionStore).restore();
    }),
    provideEnvironmentInitializer(() => {
      void inject(PwaUpdatePolicy).checkAtStartup();
    }),
    // Development builds only (ngDevMode): the production bundle carries no debug hook.
    provideEnvironmentInitializer(() => {
      // `ngDevMode` is replaced by `false` in production builds, so this branch and the hook module are removed.
      if (typeof ngDevMode !== 'undefined' && ngDevMode) {
        const renderer = inject(PDF_RENDERER);
        const engine = inject(DETECTION_ENGINE);
        const session = inject(SessionStore);
        const detection = inject(DetectionService);
        const scheduler = inject(Scheduler);
        const tileProbe = inject(TileProbe);
        const detect = async (pdf: Uint8Array, pageIndex: number, scale: number) => {
          const signal = new AbortController().signal;
          const doc = await renderer.open(pdf);
          if (!doc.ok) throw new Error(doc.error);
          try {
            const info = await doc.value.getPageInfo(pageIndex);
            if (!info.ok) throw new Error(info.error);
            const region = { x: 0, y: 0, width: info.value.width, height: info.value.height };
            const { defaultParams, adaptiveBlockReference, adaptiveBlockSizeMin, adaptiveC } = TUNABLES.detection;
            const params = { blockSize: adaptiveBlockSizeFor(defaultParams.dpi, adaptiveBlockReference, adaptiveBlockSizeMin), c: adaptiveC };
            // The same path as the detection service: from the working raster, reduced inside the engine (NFR-025).
            const raster = await doc.value.renderWorkingRaster?.(pageIndex, signal);
            let set;
            if (raster?.ok && raster.value.scale >= scale) {
              const target = { width: Math.max(1, Math.round(info.value.width * scale)), height: Math.max(1, Math.round(info.value.height * scale)) };
              set = await engine.extractComponents(raster.value.bitmap, signal, { ...params, target });
            } else {
              if (raster?.ok) raster.value.bitmap.close();
              const bitmap = await doc.value.renderRegion({ pageIndex, region, scale }, signal);
              if (!bitmap.ok) throw new Error(bitmap.error);
              set = await engine.extractComponents(bitmap.value, signal, params);
            }
            if (!set.ok) throw new Error(set.error);
            return set.value.components.map((component) => component.rect);
          } finally {
            await doc.value.destroy();
          }
        };
        installDebugHook(window as DebugHost, inject(BitmapCache), {
          detect,
          sourceRenders: () => (renderer instanceof WorkingResolutionRenderer ? renderer.stats.sourceRenders : 0),
          directRenders: () => (renderer instanceof WorkingResolutionRenderer ? renderer.stats.directRenders : 0),
          rasterFaults: () => {
            const stats = renderer instanceof WorkingResolutionRenderer ? renderer.stats : null;
            return { lost: stats?.lostRasters ?? 0, flat: stats?.flatRasters ?? 0, retries: stats?.rasterRetries ?? 0, fromScan: stats?.scanRasters ?? 0 };
          },
          renderedBytes: () => session.renderedBytes(),
          schedulerPeak: () => scheduler.maxRunningPerClass(),
          tileLayers: () => tileProbe.read(),
          queueLoad: () => scheduler.load(),
          startedOrder: () => session.activeDocument()?.detection.startedOrder ?? [],
          detectionState: () => {
            const doc = session.activeDocument();
            return { complete: doc?.detectionComplete() ?? false, startedOrder: doc?.detection.startedOrder ?? [] };
          },
          systemCounts: () => {
            const run = session.activeDocument()?.detection;
            return { params: run?.params() ?? null, counts: (run?.pages() ?? []).map((page) => page?.systems.length ?? null) };
          },
          workingRaster: async (pageIndex) => {
            const raster = await session.activeDocument()?.handle()?.renderWorkingRaster?.(pageIndex, new AbortController().signal);
            if (!raster?.ok) throw new Error(raster?.error ?? 'no working raster');
            const canvas = document.createElement('canvas');
            canvas.width = raster.value.bitmap.width;
            canvas.height = raster.value.bitmap.height;
            canvas.getContext('2d')?.drawImage(raster.value.bitmap, 0, 0);
            raster.value.bitmap.close();
            const url = canvas.toDataURL('image/png');
            canvas.width = 0;
            canvas.height = 0;
            return url;
          },
          pageSizes: () => (session.activeDocument()?.pageInfos() ?? []).map(({ width, height }) => ({ width, height })),
          detectionStats: () => {
            const run = session.activeDocument()?.detection;
            return (run?.pages() ?? []).map((page, i) => {
              if (page === null || run === undefined) return null;
              const boxes = componentBoxRects(run.componentBoxes(i) ?? new Float32Array());
              const last = boxes.at(-1);
              return {
                extracted: run.componentCount(i),
                kept: boxes.length,
                smallestKept: last === undefined ? null : { width: last.width, height: last.height },
                systems: page.systems.map((r) => ({ width: r.width / page.width, height: r.height / page.height })),
              };
            });
          },
          redetect: (params) => {
            const doc = session.activeDocument();
            if (doc !== null) detection.redetect(doc, params);
          },
          strokes: () => session.activeDocument()?.strokes() ?? [],
          applyOps: (ops) => {
            const doc = session.activeDocument();
            for (const op of ops) {
              if (doc === null) break;
              if (op.op === 'add') doc.addStroke(op.stroke);
              else if (op.op === 'erase')
                doc.eraseStrokes(doc.strokes().filter((s) => s.id === op.id));
              else if (op.op === 'undo') doc.undo();
              else doc.redo();
            }
          },
          strokeCount: () => session.activeDocument()?.strokes().length ?? 0,
        });
      }
    }),
    ...provideTransloco({
      config: {
        availableLangs: [...TUNABLES.i18n.languages],
        defaultLang: TUNABLES.i18n.fallback,
        fallbackLang: TUNABLES.i18n.fallback,
        reRenderOnLangChange: true, // I18-004: the language can change while the app runs
      },
      loader: AppTranslocoLoader,
    }),
    provideAppIdentity(),
    { provide: SYSTEM_LANGUAGES, useValue: webSystemLanguages },
    { provide: HOST_PLATFORM, useValue: webHostPlatform },
    // The settings are registered at the start, for the settings view and "Reset all settings".
    provideEnvironmentInitializer(() => {
      inject(SlideDeadTimeStore); // NAV-026
      inject(SlideTurnStore); // NAV-035
      inject(AnnotationSettingsStore); // ANN-055, ANN-056
      inject(OverwriteChoices); // FIL-058
    }),
    // I18-004: creating the store registers the language setting; the shown language follows it.
    provideEnvironmentInitializer(() => {
      const language = inject(LanguageStore);
      const translation = inject(TranslocoService);
      effect(() => {
        const active = language.active();
        untracked(() => showLanguage(translation, document, active));
      });
    }),
    {
      provide: PDF_RENDERER,
      useFactory: () => {
        // NFR-026: pages whose pdf.js state stays warm, by device memory.
        const warmPages = cacheBudgetFor(inject(DEVICE_INFO).deviceMemoryGb(), TUNABLES.pdf.warmPagesByDeviceMemoryGb, TUNABLES.pdf.warmPagesDefault);
        return new WorkingResolutionRenderer(new PdfJsRenderer({ warmPages }), { rasterizer: inject(PICTURE_RASTERIZER) });
      },
    },
    // one OpenCV worker serves detection and the rasters of plain scans
    { provide: OpenCvDetectionEngine, useFactory: () => new OpenCvDetectionEngine() },
    { provide: DETECTION_ENGINE, useExisting: OpenCvDetectionEngine },
    { provide: PICTURE_RASTERIZER, useExisting: OpenCvDetectionEngine },
    { provide: PDF_WRITER, useFactory: () => new PdfLibWriter() },
    // The WebView of the native apps reports visibility like a browser; only the rule for a hidden app differs (DET-028).
    { provide: APP_LIFECYCLE, useFactory: () => new WebAppLifecycle(undefined, undefined, pausesWhenHidden(Capacitor)) },
    // EDN-005: the switches decide what is persisted; the web preferences adapter is still the paid configuration's store.
    { provide: PREFERENCES, useFactory: () => createPreferences(inject(FEATURE_FLAGS), () => new WebPreferences()) },
    { provide: DEVICE_INFO, useFactory: () => new WebDeviceInfo() },
    // One instance per platform: the open-with adapter hands its files to the same handle store the file access reads from.
    {
      provide: RAW_FILE_ACCESS,
      useFactory: () =>
        Capacitor.isNativePlatform()
          ? createCapFileAccess(inject(FEATURE_FLAGS))
          : createWebFileAccess(inject(FEATURE_FLAGS)),
    },
    // EDN-001, EDN-005: writes, copies and stored handles are gated by the switches.
    { provide: FILE_ACCESS, useFactory: () => new FeatureFileAccess(inject(RAW_FILE_ACCESS), inject(FEATURE_FLAGS)) },
    {
      provide: OPEN_WITH,
      useFactory: () => {
        const access = inject(RAW_FILE_ACCESS);
        return access instanceof CapFileAccess
          ? new CapOpenWith((file) => access.openIncoming(file))
          : new WebOpenWith((handle) => (access as WebFileAccess).adoptHandle(handle));
      },
    },
    { provide: FULLSCREEN, useFactory: () => (Capacitor.isNativePlatform() ? new CapImmersiveFullscreen() : new WebFullscreen()) },
    { provide: WAKE_LOCK, useFactory: () => (Capacitor.isNativePlatform() ? new CapWakeLock() : new WebWakeLock()) },
    // EXP-005: only Android shares so far: no provider elsewhere, and "Send to" stays disabled.
    ...(Capacitor.getPlatform() === TUNABLES.platforms.android ? [{ provide: SEND_FILE, useFactory: () => new CapSendFile() }] : []),
    // Only Android has a back button: no provider on the web or iOS, consumers inject it optionally.
    ...(hasBackButton(Capacitor) ? [{ provide: BACK_BUTTON, useFactory: () => new CapBackButton() }] : []),
    provideRouter(routes),
  ]
};

/** EDN-014: stored file handles (IndexedDB) only when a switch needs them; otherwise they live in memory. */
export function createWebFileAccess(flags: FeatureFlags): WebFileAccess {
  return new WebFileAccess(persistsFileHandles(flags) ? {} : { handleStore: new MemoryHandleStore() });
}

/**
 * EDN-005: the native plugin stores a reference for every file it opens. A build that keeps none between app starts drops
 * those of the last run now, before its first call that opens a file.
 */
export function createCapFileAccess(flags: FeatureFlags, plugin: DocumentAccessApi = DocumentAccess): CapFileAccess {
  if (!persistsFileHandles(flags)) {
    void plugin.forgetStored().catch(() => undefined);
  }
  return new CapFileAccess(plugin);
}

interface CapacitorPlatform {
  isNativePlatform(): boolean;
}

interface CapacitorPlatformName {
  getPlatform(): string;
}

/** PLT-007, PLT-013: Android has a system back button; iOS has none (leaving presentation mode is by center tap or Esc). */
export function hasBackButton(capacitor: CapacitorPlatformName): boolean {
  return capacitor.getPlatform() === TUNABLES.platforms.android;
}

/** UIX-076: the edition as users see it. The web app is the free build outside a native app. */
export function editionNameOf(edition: Edition, capacitor: CapacitorPlatform): EditionName {
  return edition === 'paid' ? 'pro' : capacitor.isNativePlatform() ? 'free' : 'web';
}

/** DET-027, DET-028: the web detects on while hidden; the native apps wait, because the system suspends them (LIM-037). */
export function pausesWhenHidden(capacitor: CapacitorPlatform): boolean {
  const rule = TUNABLES.detection.pauseWhenHidden;
  return capacitor.isNativePlatform() ? rule.native : rule.web;
}

export function shouldRegisterServiceWorker(
  developmentBuild: boolean,
  capacitor: CapacitorPlatform,
): boolean {
  return !developmentBuild && !capacitor.isNativePlatform();
}

function applyTunablesToCss(root: HTMLElement): void {
  for (const [name, value] of Object.entries(tunablesToCssVars(TUNABLES))) {
    root.style.setProperty(name, value);
  }
}
