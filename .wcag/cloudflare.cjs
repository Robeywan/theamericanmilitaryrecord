'use strict';

// Adapt the shared dry-run entry point to this archive's compressed packages.
const {execFileSync}=require('node:child_process');
const path=require('node:path');
if(process.argv.length!==3 || process.argv[2]!=='--dry-run'){
  throw Error('Use node .wcag/cloudflare.cjs --dry-run. Publication requires separate approval.');
}
execFileSync(process.execPath,['scripts/cloudflare.cjs','check'],{
  cwd:path.resolve(__dirname,'..'),stdio:'inherit'
});
