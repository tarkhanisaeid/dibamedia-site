import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './d1-fixture.mjs';
import {createInstallment,recordPayment,reversePayment,listInstallments} from '../src/contract-finance.js';
import {financeDashboard} from '../src/finance-dashboard.js';
const actor={role:'admin',email:'test-admin'};
const id='12345678-1234-4234-8234-123456789abc';
test('finance ledger validates payments and retains reversed records',async()=>{
 const {db,sql}=setup();
 try{
 sql.prepare("INSERT INTO crm_projects(id,title,market,asset,service,stage) VALUES(?,'Project','both','animation','license','active')").run(id);
 sql.prepare("INSERT INTO crm_opportunities(id,project_id,title,market,kind,stage) VALUES(?,?,'Opportunity','both','licensing','won')").run(id,id);
 sql.prepare("INSERT INTO crm_contracts(id,opportunity_id,title,stage) VALUES(?,?,?,'signed')").run(id,id,'Test contract');
 const d={contract_id:id,title:'Installment',direction:'receivable',currency:'USD',amount_minor:'10000',due_on:'2000-01-01'};
 await assert.rejects(createInstallment(db,{...d,amount_minor:'1.5'},actor),TypeError);
 await assert.rejects(createInstallment(db,d,{role:'buyer'}),TypeError);
 const i=await createInstallment(db,d,actor);assert.equal(i.saved,true);
 const p={installment_id:i.id,amount_minor:'4000',paid_on:'2000-01-01',method:'bank',reference:'receipt-1'};
 const first=await recordPayment(db,p,actor);assert.equal(first.saved,true);
 assert.equal((await recordPayment(db,p,actor)).saved,false);
 assert.equal((await recordPayment(db,{...p,reference:'receipt-2',amount_minor:'6001'},actor)).saved,false);
 let rows=await listInstallments(db,id,actor);assert.equal(rows[0].remaining_minor,6000);assert.equal(rows[0].status,'overdue');
 await assert.rejects(reversePayment(db,{payment_id:first.id,reason:''},actor),TypeError);
 assert.equal((await reversePayment(db,{payment_id:first.id,reason:'Correction'},actor)).saved,true);
 assert.equal((await reversePayment(db,{payment_id:first.id,reason:'Correction'},actor)).saved,false);
 assert.equal(sql.prepare('SELECT count(*) n FROM crm_contract_payments').get().n,1);
 rows=await listInstallments(db,id,actor);assert.equal(rows[0].remaining_minor,10000);
 assert.equal((await recordPayment(db,{...p,reference:'receipt-3',amount_minor:'10000'},actor)).saved,true);
 assert.equal((await listInstallments(db,id,actor))[0].status,'paid');
 assert.match(await financeDashboard(db,actor),/USD/);
 await assert.rejects(financeDashboard(db,{role:'buyer'}),TypeError);
 }finally{sql.close();}
});
