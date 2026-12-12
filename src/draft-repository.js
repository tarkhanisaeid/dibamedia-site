import { saveDraftRevision } from './revision-repository.js';

// Keep the original interface; all draft writes now also create history.
export async function saveDraft(db,args){
  return saveDraftRevision(db,args);
}
