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
  function show(result,args,previousCard,sent=false){
    if(result.disabled)return;
    const previous=owners.get(args)!==session;
    const close=card=>{
      const host=card?.parentElement;
      card?.remove();
      if(host && !host.childElementCount)host.remove();
    };
    close(previousCard);
    // The existing email dialog is the only success message for customers.
    if(result.ok && sent && !previous)close(document.querySelector('#manager-review-status [data-saved]'));
    if(result.ok && (sent || previous))return;
    let box=document.getElementById('manager-review-status');
    if(!box){
      box=document.createElement('section');box.id='manager-review-status';box.setAttribute('role','status');
      box.style.cssText='position:fixed;right:12px;bottom:12px;z-index:11001;width:min(420px,calc(100vw - 24px));box-sizing:border-box;background:white;color:#23414b;padding:12px;border:1px solid #b8d5cf;border-radius:10px;box-shadow:0 8px 24px #0002;font:14px/1.4 Arial,sans-serif;max-height:32vh;overflow:auto';
      document.body.appendChild(box);
    }
    const card=document.createElement('div');
    if(result.ok){
      box.querySelector('[data-saved]')?.remove();
      card.dataset.saved='';
    }else{
      const label=document.createElement('strong');
      label.dataset.previous='';label.hidden=!previous;
      label.textContent='Previous application — '+(args?.changes||[]).map(c=>c.code).join(', ');
      card.appendChild(label);
    }
    const note=document.createElement('p');note.style.margin='0 0 8px';
    note.textContent=result.ok?'Your details were saved for review. The email still needs to be sent.':
      sent?'Your application was emailed to GISSA. We could not confirm online filing. You can retry saving without resending any emails.':
      'We could not confirm the online save. This retry only saves your details. Check the email message separately.';
    card.appendChild(note);
    if(!result.ok && args){
      const retry=document.createElement('button');retry.type='button';retry.textContent='Retry saving only';
      retry.onclick=async()=>{retry.disabled=true;retry.textContent='Saving…';show(await save(args),args,card,sent);};
      card.appendChild(retry);
    }
    const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='Close';dismiss.style.marginLeft='10px';dismiss.onclick=()=>close(card);card.appendChild(dismiss);
    if(previous)box.appendChild(card);else box.prepend(card);
  }
  window.ASPECManagerReview=Object.freeze({save,show,endSession});
})();
