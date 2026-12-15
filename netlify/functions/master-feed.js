'use strict';
// Sanitized published reference data only. Never proxy private Manager routes.
exports.createHandler=({env=process.env,fetcher=fetch}={})=>async event=>{
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',Vary:'Origin'};
  const reply=(statusCode,body)=>({statusCode,headers,body:JSON.stringify(body)});
  const origin=event.headers?.origin||event.headers?.Origin;
  if(origin){
    const own=new URL(event.rawUrl).origin,allowed=(env.ASPEC_PUBLIC_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean);
    if(origin!==own&&!allowed.includes(origin))return reply(403,{error:'This reference-data origin is not enabled.'});
    if(origin!==own)headers['Access-Control-Allow-Origin']=origin;
  }
  if(event.httpMethod!=='GET')return reply(405,{error:'Method not allowed.'});
  const base=env.ASPEC_MANAGER_URL,token=env.ASPEC_FEED_TOKEN;
  if(!base||!token||token.length<32)return reply(503,{error:'The published Master connection has not been configured.'});
  try{
    const url=new URL(base);if(url.protocol!=='https:')return reply(503,{error:'The manager URL must use HTTPS.'});
    const response=await fetcher(new URL('/api/feed?view=dashboard',url.origin),{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000),cache:'no-store',redirect:'error'});
    if(!response.ok){
      console.warn('[master-feed] Manager HTTP status',response.status);
      return reply(502,{error:'The published Master is unavailable. No older workbook was substituted.'});
    }
    const feed=await response.json();if(feed.schemaVersion!==1||!Array.isArray(feed.masterRows)||!Array.isArray(feed.codelists))return reply(502,{error:'Unexpected published Master format.'});
    return reply(200,feed);
   }catch(e){console.warn('[master-feed] Manager request failed', e?.name==='TimeoutError'?'timeout':e instanceof SyntaxError?'invalid JSON':'connection or response');return reply(502,{error:'The published Master could not be loaded. Please try again.'});}
};
const activeHandler=exports.createHandler();
exports.handler=async event=>process.env.ASPEC_ENABLE_PUBLIC_FEED==='true'?activeHandler(event):{
  statusCode:404,headers:{'Content-Type':'application/json','Cache-Control':'no-store'},
  body:JSON.stringify({ok:false,error:'This optional integration is switched off.'})
};
