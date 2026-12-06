import { editionOf, missingAdditions } from './edition';
import { isPageMode } from './gestures';

const OFF = { readMetadata: false, autosave: false, saveCopy: false, sendTo: false, persistSettings: false };
const ON = { readMetadata: true, autosave: true, saveCopy: true, sendTo: true, persistSettings: true };

describe('edition', () => {
  it('UIX-064 web is the build that has the web-only switch, whatever its value; pro has the four additions; the rest is free', () => {
    expect(editionOf({ ...OFF, webOrganizational: false })).toBe('web');
    expect(editionOf({ ...ON, webOrganizational: true })).toBe('web');
    expect(editionOf(ON)).toBe('pro');
    expect(editionOf(OFF)).toBe('free');
    expect(editionOf({ ...ON, sendTo: false })).toBe('free');
    expect(editionOf({ ...ON, readMetadata: false })).toBe('free');
    expect(editionOf({ ...ON, autosave: false })).toBe('pro'); // saving by hand alone is still saving
    expect(editionOf({ ...ON, autosave: false, saveCopy: false })).toBe('free');
  });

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
