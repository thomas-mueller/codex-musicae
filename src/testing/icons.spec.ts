// @vitest-environment node
import { readFileSync } from 'node:fs';
import { TUNABLES } from '../config/tunables';

describe('icon assets', () => {
  const sprite = readFileSync('src/assets/icons/sprite.svg', 'utf8');
  const names = Object.values(TUNABLES.icons);

  it('UIX-010 the sprite has a symbol for every name in tunables.icons', () => {
    for (const name of names) {
      expect(sprite, name).toContain(`<symbol id="${name}"`);
    }
  });
});
