import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco, translate } from '../../../testing/transloco';
import { ok } from '../../ports/result';
import { SEND_FILE } from '../../ports/send-file';
import type { SendFile } from '../../ports/send-file';
import { SessionStore } from '../../state/session.store';
import { FileItem } from './file-item';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

async function mount(sender: SendFile | null, closable = true) {
  TestBed.configureTestingModule({
    providers: [provideTestTransloco(), provideTestPorts(), ...(sender ? [{ provide: SEND_FILE, useValue: sender }] : [])],
  });
  const session = TestBed.inject(SessionStore);
  await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
  await settle();
  const fixture = TestBed.createComponent(FileItem);
  fixture.componentRef.setInput('tab', session.tabs()[0]);
  fixture.componentRef.setInput('closable', closable);
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const button = (key: string) => root.querySelector<HTMLButtonElement>(`button[aria-label="${translate(key)}"]`);
  return { root, button, session };
}

describe('FileItem: send to', () => {
  it('FIL-055 the close button precedes the name and the send button is last; send sends this file', async () => {
    const send = vi.fn<SendFile['send']>(() => Promise.resolve(ok(undefined)));
    const { button } = await mount({ send, onFailure: () => undefined });
    const sendButton = button('a11y.sendTo')!;
    expect(sendButton.parentElement!.querySelector('.name')!.previousElementSibling).toBe(button('a11y.closeTab'));
    expect(sendButton.parentElement!.lastElementChild).toBe(sendButton);
    sendButton.click();
    await settle();
    expect(send).toHaveBeenCalledWith('a.pdf', expect.any(Uint8Array), translate('send.saveToDevice'));
  });

  it('EXP-004 EXP-005 EDN-003 without a way to send the button is visible and disabled', async () => {
    const { button } = await mount(null);
    expect(button('a11y.sendTo')!.getAttribute('aria-disabled')).toBe('true');
  });

  it('FIL-055 an entry without a close button has no send button', async () => {
    const { button } = await mount(null, false);
    expect(button('a11y.sendTo')).toBeNull();
    expect(button('a11y.closeTab')).toBeNull();
  });
});
