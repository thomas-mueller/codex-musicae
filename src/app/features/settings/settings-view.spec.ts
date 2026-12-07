import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { TranslocoService } from '@jsverse/transloco';

import { provideTestPorts, ALL_FEATURES_ON } from '../../../testing/provide-test-ports';
import { provideTestTransloco, translate } from '../../../testing/transloco';
import { FEATURE_FLAGS } from '../../ports/feature-flags';
import { SettingsRegistry } from '../../state/settings-registry';
import { UiStore } from '../../state/ui.store';
import { SettingsView } from './settings-view';

describe('SettingsView', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideTestTransloco(), provideTestPorts(), { provide: FEATURE_FLAGS, useValue: { ...ALL_FEATURES_ON, autosave: false } }],
    });
    return TestBed.inject(SettingsRegistry);
  }

  async function render() {
    const fixture = TestBed.createComponent(SettingsView);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const control = <T extends Element>(id: string) => el.querySelector(`[data-setting="${id}"] button[role="switch"], [data-setting="${id}"] input`) as unknown as T;
    return { fixture, el, control };
  }

  const change = (element: HTMLElement) => element.dispatchEvent(new Event('change'));

  it('UIX-060 UIX-061 the page has the title with the reset button next to it, and the four sections in order', async () => {
    setup();
    const { el } = await render();
    const header = el.querySelector('header')!;
    expect(header.querySelector('h1')!.textContent!.trim()).toBe(translate('settings.title'));
    expect(header.querySelector('button')!.textContent!.trim()).toBe(translate('settings.reset.button'));
    expect(Array.from(el.querySelectorAll('section'), (section) => section.getAttribute('data-group'))).toEqual(['general', 'organization', 'annotation', 'slideMode']);
    TestBed.inject(UiStore).setMode('settings');
    header.querySelector('button')!.click();
    expect(TestBed.inject(UiStore).pendingReset()).toBe(true);
  });

  it('UIX-026 renders each registered setting in its group with a labelled control that changes the value', async () => {
    const registry = setup();
    // test-only registrations: the real settings come with the milestones that build their features
    const flag = registry.register({ id: 'flag', group: 'general', labelKey: 'a11y.settings', persist: true, type: 'boolean', defaultValue: false });
    const pick = registry.register({
      id: 'pick',
      group: 'organization',
      labelKey: 'a11y.settings',
      persist: true,
      type: 'choice',
      defaultValue: 'a',
      options: [
        { value: 'a', labelKey: 'a11y.undo' },
        { value: 'b', labelKey: 'a11y.redo' },
      ],
    });
    const { el, control, fixture } = await render();
    expect(el.querySelector('[data-group="general"] [data-setting="flag"] label')?.textContent?.trim()).toBe(translate('a11y.settings'));
    expect(el.querySelector('[data-group="organization"] [data-setting="pick"]')).not.toBeNull();
    const box = control<HTMLButtonElement>('flag');
    expect(el.querySelector(`label[for="${box.id}"]`)!.textContent!.trim()).toBe(translate('a11y.settings'));
    box.click();
    expect(flag.value()).toBe(true);
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness.with({ selector: '[data-setting="pick"] mat-select' }));
    expect(await (await select.host()).getAttribute('data-value')).toBe('a');
    await select.open();
    expect(await Promise.all((await select.getOptions()).map((option) => option.getText()))).toEqual([translate('a11y.undo'), translate('a11y.redo')]);
    await select.clickOptions({ text: translate('a11y.redo') });
    expect(pick.value()).toBe('b');
  });

  it('UIX-026 NAV-026 a number setting has minus and plus buttons; a typed value is moved into its limits', async () => {
    const registry = setup();
    const wait = registry.register({ id: 'wait', group: 'slideMode', labelKey: 'a11y.settings', persist: true, type: 'seconds', defaultValue: 0.5, min: 0, max: 3, step: 0.1 });
    const { el, control, fixture } = await render();
    const field = control<HTMLInputElement>('wait');
    const button = (side: 'minus' | 'plus') => el.querySelector<HTMLButtonElement>(`[data-testid="wait-${side}"]`)!;
    expect([field.type, field.value]).toEqual(['text', '0.5']);
    expect(field.getAttribute('inputmode')).toBe('decimal'); // a phone keypad with the decimal point
    button('plus').click();
    await fixture.whenStable();
    expect(wait.value()).toBe(0.6);
    button('minus').click();
    await fixture.whenStable(); // the stepper steps from the value it shows
    button('minus').click();
    await fixture.whenStable();
    expect(wait.value()).toBe(0.4);
    for (const [entry, taken, written] of [['1.5', 1.5, '1.5'], ['', 1.5, '1.5'], ['1', 1, '1.0'], ['99', 3, '3.0']] as const) {
      field.value = entry;
      change(field);
      await fixture.whenStable();
      expect([wait.value(), field.value]).toEqual([taken, written]);
    }
  });

  it('I18-008 a number is written as in the app language; a typed comma or point is the decimal separator', async () => {
    const registry = setup();
    const wait = registry.register({ id: 'wait', group: 'slideMode', labelKey: 'a11y.settings', persist: true, type: 'seconds', defaultValue: 0.5, min: 0, max: 3, step: 0.1 });
    const { control, fixture } = await render();
    const field = control<HTMLInputElement>('wait');
    TestBed.inject(TranslocoService).setActiveLang('de');
    await fixture.whenStable();
    expect(field.value).toBe('0,5');
    for (const [entry, taken, written] of [['1,5', 1.5, '1,5'], ['2.5', 2.5, '2,5'], ['x', 2.5, '2,5'], ['1', 1, '1,0']] as const) {
      field.value = entry;
      change(field);
      await fixture.whenStable();
      expect([wait.value(), field.value]).toEqual([taken, written]);
    }
  });

  it('ORG-055 an unavailable option is disabled and the option shown instead is selected', async () => {
    const off = signal(false);
    const registry = setup();
    const pick = registry.register({ id: 'pick', group: 'organization', labelKey: 'a11y.settings', persist: true, type: 'choice', defaultValue: 'b', options: [{ value: 'a', labelKey: 'a11y.settings' }, { value: 'b', labelKey: 'a11y.settings', unavailable: { when: off, shows: 'a' } }] });
    const { fixture } = await render();
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness.with({ selector: '[data-setting="pick"] mat-select' }));
    const shown = async () => (await select.host()).getAttribute('data-value');
    const secondDisabled = async () => {
      await select.open();
      const disabled = await (await select.getOptions())[1]!.isDisabled();
      await select.close();
      return disabled;
    };
    expect([await shown(), await secondDisabled()]).toEqual(['b', false]);
    off.set(true);
    await fixture.whenStable();
    expect([await shown(), await secondDisabled(), pick.value()]).toEqual(['a', true, 'b']);
  });

  it('EDN-002 UIX-026 a setting of a switched-off feature is shown disabled', async () => {
    setup().register({ id: 'flag', group: 'annotation', labelKey: 'a11y.settings', feature: 'autosave', persist: true, type: 'boolean', defaultValue: false });
    const { control } = await render();
    expect(control<HTMLButtonElement>('flag').disabled).toBe(true);
  });

  it('ANN-055 a count is set with minus, value and plus, within its limits; a tap on its name changes nothing', async () => {
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] });
    const registry = TestBed.inject(SettingsRegistry);
    const count = registry.register({ id: 'many', group: 'general', labelKey: 'a11y.settings', persist: false, type: 'count', defaultValue: 2, min: 1, max: 3, step: 1 });
    const fixture = TestBed.createComponent(SettingsView);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const press = async (testId: string): Promise<void> => {
      root.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!.click();
      await fixture.whenStable();
    };
    await press('many-plus');
    await press('many-plus');
    expect(count.value()).toBe(3);
    await press('many-minus');
    expect(count.value()).toBe(2);
    root.querySelector<HTMLElement>('[data-setting="many"] > span')!.click();
    expect(count.value()).toBe(2);
    expect(root.querySelector('[data-setting="many"]')?.tagName).toBe('DIV');
  });
});
