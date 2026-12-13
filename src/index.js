import {publicPage,inquiryResult} from './public-site.js';
import {tracking} from './tracking.js';
import {submitInquiry} from './operations.js';
import {serveMedia} from './media.js';
import { admin } from './admin.js';
import { renderContent } from './render-content.js';
export default {
 async fetch(request,env){
  const path=new URL(request.url).pathname;
  if(request.method==='GET'&&['/index.html','/fa','/fa/','/en/index.html','/en'].includes(path)){const target=new URL(request.url);target.pathname=path.startsWith('/en')?'/en/':'/';return Response.redirect(target,301);}
  if(path==='/robots.txt'&&request.method==='GET')return new Response('User-agent: *\nDisallow: /admin\nDisallow: /apply\nDisallow: /track\nSitemap: https://dibamedia-site.tarkhani-saeid.workers.dev/sitemap.xml\n',{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'public, max-age=3600'}});
  if(path==='/sitemap.xml'&&request.method==='GET')return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://dibamedia-site.tarkhani-saeid.workers.dev/</loc></url><url><loc>https://dibamedia-site.tarkhani-saeid.workers.dev/en/</loc></url></urlset>',{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public, max-age=3600'}});
  if(path==='/track')return tracking(request,env);
  if(path==='/apply'){
   const locale=new URL(request.url).searchParams.get('lang')==='en'?'en':'fa';
   if(request.method!=='POST')return new Response('Method not allowed',{status:405,headers:{Allow:'POST'}});
   try{const result=await submitInquiry(request,env);return inquiryResult(result.locale,result);}catch(e){return inquiryResult(locale,{ok:false,status:e instanceof TypeError?400:503});}
  }
  if(path.startsWith('/media/')){
   if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
   try{return await serveMedia(env.CMS_DB,path.slice(7),false,request.method==='HEAD');}catch{return new Response('Temporarily unavailable',{status:503,headers:{'Cache-Control':'no-store'}});}
  }
  if(path==='/admin'||path.startsWith('/admin/')) return admin(request,env);
  const dynamic=request.method==='GET' && (path==='/'||path==='/en/');
  if(dynamic&&env.CMS_DB){
    const locale=path==='/'?'fa':'en';
    return renderContent(await publicPage(env.CMS_DB,locale,{visitor:new URL(request.url).searchParams.get('visitor')}),env.CMS_DB,locale);
  }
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
