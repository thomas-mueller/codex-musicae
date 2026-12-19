// @vitest-environment node
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

import { DEVICE_CLASSES } from '../../e2e/support/device-classes';

const WORKFLOWS = ['lint-test', 'e2e', 'deploy-web', 'android', 'ios'];
const workflow = (name: string): string => readFileSync(`.github/workflows/${name}.yml`, 'utf8').replace(/^\s*#.*$/gm, '');
const config = readFileSync('playwright.config.ts', 'utf8');

describe('workflow and project rules', () => {
  it('PIP-011 every workflow can be started manually', () => {
    for (const name of WORKFLOWS) {
      expect(workflow(name), name).toMatch(/^ {2}workflow_dispatch:/m);
    }
  });

  it('PIP-012 lint-test runs on every branch push, e2e on pull requests to main, on tags v* and manually, not on every push', () => {
    expect(workflow('lint-test')).toMatch(/push:\s*\n\s+branches:\s*\n\s+- '\*\*'/);
    const e2e = workflow('e2e');
    expect(e2e).toMatch(/pull_request:\s*\n\s+branches:\s*\n\s+- main/);
    expect(e2e).toMatch(/push:\s*\n\s+tags:\s*\n\s+- 'v\*'/);
    expect(e2e).not.toMatch(/push:\s*\n\s+branches:/);
    const result = spawnSync(process.execPath, ['scripts/check-workflows.mjs'], { encoding: 'utf8' });
    expect(result.status, result.stderr).toBe(0);
  });

  it('PIP-016 lint-test writes the coverage table per kind of test to the job summary and uploads it as an artifact', () => {
    const text = workflow('lint-test');
    expect(text).toContain('npm test -- --watch=false --coverage');
    expect(text).toContain('node scripts/coverage-summary.mjs');
    expect(text).toMatch(/actions\/upload-artifact@[\s\S]*coverage\/coverage-summary\.md/);
    expect(readFileSync('scripts/coverage-summary.mjs', 'utf8')).toContain('GITHUB_STEP_SUMMARY');
  });

  it('PIP-017 no workflow, script or test configuration sets a coverage threshold', () => {
    for (const name of WORKFLOWS) {
      expect(workflow(name), name).not.toMatch(/threshold/i);
    }
    expect(readFileSync('angular.json', 'utf8')).not.toMatch(/threshold/i);
    expect(readFileSync('package.json', 'utf8')).not.toMatch(/threshold/i);
  });

  it('TST-009 TST-018 the Playwright projects cover desktop Chrome, Firefox and Safari, two reference phones and six tablets of different size, age and power', () => {
    for (const project of ['chromium', 'firefox', 'webkit', 'detection']) {
      expect(config).toContain(`name: '${project}'`);
    }
    for (const [name, device] of [
      ['chromium-small-phone', 'Pixel 7'], ['webkit-iphone', 'iPhone 13'],
      ['tablet-small-old', 'Galaxy Tab S9'], ['tablet-small-new', 'Galaxy Tab S9'], ['tablet-large-weak', 'Galaxy Tab S9'], ['tablet-large-new', 'Galaxy Tab S9'],
      ['webkit-ipad-small', 'iPad Mini'], ['webkit-ipad-large', 'iPad Pro 11'],
    ] as const) {
      expect(config, name).toMatch(new RegExp(`deviceProject\\('${name}',[^)]*'${device}'`));
    }
    expect(DEVICE_CLASSES['small-phone'].viewport).toEqual({ width: 360, height: 640 });
    const tablets = Object.entries(DEVICE_CLASSES).filter(([name]) => name.startsWith('tablet-'));
    expect(tablets.map(([name]) => name)).toEqual(['tablet-small-old', 'tablet-small-new', 'tablet-large-weak', 'tablet-large-new']);
    // old and weak tablets are slower than the new ones and have less memory; large ones are wider than small ones
    const [smallOld, smallNew, largeWeak, largeNew] = tablets.map(([, device]) => device);
    expect(smallOld!.cpuSlowdown).toBeGreaterThan(smallNew!.cpuSlowdown);
    expect(largeWeak!.cpuSlowdown).toBeGreaterThan(largeNew!.cpuSlowdown);
    expect(largeWeak!.viewport.width).toBeGreaterThan(smallOld!.viewport.width);
    expect(largeNew!.viewport.width).toBeGreaterThan(smallNew!.viewport.width);
  });

  it('TST-009 TST-018 the e2e workflow runs the @smoke subset on every device project, and the detection suite in its own job', () => {
    const e2e = workflow('e2e');
    const projects = [...config.matchAll(/deviceProject\('([^']+)'/g)].map((match) => match[1]);
    expect(projects).toHaveLength(8);
    for (const project of projects) {
      expect(e2e, project).toMatch(new RegExp(`project: ${project},[^}]*grep: '[^']*@smoke`));
    }
    expect(e2e).toMatch(/^ {2}detection:\n(?:.*\n)*?.*npx playwright test --project=detection/m);
  });
});
