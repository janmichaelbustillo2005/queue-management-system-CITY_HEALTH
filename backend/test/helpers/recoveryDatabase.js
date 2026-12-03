// Real routes and SQL on disposable PGlite. Never imports dotenv or Supabase.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),Module=require('node:module');
const {liveKnownDatabase,readScript}=require('./liveKnownSchema');
const {createPgRestClient}=require('./pgRestClient');
async function recoveryDatabase({PGlite,dir,recipient='synthetic@example.invalid',deliver}={}) {
  if(!PGlite||!dir) throw Error('Explicit isolated engine and runtime directory required');
  fs.mkdirSync(dir,{recursive:true}); process.env.DATA_DIR=dir;
  const db=await liveKnownDatabase(PGlite);
  const installed=[];
  async function install(name){await db.exec(readScript(name));installed.push(name);}
  await install('add-account-cancellation-requests.sql');
  async function assertMigrationChecks(name) {
    const result=await db.exec(readScript(name));
    const rows=result.find(r=>r.rows?.some(row=>Object.hasOwn(row,'all_pass')))?.rows;
    if(!rows?.length||rows.some(row=>row.all_pass!==true||Number(row.failed_count)!==0))
      throw Error(`${name} failed isolated catalog verification`);
    return rows;
  }
  await assertMigrationChecks('20261203-account-cancellation-prerequisite-preflight.sql');
  const bcrypt=require('bcryptjs');
  const accounts={};
  for(const [id,role,doctor] of [['superadmin','superadmin',null],['frontdesk','admin',null],['admin1','admin','Doctor 1'],['admin2','admin','Doctor 2'],['admin3','admin','Doctor 3']]) {
    accounts[id]='Synthetic-'+crypto.randomBytes(12).toString('base64url');
    await db.query('INSERT INTO public.users(id_num,password,role,doctor_name) VALUES($1,$2,$3,$4)',[id,await bcrypt.hash(accounts[id],10),role,doctor]);
  }
  const ar1=await db.exec(readScript('20261110-ar1-preflight.sql'));
  const ar1Checks=ar1.find(r=>r.rows?.[0]?.check_name)?.rows;
  if(!ar1Checks?.every(r=>r.passed)) throw Error('AR1 preflight failed');
  await install('20261110-ar1-staff-archive.sql');
  await assertMigrationChecks('20261110-ar1-verify.sql');
  await install('20261111-ep1-staff-display-name.sql');
  await db.exec(readScript('20261127-pm1-preflight.sql'));
  await install('20261127-pm1-password-management.sql');
  await assertMigrationChecks('20261127-pm1-verify.sql');
  await assertMigrationChecks('20261201-er1-preflight.sql');
  await install('20261201-er1-email-recovery.sql');
  await assertMigrationChecks('20261201-er1-verify.sql');
  // Remaining real queue migrations are for the browser demo only.
  for(const name of ['20261023-phase-b2-records.sql','20261025-c1-atomic-call.sql','20261022-f5-requeue-terminal-recovery.sql','20261025-w1-atomic-cancel.sql','20261103-patient-records.sql','20261109-rr1-round-robin-dispatch.sql','20261111-fc1-front-desk-confirmation.sql','20261113-oc1-one-confirmation-per-doctor.sql','20261114-ph1-patient-history.sql']) await install(name);
  await db.query('UPDATE public.users SET email=$1,email_verified_at=now() WHERE id_num=$2',[recipient,'admin1']);
  await db.exec(`INSERT INTO public.counters(id_num,service_types) VALUES('Doctor 1','["consultation","checkup"]'),('Doctor 2','["prenatal","maternity"]'),('Doctor 3','["family_planning"]');
    ALTER ROLE service_role BYPASSRLS; SET TIME ZONE 'UTC'; SET ROLE service_role;`);
  const env={port:4118,isProduction:false,supabaseUrl:'http://127.0.0.1:9',supabaseServiceRoleKey:'isolated-only',jwtSecret:crypto.randomBytes(48).toString('base64url'),doctorDispatchMode:'round_robin',dispatchSweepSeconds:15,wpsAging:true,frontendUrls:['http://127.0.0.1:3319'],gatewayApiToken:'',googleMapsApiKey:'',voiceService:{autostart:false},recovery:{enabled:true,otpHmacKey:crypto.randomBytes(32).toString('hex'),mailerUrl:'http://127.0.0.1:4187',mailerToken:process.env.ISOLATED_MAILER_TOKEN||''}};
  function inject(relative,value){const file=require.resolve('../../src/'+relative);const m=new Module(file,module);m.filename=file;m.loaded=true;m.exports=value;require.cache[file]=m;}
  inject('config/env.js',env);
  const supabase=createPgRestClient({query:(sql,values)=>db.query(sql,values)});
  const rpcErrors=[],rpc=supabase.rpc;
  supabase.rpc=async(name,args)=>{const result=await rpc(name,args);if(result.error)rpcErrors.push({name,code:result.error.code,message:result.error.message});return result;};
  inject('lib/supabase.js',supabase);
  if(deliver) inject('services/recoveryMailService.js',{deliver});
  const express=require('express'),app=express();app.use(require('cors')());app.use(express.json());
  const limits=require('../../src/middleware/rateLimit');
  app.post('/api/auth/recovery/request',limits.recoveryRequestLimiter);
  app.post('/api/auth/recovery/verify',limits.recoveryVerificationLimiter);
  app.post('/api/auth/recovery/resend',limits.recoveryResendLimiter);
  app.use('/api',require('../../src/routes/recovery'));
  app.use('/api/records',require('../../src/routes/records'));
  app.use('/api',require('../../src/routes'));
  app.use((err,_req,res,_next)=>res.status(500).json({message:'Isolated request failed'}));
  return {db,app,accounts,env,supabase,installed,ar1Checks,rpcErrors};
}
module.exports={recoveryDatabase};
