import { admin } from './admin.js';
import { renderContent } from './render-content.js';
export default {
 async fetch(request,env){
  const path=new URL(request.url).pathname;
  if(path==='/admin'||path.startsWith('/admin/')) return admin(request,env);
  const dynamic=request.method==='GET' && (path==='/'||path==='/en/');
  // Asset validators do not represent the current D1 content version.
  let assetRequest=request;
  if(dynamic && env.CMS_DB){
    const headers=new Headers(request.headers);
    headers.delete('if-none-match');
    headers.delete('if-modified-since');
    assetRequest=new Request(request,{headers});
  }
  const response=await env.ASSETS.fetch(assetRequest);
  if(dynamic) return renderContent(response,env.CMS_DB,path==='/'?'fa':'en');
  return response;
 }
};
