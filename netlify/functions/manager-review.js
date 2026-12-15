'use strict';
// Additional Manager review copy only. The original server.js email API stays unchanged.
exports.createHandler=({env=process.env,fetcher=fetch}={})=>async event=>{
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
  const reply=(statusCode,data)=>({statusCode,headers,body:JSON.stringify(data)});
  if(event.httpMethod!=='POST')return reply(405,{ok:false,error:'Method not allowed.'});
  try{
    const h=event.headers||{},origin=new URL(event.rawUrl).origin;
    if((h.origin||h.Origin)!==origin||h['sec-fetch-site']==='cross-site')return reply(403,{ok:false,error:'Submit from this dashboard.'});
    if(!(h['content-type']||h['Content-Type']||'').startsWith('application/json'))return reply(415,{ok:false,error:'Use JSON requests.'});
    const body=event.isBase64Encoded?Buffer.from(event.body||'','base64').toString():event.body||'';
    if(Buffer.byteLength(body)>Math.floor(5.6*1024*1024))return reply(413,{ok:false,error:'Review copy is too large. Reduce supporting images.'});
    const input=JSON.parse(body),token=env.ASPEC_SUBMISSION_TOKEN;
    if(!token||token.length<32||!env.ASPEC_FEED_TOKEN||env.ASPEC_FEED_TOKEN.length<32||!env.ASPEC_MANAGER_URL)return reply(503,{ok:false,error:'The additional Manager connection is not configured.'});
    const base=new URL(env.ASPEC_MANAGER_URL);if(base.protocol!=='https:')throw new Error('Invalid Manager URL');
    // Do not submit this mode to an older Manager: it would also email the customer.
    const capabilitiesResponse=await fetcher(new URL('/api/review-capabilities',base.origin),{headers:{Authorization:'Bearer '+env.ASPEC_FEED_TOKEN},signal:AbortSignal.timeout(15000),cache:'no-store'});
    const capabilities=capabilitiesResponse.ok?await capabilitiesResponse.json():null;
    if(!capabilities?.preservesDashboardEmails||!capabilities.migrationInstalled)return reply(503,{ok:false,error:'Install the Manager Keep_Email update and run 04_preserve_dashboard_emails.sql before using the additional review copy. The original dashboard emails are unchanged.'});
    // An older XLSX-based dashboard can still create an additional review copy.
    // With the managed reader enabled, keep its publication ID so stale submissions are detected.
    let publicationId=input.publicationId;
    if(!publicationId){
      const response=await fetcher(new URL('/api/feed',base.origin),{headers:{Authorization:'Bearer '+env.ASPEC_FEED_TOKEN},signal:AbortSignal.timeout(15000),cache:'no-store'});
      if(!response.ok)return reply(503,{ok:false,error:'Publish a Master version in Manager before saving a review copy.'});
      publicationId=(await response.json()).id;
    }
    const payload={idempotencyKey:input.idempotencyKey,publicationId,requester:input.requester,changes:input.changes,xlsxBase64:input.xlsxBase64,filename:input.filename,imageAttachments:input.imageAttachments,notificationMode:'legacy-dashboard'};
    const response=await fetcher(new URL('/api/intake',base.origin),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','x-aspec-client-ip':h['x-nf-client-connection-ip']||'unknown'},body:JSON.stringify(payload),signal:AbortSignal.timeout(35000)});
    const data=await response.json();return reply(response.status,data);
  }catch{return reply(502,{ok:false,error:'Could not confirm the additional Manager review copy. You can retry this copy without resending the original dashboard emails.'});}
};
const activeHandler=exports.createHandler();
exports.handler=async event=>process.env.ASPEC_ENABLE_REVIEW==='true'?activeHandler(event):{
  statusCode:404,headers:{'Content-Type':'application/json','Cache-Control':'no-store'},
  body:JSON.stringify({ok:false,error:'This optional integration is switched off.'})
};
