import { admin } from './admin.js';
import { renderContent } from './render-content.js';
export default {
 async fetch(request,env){
  const path=new URL(request.url).pathname;
  if(path==='/admin'||path.startsWith('/admin/')) return admin(request,env);
  const response=await env.ASSETS.fetch(request);
  if(request.method==='GET' && (path==='/'||path==='/en/')) return renderContent(response,env.CMS_DB,path==='/'?'fa':'en');
  return response;
 }
};
