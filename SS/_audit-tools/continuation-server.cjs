// Isolated real Express + real migration SQL; no dotenv/Supabase module is loaded.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'),dir=path.join(root,'output/continuation-20261202');
const requireBackend=require('node:module').createRequire(path.join(root,'backend/package.json'));
const dotenv=requireBackend('dotenv');
// Read only the local mailer's shared token. No database configuration is imported.
const mail=dotenv.parse(fs.readFileSync(path.join(root,'mailer/.env')));
process.env.ISOLATED_MAILER_TOKEN=mail.MAILER_SERVICE_TOKEN;
const recipient=JSON.parse(fs.readFileSync(path.join(dir,'recipient.local.json'))).recipient;
const originalFetch=global.fetch;
global.fetch=(url,...args)=>{
 const host=new URL(typeof url==='string'?url:url.url).hostname;
 if(!['localhost','127.0.0.1','[::1]'].includes(host))throw Error('Isolated backend refuses external HTTP');
 return originalFetch(url,...args);
};
async function main(){
 const {PGlite}=require(path.join(root,'output/phase22-final-audit-20261021/pglite/node_modules/@electric-sql/pglite'));
 const f=await require(path.join(root,'backend/test/helpers/recoveryDatabase')).recoveryDatabase({PGlite,dir:path.join(dir,'runtime-data'),recipient});
 fs.writeFileSync(path.join(dir,'accounts.local.json'),JSON.stringify(f.accounts));
 const today=(await f.db.query("SELECT (now() AT TIME ZONE 'Asia/Manila')::date::text AS d")).rows[0].d;
 const yesterday=(await f.db.query("SELECT ((now() AT TIME ZONE 'Asia/Manila')::date-1)::text AS d")).rows[0].d;
 const manifest=[];
 // Finalized historical outcomes and completed visits, with valid chronological timestamps.
 for(let day=1;day<=3;day++) {
  const date=(await f.db.query("SELECT ((now() AT TIME ZONE 'Asia/Manila')::date-$1::integer)::text AS d",[day])).rows[0].d;
  for(let doctor=1;doctor<=3;doctor++)for(let i=0;i<5;i++) {
   const completed=i<3,hour=8+i;
   const flags=i===0?['senior','pwd']:i===1?['pregnant']:[];
   const {rows:[row]}=await f.db.query(`INSERT INTO patients(id_num,queue_number,service_type,status,counter_id,priority_score,vulnerability_flags,created_at,called_at,consultation_started_at,completed_at,confirmed_at,confirmed_by,source)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'synthetic-continuation') RETURNING id,queue_number,status`,
    [`SYNTHETIC D${doctor} Day${day} Visit${i+1}`,`S${day}${doctor}-${i+1}`,['medical_consultation','nutrition','child_healthcare'][i%3],completed?'completed':'waiting',`Doctor ${doctor}`,i===0?7:i===1?3:1,JSON.stringify(flags),`${date}T${hour}:00:00+08:00`,completed?`${date}T${hour}:10:00+08:00`:null,completed?`${date}T${hour}:15:00+08:00`:null,completed?`${date}T${hour}:35:00+08:00`:null,i===4?null:`${date}T${hour}:02:00+08:00`,i===4?null:'frontdesk']);
   manifest.push(row);
  }
 }
 for(const [i,flags,score,doctor]of [[1,[],1,'Doctor 1'],[2,['senior','pwd','indigenous','solo_parent'],10,'Doctor 1'],[3,['pregnant'],3,'Doctor 2'],[4,['indigenous'],2,'Doctor 3']]){
  const {rows:[row]}=await f.db.query(`INSERT INTO patients(id_num,queue_number,service_type,status,counter_id,priority_score,vulnerability_flags,created_at,source) VALUES($1,$2,'medical_consultation','waiting',$3,$4,$5,clock_timestamp()-interval '25 minutes','synthetic-continuation') RETURNING id,queue_number,status`,[`SYNTHETIC Layout ${i}`,`SYN-${i}`,doctor,score,JSON.stringify(flags)]);manifest.push(row);
 }
 fs.writeFileSync(path.join(root,'SS/10_Testing_Results/synthetic-visit-manifest.json'),JSON.stringify({environment:'Disposable in-memory PGlite only',today,yesterday,rows:manifest},null,2));
 fs.writeFileSync(path.join(root,'SS/10_Testing_Results/database-rehearsal.json'),JSON.stringify({engine:'PGlite 0.3.15 / PostgreSQL 17.5',date:new Date().toISOString(),installed:f.installed,ar1Preflight:f.ar1Checks,productionModified:false},null,2));
 f.app.listen(4118,'127.0.0.1',()=>console.log('Isolated real API ready at http://127.0.0.1:4118/api; no production access.'));
 // Protected test controls: only local, random capability, never provide arbitrary SQL.
 const cap=crypto.randomBytes(32).toString('hex');fs.writeFileSync(path.join(dir,'control.local.json'),JSON.stringify({cap}));
 f.app.get('/__test/evidence',async(req,res)=>{
  if(req.headers.authorization!=='Bearer '+cap)return res.sendStatus(403);
  const audit=(await f.db.query('SELECT action,affected_account_id,affected_position,superadmin_account_id,event_at,operation_result FROM staff_password_reset_audit ORDER BY id')).rows;
  res.json({audit,sqlErrors:f.rpcErrors});
 });
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
