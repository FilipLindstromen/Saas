import { createHash } from 'node:crypto';
import { put, get, list } from '@vercel/blob';
const valid = value => /^[a-f0-9-]{36}$/.test(value || '');
async function read(path) { const result = await get(path, { access:'private', useCache:false }); return result ? JSON.parse(await new Response(result.stream).text()) : null; }
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  const reply = (code,value) => res.status(code).json(value);
  const key = req.headers['x-folio-library'];
  if (!/^[a-f0-9]{64}$/.test(key || '')) return reply(401,{error:'A valid library access code is required.'});
  const prefix = 'libraries/' + createHash('sha256').update(key).digest('hex') + '/';
  const query = new URL(req.url,'https://folio.local').searchParams;
  const id = query.get('id');
  try {
    if(req.method === 'GET' && !id) {
      const portfolios=[]; let cursor;
      do { const page=await list({prefix:prefix+'records/',cursor,limit:1000}); for(const blob of page.blobs) { const record=await read(blob.pathname); if(record) portfolios.push(record); } cursor=page.hasMore?page.cursor:undefined; } while(cursor);
      return reply(200,{portfolios:portfolios.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))});
    }
    if(!valid(id)) return reply(400,{error:'Invalid portfolio ID.'});
    const path = prefix+'records/'+id+'.json';
    if(req.method === 'GET') {
      const record=await read(path); if(!record)return reply(404,{error:'Portfolio not found.'});
      const part=query.get('part');
      if(part!==null) { const n=Number(part); if(!Number.isInteger(n)||n<0||n>=record.parts)return reply(400,{error:'Invalid part.'}); return reply(200,await read(prefix+'data/'+id+'/'+record.version+'/'+n+'.json')); }
      return reply(200,record);
    }
    if(req.method !== 'POST')return reply(405,{error:'Method not allowed.'});
    const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
    if(!body||!valid(body.version))return reply(400,{error:'Invalid save version.'});
    const part=query.get('part');
    if(part!==null) {
      const n=Number(part); if(!Number.isInteger(n)||n<0||n>=100||typeof body.data!=='string'||body.data.length>1500000)return reply(400,{error:'Invalid portfolio part.'});
      await put(prefix+'data/'+id+'/'+body.version+'/'+n+'.json',JSON.stringify({data:body.data}),{access:'private',addRandomSuffix:false,contentType:'application/json'});
      return reply(200,{saved:true});
    }
    if(typeof body.name!=='string'||!body.name.trim()||body.name.length>100||!Number.isInteger(body.parts)||body.parts<1||body.parts>100)return reply(400,{error:'Enter a portfolio name (up to 100 characters).'});
    for(let n=0;n<body.parts;n++)if(!await read(prefix+'data/'+id+'/'+body.version+'/'+n+'.json'))return reply(400,{error:'Upload incomplete. Please save again.'});
    const record={id,name:body.name.trim(),version:body.version,parts:body.parts,updatedAt:new Date().toISOString()};
    await put(path,JSON.stringify(record),{access:'private',addRandomSuffix:false,allowOverwrite:true,contentType:'application/json'});
    return reply(200,record);
  } catch(error) { console.error('Portfolio storage failed',error.name); return reply(503,{error:'Server storage is unavailable. Your browser draft is safe; please retry.'}); }
}
