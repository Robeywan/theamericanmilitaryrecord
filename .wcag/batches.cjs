'use strict';

const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

function shard(cases, spec) {
  if (spec === undefined) return cases;
  assert.match(spec, /^[1-9]\d*\/[1-9]\d*$/, 'Expected WCAG_SHARD in the form 1/4');
  const [part, count] = spec.split('/').map(Number);
  assert(part <= count && count <= cases.length, 'Invalid accessibility partition');
  return cases.filter((_, index) => index % count === part - 1);
}

function batches(cases, interactive) {
  const size = interactive ? 60 : 1500;
  const result = [];
  for (let i = 0; i < cases.length; i += size) result.push(cases.slice(i, i + size));
  return result;
}

function probesFor(setup, test) {
  return (setup.probes || []).filter(probe =>
    test.javaScriptEnabled && probe.file === test.file &&
    (!probe.width || probe.width === test.width) &&
    (!probe.hashExact || test.hash===probe.hashExact) &&
    (!probe.hashPrefix || test.hash?.startsWith(probe.hashPrefix)));
}

const digest = data => createHash('sha256').update(data).digest('hex');

// Include every public byte, including shared data and assets. Output directories
// change between builds, so use relative paths. Only local releases use this.
function buildKey(root, tools) {
  const hash = createHash('sha256');
  const add = (name, file) => hash.update(JSON.stringify([name, digest(fs.readFileSync(file))]));
  function visit(dir) {
    for (const name of fs.readdirSync(dir).sort()) {
      const file = path.join(dir, name);
      const stat = fs.lstatSync(file);
      if (stat.isDirectory()) visit(file);
      else {
        assert(stat.isFile(), 'Unexpected non-file in build');
        add(path.relative(root, file), file);
      }
    }
  }
  visit(root);
  for (const name of ['config.json', 'check.cjs', 'archive-journeys.cjs', 'release.cjs',
    'batches.cjs', 'package-lock.json', '../scripts/build-site.cjs', '../scripts/check-records.cjs']) {
    add(name, path.join(__dirname, name));
  }
  hash.update(JSON.stringify([process.platform, process.arch, process.version, tools]));
  return hash.digest('hex');
}

function caseKey(test) {
  return JSON.stringify([test.file, test.width, test.javaScriptEnabled, test.variant || null]);
}

function validate(setup, cases, checks) {
  const expected = new Map(cases.map(test => [caseKey(test), test]));
  assert(cases.length && expected.size === cases.length && checks.length === cases.length,
    'Incomplete or duplicate batch');
  for (const check of checks) {
    const id = caseKey(check);
    const test = expected.get(id);
    assert(test, 'Unexpected or repeated case ' + id);
    expected.delete(id);
    assert.deepEqual(check.states, ['initial', ...probesFor(setup, test).map(p => p.name)]);
    assert.deepEqual(check.violations, []);
    assert(check.runtime === 0 && check.passes > 0 && check.overflow === 0 &&
      Array.isArray(check.review) && Object.hasOwn(check, 'focus'), 'Incomplete browser result ' + id);
  }
  assert.equal(expected.size, 0);
}

function checkpoint(folder, build, setup, cases) {
  const key = digest(JSON.stringify([build, cases]));
  const file = path.join(folder, key + '.json');
  return {
    load() {
      if (!fs.existsSync(file)) return null;
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      assert.equal(data.digest, digest(JSON.stringify([key, data.checks])), 'Damaged checkpoint ' + file);
      validate(setup, cases, data.checks);
      return data.checks;
    },
    save(checks) {
      validate(setup, cases, checks);
      fs.mkdirSync(folder, {recursive: true});
      const tmp = file + '.' + randomUUID() + '.tmp';
      const data = {digest: digest(JSON.stringify([key, checks])), checks};
      fs.writeFileSync(tmp, JSON.stringify(data), {flag: 'wx'});
      fs.renameSync(tmp, file);
    },
  };
}

module.exports = { shard, batches, probesFor, buildKey, caseKey, validate, checkpoint };
