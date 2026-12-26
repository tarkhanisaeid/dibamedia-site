// RC3.14.2: offline SQL generator; never connects to a remote database.
import {staffSchema} from '../src/admin-accounts-schema.js';
import {staffWorkSchema} from '../src/staff-work-schema.js';
import {syntheticDashboardSql} from './staff-local.mjs';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export function assertTarget(name,id){
 if(name!=='dibamedia-staging-db'||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id||''))||id.toLowerCase()==='7d38f4c1-42a1-45a8-b36a-0e9a9c908e4a')throw Error('Unsafe staging target');
}
const quote=s=>"'"+String(s).replaceAll("'","''")+"'";
export function generateSeed(){
 const accounts=[];
 const sql=[...staffSchema,...staffWorkSchema,syntheticDashboardSql.trim().replace(/;$/,'')];
 for(const [name,role] of [['manager','commercial_manager'],['manager2','commercial_manager'],['operator','commercial_operator'],['operator2','commercial_operator'],['content','content_manager'],['finance','finance_officer'],['viewer','viewer']]){
  const id=randomUUID(),email=name+'@example.invalid',key=randomBytes(32).toString('hex');
  const digest=createHash('sha256').update(key).digest('hex');
  accounts.push({id,email,role,key});
  sql.push("INSERT INTO admin_staff(id,email,display_name,role,status,credential_digest) VALUES("+[id,email,'Synthetic '+name,role,'active',digest].map(quote).join(',')+")");
 }
 return {sql:sql.join(';\n')+';\n',accounts};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [name,id,sqlPath,keyPath]=process.argv.slice(2);
 assertTarget(name,id);
 if(!sqlPath||!keyPath||sqlPath===keyPath)throw Error('Separate output paths required');
 const seed=generateSeed();
 writeFileSync(sqlPath,seed.sql,{mode:0o600,flag:'wx'});
 writeFileSync(keyPath,JSON.stringify(seed.accounts,null,2),{mode:0o600,flag:'wx'});
}
