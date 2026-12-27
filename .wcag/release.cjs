'use strict';

const path = require('node:path');
const { execFileSync } = require('node:child_process');

process.chdir(path.dirname(__dirname));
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
