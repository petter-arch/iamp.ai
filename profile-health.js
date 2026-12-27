// Display verification age, not the time a news feed happened to be updated.
(function(root){
 'use strict';
 function status(p,now){var v=p.verification;if(!v)return p.lastCheckError?'failed':'unknown';var age=now-Date.parse(v.attemptedAt);if(!Number.isFinite(age)||age<0||age>26*3600000)return 'stale';if(v.status==='verified'){var checked=now-Date.parse(v.checkedAt);if(!Number.isFinite(checked)||checked<0||checked>26*3600000)return 'stale';}return ['verified','partial','failed','stale'].includes(v.status)?v.status:'unknown';}
 function label(p,now,lang){var s=status(p,now),en=lang==='en',v=p.verification||{};var text=({verified:en?'Verified':'Verifierad',partial:en?'Partly verified — older facts retained':'Delvis verifierad — tidigare fakta kvar',failed:en?'Check failed — previous facts shown':'Kontroll misslyckades — tidigare fakta visas',stale:en?'Needs a new check':'Behöver ny kontroll',unknown:en?'Not yet verified':'Ännu inte verifierad'})[s];if(s==='partial')text+=' ('+(v.fields||[]).length+'/'+(v.requiredFields||12)+')';var date=s==='verified'?v.checkedAt:v.attemptedAt||p.lastAttemptAt;if(Number.isFinite(Date.parse(date)))text+=' · '+new Date(date).toLocaleString(en?'en-GB':'sv-SE',{dateStyle:'short',timeStyle:'short'});return text;}
 function escape(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
 function ratingLabel(p,lang){return '';}
 // Public copy describes what has actually been checked, rather than internal audit counters.
 function reviewedFields(p,now){
  var records=[p.editorialReview,p.catalogueFacts,p.priceReview?.model===p.n&&p.priceReview.value===p.price?p.priceReview:null,p.releaseSource&&p.verification?.method==='editorial-official-release'?{checkedAt:p.releaseSource.checkedAt,fields:p.verification.fields}:null];
  var v=p.verification;
  if(v&&['verified','partial'].includes(v.status)&&v.method==='official-sources-and-independent-audit')records.push({checkedAt:v.status==='verified'?v.checkedAt:v.attemptedAt,fields:v.fields});
  if(v?.status==='verified'&&v.checkedAt)records.push({checkedAt:v.checkedAt,fields:v.fields});
  var valid=records.filter(r=>r&&Array.isArray(r.fields)&&Number.isFinite(Date.parse(r.checkedAt))&&Date.parse(r.checkedAt)<=now);
  var fields=new Set(valid.flatMap(r=>r.fields));
  var latest=valid.map(r=>r.checkedAt).sort().at(-1);
  return {fields:fields,date:latest};
 }
 function publicLabel(p,now,lang){
  var en=lang==='en',r=reviewedFields(p,now),f=r.fields,parts=[];
  if(f.has('n'))parts.push(en?'model':'modell');
  if(f.has('price'))parts.push(en?'pricing':'pris');
  if(f.has('sub')&&f.has('long')&&f.has('caps'))parts.push(en?'features':'funktioner');
  var text=parts.length&&r.date?(en?'Sources reviewed: ':'Källgranskat: ')+parts.join(', ')+' · '+new Date(r.date).toLocaleDateString(en?'en-GB':'sv-SE',{day:'numeric',month:'short',year:'numeric'}):(en?'Product information awaits source review':'Produktuppgifter inväntar källgranskning');
  if(!f.has('price'))text+=en?' · Pricing not confirmed':' · Pris ej bekräftat';
  if(!(f.has('sub')&&f.has('long')&&f.has('caps'))&&parts.length)text+=en?' · Other features not confirmed':' · Övriga funktioner ej bekräftade';
  if(p.catalogueFacts?.monitor?.status==='needs-review'||p.sourceMonitor?.status==='changed'&&p.verification?.status==='stale')text+=en?' · Source changes under review':' · Källändring behöver följas upp';
  else if(p.catalogueFacts?.monitor?.status==='source-unavailable'||p.sourceMonitor?.status==='fetch-failed')text+=en?' · Latest source check unavailable':' · Senaste källkontroll ej tillgänglig';
  if(p.releaseWatch?.status==='new-version')text+=en?' · New version: '+p.releaseWatch.version+' (review pending)':' · Ny version: '+p.releaseWatch.version+' (granskning pågår)';
  if(p.auditReleaseWatch?.status==='candidate')text+=en?' · Possible newer version: '+p.auditReleaseWatch.name:' · Möjlig ny version: '+p.auditReleaseWatch.name;
  return text+ratingLabel(p,lang);
 }
 function fullLabel(p,now,lang){return publicLabel(p,now,lang);}
 function markup(p,now,lang){var official=["https://microsoft.ai/news/introducing-mai-image-2-7/","https://openai.com/index/introducing-images-2-6/","https://ideogram.ai/models/4.6/","https://seed.bytedance.com/en/blog/more-realistic-images-more-stable-editing-across-100-rounds-introducing-seedream-5-5","https://bfl.ai/blog/flux-3-image-klein/","https://docs.meshy.ai/en/api/models"];var link=official.includes(p.releaseSource?.url)?'<a class="nmeta" href="'+escape(p.releaseSource.url)+'" target="_blank" rel="noopener">'+(lang==='en'?'Official model source':'Officiell modellkälla')+'</a>':'';var reviewed=[...new Set([...(p.editorialReview?.sources||[]),...(p.catalogueFacts?.sources||[])])];var approved=['https://higgsfield.ai/camera-controls','https://higgsfield.ai/blog/higgsfield-pricing-explained','https://higgsfield.ai/creator-hub/changelog','https://seed.bytedance.com/en/blog/one-take-creation-flexible-referencing-introducing-seedance-2-5','https://seed.bytedance.com/en/seedance-enterprise/api','https://docs.byteplus.com/en/docs/modelark/model-pricing','https://developers.openai.com/api/docs/guides/image-generation','https://developers.openai.com/api/docs/pricing'];approved.push(...["https://docs.midjourney.com/hc/en-us/articles/32199405667853-Version","https://docs.midjourney.com/hc/en-us/articles/27870484040333-Comparing-Midjourney-Plans","https://help.runwayml.com/hc/en-us/articles/46974685288467-Creating-with-Gen-4-5","https://help.runwayml.com/hc/en-us/articles/15124877443219-How-do-credits-work","https://deepmind.google/models/veo/","https://ai.google.dev/gemini-api/docs/pricing","https://bfl.ai/models/flux-3-image-klein","https://bfl.ai/pricing?category=flux+3+image","https://ideogram.ai/models/4.6/","https://developer.ideogram.ai/ideogram-api/models","https://docs.meshy.ai/en/api/models","https://docs.meshy.ai/en/api/pricing","https://elevenlabs.io/pricing","https://elevenlabs.io/music","https://www.heygen.com/pricing","https://www.adobe.com/products/firefly/plans.html","https://www.recraft.ai/pricing?tab=api","https://www.recraft.ai/blog/recraft-v4-1-more-beautiful-by-nature","https://deepmind.google/models/model-cards/nano-banana-2-1/","https://deepmind.google/models/model-cards/gemini-omni-1-2-flash/","https://developers.tripo3d.ai/en/models/v3-1","https://www.tripo3d.ai/blog/introducing-hd-model-v3-1"]);link+=reviewed.filter(u=>approved.includes(u)).map(function(u,i){return '<a class="nmeta" style="display:inline-block;margin-right:10px" href="'+escape(u)+'" target="_blank" rel="noopener">'+(lang==='en'?'Source ':'Källa ')+(i+1)+'</a>';}).join('');return '<div class="nmeta model-health" data-model-health="'+escape(p.id)+'" role="status">'+escape(fullLabel(p,now,lang))+'</div>'+link;}
 function sourceDate(entry,en){
  return new Date(entry.date).toLocaleDateString(en?'en-GB':'sv-SE',{timeZone:'UTC',year:'numeric',month:'short',day:'numeric'});
 }
 function sourceChapters(entry,en){
  if(!Array.isArray(entry.parts))return '';
  const parts=entry.parts.filter(p=>p&&Number.isSafeInteger(p.t)&&p.t>=0&&typeof p.l==='string'&&p.l.trim())
   .sort((a,b)=>a.t-b.t).filter((p,i,all)=>i===0||all[i-1].t!==p.t);
  if(!parts.length)return '';
  function chapterLink(part){
   const seconds=String(part.t%60).padStart(2,'0');
   const minutes=Math.floor(part.t/60);
   const time=minutes<60?minutes+':'+seconds:Math.floor(minutes/60)+':'+String(minutes%60).padStart(2,'0')+':'+seconds;
   return '<li><a class="npart" target="_blank" rel="noopener noreferrer" href="'+escape(entry.url+'&t='+part.t+'s')+'"><time class="tt" datetime="PT'+part.t+'S">'+time+'</time><span class="pl" style="overflow-wrap:anywhere">'+escape(part.l)+'</span><span class="go" aria-hidden="true">▶</span></a></li>';
  }
  function chapterList(items){
   return '<ul style="list-style:none;padding:0;margin:0">'+items.map(chapterLink).join('')+'</ul>';
  }
  let html='<div class="nparts"><div class="ntl">'+(en?'Video chapters':'Videokapitel')+'</div>'+chapterList(parts.slice(0,3));
  if(parts.length>3)html+='<details><summary style="cursor:pointer;padding:7px 0">'+(en?'More chapters':'Fler kapitel')+' ('+(parts.length-3)+')</summary>'+chapterList(parts.slice(3))+'</details>';
  return html+'</div>';
 }
 // Use a short passage from the publisher, skipping link lists and chapter rows.
 function sourceExcerpt(description){
  if(typeof description!=='string')return '';
  const lines=description.split(/\r?\n/);
  const passage=[];
  for(const raw of lines){
   const line=raw.trim();
   const timestamp=/^(?:[•*–—-]\s*)?\[?(?:\d{1,3}:)?\d{1,2}:\d{2}\b/.test(line);
   const link=/https?:\/\/|www\./i.test(line);
   const promotion=/(?:\b(?:sponsored by|sponsor(?:ed)?\s*:|affiliate|discount code|promo code|use (?:my )?code|subscribe|patreon|buy me a coffee|rabattkod|sponsrad|prenumerera)\b|^[@#])/i.test(line);
   if(!line||timestamp||link||promotion){
    if(passage.length)break;
    continue;
   }
   if(!passage.length&&(line.length<24||line.endsWith(':')))continue;
   passage.push(line);
   if(passage.join(' ').length>300)break;
  }
  const text=passage.join(' ');
  if(text.length<=300)return text;
  const cut=text.slice(0,301);
  const space=cut.lastIndexOf(' ');
  return (space>200?cut.slice(0,space):cut.slice(0,300))+'…';
 }
 function sourceVideoCard(entry,en){
  const image=typeof entry.img==='string'&&entry.img.match(/^https:\/\/(?:i[1-4]?\.ytimg\.com|img\.youtube\.com)\/(?:vi|vi_webp)\/([\w-]{11})\/(?:default|(?:mq|hq|sd|maxres)default)\.(?:jpg|webp)$/);
  const thumbnail=image&&image[1]===entry.id?entry.img:'https://i.ytimg.com/vi/'+entry.id+'/hqdefault.jpg';
  const excerpt=sourceExcerpt(entry.description);
  const meta=escape(entry.source)+' · '+escape(sourceDate(entry,en))+(entry.stale?(en?' · previous source link':' · tidigare källänk'):'');
  const link='href="'+escape(entry.url)+'" target="_blank" rel="noopener noreferrer"';
  let html='<article class="ncard hascover source-video-card" style="cursor:auto;min-width:0">'+
   '<a class="ncover" '+link+' tabindex="-1" aria-hidden="true"><img loading="lazy" decoding="async" width="480" height="270" alt="" src="'+escape(thumbnail)+'"></a>'+
   '<div class="nhead" style="overflow-wrap:anywhere"><h4 class="ntit" style="margin:0"><a style="color:inherit" '+link+'>'+escape(entry.title)+'</a></h4><div class="nmeta">'+meta+'</div></div>'+
   '<div style="grid-column:1/-1;min-width:0">';
  if(excerpt)html+='<p style="font-size:14px;line-height:1.55;overflow-wrap:anywhere;margin:12px 0 0"><span class="nmeta">'+(en?'Publisher description: ':'Utgivarens beskrivning: ')+'</span>'+escape(excerpt)+'</p>';
  return html+sourceChapters(entry,en)+'</div></article>';
 }
 function sourceNewsMarkup(data,now,lang,cat){
  var en=lang==='en',sn=data?.sourceNews;if(!sn)return '';
  var existing=(data.news||[]).filter(n=>!n.editorialStatus||n.editorialStatus==='approved');
  var known=new Set(existing.map(n=>n.id));
  var seenURLs=new Set(existing.map(n=>n.url));
  var youtube=/^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/;
  var goodURL=u=>typeof u==='string'&&(youtube.test(u)||/^https:\/\/docs\.dev\.runwayml\.com\/changelog\/#[a-z0-9-]+$/.test(u)||u==='https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6'||u==='https://helpx.adobe.com/firefly/web/whats-new/new-features/whats-new.html'||['https://docs.midjourney.com/hc/en-us/articles/32199405667853-Version','https://pixverse.ai/en/blog/pixverse-unveils-v7','https://kling.ai/blog/kling45preview-is-now-live-subscribers-get-early-access','https://www.tripo3d.ai/blog/tripo-h3-5'].includes(u));
  var valid=n=>n&&typeof n.title==='string'&&typeof n.source==='string'&&goodURL(n.url)&&Number.isFinite(Date.parse(n.date))&&now>=Date.parse(n.date)&&now-Date.parse(n.date)<30*86400000&&(!cat||cat==='alla'||n.cat===cat)&&!known.has(n.id);
  function freshEntries(entries){
   return (entries||[]).filter(valid).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).filter(n=>{
    const video=youtube.exec(n.url);
    if((video&&video[1]!==n.id)||seenURLs.has(n.url))return false;
    seenURLs.add(n.url);
    return true;
   });
  }
  var briefs=freshEntries(sn.briefs),entries=freshEntries(sn.entries);
  var videos=entries.filter(n=>youtube.test(n.url));
  var links=entries.filter(n=>!youtube.test(n.url));
  var stamp=Date.parse(sn.checkedAt),fresh=Number.isFinite(stamp)&&now-stamp<=26*3600000&&now>=stamp;
  var status=sn.status==='failed'?(en?'Source check failed':'Källhämtning misslyckades'):sn.status==='partial'?(en?'Some sources could not be reached':'Vissa källor kunde inte nås'):!fresh?(en?'Source check needs refreshing':'Källhämtningen behöver uppdateras'):(en?'Sources checked':'Källor kontrollerade');
  if(Number.isFinite(stamp))status+=' · '+new Date(stamp).toLocaleString(en?'en-GB':'sv-SE',{dateStyle:'short',timeStyle:'short'});
  var total=(sn.sources||[]).length,ok=(sn.sources||[]).filter(x=>x.status==='ok').length;
  if(total)status+=' · '+ok+'/'+total+' '+(en?'sources':'källor');
  var item=(n,brief)=>{var title=en&&n.en?.title?n.en.title:n.title,summary=brief?(en&&n.en?.summary?n.en.summary:n.summary):'',date=sourceDate(n,en);return '<article style="border-top:1px solid var(--line);padding:11px 0"><div class="nmeta">'+escape(n.source)+' · '+(n.dateKind==='updated'?(en?'Documentation updated ':'Dokumentation uppdaterad '):'')+escape(date)+(n.stale?(en?' · previous source link':' · tidigare källänk'):'')+'</div><a style="color:var(--txt);font-weight:600;display:block;margin:4px 0;text-decoration:none" target="_blank" rel="noopener noreferrer" href="'+escape(n.url)+'">'+escape(title)+' ↗</a>'+(summary?'<p style="font-size:13px;color:var(--mut);margin:5px 0 0;line-height:1.55">'+escape(summary)+'</p>':'')+'</article>';};
  var html='<section style="margin:15px 0 20px"><h2 style="font-size:17px;margin:0 0 6px">'+(en?'Latest from sources':'Nytt från källorna')+'</h2><p class="nmeta" role="status">'+escape(status)+'</p>';
  if(videos.length){
   html+='<h3 style="font-size:14px;margin:12px 0 8px">'+(en?'Latest videos':'Senaste videorna')+'</h3><div class="nlist">'+videos.slice(0,7).map(n=>sourceVideoCard(n,en)).join('')+'</div>';
   if(videos.length>7)html+='<details><summary style="cursor:pointer;padding:10px 0">'+(en?'More videos':'Fler videor')+' ('+(videos.length-7)+')</summary><div class="nlist">'+videos.slice(7).map(n=>sourceVideoCard(n,en)).join('')+'</div></details>';
  }
  if(briefs.length)html+='<h3 style="font-size:14px;margin:14px 0 0">'+(en?'Reviewed official updates':'Granskade leverantörsnyheter')+'</h3>'+briefs.map(n=>item(n,true)).join('');
  if(links.length)html+='<details'+(!briefs.length&&!videos.length?' open':'')+' style="margin:12px 0 0"><summary style="cursor:pointer;font-size:13px;font-weight:600">'+(en?'Direct source links':'Direkta källänkar')+' ('+links.length+')</summary>'+links.map(n=>item(n,false)).join('')+'</details>';
  if(!briefs.length&&!entries.length)html+='<p class="nmeta">'+(en?'No new relevant source links in this category.':'Inga nya relevanta källänkar i denna kategori.')+'</p>';
  return html+'</section>';
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={status:status,label:label,markup:markup,publicLabel:publicLabel,sourceNewsMarkup:sourceNewsMarkup};
 if(!root||!root.document||typeof root.platCard!=='function')return;
 var original=root.platCard;
 root.platCard=function(p,pi){return original({...p,rating:null,tech:null,speed:null,pricev:null,pct:null},pi).replace('<div class="nsum">',markup(p,Date.now(),root.LANG)+'<div class="nsum">');};
 function summary(){var data=root.siteState||{},now=Date.now(),en=root.LANG==='en';var text=en?'Trending is based on recent mentions in archived articles and source video titles/chapters.':'Trendar bygger på aktuella omnämnanden i artiklar och källvideornas titlar/kapitel.';var stamp=data.trends?.calculatedAt;if(Number.isFinite(Date.parse(stamp)))text+=(en?' Updated: ':' Uppdaterad: ')+new Date(stamp).toLocaleString(en?'en-GB':'sv-SE',{dateStyle:'short',timeStyle:'short'})+'.';if(now-Date.parse(stamp)>26*3600000)text+=en?' Trend data needs refreshing.':' Trendunderlaget behöver uppdateras.';text+=en?' Trend position is not a quality rating. Independent Elo is compared within the same test; missing results are unranked.':' Trendplacering är inte ett kvalitetsbetyg. Oberoende Elo jämförs inom samma test; saknade resultat är obetygsatta.';return text;}
 if(typeof root.buildPlatforms==='function'){var build=root.buildPlatforms;root.buildPlatforms=function(){var result=build.apply(this,arguments),el=root.document.getElementById('plist');if(el){var note=root.document.createElement('div');note.className='nmeta model-health-summary';note.setAttribute('role','status');note.style.gridColumn='1 / -1';note.textContent=summary();el.prepend(note);}return result;};root.buildPlatforms();}
 function newsFailure(){
  var data=root.siteState||{},u=data.newsUpdate,en=root.LANG==='en',text='';
  if(u&&u.status==='failed')text=en?'Update failed — showing last saved news':'Uppdatering misslyckades — senast sparade nyheter visas';
  else if(u&&u.status==='deferred')text=en?'Free source feed updates automatically; AI-written articles are paused by the cost limit':'Gratisbevakningen uppdateras automatiskt; AI-skrivna artiklar pausas av kostnadsspärren';
  else if(Number.isFinite(Date.parse(data.newsCheckedAt)))text=(en?'News last checked: ':'Nyheter senast kontrollerade: ')+new Date(data.newsCheckedAt).toLocaleString(en?'en-GB':'sv-SE',{dateStyle:'short',timeStyle:'short'});
  var legacy=root.document.getElementById('news-stamp');if(legacy&&text)legacy.textContent=text;
  var host=root.document.getElementById('home-news'),notice=root.document.getElementById('news-health');
  if(host&&!notice){notice=root.document.createElement('div');notice.id='news-health';notice.className='nmeta';notice.setAttribute('role','status');host.before(notice);}
  if(notice){notice.textContent=text;notice.hidden=!text;}
  var direct=root.document.getElementById('source-news');
  if(host&&!direct){direct=root.document.createElement('div');direct.id='source-news';host.before(direct);}
  if(direct){var markup=sourceNewsMarkup(data,Date.now(),root.LANG,root.feedCat);if(direct.dataset.markup!==markup){direct.innerHTML=markup;direct.dataset.markup=markup;}direct.hidden=!markup;}
 }
 if(typeof root.renderFeed==='function'){var feed=root.renderFeed;root.renderFeed=function(){var result=feed.apply(this,arguments);newsFailure();return result;};}
 if(typeof root.renderCmpCols==='function'){var compare=root.renderCmpCols;root.renderCmpCols=function(){var result=compare.apply(this,arguments),cols=root.document.querySelectorAll('#cmp-cols .cmp-col');cols.forEach(function(el,i){var p=(root.PLATS||[])[(root.cmpSet||[])[i]];if(p)el.insertAdjacentHTML('afterbegin',markup(p,Date.now(),root.LANG));});return result;};}
 if(typeof root.newsStamp==='function'){var stamp=root.newsStamp;root.newsStamp=function(){var result=stamp.apply(this,arguments);newsFailure();return result;};root.newsStamp();}
 function refreshLabels(){newsFailure();if(typeof root.refreshBenchmarkUI==='function')root.refreshBenchmarkUI();var models=new Map((root.PLATS||[]).map(function(p){return [p.id,p];}));root.document.querySelectorAll('[data-model-health]').forEach(function(el){var p=models.get(el.getAttribute('data-model-health'));if(p)el.textContent=fullLabel(p,Date.now(),root.LANG);});root.document.querySelectorAll('.model-health-summary').forEach(function(el){el.textContent=summary();});}
 // No polling or additional server requests. An open tab must also age honestly.
 root.setInterval(refreshLabels,60000);
 root.document.addEventListener('visibilitychange',function(){if(!root.document.hidden)refreshLabels();});
})(typeof window==='undefined'?null:window);
