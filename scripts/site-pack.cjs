'use strict';

// Private, portable cache. A length-delimited index keeps the site binary-safe
// without an executable deserializer or thousands of tiny files on exFAT.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const { gzipSync, gunzipSync } = require('node:zlib');

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const key = value => digest(JSON.stringify(value));
const version = 1;

function safeName(name) {
  assert(typeof name === 'string' && name.split('/').every(part =>
    /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(part) || part === '.nojekyll'),
    'Unexpected public path ' + name);
  return name;
}

function save(filename, files, meta) {
  const chunks = [], entries = [];
  for (const [name, bytes] of files) {
    entries.push([safeName(name), bytes.length]);
    chunks.push(bytes);
  }
  const index = Buffer.from(JSON.stringify({version, entries, meta}) + '\n');
  const compressed = gzipSync(Buffer.concat([index, ...chunks]), {level: 1});
  const tmp = filename + '.' + randomUUID() + '.tmp';
  fs.writeFileSync(tmp, Buffer.concat([Buffer.from(digest(compressed)), compressed]), {flag:'wx'});
  fs.renameSync(tmp, filename);
}

function open(filename) {
  const file = fs.readFileSync(filename);
  const payload = file.subarray(64);
  assert.equal(digest(payload), file.subarray(0,64).toString(), 'Damaged site package');
  const bytes = gunzipSync(payload, {maxOutputLength: 1024 * 1024 * 1024});
  const newline = bytes.indexOf(10);
  assert(newline > 0, 'Missing site index');
  const index = JSON.parse(bytes.subarray(0,newline));
  assert.equal(index.version, version, 'Unknown site package format');
  const files = new Map();
  let pos = newline + 1;
  for (const [name, len] of index.entries) {
    assert(!files.has(safeName(name)) && Number.isSafeInteger(len) && len >= 0);
    files.set(name, bytes.subarray(pos, pos + len));
    pos += len;
  }
  assert.equal(bytes.length, pos, 'Truncated site package');
  function read(name) {
    const data = files.get(name);
    assert(data, 'Missing site file ' + name);
    return data.toString('utf8');
  }
  return {files, read, meta:index.meta, id:digest(payload)};
}

function materialize(site, out) {
  // Write to a new public directory only, never merge into a stale deployment.
  fs.mkdirSync(out);
  for (const [name, data] of site.files) {
    const target = path.join(out, safeName(name));
    fs.mkdirSync(path.dirname(target), {recursive:true});
    fs.writeFileSync(target, data, {flag:'wx'});
  }
}

function verifyTree(site, root) {
  const left = new Set(site.files.keys());
  for (const entry of fs.readdirSync(root, {recursive:true, withFileTypes:true})) {
    if (entry.isDirectory()) continue;
    const target = path.join(entry.parentPath, entry.name);
    const name = path.relative(root,target).split(path.sep).join('/');
    assert(entry.isFile() && left.delete(name), 'Unexpected deployment file ' + name);
    assert(fs.readFileSync(target).equals(site.files.get(name)), 'Changed deployment file ' + name);
  }
  assert.equal(left.size,0,'Missing deployment files');
}

function current() {
  return process.env.AMR_CANDIDATE ? open(process.env.AMR_CANDIDATE) : null;
}
module.exports = {digest, key, safeName, save, open, current, materialize, verifyTree};
