'use strict';

const path = require('node:path');
const { execFileSync } = require('node:child_process');

process.chdir(path.dirname(__dirname));
if (!process.env.AMR_SITE_OUTPUT && !process.env.AMR_VERIFY_OUTPUT &&
    !process.env.WCAG_CONFIG && process.argv.length===2) {
  require('../scripts/release.cjs').release();
  return;
}
// Keep explicit on-disk builds, byte-for-byte retries and custom previews
// independent of the trusted incremental cache.
delete process.env.AMR_CANDIDATE;
const output = process.env.AMR_SITE_OUTPUT ||
  path.join('.build', 'release-' + new Date().toISOString().replace(/\W/g, '') + '-' + process.pid);
const run = args => execFileSync(process.execPath, args, { stdio: 'inherit' });
process.env.WCAG_REPORT ||= path.resolve('.build', 'wcag-report.json');

try {
  run(['scripts/build-site.cjs', output]);
  run(['scripts/check-records.cjs', output]);
  process.env.AMR_SITE_OUTPUT = path.resolve(output);
  run(['--test', 'plugin/test/worker.test.mjs', '.wcag/batches.test.cjs']);
  run([path.join(__dirname, 'check.cjs'), output, ...process.argv.slice(2)]);
} catch (error) {
  process.exitCode = error.status || 1;
}
