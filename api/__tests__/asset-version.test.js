import { execFileSync } from 'node:child_process';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('asset versions', () => {
  it('matches every stylesheet and script reference to SCRIPT_V', () => {
    const out = execFileSync('python3', ['pipeline/check-asset-version.py'], {
      cwd: root,
      encoding: 'utf8',
    });
    assert.match(out, /styles\.css=39/);
    assert.match(out, /checkout\.js=21/);
    assert.match(out, /script and stylesheet versions match, and images are versioned/);
  });

  it('replaces a whole multi-digit cache key', () => {
    const out = execFileSync('python3', ['-c', [
      'import importlib.util',
      "spec = importlib.util.spec_from_file_location('apply_chrome', 'pipeline/apply-chrome.py')",
      'mod = importlib.util.module_from_spec(spec)',
      'spec.loader.exec_module(mod)',
      "html = '<script src=\"checkout.js?v=21\"></script><script src=\"bag.js?v=18\"></script><script src=\"analytics.js?v=9\"></script>'",
      "html = mod.replace_version(html, 'checkout.js', '21')",
      "html = mod.replace_version(html, 'bag.js', '18')",
      "html = mod.replace_version(html, 'analytics.js', '10')",
      'print(html)'
    ].join('\n')], { cwd: root, encoding: 'utf8' });
    assert.match(out, /checkout\.js\?v=21/);
    assert.match(out, /bag\.js\?v=18/);
    assert.match(out, /analytics\.js\?v=10"/);
    assert.doesNotMatch(out, /checkout\.js\?v=211|bag\.js\?v=188|analytics\.js\?v=100|analytics\.js\?v=109|analytics\.js\?v=910/);
  });
});
