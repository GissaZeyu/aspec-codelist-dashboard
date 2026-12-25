const publishedDefault=true;
const selection=new URLSearchParams(location.search).get('published');
const combined=selection===null && publishedDefault;

function releaseKey(spec, name, code) {
  return JSON.stringify([spec,name,code].map(v=>String(v).trim().toUpperCase()));
}

async function publishedChanges() {
  const read=async url=>{
    const res=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(25000)});
    if(!res.ok) throw new Error('Release data unavailable.');
    return res.json();
  };
  const [feed,git]=await Promise.all([read('/.netlify/functions/master-feed'),read('git-code-changes.json')]);
  if(feed.schemaVersion!==1 || !Array.isArray(feed.masterRows) || !Array.isArray(feed.codelists))
    throw new Error('Invalid published Master.');
  if(!git || Array.isArray(git) || typeof git!=='object')throw new Error('Missing Git release history.');
  const keys=new Set(Object.entries(feed.websiteChanges || {}).filter(([key,at])=>at>(git[key]||0)).map(([key])=>key));
  return {feed,keys};
}

window.ASPEC_MANAGED_DATA=Object.freeze({enabled:selection==='1'||combined,combined,releaseKey,publishedChanges,endpoint:'/.netlify/functions/master-feed'});
// off = original emails only. trial = ?review=1 only. parallel = all submissions.
const reviewMode='parallel';
window.ASPEC_MANAGER_REVIEW=Object.freeze({enabled:reviewMode==='parallel'||(reviewMode==='trial'&&new URLSearchParams(location.search).get('review')==='1'),endpoint:'/.netlify/functions/manager-review'});
