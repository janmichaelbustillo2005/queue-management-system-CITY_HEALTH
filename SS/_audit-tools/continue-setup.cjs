// Restore only absent historical SQL referenced by the database test suite.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '../..');
const names = new Set(['add-account-cancellation-requests.sql', '20261012-phase-a-auth-presence.sql', '20261023-phase-b2-records.sql']);
function scan(dir) {
  for (const item of fs.readdirSync(dir, {withFileTypes:true})) {
    const file = path.join(dir,item.name);
    if(item.isDirectory()) scan(file);
    else if(item.name.endsWith('.js')) {
      for(const match of fs.readFileSync(file,'utf8').matchAll(/\b((?:20\d{6}-|add-)[\w-]+\.sql)\b/g)) names.add(match[1]);
    }
  }
}
scan(path.join(root,'backend/test'));
const manifest=path.join(root,'SS/10_Testing_Results/continuation-restored-sql.json');
const restored=fs.existsSync(manifest)?JSON.parse(fs.readFileSync(manifest,'utf8')):[];
for(const name of [...names].sort()) {
  const target=path.join(root,'backend/scripts',name);
  if(fs.existsSync(target)) continue;
  const ref=`ffd845c^:backend/scripts/${name}`;
  try {
    const bytes=cp.execFileSync('git',['show',ref],{cwd:root,stdio:['ignore','pipe','pipe']});
    fs.writeFileSync(target,bytes);
    restored.push({file:`backend/scripts/${name}`,ref,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
  } catch { /* Later files need separate provenance, never substitute them. */ }
}
// Existing local demonstration migration; no matching Git history was found.
// Used only for the isolated tests, never included in the production AR1/PM1/ER1 plan.
for(const name of ['20261103-patient-records.sql','20261103-patient-records-verify.sql','20261103-patient-records-rollback.sql']) {
  const target=path.join(root,'backend/scripts',name);
  const source=path.join(root,'output/manuscript-demo-20261119/sim/scripts',name);
  if(!fs.existsSync(target)&&fs.existsSync(source)) {
    const bytes=fs.readFileSync(source); fs.writeFileSync(target,bytes);
    restored.push({file:`backend/scripts/${name}`,source:path.relative(root,source),provenance:'Preserved local demo source; NOT verified in Git; isolated tests only',sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
  }
}
fs.writeFileSync(manifest,JSON.stringify(restored,null,2)+'\n');
console.log(JSON.stringify(restored,null,2));
