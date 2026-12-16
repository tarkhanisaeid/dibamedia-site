import {buyer} from './buyer.js';
import {portal} from './portal.js';
import {memberPage} from './members.js';
import {activityPage} from './activity.js';
import {catalogPage} from './catalog.js';
import {visitorRoutes,visitorPath} from './visitor-copy.js';
import {publicPage,inquiryResult,visitorPage} from './public-site.js';
import {tracking} from './tracking.js';
import {submitInquiry} from './operations.js';
import {serveMedia} from './media.js';
import { admin } from './admin.js';
import { renderContent } from './render-content.js';
export default {
 async fetch(request,env){
  const path=new URL(request.url).pathname;
  if(request.method==='GET'&&['/index.html','/fa','/fa/','/en/index.html','/en'].includes(path)){const target=new URL(request.url);target.pathname=path.startsWith('/en')?'/en/':'/';return Response.redirect(target,301);}
  if(path==='/robots.txt'&&request.method==='GET')return new Response('User-agent: *\nDisallow: /admin\nDisallow: /portal\nDisallow: /buyer\nDisallow: /apply\nDisallow: /track\nSitemap: https://dibamedia-site.tarkhani-saeid.workers.dev/sitemap.xml\n',{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'public, max-age=3600'}});
  if(path==='/sitemap.xml'&&request.method==='GET')return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://dibamedia-site.tarkhani-saeid.workers.dev/</loc></url><url><loc>https://dibamedia-site.tarkhani-saeid.workers.dev/en/</loc></url><url><loc>https://dibamedia-site.tarkhani-saeid.workers.dev/catalog/</loc></url><url><loc>https://dibamedia-site.tarkhani-saeid.workers.dev/en/catalog/</loc></url><url><loc>https://dibamedia-site.tarkhani-saeid.workers.dev/members/</loc></url><url><loc>https://dibamedia-site.tarkhani-saeid.workers.dev/en/members/</loc></url><url><loc>https://dibamedia-site.tarkhani-saeid.workers.dev/activity/</loc></url><url><loc>https://dibamedia-site.tarkhani-saeid.workers.dev/en/activity/</loc></url>'+visitorRoutes.flatMap(r=>['fa','en'].map(l=>'<url><loc>https://dibamedia-site.tarkhani-saeid.workers.dev'+visitorPath(l,r[0])+'</loc></url>')).join('')+'</urlset>',{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public, max-age=3600'}});
  const visitorMatch=path.match(/^\/(en\/)?visitors\/([a-z]+)\/?$/);
  if(visitorMatch){
   if(request.method!=='GET')return new Response('Method not allowed',{status:405,headers:{Allow:'GET'}});
   const locale=visitorMatch[1]?'en':'fa',id=visitorMatch[2];
   if(!visitorRoutes.some(r=>r[0]===id))return new Response('Not found',{status:404});
   if(!path.endsWith('/'))return Response.redirect(new URL(visitorPath(locale,id),request.url),301);
   try{const ip=new URL(request.url).searchParams.get('ip');const work=id==='buyer'&&ip&&/^[a-z0-9-]{1,100}$/.test(ip)?await env.CMS_DB.prepare("SELECT slug,title_fa,title_en FROM ip_catalog WHERE slug=? AND status='published'").bind(ip).first():null;return await visitorPage(env.CMS_DB,locale,id,{work});}catch{return new Response('Temporarily unavailable',{status:503,headers:{'Cache-Control':'no-store'}});}
  }
  const catalogMatch=path.match(/^\/(en\/)?catalog(?:\/([a-z0-9]+(?:-[a-z0-9]+)*))?\/?$/);
  if(catalogMatch){
   if(request.method!=='GET')return new Response('Method not allowed',{status:405,headers:{Allow:'GET'}});
   if(!path.endsWith('/')){const u=new URL(request.url);u.pathname+='/';return Response.redirect(u,301);}
   try{return await catalogPage(env.CMS_DB,catalogMatch[1]?'en':'fa',new URL(request.url),catalogMatch[2]);}catch(e){return new Response(e instanceof TypeError?'Invalid filters':'Temporarily unavailable',{status:e instanceof TypeError?400:503,headers:{'Cache-Control':'no-store'}});}
  }
  const memberMatch=path.match(/^\/(en\/)?members(?:\/([a-z0-9]+(?:-[a-z0-9]+)*))?\/?$/);
  if(memberMatch){
   if(request.method!=='GET')return new Response('Method not allowed',{status:405,headers:{Allow:'GET'}});
   if(!path.endsWith('/')){const u=new URL(request.url);u.pathname+='/';return Response.redirect(u,301);}
   try{return await memberPage(env.CMS_DB,memberMatch[1]?'en':'fa',new URL(request.url),memberMatch[2]);}catch(e){return new Response(e instanceof TypeError?'Invalid filters':'Temporarily unavailable',{status:e instanceof TypeError?400:503,headers:{'Cache-Control':'no-store'}});}
  }
  const activityMatch=path.match(/^\/(en\/)?activity(?:\/([a-f0-9-]{36}))?\/?$/);
  if(activityMatch){
   if(request.method!=='GET')return new Response('Method not allowed',{status:405,headers:{Allow:'GET'}});
   if(!path.endsWith('/')){const u=new URL(request.url);u.pathname+='/';return Response.redirect(u,301);}
   try{return await activityPage(env.CMS_DB,activityMatch[1]?'en':'fa',new URL(request.url),activityMatch[2]);}catch(e){return new Response(e instanceof TypeError?'Invalid filters':'Temporarily unavailable',{status:e instanceof TypeError?400:503,headers:{'Cache-Control':'no-store'}});}
  }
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
  if(path==='/buyer'||path.startsWith('/buyer/'))return buyer(request,env);
  if(path==='/portal'||path.startsWith('/portal/'))return portal(request,env);
  if(path==='/admin'||path.startsWith('/admin/')) return admin(request,env);
  const hubMatch=path.match(/^\/(en\/)?(about|documents|membership|opportunities|services|markets)\/?$/);
  if(hubMatch){
   if(request.method!=='GET')return new Response('Method not allowed',{status:405});
   if(!path.endsWith('/')){const u=new URL(request.url);u.pathname+='/';return Response.redirect(u,301);}
   const locale=hubMatch[1]?'en':'fa';
   return renderContent(await publicPage(env.CMS_DB,locale,{page:hubMatch[2]}),env.CMS_DB,locale);
  }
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
