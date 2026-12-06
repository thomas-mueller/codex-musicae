import { OverlayContainer } from '@angular/cdk/overlay';
import { TestBed } from '@angular/core/testing';

import { AppShell } from '../app/features/shell/app-shell';
import { APP_VERSION } from '../app/ports/app-version';
import { provideTestPorts } from './provide-test-ports';
import { provideTestTransloco, translate } from './transloco';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 20));

async function bubbleText(): Promise<string | null | undefined> {
  TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v-test' }] });
  const fixture = TestBed.createComponent(AppShell);
  await fixture.whenStable();
  await settle();
  await fixture.whenStable();
  return TestBed.inject(OverlayContainer).getContainerElement().querySelector('[data-testid="hint-bubble"]')?.textContent;
}

describe('HintHost', () => {
  it('HNT-001 the shell shows the open-file hint at its anchor when the app starts with no file', async () => {
    expect(await bubbleText()).toContain(translate('hints.openFile'));
  });
});
