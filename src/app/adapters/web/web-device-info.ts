import type { DeviceInfo } from '../../ports/device-info';

export class WebDeviceInfo implements DeviceInfo {
  deviceMemoryGb(): number | undefined {
    return (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  }

  devicePixelRatio(): number {
    return window.devicePixelRatio || 1;
  }

  screenSize(): { width: number; height: number } {
    return { width: screen.width, height: screen.height };
  }

  // UNVERIFIED(ios)
  visibleBottom(): number {
    const visible = window.visualViewport;
    return visible ? visible.offsetTop + visible.height : window.innerHeight;
  }

  // UNVERIFIED(ios)
  onVisibleBottomChange(callback: () => void): () => void {
    const visible = window.visualViewport;
    visible?.addEventListener('resize', callback);
    visible?.addEventListener('scroll', callback);
    return () => {
      visible?.removeEventListener('resize', callback);
      visible?.removeEventListener('scroll', callback);
    };
  }

  prefersReducedMotion(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
}
