import { test, type Page } from '@playwright/test';

import { DEVICE_CLASSES, type DeviceClassName } from './device-classes';

const isClassName = (name: unknown): name is DeviceClassName => typeof name === 'string' && name in DEVICE_CLASSES;

/** Slows the CPU of a page down as its project's device class says (Chromium only); a project without a class is left alone. Call right after the page is made. */
export async function applyDeviceClass(page: Page): Promise<void> {
  const name = test.info().project.metadata?.['deviceClass'];
  if (!isClassName(name) || DEVICE_CLASSES[name].cpuSlowdown === 1 || test.info().project.use.browserName !== 'chromium') {
    return;
  }
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate: DEVICE_CLASSES[name].cpuSlowdown });
}
