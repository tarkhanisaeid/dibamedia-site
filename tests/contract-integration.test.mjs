import test from 'node:test';
import assert from 'node:assert/strict';
import {createContractFromOffer} from '../src/contract-integration.js';
import {activateContractRights} from '../src/contract-rights.js';
import {setup} from './d1-fixture.mjs';
import {transitionContract} from '../src/contract-lifecycle.js';
import {saveContractLegal} from '../src/contract-legal.js';
import {addContractDocument} from '../src/contract-documents.js';
const actor={role:'admin',email:'test-admin'};
const id='12345678-1234-4234-8234-123456789abc';
test('contract review requires legal terms and signature requires document',async()=>{
 const {db,sql}=setup();
 try{
 sql.prepare("INSERT INTO crm_projects(id,title,market,asset,service,stage) VALUES(?, 'Project','both','animation','license','active')").run(id);
 sql.prepare("INSERT INTO crm_opportunities(id,project_id,title,market,kind,stage) VALUES(?,?,'Opportunity','both','licensing','won')").run(id,id);
 sql.prepare("INSERT INTO crm_contracts(id,opportunity_id,title,stage) VALUES(?,?,?,'draft')").run(id,id,'Test contract');
 const step=(from_stage,to_stage,revision,note='')=>transitionContract(db,{contract_id:id,from_stage,to_stage,revision:String(revision),note},actor);
 assert.equal((await step('draft','review',0)).saved,false);
 assert.equal((await saveContractLegal(db,{contract_id:id,revision:'-1',party_a:'A',party_b:'B',governing_law:'Test',terms_fa:'Terms',terms_en:''},actor)).saved,true);
 assert.equal((await step('draft','review',0)).saved,true);
 assert.equal((await step('review','signed',1)).saved,false);
 assert.equal((await addContractDocument(db,{contract_id:id,kind:'signed',title:'Signed test',reference:'private:test',version_label:'1'},actor)).saved,true);
 assert.equal((await step('review','signed',1)).saved,true);
 assert.equal((await step('review','signed',1)).saved,false);
 assert.equal(sql.prepare('SELECT count(*) n FROM crm_contract_events').get().n,2);
 assert.equal(sql.prepare('SELECT stage FROM crm_contracts WHERE id=?').get(id).stage,'signed');
 await assert.rejects(step('signed','cancelled',2),TypeError);
 }finally{sql.close();}
});

test('accepted offer creates exactly one contract with immutable source snapshot',async()=>{
 const {db,sql}=setup();
 try{
 sql.prepare("INSERT INTO crm_projects(id,title,market,asset,service,stage) VALUES(?, 'Project','both','animation','license','active')").run(id);
 sql.prepare("INSERT INTO crm_opportunities(id,project_id,title,market,kind,stage) VALUES(?,?,'Opportunity','both','licensing','won')").run(id,id);
 sql.prepare("INSERT INTO commercial_offers(id,opportunity_id,title,offer_type,currency,amount_minor,actor) VALUES(?,?,'Offer','license','USD',12345,'test')").run(id,id);
 assert.equal((await createContractFromOffer(db,id,actor)).saved,false);
 sql.prepare("UPDATE commercial_offers SET stage='accepted' WHERE id=?").run(id);
 const c=await createContractFromOffer(db,id,actor);
 assert.equal(c.saved,true);
 assert.equal((await createContractFromOffer(db,id,actor)).saved,false);
 assert.equal(sql.prepare('SELECT count(*) n FROM crm_contracts').get().n,1);
 assert.equal(JSON.parse(sql.prepare('SELECT terms_snapshot FROM crm_contract_offer_sources').get().terms_snapshot).amount_minor,12345);
 assert.equal((await activateContractRights(db,c.id,actor)).activated,0);
 await assert.rejects(createContractFromOffer(db,id,{role:'buyer'}),TypeError);
 }finally{sql.close();}
});

test('signed contract activates all linked rights or none when overlapping',async()=>{
 const {db,sql}=setup();
 try{
 sql.prepare("INSERT INTO crm_projects(id,title,market,asset,service,stage) VALUES(?,'Project','both','animation','license','active')").run(id);
 sql.prepare("INSERT INTO crm_opportunities(id,project_id,title,market,kind,stage) VALUES(?,?,'Opportunity','both','licensing','won')").run(id,id);
 sql.prepare("INSERT INTO commercial_offers(id,opportunity_id,title,offer_type,currency,amount_minor,actor,stage) VALUES(?,?,'Offer','license','USD',12345,'test','accepted')").run(id,id);
 const c=await createContractFromOffer(db,id,actor);
 sql.prepare("UPDATE crm_contracts SET stage='signed' WHERE id=?").run(c.id);
 sql.prepare("INSERT INTO ip_catalog(id,slug,category) VALUES(?,'test-ip','animation')").run(id);
 const grant=(territory,status)=>{const g=crypto.randomUUID();sql.prepare("INSERT INTO ip_rights_grants(id,ip_id,opportunity_id,right_type,territory,exclusivity,licensee,starts_on,ends_on,status,actor) VALUES(?,?,?,'digital',?,'exclusive','Test','2027-01-01','2028-01-01',?,'test')").run(g,id,id,territory,status);return g;};
 const a=grant('CN','draft'),b=grant('RU','draft'),conflict=grant('WORLD','active');
 for(const g of [a,b])sql.prepare("INSERT INTO commercial_offer_rights(offer_id,grant_id,actor) VALUES(?,?,'test')").run(id,g);
 assert.equal((await activateContractRights(db,c.id,actor)).activated,0);
 assert.equal(sql.prepare("SELECT count(*) n FROM ip_rights_grants WHERE status='draft'").get().n,2);
 sql.prepare("UPDATE ip_rights_grants SET status='ended' WHERE id=?").run(conflict);
 assert.equal((await activateContractRights(db,c.id,actor)).activated,2);
 assert.equal((await activateContractRights(db,c.id,actor)).activated,0);
 assert.equal(sql.prepare("SELECT count(*) n FROM ip_rights_grants WHERE status='active'").get().n,2);
 }finally{sql.close();}
});
