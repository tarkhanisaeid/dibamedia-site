// Preview work records are separate from CRM. No implicit access to any CRM
// table, even if a task title or identifier resembles an existing record.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DIGEST=/^[a-f0-9]{64}$/;
export const validWorkId=id=>typeof id==='string'&&UUID.test(id);
export const canUseWork=user=>!!user&&['commercial_manager','commercial_operator'].includes(user.role);
function validUser(user){
 return canUseWork(user)&&validWorkId(user.id)&&typeof user.sessionDigest==='string'&&DIGEST.test(user.sessionDigest);
}
// Recheck the current session and role in EVERY read/write query. No trust in
// role, assignee, creator or account status submitted by the browser.
const live="EXISTS (SELECT 1 FROM admin_staff_sessions s JOIN admin_staff a ON a.id=s.staff_id WHERE s.token_digest=? AND s.staff_id=? AND s.revoked_at IS NULL AND datetime(s.expires_at)>CURRENT_TIMESTAMP AND a.status='active' AND a.role=?)";
const liveArgs=u=>[u.sessionDigest,u.id,u.role];
const scope=u=>u.role==='commercial_manager'?'w.created_by=?':'w.assigned_to=?';
const scopedArgs=u=>[...liveArgs(u),u.id];
const fields="w.id,w.kind,w.title,w.stage,w.revision,w.updated_at";
const activeOperator="EXISTS (SELECT 1 FROM admin_staff a WHERE a.id=? AND a.status='active' AND a.role='commercial_operator')";
const deny=()=>({changed:false});
const text=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.trim().length<=max?value.trim():null;
function revision(value){
 if(typeof value!=='string'||!/^([1-9]\d*)$/.test(value)||!Number.isSafeInteger(Number(value)))return null;
 return Number(value);
}
// Personal dashboard counts use the same live-session and row scope as the work list.
export async function workSummary(db,user){
 if(!validUser(user))return null;
 const rows=(await db.prepare("SELECT w.stage, COUNT(*) n FROM staff_work_items w WHERE "+live+" AND "+scope(user)+" GROUP BY w.stage").bind(...scopedArgs(user)).all()).results;
 const summary={assigned:0,in_progress:0,submitted:0,approved:0};
 for(const row of rows){
  if(!Object.hasOwn(summary,row.stage)||!Number.isSafeInteger(row.n)||row.n<0)throw new Error('Invalid aggregate');
  summary[row.stage]=row.n;
 }
 return summary;
}
export async function listWork(db,user){
 if(!validUser(user))return [];
 const r=await db.prepare("SELECT "+fields+" FROM staff_work_items w WHERE "+live+" AND "+scope(user)+" ORDER BY w.updated_at DESC,w.id LIMIT 100").bind(...scopedArgs(user)).all();
 return r.results;
}
export async function workDetail(db,user,id){
 if(!validUser(user)||!validWorkId(id))return null;
 const manager=user.role==='commercial_manager';
 const row=await db.prepare("SELECT "+fields+",w.summary"+(manager?",w.assigned_to,a.display_name AS assignee_name,a.status AS assignee_status":"")+" FROM staff_work_items w "+(manager?"JOIN admin_staff a ON a.id=w.assigned_to ":"")+"WHERE w.id=? AND "+live+" AND "+scope(user)).bind(id,...scopedArgs(user)).first();
 if(!row)return null;
 // Operators see only their own actions or events directed to them; no email,
 // previous assignee, actor identifier, or other user's history in the response.
 const history=await db.prepare("SELECT e.action,e.to_stage,e.created_at FROM staff_work_events e JOIN staff_work_items w ON w.id=e.item_id WHERE w.id=? AND "+live+" AND "+scope(user)+(manager?"":" AND (e.actor_id=? OR e.to_assignee=?)")+" ORDER BY e.item_revision DESC LIMIT 50").bind(id,...scopedArgs(user),...(manager?[]:[user.id,user.id])).all();
 return {...row,history:history.results};
}
export async function assignableOperators(db,user){
 if(!validUser(user)||user.role!=='commercial_manager')return [];
 return (await db.prepare("SELECT id,display_name FROM admin_staff WHERE role='commercial_operator' AND status='active' AND "+live+" ORDER BY display_name,id LIMIT 200").bind(...liveArgs(user)).all()).results;
}
export async function createWork(db,user,input){
 if(!validUser(user)||user.role!=='commercial_manager')return deny();
 const title=text(input.title,120),summary=text(input.summary,500),kind=input.kind,assignee=input.assignee;
 if(!title||!summary||!['task','case'].includes(kind)||!validWorkId(assignee))return deny();
 const id=crypto.randomUUID(),event=crypto.randomUUID();
 const result=await db.batch([
  db.prepare("INSERT INTO staff_work_items(id,kind,title,summary,created_by,assigned_to) SELECT ?,?,?,?,?,? WHERE "+live+" AND "+activeOperator).bind(id,kind,title,summary,user.id,assignee,...liveArgs(user),assignee),
  db.prepare("INSERT INTO staff_work_events(id,item_id,actor_id,action,from_stage,to_stage,from_assignee,to_assignee,item_revision) SELECT ?,id,?,'create',NULL,stage,NULL,assigned_to,revision FROM staff_work_items WHERE id=?").bind(event,user.id,id)
 ]);
 return result[0]?.meta?.changes===1?{changed:true,id}:deny();
}
const transitions={
 start:{role:'commercial_operator',from:'assigned',to:'in_progress'},
 submit:{role:'commercial_operator',from:'in_progress',to:'submitted'},
 return:{role:'commercial_manager',from:'submitted',to:'assigned'},
 approve:{role:'commercial_manager',from:'submitted',to:'approved'}
};
export async function transitionWork(db,user,id,input){
 const rev=revision(input.revision),spec=Object.hasOwn(transitions,input.action)?transitions[input.action]:null;
 if(!validUser(user)||!validWorkId(id)||rev===null||!spec||spec.role!==user.role)return deny();
 const event=crypto.randomUUID();
 const result=await db.batch([
  db.prepare("INSERT INTO staff_work_events(id,item_id,actor_id,action,from_stage,to_stage,from_assignee,to_assignee,item_revision) SELECT ?,w.id,?,?,w.stage,?,w.assigned_to,w.assigned_to,w.revision+1 FROM staff_work_items w WHERE w.id=? AND w.revision=? AND w.stage=? AND "+live+" AND "+scope(user)).bind(event,user.id,input.action,spec.to,id,rev,spec.from,...scopedArgs(user)),
  db.prepare("UPDATE staff_work_items SET stage=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND EXISTS (SELECT 1 FROM staff_work_events WHERE id=? AND item_id=?)").bind(spec.to,id,rev,event,id)
 ]);
 return result[1]?.meta?.changes===1?{changed:true}:deny();
}
export async function reassignWork(db,user,id,input){
 const rev=revision(input.revision),assignee=input.assignee;
 if(!validUser(user)||user.role!=='commercial_manager'||!validWorkId(id)||rev===null||!validWorkId(assignee))return deny();
 const event=crypto.randomUUID();
 const result=await db.batch([
  db.prepare("INSERT INTO staff_work_events(id,item_id,actor_id,action,from_stage,to_stage,from_assignee,to_assignee,item_revision) SELECT ?,w.id,?,'reassign',w.stage,'assigned',w.assigned_to,?,w.revision+1 FROM staff_work_items w WHERE w.id=? AND w.revision=? AND w.stage IN ('assigned','in_progress') AND w.assigned_to<>? AND "+live+" AND "+scope(user)+" AND "+activeOperator).bind(event,user.id,assignee,id,rev,assignee,...scopedArgs(user),assignee),
  db.prepare("UPDATE staff_work_items SET assigned_to=?,stage='assigned',revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND EXISTS (SELECT 1 FROM staff_work_events WHERE id=? AND item_id=?)").bind(assignee,id,rev,event,id)
 ]);
 return result[1]?.meta?.changes===1?{changed:true}:deny();
}

