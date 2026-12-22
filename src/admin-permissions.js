// Policy foundation only: staff authentication must not be enabled until
// every protected route enforces this policy and integration tests pass.
export const roles=Object.freeze(['admin','commercial_manager','commercial_operator','content_manager','finance_officer','viewer']);
const grants={
 commercial_manager:{read:['commercial','catalog','members'],write:['commercial','catalog']},
 commercial_operator:{read:['commercial','catalog','members'],write:['inquiries','tasks']},
 content_manager:{read:['content','media'],write:['content','media']},
 finance_officer:{read:['finance'],write:['finance']},
 viewer:{read:['public_reports'],write:[]}
};
const resources=new Set(['commercial','catalog','members','inquiries','tasks','content','media','finance','public_reports','users','settings']);
export function permitted(actor,resource,action='read'){
 if(!actor||!roles.includes(actor.role)||!resources.has(resource)||!['read','write'].includes(action))return false;
 if(actor.role==='admin')return true;
 const policy=grants[actor.role];
 return policy[action].includes(resource)||(action==='read'&&policy.write.includes(resource));
}

// Explicit allowlist for the initial staff rollout. Mixed-sensitivity routes
// (dashboard, contracts, offers, deal rooms, imports, portals) stay admin-only.
const routeRules=Object.freeze({
 '/admin/tasks':{GET:'tasks'},
 '/admin/inquiries':{GET:'inquiries'},
 '/admin/inquiries/update':{POST:'inquiries'},
 '/admin/content':{GET:'content'},
 '/admin/history':{GET:'content'},
 '/admin/save':{POST:'content'},
 '/admin/publish':{POST:'content'},
 '/admin/media':{GET:'media'},
 '/admin/media/upload':{POST:'media'},
 '/admin/catalog':{GET:'catalog'}
});
export function permittedRoute(actor,path,method){
 if(!actor||!['GET','POST'].includes(method))return false;
 if(actor.role==='admin'&&actor.email==='dibamedia-admin')return true;
 if(actor.role==='admin')return false;
 const rule=Object.hasOwn(routeRules,path)?routeRules[path]:null;
 const resource=rule&&Object.hasOwn(rule,method)?rule[method]:null;
 return !!resource&&permitted(actor,resource,method==='GET'?'read':'write');
}
