// The icons the composition root registers for the whole app, for every unit test (angular.json `setupFiles`).
// They go into the test environment, not into a `beforeEach`: the builder runs this file only once per worker, so a hook
// would reach the first spec file of a worker only. (`providersFile` cannot hold them: it imports Material before the compiler.)
import { NgModule } from '@angular/core';
import { getTestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';

import sprite from '../assets/icons/sprite.svg' with { loader: 'text' };
import { provideSvgIcons } from '../app/ui/icons/svg-icons';
import { TUNABLES } from '../config/tunables';

@NgModule({ providers: [provideSvgIcons(sprite, TUNABLES.icons)] })
class IconsTestModule {}

// as the builder sets the environment up, plus the icons
getTestBed().resetTestEnvironment();
getTestBed().initTestEnvironment([BrowserTestingModule, IconsTestModule], platformBrowserTesting(), {
  errorOnUnknownElements: true,
  errorOnUnknownProperties: true,
});
