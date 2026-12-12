import { validateContent, sectionSchema } from './content-schema.js';

function check({locale, section, revision, actor}, roles) {
  if (!['fa','en'].includes(locale) || !sectionSchema.some(s=>s.id===section) ||
      !Number.isSafeInteger(revision) || revision<0 || revision>=Number.MAX_SAFE_INTEGER)
    throw new TypeError('Invalid content metadata');
  if (!actor || !roles.includes(actor.role) || typeof actor.email!=='string' || !actor.email)
    throw new Error('Forbidden');
}

// Snapshot the complete state at the baseline and after every mutation. All
// statements share one D1 atomic batch. Each is guarded by the same revision.
async function commit(db, args, {action, draft, create=false}) {
  const {locale,section,revision,actor} = args;
  const key = [locale,section,revision];
  const where = 'locale=? AND section=? AND revision=?';
  const statements = [];
  if (create && revision===0) {
    statements.push(db.prepare(`INSERT INTO content(id,locale,section,draft,revision)
      SELECT ?,?,?, '{}',0
      WHERE NOT EXISTS(SELECT 1 FROM content WHERE locale=? AND section=?)`)
      .bind(locale+':'+section,locale,section,locale,section));
  }
  statements.push(db.prepare(`INSERT INTO revisions(content_id,revision,snapshot,actor)
    SELECT id,revision,json_object('draft',json(draft),'published',json(published),'action','baseline'),?
    FROM content WHERE ${where}
    AND NOT EXISTS(SELECT 1 FROM revisions WHERE content_id=content.id AND revision=content.revision)`)
    .bind(actor.email,...key));
  const publishing = action==='publish';
  const nextDraft = publishing ? 'draft' : '?';
  const nextPublished = publishing ? 'draft' : 'published';
  statements.push(db.prepare(`INSERT INTO revisions(content_id,revision,snapshot,actor)
    SELECT id,revision+1,json_object('draft',json(${nextDraft}),'published',json(${nextPublished}),'action',?),?
    FROM content WHERE ${where}`)
    .bind(...(publishing?[]:[draft]),action,actor.email,...key));
  statements.push(db.prepare(`INSERT INTO audit_log(actor,action,target)
    SELECT ?,?,id FROM content WHERE ${where}`).bind(actor.email,action,...key));
  const update = publishing ? 'published=draft' : 'draft=?';
  statements.push(db.prepare(`UPDATE content SET ${update},revision=revision+1,updated_at=CURRENT_TIMESTAMP
    WHERE ${where}`).bind(...(publishing?[]:[draft]),...key));
  const results = await db.batch(statements);
  if (results.some(r=>r.success===false)) throw new Error('Content transaction failed');
  return {saved:results.at(-1).meta.changes===1};
}

export async function saveDraftRevision(db,args) {
  check(args,['admin','editor']);
  const draft=JSON.stringify(validateContent(args.section,args.value));
  return commit(db,args,{action:'save_draft',draft,create:true});
}

export async function publishContent(db,args) {
  check(args,['admin']);
  const row=await db.prepare('SELECT draft FROM content WHERE locale=? AND section=? AND revision=?')
    .bind(args.locale,args.section,args.revision).first();
  if (!row) return {saved:false};
  // Reject malformed legacy content before exposing it to public readers.
  validateContent(args.section,JSON.parse(row.draft));
  return commit(db,args,{action:'publish'});
}

export async function restoreRevision(db,args) {
  check(args,['admin']);
  if (!Number.isSafeInteger(args.targetRevision) || args.targetRevision<0 || args.targetRevision>=args.revision)
    throw new TypeError('Invalid target revision');
  const row=await db.prepare(`SELECT r.snapshot FROM revisions r JOIN content c ON c.id=r.content_id
    WHERE c.locale=? AND c.section=? AND r.revision=?`)
    .bind(args.locale,args.section,args.targetRevision).first();
  if (!row) return {saved:false};
  const snapshot=JSON.parse(row.snapshot);
  const draft=JSON.stringify(validateContent(args.section,snapshot.draft));
  // Restore into a NEW draft revision; publishing remains a separate action.
  return commit(db,args,{action:'restore_draft',draft});
}

export async function listRevisions(db,{locale,section,actor,before=Number.MAX_SAFE_INTEGER}) {
  check({locale,section,revision:0,actor},['admin','editor','author']);
  if (!Number.isSafeInteger(before) || before<0) throw new TypeError('Invalid cursor');
  const {results}=await db.prepare(`SELECT r.revision,r.snapshot,r.actor,r.created_at
    FROM revisions r JOIN content c ON c.id=r.content_id
    WHERE c.locale=? AND c.section=? AND r.revision<?
    ORDER BY r.revision DESC LIMIT 30`).bind(locale,section,before).all();
  return results.map(({snapshot,...row})=>({...row,snapshot:JSON.parse(snapshot)}));
}
