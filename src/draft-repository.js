import {validateContent} from './content-schema.js';
export async function saveDraft(db,{locale,section,value,revision,actor}){
 if(!['fa','en'].includes(locale)||!Number.isSafeInteger(revision)||revision<0) throw new TypeError('Invalid draft metadata');
 if(!actor||!['admin','editor'].includes(actor.role)||typeof actor.email!=='string') throw new Error('Forbidden');
 const draft=JSON.stringify(validateContent(section,value));
 const id=locale+':'+section;
 const result=await db.prepare(`INSERT INTO content(id,locale,section,draft,revision)
 SELECT ?,?,?,?,1 WHERE ?=0 OR EXISTS(SELECT 1 FROM content WHERE locale=? AND section=?)
 ON CONFLICT(locale,section) DO UPDATE SET draft=excluded.draft,revision=content.revision+1,updated_at=CURRENT_TIMESTAMP
 WHERE content.revision=?`).bind(id,locale,section,draft,revision,locale,section,revision).run();
 return {saved:result.meta.changes===1};
}
