import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './d1-fixture.mjs';
import {memberRevenue} from '../src/member-revenue.js';
test('member revenue is scoped to verified partner and live session',async()=>{
 const {db,sql}=setup();
 try{
 const a=crypto.randomUUID(),b=crypto.randomUUID(),c=crypto.randomUUID(),plan=crypto.randomUUID(),i=crypto.randomUUID(),p=crypto.randomUUID();
 sql.prepare("INSERT INTO crm_projects(id,title,market,asset,service,stage) VALUES(?,'Project','both','animation','license','active')").run(c);
 sql.prepare("INSERT INTO crm_opportunities(id,project_id,title,market,kind,stage) VALUES(?,?,'Opportunity','both','licensing','won')").run(c,c);
 sql.prepare("INSERT INTO crm_contracts(id,opportunity_id,title,stage) VALUES(?,?,?,'signed')").run(c,c,'Contract');
 sql.prepare("INSERT INTO crm_revenue_plans(id,contract_id,version,status,actor) VALUES(?,?,1,'active','test')").run(plan,c);
 sql.prepare("INSERT INTO crm_contract_installments(id,contract_id,title,direction,currency,amount_minor,due_on,actor) VALUES(?,?,'Income','receivable','USD',10000,'2000-01-01','test')").run(i,c);
 sql.prepare("INSERT INTO crm_contract_payments(id,installment_id,amount_minor,paid_on,method,reference,actor) VALUES(?,?,10000,'2000-01-01','bank','receipt','test')").run(p,i);
 for(const [id,session,amount] of [[a,'session-a',1234],[b,'session-b',8766]]){
 sql.prepare("INSERT INTO crm_partners(id,title,kind,market,stage) VALUES(?,?,'studio','both','active')").run(id,id);
 sql.prepare("INSERT INTO member_profiles(partner_id,slug,membership_status,draft) VALUES(?,?,'active','{}')").run(id,id);
 sql.prepare("INSERT INTO portal_accounts(partner_id,credential_hash,session_hash,expires) VALUES(?,?,?,?)").run(id,id,session,Math.floor(Date.now()/1000)+3600);
 sql.prepare("INSERT INTO crm_revenue_shares(id,plan_id,beneficiary,partner_id,role,share_bps,actor) VALUES(?,?,?,?,'owner',?,'test')").run(id,plan,id,id,amount);
 sql.prepare("INSERT INTO crm_revenue_allocations(id,payment_id,share_id,currency,amount_minor,actor) VALUES(?,?,?,'USD',?,'test')").run(id,p,id,amount);
 }
 const own=await memberRevenue(db,{partner_id:a,session:'session-a'});assert.match(own,/1234/);assert.doesNotMatch(own,/8766/);
 const other=await memberRevenue(db,{partner_id:b,session:'session-b'});assert.match(other,/8766/);assert.doesNotMatch(other,/1234/);
 const forged=await memberRevenue(db,{partner_id:b,session:'session-a'});assert.doesNotMatch(forged,/1234|8766/);
 sql.prepare('UPDATE portal_accounts SET enabled=0 WHERE partner_id=?').run(a);
 assert.doesNotMatch(await memberRevenue(db,{partner_id:a,session:'session-a'}),/1234/);
 }finally{sql.close();}
});
