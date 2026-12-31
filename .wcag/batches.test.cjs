'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { shard, batches, buildKey, validate, checkpoint } = require('./batches.cjs');
const config = require('./config.json');
const { checkedOutput } = require('../scripts/build-site.cjs');

function scratch(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'amr-check-'));
  t.after(() => fs.rmSync(folder, {recursive: true, force: true}));
  return folder;
}

test('a release retry requires an exact file set and byte match without overwriting the build', t => {
  const folder = path.join(scratch(t), 'site');
  const page = path.join(folder, 'records', 'sample', 'index.html');
  const data = path.join(folder, 'record.json');
  const fresh = checkedOutput(folder, false);
  fresh.emit(page, 'first');
  fresh.emit(data, Buffer.from('{}'));
  fresh.finish();
  assert.throws(() => checkedOutput(folder, false));
  const retry = checkedOutput(folder, true);
  retry.emit(page, 'first');
  retry.emit(data, '{}');
  retry.finish();
  assert.throws(() => retry.emit(page, 'first'), /duplicate/);
  assert.throws(() => checkedOutput(folder, true).emit(page, 'changed'), /Stale/);
  assert.throws(() => checkedOutput(folder, true).emit(path.join(folder, 'absent'), ''), /Missing/);
  const incomplete = checkedOutput(folder, true);
  incomplete.emit(data, '{}');
  assert.throws(() => incomplete.finish(), /Unexpected/);
  assert.equal(fs.readFileSync(page, 'utf8'), 'first');
});

test('four jobs cover every configured page, directory state and no-script case exactly once', () => {
  const cases = [...new Set([config.entry || 'index.html', ...config.paths]), ...config.variants, ...config.noScriptPaths];
  const indices = cases.map((_, i) => i);
  const jobs = [1, 2, 3, 4].map(i => shard(indices, i + '/4'));
  assert.deepEqual(jobs.flat().sort((a, b) => a - b), indices);
  assert(jobs.every(job => job.length >= Math.floor(indices.length / 4)));
  assert.equal(shard(indices), indices);
  for (const bad of ['0/4', '5/4', '1', '', '1/0', '1/2/3']) assert.throws(() => shard(indices, bad));
});

test('batches include the short final group and preserve the original order', () => {
  const cases = Array.from({length: 3003}, (_, i) => i);
  for (const interactive of [true, false]) {
    const groups = batches(cases, interactive);
    assert.deepEqual(groups.flat(), cases);
    assert.equal(groups.at(-1).length, 3);
    assert(groups.every(g => g.length <= (interactive ? 60 : 1500)));
  }
});

const setup = {probes: [{name: 'sources', file: 'index.html'}]};
const cases = [320, 1366].map(width => ({file: 'index.html', width, javaScriptEnabled: true}));
const results = cases.map(c => ({...c, states: ['initial','sources'], review: [], violations: [],
  passes: 12, focus: 'A', overflow: 0, runtime: 0}));

test('only complete and passing groups may be resumed', t => {
  const folder = scratch(t);
  const saved = checkpoint(folder, 'first', setup, cases);
  assert.equal(saved.load(), null);
  saved.save(results);
  assert.deepEqual(saved.load(), results);
  assert.equal(checkpoint(folder, 'second', setup, cases).load(), null);
  assert.equal(checkpoint(folder, 'first', setup, cases.slice(1)).load(), null);
  for (const invalid of [[], [results[0]], [results[0], results[0]]]) {
    assert.throws(() => validate(setup, cases, invalid));
  }
  for (const bad of [{runtime:1}, {violations:[{}]}, {states:['initial']}, {overflow:2}, {width:768}]) {
    assert.throws(() => saved.save([{...results[0], ...bad}, results[1]]));
  }
  const file = path.join(folder, fs.readdirSync(folder)[0]);
  fs.writeFileSync(file, '{"checks":[]}');
  assert.throws(() => saved.load());
});

test('a changed output file, new asset or different browser invalidates previous work', t => {
  const root = scratch(t);
  const name = path.join(root, 'index.html');
  fs.writeFileSync(name, 'first');
  const key = buildKey(root, ['browser one']);
  assert.notEqual(buildKey(root, ['browser two']), key);
  fs.writeFileSync(name, 'other');
  assert.notEqual(buildKey(root, ['browser one']), key);
  fs.writeFileSync(name, 'first');
  assert.equal(buildKey(root, ['browser one']), key);
  fs.writeFileSync(path.join(root, 'shared.css'), 'body{}');
  assert.notEqual(buildKey(root, ['browser one']), key);
});
