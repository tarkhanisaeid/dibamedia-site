import {serveMedia} from './media.js';
import { admin } from './admin.js';
import { renderContent } from './render-content.js';
export default {
 async fetch(request,env){
  const path=new URL(request.url).pathname;
  if(path.startsWith('/media/')){
   if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
   try{return await serveMedia(env.CMS_DB,path.slice(7),false,request.method==='HEAD');}catch{return new Response('Temporarily unavailable',{status:503,headers:{'Cache-Control':'no-store'}});}
  }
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
