(function(){
  'use strict';
  const config=()=>window.ASPEC_MANAGER_REVIEW||{};
  const encoded=async blob=>{const bytes=new Uint8Array(await blob.arrayBuffer());let value='';for(const b of bytes)value+=String.fromCharCode(b);return btoa(value);};
  const changesFor=changes=>changes.map(c=>({code:c.code,description:c.description,codelist:c.codelist,spec:c.spec,comments:c.comments||'',version:'',coverage:''}));
  let cached=null;
  async function payloadFor(args){
    const changes=changesFor(args.changes),identity=JSON.stringify({requester:args.requester,changes,images:args.imageAttachments});
    if(cached?.identity===identity)return {...cached.payload,publicationId:args.publicationId||cached.payload.publicationId};
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(identity));
    const storageKey='aspec-manager-review-'+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
    let key;try{key=sessionStorage.getItem(storageKey);if(!key){key=crypto.randomUUID();sessionStorage.setItem(storageKey,key);}}catch{key=crypto.randomUUID();}
    const payload={idempotencyKey:key,publicationId:args.publicationId||null,requester:args.requester,changes,xlsxBase64:await encoded(args.excelBlob),filename:args.filename,imageAttachments:args.imageAttachments};
    cached={identity,payload};return payload;
  }
  // Each submission belongs to the session in which it started, even if
  // the network finishes after Complete Session. Retries keep that ownership.
  let session = 0;
  const owners = new WeakMap();
  function endSession(){
    session++;
    const box = document.getElementById('manager-review-status');
    if (!box) return;
    box.querySelector('[data-saved]')?.remove();
    for (const label of box.querySelectorAll('[data-previous]')) label.hidden=false;
    if (!box.childElementCount) box.remove();
  }
  async function save(args){
    if(!owners.has(args)) owners.set(args,session);
    if(!config().enabled)return {disabled:true};
    try{
      const payload=await payloadFor(args);
      const response=await fetch(config().endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(45000)});
      const result=await response.json();if(!response.ok||!result.ok)return {ok:false,error:result.error||'The Manager review copy could not be saved.'};
      return result;
    }catch{return {ok:false,error:'We could not confirm the Manager review copy. Keep this page open and retry the copy if needed.'};}
  }
  function show(result,args,previousCard){
    if(result.disabled)return;
    const previous = owners.get(args) !== session;
    previousCard?.remove();
    if(previous && result.ok){
      const container=document.getElementById('manager-review-status');
      if(container && !container.childElementCount) container.remove();
      return;
    }
    let box=document.getElementById('manager-review-status');if(!box){box=document.createElement('section');box.id='manager-review-status';box.setAttribute('role','status');box.style.cssText='position:fixed;right:18px;bottom:18px;z-index:11001;width:min(440px,calc(100vw - 36px));box-sizing:border-box;background:white;color:#23414b;padding:18px;border:1px solid #b8d5cf;border-radius:10px;box-shadow:0 8px 24px #0002;font:14px/1.5 Arial,sans-serif;';document.body.appendChild(box);}
    box.style.maxHeight='42vh';
    box.style.overflowY='auto';
    const card=document.createElement('div');
    const close=()=>{card.remove();if(!box.childElementCount)box.remove();};
    if(result.ok){
      box.querySelector('[data-saved]')?.remove();
      card.dataset.saved='';
    } else {
      const label=document.createElement('div');
      label.dataset.previous='';
      label.hidden=!previous;
      label.textContent='Previous session — '+(args?.changes||[]).map(change=>change.code).join(', ');
      card.appendChild(label);
    }
    if(previous)box.appendChild(card);else box.prepend(card);
    const heading=document.createElement('strong');heading.textContent=result.ok?'Additional Manager review copy saved':'Additional Manager review copy needs attention';card.appendChild(heading);
    const note=document.createElement('p');note.textContent=result.ok?`Reference: ${result.number}. GISSA can also review this proposal in Master Manager. The dashboard’s original emails and attachments are handled separately.`:result.error;card.appendChild(note);
    if(!result.ok){const retry=document.createElement('button');retry.type='button';retry.textContent='Retry Manager copy only';retry.onclick=async()=>{retry.disabled=true;retry.textContent='Saving review copy…';show(await save(args),args,card);};card.appendChild(retry);}
    const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='Close';dismiss.style.marginLeft='10px';dismiss.onclick=close;card.appendChild(dismiss);
  }
  window.ASPECManagerReview=Object.freeze({save,show,endSession});
})();
