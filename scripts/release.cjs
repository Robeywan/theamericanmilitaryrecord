'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {randomUUID} = require('node:crypto');
const assert = require('node:assert/strict');
const {assemble, loadPrevious} = require('./incremental.cjs');
const {open, save, materialize, verifyTree} = require('./site-pack.cjs');

const project = path.resolve(__dirname, '..');
const run = args => execFileSync(process.execPath, args, {stdio:'inherit',cwd:project});
function localStorage() {
  // This optional, untracked setting is shared by every worktree of the repo.
  const git = (...args) => execFileSync('git',['-c','safe.directory='+project.replaceAll('\\','/'),...args],
    {cwd:project,encoding:'utf8'}).trim();
  const common = git('rev-parse','--path-format=absolute','--git-common-dir');
  const file = path.join(common,'amr-storage.json');
  if (!fs.existsSync(file)) return path.join(project,'.build','releases');
  const {folder,drive} = JSON.parse(fs.readFileSync(file));
  assert(path.isAbsolute(folder),'Expected an absolute release cache directory');
  if (drive) {
    assert.equal(process.platform,'win32');
    const letter=path.parse(folder).root[0];
    assert(/^[A-Za-z]$/.test(letter));
    const info=JSON.parse(execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
      '$v=Get-Volume -DriveLetter '+letter+' -ErrorAction Stop; $d=Get-Partition -DriveLetter '+letter+
      ' | Get-Disk; [PSCustomObject]@{label=$v.FileSystemLabel;model=$d.FriendlyName.Trim();bytes=$v.Size;ok=($v.HealthStatus -eq "Healthy" -and $d.HealthStatus -eq "Healthy")} | ConvertTo-Json -Compress'],
      {encoding:'utf8',windowsHide:true}));
    assert(info.ok && info.label===drive.label && info.model===drive.model && info.bytes===drive.bytes,
      'Configured release drive is missing or has changed. Check the drive before writing.');
  }
  return folder;
}

function prepare(folder, previous, ci) {
  const prior = process.env.AMR_FULL_CHECK==='1' ? null : loadPrevious(previous);
  console.time('Plan and generate');
  const {files,meta} = assemble(prior);
  // The previous workflow published a tar file but no private package. Its
  // successful deployment is usable only if *every* public byte is identical.
  // Recheck the entire link graph and shared journeys during this transition.
  if (ci && !prior && process.env.AMR_LEGACY_RUN && process.env.AMR_FULL_CHECK!=='1') {
    try {
      verifyTree({files},path.join(project,'.build','deployed'));
      meta.plan = require('./impact.cjs').adoption(files);
      console.log('Exact match to the site published by run '+process.env.AMR_LEGACY_RUN);
    } catch (error) {
      console.log('Published site differs. Keeping full checks.',error.message);
    }
  }
  if (!ci && prior?.meta.imported && !meta.plan.full && files.size===prior.files.size &&
      [...files].every(([name,bytes])=>prior.files.get(name)?.equals(bytes))) {
    meta.plan = require('./impact.cjs').adoption(files);
  }
  const {plan,stats} = meta;
  console.log('Generated '+stats.records+' record pages and '+stats.years+' year pages. Reused '+stats.reused+' generated files.');
  console.log(plan.full ? 'Full checks: '+plan.reasons.join(', ') :
    'Affected release: '+plan.changed.length+' edited or new, '+plan.removed.length+' removed, '+plan.html.length+' HTML routes, '+plan.hashes.length+' directory views.');
  console.timeEnd('Plan and generate');
  const candidate=path.join(folder,'candidate.amr');
  const links=path.join(folder,randomUUID()+'.links.json');
  process.env.AMR_CANDIDATE=candidate;
  process.env.AMR_LINKS=links;
  save(candidate,files,meta);
  run(['scripts/check-records.cjs']);
  meta.links=JSON.parse(fs.readFileSync(links,'utf8'));
  assert.equal(Object.keys(meta.links).length,[...files.keys()].filter(f=>f.endsWith('.html')).length);
  fs.unlinkSync(links);
  save(candidate,files,meta);
  run(['--test','plugin/test/worker.test.mjs','.wcag/batches.test.cjs','.wcag/incremental.test.cjs']);
  if (ci) {
    materialize(open(candidate),path.join(project,'.build','site'));
    const parts=plan.full || plan.html.length+plan.hashes.length>80 ? [1,2,3,4] : [1];
    fs.appendFileSync(process.env.GITHUB_OUTPUT,'parts='+JSON.stringify(parts)+'\n');
    if (process.env.GITHUB_STEP_SUMMARY) {
      const mode=plan.full ? 'Full release' : plan.migration ? 'Verified identical deployment' : 'Affected pages';
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,[
        '### '+mode, '',
        ...(plan.full ? [plan.reasons.join(', '), ''] : []),
        '| Build and verification | Count |','| --- | ---: |',
        '| Record pages regenerated | '+stats.records+' |',
        '| Year pages regenerated | '+stats.years+' |',
        '| Generated files reused | '+stats.reused+' |',
        '| HTML routes selected | '+plan.html.length+' |',
        '| Browser jobs | '+parts.length+' |',
        '| Files in the complete Pages site | '+files.size+' |','',
      ].join('\n'));
    }
  }
  return candidate;
}

