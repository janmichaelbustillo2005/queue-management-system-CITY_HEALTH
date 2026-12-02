const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'SS/10_Testing_Results');
const suite=process.argv[2]; const env={...process.env,FORCE_COLOR:'0',NO_COLOR:'1'};
for(const key of Object.keys(env))if(/^(PHASE25_PG_|.*EVIDENCE_DIR|QMS_SCRIPTS_DIR)/.test(key))delete env[key];
const started=new Date().toISOString();
const child=cp.spawn(process.platform==='win32'?'npm.cmd':'npm',['test','--','--test-reporter=tap'],{cwd:path.join(root,suite),env,shell:process.platform==='win32',windowsHide:true});
let data='';child.stdout.on('data',d=>data+=d);child.stderr.on('data',d=>data+=d);
child.on('close',code=>{data=data.replace(/(Bearer\s+)[A-Za-z0-9_.-]+/gi,'$1[REDACTED]').replace(/(postgres(?:ql)?:\/\/)[^\s]+/gi,'$1[REDACTED]');fs.writeFileSync(path.join(out,suite+'-test-results.txt'),'UTC start: '+started+'\nCommand: npm.cmd --prefix '+suite+' test -- --test-reporter=tap\nIsolation: repository test doubles; optional local PostgreSQL not configured.\n'+data+'\nUTC end: '+new Date().toISOString()+'\nExit code: '+code+'\n');console.log(suite,'exit',code);console.log(data.slice(-1600));});
