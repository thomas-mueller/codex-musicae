import { OverlayContainer } from '@angular/cdk/overlay';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconButton } from '@angular/material/button';
import { MatTooltip } from '@angular/material/tooltip';

import { TUNABLES } from '../../config/tunables';
import { provideTestTransloco } from '../../testing/transloco';
import { LabelDirective } from './button/label.directive';

@Component({ imports: [LabelDirective, MatIconButton], template: `<button matIconButton appLabel="undo"></button>` })
class Host {}

describe('TooltipConflicts', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTestTransloco()] }));
  afterEach(() => vi.useRealTimers());

  async function setup() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    const tooltip = fixture.debugElement.query((d) => d.name === 'button').injector.get(MatTooltip);
    const container = TestBed.inject(OverlayContainer).getContainerElement();
    return { tooltip, container, button };
  }

  const settle = () => new Promise<void>((resolve) => setTimeout(resolve));

  it('UIX-082 a tooltip that shows hides after the linger time when another layer opens', async () => {
    const { tooltip, container } = await setup();
    tooltip.show(0);
    await settle();
    expect(tooltip._isTooltipVisible()).toBe(true);
    vi.useFakeTimers();
    container.append(container.ownerDocument.createElement('div'));
    await vi.advanceTimersByTimeAsync(0);
    expect(tooltip._isTooltipVisible()).toBe(true);
    await vi.advanceTimersByTimeAsync(TUNABLES.layout.tooltipTouchLingerMs + 1);
    expect(tooltip._isTooltipVisible()).toBe(false);
  });

  it('UIX-082 the tooltip of another control opening does not hide a showing one', async () => {
    const { tooltip, container } = await setup();
    tooltip.show(0);
    await settle();
    vi.useFakeTimers();
    const pane = container.ownerDocument.createElement('div');
    pane.className = 'mat-mdc-tooltip-panel';
    container.append(pane);
    await vi.advanceTimersByTimeAsync(TUNABLES.layout.tooltipTouchLingerMs + 1);
    expect(tooltip._isTooltipVisible()).toBe(true);
  });
});
