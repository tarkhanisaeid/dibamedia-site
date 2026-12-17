import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import worker from '../src/index.js';
import {setup} from './d1-fixture.mjs';
const {db,sql}=setup(),root=resolve('public');
for(const locale of ['fa','en'])for(const [category,title,body,status] of [
 ['membership',locale==='fa'?'نمونه عضویت':'Membership sample',locale==='fa'?'همکاری آزمایشی':'Sample cooperation','published'],
 ['rights',locale==='fa'?'نمونه حقوق':'Rights sample','UniqueRightsToken','published'],
 ['other','PrivateDraftToken','PrivateDraftToken','draft']
])sql.prepare("INSERT INTO consortium_documents(id,category,locale,title,body,version,status,actor,published_at) VALUES(?,?,?,?,?,1,?,'test',CURRENT_TIMESTAMP)").run('fixture-'+locale+'-'+category,category,locale,title,body,status);
const types={'.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.js':'text/javascript','.css':'text/css','.html':'text/html'};
const env={CMS_DB:db,ASSETS:{async fetch(req){const p=resolve(root,'.'+new URL(req.url).pathname);if(!p.startsWith(root+'/'))return new Response('Not found',{status:404});try{return new Response(await readFile(p),{headers:{'Content-Type':types[extname(p)]||'application/octet-stream'}});}catch{return new Response('Not found',{status:404});}}}};
createServer(async(req,res)=>{try{if(req.method!=='GET'||/^\/(admin|buyer|portal|track|apply)(\/|$)/.test(req.url)){res.writeHead(403);return res.end('Preview only');}const response=await worker.fetch(new Request('http://127.0.0.1:8787'+req.url),env);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));}catch(e){res.writeHead(500);res.end(String(e));}}).listen(8787,'127.0.0.1');
