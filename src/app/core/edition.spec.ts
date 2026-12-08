import { missingAdditions } from './edition';

describe('edition', () => {
  it('UIX-076 the list of what pro adds is for web and free only, and names the four of EDN-019', () => {
    expect(missingAdditions('pro')).toEqual([]);
    expect(missingAdditions('web')).toEqual(['saving', 'sending', 'keeping', 'reading']);
    expect(missingAdditions('free')).toEqual(missingAdditions('web'));
  });
});