function release() {
  assert(!process.env.WCAG_SHARD && !process.env.WCAG_CONFIG,'A partial run cannot refresh the verified cache');
  const local=localStorage();
  fs.mkdirSync(local,{recursive:true});
  const folder=fs.mkdtempSync(path.join(local,'check-'));
  const tmp=path.join(folder,'tmp');
  fs.mkdirSync(tmp);
  process.env.TEMP=process.env.TMP=process.env.TMPDIR=tmp;
  process.env.WCAG_REPORT ||= path.join(folder,'report.json');
  const previous=path.join(local,'verified.amr');
  const candidate=prepare(folder,previous,false);
  process.env.AMR_BATCHES=path.join(local,'wcag-batches');
  run(['.wcag/check.cjs',folder]);
  const report=JSON.parse(fs.readFileSync(process.env.WCAG_REPORT));
  assert.equal(report.package,open(candidate).id,'Release package changed during testing');
  assert(report.checks.length && !report.errors.length && !Object.keys(report.findings).length);
  fs.renameSync(candidate,previous);
  console.log('Verified local package saved. Report: '+process.env.WCAG_REPORT);
}

function ciBuild() {
  const base=path.join(project,'.build');
  fs.mkdirSync(base,{recursive:true});
  prepare(base,path.join(base,'previous','candidate.amr'),true);
}
function ciCheck() {
  const base=path.join(project,'.build');
  process.env.AMR_CANDIDATE=path.join(base,'candidate.amr');
  const candidate=open(process.env.AMR_CANDIDATE);
  verifyTree(candidate,path.join(base,'site'));
  process.env.WCAG_REPORT=path.join(base,'report.json');
  run(['.wcag/check.cjs',path.join(base,'site')]);
  const report=JSON.parse(fs.readFileSync(process.env.WCAG_REPORT));
  assert.equal(report.package,candidate.id,'Checked package differs from Pages');
  const review=new Set(report.checks.flatMap(c=>c.review.map(([rule])=>rule)));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    '### Browser checks\n\n'+report.checks.length+' cases passed at 1366, 768 and 320 CSS pixels.\n\n'+
    (review.size ? 'Rules flagged for human review include '+[...review].sort().join(', ')+'.\n' : ''));
}
if (require.main === module) {
  if (process.argv[2]==='ci-build') ciBuild();
  else if (process.argv[2]==='ci-check') ciCheck();
  else throw new Error('Use node .wcag/release.cjs for local releases');
}
module.exports={release,localStorage};
