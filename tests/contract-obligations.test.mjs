import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './d1-fixture.mjs';
import {createObligation,listObligations,transitionObligation} from '../src/contract-obligations.js';
import {transitionContract} from '../src/contract-lifecycle.js';
const actor={role:'admin',email:'test-admin'};
const id='12345678-1234-4234-8234-123456789abc';
test('open obligations block completion; evidence and revisions are enforced',async()=>{
 const {db,sql}=setup();
 try{
 sql.prepare("INSERT INTO crm_projects(id,title,market,asset,service,stage) VALUES(?,'Project','both','animation','license','active')").run(id);
 sql.prepare("INSERT INTO crm_opportunities(id,project_id,title,market,kind,stage) VALUES(?,?,'Opportunity','both','licensing','won')").run(id,id);
 sql.prepare("INSERT INTO crm_contracts(id,opportunity_id,title,stage) VALUES(?,?,?,'in_execution')").run(id,id,'Test contract');
 const data={contract_id:id,title:'Delivery',responsible_party:'party_a',kind:'delivery',due_on:'2000-01-01'};
 await assert.rejects(createObligation(db,{...data,due_on:'2026-02-30'},actor),TypeError);
 await assert.rejects(createObligation(db,data,{role:'buyer'}),TypeError);
 const o=await createObligation(db,data,actor);
 assert.equal(o.saved,true);
 assert.equal((await listObligations(db,id,actor))[0].overdue,1);
 const complete=()=>transitionContract(db,{contract_id:id,revision:'0',from_stage:'in_execution',to_stage:'completed',note:''},actor);
 assert.equal((await complete()).saved,false);
 const step={id:o.id,revision:'0',from_status:'pending',to_status:'fulfilled'};
 await assert.rejects(transitionObligation(db,step,actor),TypeError);
 await assert.rejects(transitionObligation(db,{...step,to_status:'waived'},actor),TypeError);
 assert.equal((await transitionObligation(db,{...step,evidence_reference:'test:receipt'},actor)).saved,true);
 assert.equal((await transitionObligation(db,{...step,evidence_reference:'test:receipt'},actor)).saved,false);
 assert.equal(sql.prepare('SELECT count(*) n FROM crm_contract_obligation_events').get().n,1);
 assert.equal((await complete()).saved,true);
 assert.equal((await createObligation(db,data,actor)).saved,false);
 }finally{sql.close();}
});
