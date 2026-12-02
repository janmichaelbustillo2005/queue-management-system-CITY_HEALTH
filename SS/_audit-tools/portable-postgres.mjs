import EmbeddedPostgres from '../../output/continuation-20261202/deps/node_modules/embedded-postgres/dist/index.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve(import.meta.dirname,'../..');
const dir=path.join(root,'output/continuation-20261202');
const password=crypto.randomBytes(32).toString('base64url');
const db=new EmbeddedPostgres({databaseDir:path.join(dir,'pg-data'),user:'qms_test_owner',password,port:55417,persistent:true,createPostgresUser:false,
  postgresFlags:['-c','listen_addresses=127.0.0.1','-c','cluster_name=r22-disposable-cancel-verification','-c','max_connections=200'],
  onLog:()=>{},onError:()=>{}});
try {
  await db.initialise(); await db.start();
  const client=db.getPgClient(); await client.connect();
  const {rows}=await client.query("SELECT current_setting('server_version') AS version,current_setting('cluster_name') AS cluster,current_setting('listen_addresses') AS listen");
  await client.end();
  fs.writeFileSync(path.join(dir,'pg-connection.local.json'),JSON.stringify({url:`postgresql://qms_test_owner:${password}@127.0.0.1:55417/postgres`}));
  console.log(JSON.stringify(rows));
  console.log('Disposable loopback PostgreSQL ready. Connection kept outside SS.');
  await new Promise(resolve=>{process.on('SIGINT',resolve);process.on('SIGTERM',resolve);});
  await db.stop();
} catch(error){console.error(error.message);process.exitCode=1;}
