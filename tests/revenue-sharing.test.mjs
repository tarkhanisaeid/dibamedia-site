import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './d1-fixture.mjs';
import {createRevenuePlan,addRevenueShare,activateRevenuePlan,allocateRevenue,splitMinor} from '../src/revenue-sharing.js';
import {recordSettlement,reverseSettlement,revenueBalances} from '../src/revenue-settlements.js';
import {createInstallment,recordPayment,reversePayment} from '../src/contract-finance.js';
const actor={role:'admin',email:'test-admin'},id='12345678-1234-4234-8234-123456789abc';
test('exact rounding and financial ledger guards',async()=>{
 const {db,sql}=setup();
 try{
 sql.prepare("INSERT INTO crm_projects(id,title,market,asset,service,stage) VALUES(?,'Project','both','animation','license','active')").run(id);
 sql.prepare("INSERT INTO crm_opportunities(id,project_id,title,market,kind,stage) VALUES(?,?,'Opportunity','both','licensing','won')").run(id,id);
 sql.prepare("INSERT INTO crm_contracts(id,opportunity_id,title,stage) VALUES(?,?,?,'signed')").run(id,id,'Test contract');
 const plan=await createRevenuePlan(db,id,actor);assert.equal(plan.saved,true);
 const a=await addRevenueShare(db,{plan_id:plan.id,beneficiary:'Owner',role:'owner',share_bps:6000},actor);
 assert.equal(a.saved,true);assert.equal((await activateRevenuePlan(db,plan.id,actor)).saved,false);
 assert.equal((await addRevenueShare(db,{plan_id:plan.id,beneficiary:'Excess',role:'other',share_bps:4001},actor)).saved,false);
 assert.equal((await addRevenueShare(db,{plan_id:plan.id,beneficiary:'Diba',role:'dibamedia',share_bps:4000},actor)).saved,true);
 assert.equal((await activateRevenuePlan(db,plan.id,actor)).saved,true);
 const i=await createInstallment(db,{contract_id:id,title:'Income',direction:'receivable',currency:'USD',amount_minor:'10001',due_on:'2000-01-01'},actor);
 const p=await recordPayment(db,{installment_id:i.id,amount_minor:'10001',paid_on:'2000-01-01',method:'bank',reference:'receipt'},actor);
 assert.equal((await allocateRevenue(db,p.id,actor)).saved,true);
 assert.equal((await allocateRevenue(db,p.id,actor)).saved,false);
 assert.equal(sql.prepare('SELECT SUM(amount_minor) n FROM crm_revenue_allocations').get().n,10001);
 const d={share_id:a.id,currency:'USD',amount_minor:'1000',paid_on:'2000-01-01',reference:'settlement'};
 const t=await recordSettlement(db,d,actor);assert.equal(t.saved,true);
 assert.equal((await recordSettlement(db,d,actor)).saved,false);
 assert.equal((await recordSettlement(db,{...d,amount_minor:'99999',reference:'excess'},actor)).saved,false);
 await assert.rejects(recordSettlement(db,d,{role:'member'}),TypeError);
 assert.equal((await reversePayment(db,{payment_id:p.id,reason:'Correction'},actor)).saved,true);
 assert.equal((await revenueBalances(db,id,actor)).find(x=>x.share_id===a.id).balance,-1000);
 assert.equal((await reverseSettlement(db,{settlement_id:t.id,reason:'Correction'},actor)).saved,true);
 assert.equal((await revenueBalances(db,id,actor)).find(x=>x.share_id===a.id).balance,0);
 assert.equal(splitMinor(Number.MAX_SAFE_INTEGER,[{id:'a',share_bps:3333},{id:'b',share_bps:6667}]).reduce((s,x)=>s+x.amount_minor,0),Number.MAX_SAFE_INTEGER);
 }finally{sql.close();}
});
