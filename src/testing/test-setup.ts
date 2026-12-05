// Runs before every unit test file (angular.json `setupFiles`): the icons the composition root registers for the whole app.
import { TestBed } from '@angular/core/testing';
import { beforeEach } from 'vitest';

import sprite from '../assets/icons/sprite.svg' with { loader: 'text' };
import { provideSvgIcons } from '../app/ui/icons/svg-icons';
import { TUNABLES } from '../config/tunables';

beforeEach(() => TestBed.configureTestingModule({ providers: [provideSvgIcons(sprite, TUNABLES.icons)] }));
