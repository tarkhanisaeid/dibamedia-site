import {operationalSchema} from '../src/staff-operational.js';
import {businessSchema} from '../src/staff-business.js';
import {extensionSchema} from '../src/staff-extensions.js';
// Loopback-only synthetic environment. Never accepts a production DB binding.
// Generates all account keys and a TLS certificate in memory / a temp directory.
import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:https';
import {Readable} from 'node:stream';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import worker from '../src/staff-preview-worker.js';
import {staffSchema} from '../src/admin-accounts-schema.js';
import {staffWorkSchema} from '../src/staff-work-schema.js';
import {recordsSchema} from '../src/staff-records.js';
import {projectSchema} from '../src/staff-project.js';
import {createStaff,activateStaff} from '../src/admin-accounts.js';

export const syntheticDashboardSql=`
  CREATE TABLE ip_catalog(status TEXT NOT NULL, private_notes TEXT);
  INSERT INTO ip_catalog VALUES ('published','FAKE_PRIVATE'),('draft','FAKE_PRIVATE');
  CREATE TABLE inquiries(status TEXT NOT NULL,email TEXT);
  INSERT INTO inquiries VALUES ('new','fake@example.invalid'),('closed','fake@example.invalid');
  CREATE TABLE crm_tasks(stage TEXT NOT NULL,notes TEXT);
  INSERT INTO crm_tasks VALUES ('doing','FAKE_PRIVATE');
  CREATE TABLE content(draft TEXT,published TEXT);
  INSERT INTO content VALUES ('FAKE_DRAFT','public demo'),('FAKE_DRAFT',NULL);
  CREATE TABLE media(id TEXT,filename TEXT);
  INSERT INTO media VALUES ('demo','FAKE_PRIVATE');
  CREATE TABLE crm_contract_installments(amount_minor INTEGER,notes TEXT);
  INSERT INTO crm_contract_installments VALUES (999999,'FAKE_PRIVATE');
  CREATE TABLE crm_contract_payments(amount_minor INTEGER,notes TEXT);
  INSERT INTO crm_contract_payments VALUES (123456,'FAKE_PRIVATE');
  CREATE TABLE site_updates(published TEXT,draft TEXT);
  INSERT INTO site_updates VALUES ('demo news','FAKE_DRAFT'),(NULL,'FAKE_DRAFT');
 `;
const actor={email:'dibamedia-admin',role:'admin'};
export function createLocalDatabase(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec('PRAGMA foreign_keys=ON');
 for(const ddl of [...staffSchema,...staffWorkSchema,...recordsSchema,...projectSchema,...extensionSchema,...businessSchema,...operationalSchema])sqlite.exec(ddl);
 // Intentionally minimal, synthetic dashboard tables; never copies production.
 sqlite.exec(syntheticDashboardSql);
 const execute=Symbol('executeLocalD1');
 const db={
  prepare(sql){
   const make=(args=[])=>({
    bind:(...values)=>make(values),
    first:async()=>sqlite.prepare(sql).get(...args)??null,
    all:async()=>({results:sqlite.prepare(sql).all(...args)}),
    run:async()=>({meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}}),
    [execute]:()=>({meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}})
   });
   return make();
  },
  async batch(statements){
   // Each whole batch is synchronous on the local connection: no interleaving.
   sqlite.exec('BEGIN');
   try{const result=statements.map(s=>s[execute]());sqlite.exec('COMMIT');return result;}
   catch(error){sqlite.exec('ROLLBACK');throw error;}
  }
 };
 return {db,sqlite};
}
export async function provisionSynthetic(db){
 const accounts={};
 const roles=[['manager','commercial_manager','مدیر نمونه'],['manager2','commercial_manager','مدیر دوم'],['operator','commercial_operator','کارشناس اول'],['operator2','commercial_operator','کارشناس دوم'],['content','content_manager','مدیر محتوا'],['finance','finance_officer','کارشناس مالی'],['viewer','viewer','ناظر نمونه']];
 for(const [name,role,label] of roles){
  const email=name+'@example.invalid';
  const result=await createStaff(db,actor,{email,display_name:label,role});
  await activateStaff(db,actor,result.id,1);
  accounts[name]={...result,email,role};
 }
 return accounts;
}
export async function startLocalPreview(){
 const {db,sqlite}=createLocalDatabase();
 const accounts=await provisionSynthetic(db);
 const temp=mkdtempSync(join(tmpdir(),'diba-staff-rc313-'));
 let server;
 try{
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1','-keyout',join(temp,'key.pem'),'-out',join(temp,'cert.pem')],{stdio:'ignore'});
  const rateKey=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex');
  let origin;
  const cert=readFileSync(join(temp,'cert.pem'));
  server=createServer({key:readFileSync(join(temp,'key.pem')),cert},async(req,res)=>{
   try{
    const method=req.method||'GET';
    if(req.headers.host!==new URL(origin).host||!req.url?.startsWith('/')||req.url.startsWith('//')){
     res.writeHead(400,{'Cache-Control':'no-store'});res.end();return;
    }
    const headers=new Headers();
    for(const [k,v] of Object.entries(req.headers)) if(v!==undefined)headers.set(k,Array.isArray(v)?v.join(', '):v);
    // Use the actual loopback peer; ignore spoofed CF header in network requests.
    headers.set('CF-Connecting-IP',req.socket.remoteAddress||'127.0.0.1');
    const body=['GET','HEAD'].includes(method)?{}:{body:Readable.toWeb(req),duplex:'half'};
    const request=new Request(origin+req.url,{method,headers,...body});
    const env={STAFF_PREVIEW_ENABLED:'1',STAFF_PREVIEW_ORIGIN:origin,STAFF_PREVIEW_DB:db,STAFF_RATE_KEY:rateKey};
    const response=await worker.fetch(request,env);
    res.writeHead(response.status,Object.fromEntries(response.headers));
    if(response.body)Readable.fromWeb(response.body).pipe(res);else res.end();
   }catch{if(!res.headersSent)res.writeHead(503,{'Cache-Control':'no-store'});res.end();}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  origin='https://127.0.0.1:'+server.address().port;
  return {origin,cert,accounts,db,sqlite,close:async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));sqlite.close();rmSync(temp,{recursive:true,force:true});}};
 }catch(error){server?.close();sqlite.close();rmSync(temp,{recursive:true,force:true});throw error;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const local=await startLocalPreview();
 console.log('Loopback synthetic preview:',local.origin+'/staff/login');
 console.log('Ephemeral demo credentials, valid only for this local process:');
 for(const {email,key} of Object.values(local.accounts))console.log(email,key);
 const close=async()=>{await local.close();process.exit(0);};
 process.once('SIGINT',close);process.once('SIGTERM',close);
}

