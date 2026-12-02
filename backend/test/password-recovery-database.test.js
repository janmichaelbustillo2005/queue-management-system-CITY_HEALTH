const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
let PGlite,unavailable;
try{({PGlite}=require(process.env.PHASE2_PGLITE_MODULE||'@electric-sql/pglite'));}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;unavailable='Optional isolated PGlite is unavailable';}
test('PM1 and ER1 real HTTP/SQL: password changes, forced reset, OTP resend, expiry and single use',{skip:unavailable},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qms-recovery-'));
 const mails=[];
 const f=await require('./helpers/recoveryDatabase').recoveryDatabase({PGlite,dir,deliver:async(template,recipient,data)=>mails.push({template,recipient,...data})});
 const server=await new Promise(resolve=>{const s=f.app.listen(0,'127.0.0.1',()=>resolve(s));});
 async function req(route,body,token,method='POST'){
  const r=await fetch(`http://127.0.0.1:${server.address().port}/api${route}`,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(method==='GET'?{}:{body:JSON.stringify(body)})});
  return {status:r.status,body:await r.json()};
 }
 const login=(id,password=f.accounts[id])=>req('/auth/login',{id_num:id,password});
 try {
  const bcrypt=require('bcryptjs');
  for(const id of ['frontdesk','admin1','superadmin']) {
   const signed=await login(id); assert.equal(signed.status,200,JSON.stringify(signed.body));
   const old=f.accounts[id],permanent='Changed-'+id+'-Password-2026';
   const before=(await f.db.query('SELECT role,doctor_name,display_name FROM users WHERE id_num=$1',[id])).rows[0];
   assert.equal((await req('/auth/password/change',{current_password:'incorrect',new_password:permanent,confirm_password:permanent},signed.body.token)).status,400);
   assert.equal((await req('/auth/password/change',{current_password:old,new_password:'short',confirm_password:'short'},signed.body.token)).status,400);
   assert.equal((await req('/auth/password/change',{current_password:old,new_password:permanent,confirm_password:'different'},signed.body.token)).status,400);
   const changed=await req('/auth/password/change',{current_password:old,new_password:permanent,confirm_password:permanent},signed.body.token);
   assert.equal(changed.status,200,JSON.stringify({response:changed.body,sql:f.rpcErrors}));
   assert.equal((await login(id,old)).status,401);assert.equal((await login(id,permanent)).status,200);
   assert.equal((await req('/auth/heartbeat',{},signed.body.token)).status,401);
   const after=(await f.db.query('SELECT role,doctor_name,display_name,password FROM users WHERE id_num=$1',[id])).rows[0];
   assert.equal(await bcrypt.compare(permanent,after.password),true);delete after.password;assert.deepEqual(after,before);
   f.accounts[id]=permanent;
  }
  const root=await login('superadmin'),previous=await login('admin2');
  const reset=await req('/users/admin2/reset-password',{current_password:f.accounts.superadmin},root.body.token);
  assert.equal(reset.status,200,JSON.stringify(reset.body));
  assert.equal((await req('/auth/heartbeat',{},previous.body.token)).status,401);
  const temporary=await login('admin2',reset.body.temporary_password);assert.equal(temporary.status,200);assert.equal(temporary.body.user.must_change_password,true);
  for(const [route,method]of [['/queue','GET'],['/doctor/analytics','GET'],['/queue','POST']])assert.equal((await req(route,{},temporary.body.token,method)).status,403);
  const finish=await req('/auth/password/complete',{new_password:'Permanent-Doctor2-2026',confirm_password:'Permanent-Doctor2-2026'},temporary.body.token);
  assert.equal(finish.status,200,JSON.stringify(finish.body));assert.equal((await login('admin2',reset.body.temporary_password)).status,401);
  assert.equal((await login('admin2','Permanent-Doctor2-2026')).status,200);
  assert.equal((await f.db.query('SELECT count(*)::int AS n FROM staff_password_reset_audit WHERE affected_account_id=$1',['admin2'])).rows[0].n,1);
  const active=await login('admin1');
  const issued=await req('/auth/recovery/request',{email:'synthetic@example.invalid'});
  assert.equal(issued.status,200,JSON.stringify({response:issued.body,sql:f.rpcErrors}));assert.match(issued.body.challenge_id,/^[a-f0-9-]{36}$/i);assert.equal(mails.length,1);
  const unknown=await req('/auth/recovery/request',{email:'unknown@example.invalid'});
  assert.equal(unknown.status,200);assert.equal(unknown.body.message,issued.body.message);assert.deepEqual(Object.keys(unknown.body).sort(),Object.keys(issued.body).sort());
  const id=issued.body.challenge_id,oldCode=mails.at(-1).code;
  assert.equal((await f.db.query('SELECT challenge_id FROM staff_recovery_challenges WHERE challenge_id=$1',[id])).rows[0].challenge_id,id);
  await req('/auth/recovery/resend',{challenge_id:id});assert.equal(mails.length,1,'cooldown prevents mail');
  await f.db.query("UPDATE staff_recovery_challenges SET last_sent_at=now()-interval '61 seconds' WHERE challenge_id=$1",[id]);
  await req('/auth/recovery/resend',{challenge_id:id});assert.equal(mails.length,2,'replacement sent');
  assert.equal((await req('/auth/recovery/verify',{challenge_id:id,code:oldCode})).status,400);
  const verified=await req('/auth/recovery/verify',{challenge_id:id,code:mails.at(-1).code});assert.equal(verified.status,200,JSON.stringify({status:verified.status,sql:f.rpcErrors}));
  assert.equal((await req('/auth/recovery/verify',{challenge_id:id,code:mails.at(-1).code})).status,400);
  const recovered=await req('/auth/recovery/reset',{new_password:'Recovered-Doctor1-2026',confirm_password:'Recovered-Doctor1-2026'},verified.body.reset_token);
  assert.equal(recovered.status,200,JSON.stringify({status:recovered.status,sql:f.rpcErrors}));assert.equal((await req('/auth/recovery/reset',{new_password:'Reuse-Doctor1-2026',confirm_password:'Reuse-Doctor1-2026'},verified.body.reset_token)).status,503);
  assert.equal((await req('/auth/heartbeat',{},active.body.token)).status,401);assert.equal((await login('admin1','Recovered-Doctor1-2026')).status,200);assert.equal((await login('admin1')).status,401);
  const expired=await req('/auth/recovery/request',{email:'synthetic@example.invalid'});
  const expiryCode=mails.at(-1).code;
  await f.db.query("UPDATE staff_recovery_challenges SET expires_at=now()-interval '1 second' WHERE challenge_id=$1",[expired.body.challenge_id]);
  assert.equal((await req('/auth/recovery/verify',{challenge_id:expired.body.challenge_id,code:expiryCode})).status,400);
  const limited=await req('/auth/recovery/request',{email:'synthetic@example.invalid'});const valid=mails.at(-1).code;
  const invalid=valid==='000000'?'000001':'000000';
  for(let n=0;n<5;n++)assert.equal((await req('/auth/recovery/verify',{challenge_id:limited.body.challenge_id,code:invalid})).status,400);
  assert.equal((await req('/auth/recovery/verify',{challenge_id:limited.body.challenge_id,code:valid})).status,400);
 }finally{await new Promise(resolve=>server.close(resolve));await f.db.close();fs.rmSync(dir,{recursive:true,force:true});}
});
