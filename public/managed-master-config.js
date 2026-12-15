const publishedDefault=false;
// Keep static data until publication is approved. Never store tokens here.
window.ASPEC_MANAGED_DATA=Object.freeze({enabled:new URLSearchParams(location.search).has('published')?new URLSearchParams(location.search).get('published')==='1':publishedDefault,endpoint:'/.netlify/functions/master-feed'});
// off = original emails only. trial = ?review=1 only. parallel = all submissions.
const reviewMode='parallel';
window.ASPEC_MANAGER_REVIEW=Object.freeze({enabled:reviewMode==='parallel'||(reviewMode==='trial'&&new URLSearchParams(location.search).get('review')==='1'),endpoint:'/.netlify/functions/manager-review'});
