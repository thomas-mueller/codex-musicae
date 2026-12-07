import { isPageMode } from './gestures';
import { missingAdditions } from './edition';

describe('edition', () => {
  it('UIX-064 the list of what pro adds is for web and free only, and names the four of EDN-019', () => {
    expect(missingAdditions('pro')).toEqual([]);
    expect(missingAdditions('web')).toEqual(['saving', 'sending', 'keeping', 'reading']);
    expect(missingAdditions('free')).toEqual(missingAdditions('web'));
  });

  it('UIX-062 settings and help are pages; the work modes are not', () => {
    expect(['settings', 'help'].every((mode) => isPageMode(mode as 'settings'))).toBe(true);
    expect(['organization', 'annotation', 'presentation'].some((mode) => isPageMode(mode as 'annotation'))).toBe(false);
  });
});
