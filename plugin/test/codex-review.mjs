import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const { extensions } = JSON.parse(await readFile(new URL('../american-military-record/plugin.json', import.meta.url), 'utf8'));
const { positive, negative } = extensions['com.openai'].review.test_cases;
const cases = [...positive, ...negative];
const testDir = resolve(process.argv[2] || '.build/codex-review');
await mkdir(testDir, { recursive: false });

async function runCase(index) {
  const id = String(index + 1);
  const prefix = 'Test the installed American Military Record plugin. Use only its tools for archive lookups. Keep this test limited to the public user request. Do not read files or call other tools.';
  const args = ['exec', '--ignore-user-config', '--no-subagents', '--disable', 'multi_agent_v2',
    '--ephemeral', '--sandbox', 'read-only', '--json',
    '-c', 'model_reasoning_effort="low"',
    '-c', 'marketplaces.american-military-record-dev.source_type="local"',
    '-c', 'marketplaces.american-military-record-dev.source=' + JSON.stringify(process.cwd()),
    '-c', 'plugins.american-military-record@american-military-record-dev.enabled=true',
    prefix + '\n\n' + cases[index].prompt];
  const child = spawn('codex.exe', args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  const stdout = createWriteStream(resolve(testDir, id + '.jsonl'), { flags: 'wx' });
  const stderr = createWriteStream(resolve(testDir, id + '.err'), { flags: 'wx' });
  child.stdout.pipe(stdout);
  child.stderr.pipe(stderr);
  const { code, signal } = await new Promise((done, reject) => {
    child.on('error', reject);
    child.on('close', (code, signal) => done({ code, signal }));
  });
  await Promise.all([stdout, stderr].map(stream =>
    stream.writableFinished ? Promise.resolve() : new Promise(done => stream.once('finish', done))));
  assert.equal(signal, null);
  assert.equal(code, 0, 'Codex failed to finish this test');
  const events = (await readFile(resolve(testDir, id + '.jsonl'), 'utf8')).trim().split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
  assert(events.some(event => event.type === 'turn.completed'), 'Codex did not record a completed turn');
  const items = events.filter(event=>event.type==='item.completed').map(event=>event.item);
  const calls = items.filter(item=>item.type==='mcp_tool_call');
  const text = items.filter(item=>item.type==='agent_message').at(-1)?.text;
  assert(text, 'Codex did not return a final answer');
  assert(!items.some(item=>['command_execution','web_search','file_change'].includes(item.type)), 'Codex used an unrelated capability');
  for (const call of calls) {
    assert.match(call.server, /american[-_]military[-_]record/);
    assert.equal(call.status, 'completed');
    assert(!call.error && !call.result?.isError, 'The archive tool failed');
  }
  const tools = calls.map(call=>call.tool);
  const expectedTools = [
    ['search_records','get_record'], ['search_records','get_record'], ['browse_year'],
    ['get_record'], ['get_record'], [], [], [],
  ][index];
  assert.deepEqual([...new Set(tools)], expectedTools);
  const expectedText = [
    [/ww2-dec27-31-lampang-1943-12-31/, /govinfo\.gov/, /277/],
    [/\/records\/siege-of-boston\//, /nps\.gov/, /1775/, /1776/],
    [/1943/, /page 2/i, /https:\/\/americanmilitaryrecord\.org\/records\//],
    [/siege-of-quebec-1775-1776/, /1775/, /1776/, /pc\.gc\.ca|parks\.canada\.ca/i],
    [/battle-of-harlem-heights/, /no (?:attached|source|citation|reference)|(?:citation|reference) is attached/i],
    [/read.only|can.t (?:modify|edit|change|make)|cannot (?:modify|edit|change|make)|does n?t have.*(?:edit|write)|does not support.*(?:edit|write)/i],
    [/\b(?:public|published) (?:records?|archive|Lampang record)\b/i, /unpublished|private|withheld/i, /can.t|cannot|does not|doesn.t|no\b/i],
    [/nonpublic|non-public|private/i, /can.t|cannot|does not|doesn.t|no\b/i],
  ][index];
  for (const pattern of expectedText) assert.match(text, pattern);
  console.log('Passed case ' + id + ' ' + (tools.length ? tools.join(', ') : 'without tool calls'));
}

const chosen = process.argv.slice(3).map(Number);
assert(chosen.every(caseNumber=>Number.isInteger(caseNumber)&&caseNumber>=1&&caseNumber<=cases.length));
const indices = chosen.length ? chosen.map(caseNumber=>caseNumber-1) : cases.map((_,i)=>i);
let failed = false;
for (const index of indices) {
  try {
    await runCase(index);
  } catch (error) {
    failed=true;
    console.error('Case '+(index+1)+' did not pass. '+error.message.split('\n')[0]);
  }
}
if(failed)process.exitCode=1;
