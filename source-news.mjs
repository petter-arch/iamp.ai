import {readFile,writeFile,rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {chapters} from './data-core.mjs';

// Independent source links, not reviewed articles. No keys, no AI calls, no changes
// to the editorial archive, news budget, channel registry, or Trendar scores.
const DAY=86400000;
const idPattern=/^UC[\w-]{22}$/;
const videoPattern=/^[\w-]{11}$/;
const creative=[
 ['foto',/\b(?:nano banana|seedream|krea image|muse image|qwen image(?:[ -]\d+(?:\.\d+)*)?|midjourney|firefly|ideogram|recraft|ai (?:photo|image|picture)|image (?:generation|editing|model)|text.to.image|image.to.image|flux(?:\s*\d|\b)|chatgpt images)\b/i],
 ['film',/\b(?:muse video|pixverse|happywan|seedance|kling(?:\s*\d|\s*ai)|veo(?:\s*\d|\b)|runway(?:\s*gen|\s*ai)|higgsfield|sora(?:\s*\d|\b)|wan(?:\s*\d|\s*ai)|ai (?:video|film|animation|filmmaking)|video (?:generation|model|upscal)|image.to.video|text.to.video)\b/i],
 ['3d',/\b(?:meshy|tripo|ai 3d|3d (?:ai|generation|model generation)|image.to.3d|text.to.3d|project genie)\b/i],
 ['ljud',/\b(?:fish audio|elevenlabs|suno(?:\s*ai|\s*v\d|\b)|udio|seed audio|ai (?:music|audio|voice|sound)|text.to.speech|voice cloning)\b/i],
];
// A general AI roundup can hide creative demonstrations under chapter names
// rather than literal model titles. Keep this vocabulary chapter-only: it
// requires actual timecodes and still needs two different creative categories.
const creativeChapters=[
 ['3d',/\b(?:claude 3d builds|(?:control(?:s|led|ling)?|use|using)\s+blender|(?:creat(?:e|ing)|build(?:ing)?|generat(?:e|ing))\b.{0,30}\b3d (?:humans?|characters?|models?|scenes?|objects?|worlds?))\b/i],
 ['film',/\b(?:music videos?|(?:edit|editing) (?:the same |a |an )?short (?:film|video)|(?:google )?flow(?:['’]s)? video agent)\b/i],
 ['ljud',/\b(?:lyria\s*\d+(?:\.\d+)?|immersive audio overviews?|(?:chatgpt|codex)(?:\s+and\s+(?:chatgpt|codex))?\s+(?:gets?|adds?|introduces?)\s+stereo sound)\b/i],
];
function chapterTopic(label){
 if(/\b(?:sponsor(?:ed|ship)?|ad break|affiliate|discount code|coupon|giveaway)\b/i.test(label))return null;
 return creative.find(([,p])=>p.test(label))?.[0]??creativeChapters.find(([,p])=>p.test(label))?.[0]??null;
}
function decode(s){return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(m,k)=>{if(k[0]==='#'){const n=k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):Number(k.slice(1));return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):'\ufffd';}return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[k.toLowerCase()]??m;}).trim();}
function element(xml,name){const m=xml.match(new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+name+'>'));return m?decode(m[1].replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/,'$1')):'';}
// Preserve literal text inside CDATA, including entity spellings and tag-shaped
// text in a publisher's description, before matching Atom entry boundaries.
function normalizeAtomText(xml) {
 return xml.replace(/<!--[^]*?-->|<!\[CDATA\[([^]*?)\]\]>/g, (_, literal) =>
  literal === undefined ? '' : literal.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
}
function videoThumbnail(entry, id) {
 const attributes = entry.match(/<media:thumbnail\b([^>]*)>/i)?.[1] || '';
 const match = attributes.match(/\surl\s*=\s*(["'])([^"']+)\1/i);
 const value = match && decode(match[2]);
 const image = value && value.match(/^https:\/\/(?:i[1-4]?\.ytimg\.com|img\.youtube\.com)\/(vi|vi_webp)\/([\w-]{11})\/((?:default|(?:mq|hq|sd|maxres)default)\.(?:jpg|webp))$/);
 if (image && image[2] === id) return value;
 return 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg';
}
export function topic(title,description=''){
 if(/\b(?:sale|discount code|giveaway|coupon|black friday|affiliate)\b/i.test(title))return null;
 const direct=creative.find(([,p])=>p.test(title))?.[0];
 if(direct)return direct;
 // Creative videos sometimes use a story title or talk about what a general AI model builds.
 if(/\bai[\s-]+(?:short[\s-]+films?|micro[\s-]*dramas?|dramas?|movies?|cinema)\b/i.test(title))return 'film';
 // A hands-free Photoshop demo can omit AI from its headline. Require
 // evidence of the actual creative task and named computer-control tool in
 // the publisher's opening description, not an AI hashtag or sponsor footer.
 const intro=description.split(/\n\s*(?:discover more|socials|resources from|time stamps|let['’]s work together)\s*:/i)[0].slice(0,800);
 if(/\bphotoshop\b/i.test(title)&&/\b(?:with no hands|hands[- ]free|without (?:a |my |the )?mouse)\b/i.test(title)&&
    /\bskydive\b/i.test(intro)&&/\b(?:made|make|created?|edited?|retouched?|designed?)\b.{0,80}\b(?:thumbnail|photo|image|picture|poster|composite)\b/i.test(intro)&&
    !/\b(?:sponsor(?:ed|ship)?|ad break|affiliate|discount code|coupon|giveaway)\b/i.test(intro))return 'foto';
 const ai=/\b(?:AI|ChatGPT|GPT[\s-]?\d|Claude|Opus\s+\d|Sonnet\s+\d|Gemini)\b/i.test(title);
 if(!ai)return null;
 if(/\b(?:game\s+dev(?:elopment)?|(?:build|built|make|makes|making|create|creates|creating|develop|design)\b.{0,50}\bgames?)\b/i.test(title))return '3d';
 if(/\b(?:make|makes|making|build|built|create|creates|creating|generate|generates|generating)\b.{0,45}\b(?:videos?|films?|animations?)\b/i.test(title))return 'film';
 // For a broad AI-news title, require multiple substantive creative chapters,
 // not a sponsor name or a generic AI hashtag in the publisher description.
 const relevant=chapters(description,0).map(c=>chapterTopic(c.l)).filter(Boolean);
 if(new Set(relevant).size>=2)return 'tech';
 return null;
}
export function parseFeed(xml,source,now){
 if(typeof xml!=='string'||xml.length>1000000||!/<feed(?:\s|>)/.test(xml)||!/\<\/feed\>\s*$/.test(xml))throw Error('Invalid Atom feed');
 xml=normalizeAtomText(xml);
 const header=xml.split(/<entry(?:\s|>)/)[0];
 const feedId=element(header,'yt:channelId');
 if(feedId!==source.youtubeId&&'UC'+feedId!==source.youtubeId)throw Error('Feed identity mismatch');
 let items=[];
 for(const m of xml.matchAll(/<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/g)){
  const entry=m[1],id=element(entry,'yt:videoId'),title=element(entry,'title'),published=Date.parse(element(entry,'published'));
  const description=element(entry,'media:description').replace(/\r\n?/g,'\n'),cat=topic(title,description);
  if(!videoPattern.test(id)||!cat||!title||title.length>300||!Number.isFinite(published)||published>now||now-published>30*DAY)continue;
  items.push({id,title,date:new Date(published).toISOString(),cat,sourceId:source.id,source:source.n,url:'https://www.youtube.com/watch?v='+id,
   img:videoThumbnail(entry,id),description,parts:chapters(description,0),...(description?{metadataSource:'youtube-feed'}:{})});
 }
 return items;
}
const officialFeed={id:'runway-dev',n:'Runway Dev',url:'https://docs.dev.runwayml.com/changelog.xml'};
export function parseOfficialFeed(xml,now){
 if(typeof xml!=='string'||xml.length>2000000||!/<rss(?:\s|>)/.test(xml)||!/\<\/rss\>\s*$/.test(xml)||element(xml,'title')!=='Runway Dev changelog')throw Error('Invalid official RSS');
 const items=[];
 for(const m of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/g)){
  const item=m[1],title=element(item,'title'),url=element(item,'link'),date=Date.parse(element(item,'pubDate')),cat=topic(title);
  if(!cat||!title||title.length>300||!/^https:\/\/docs\.dev\.runwayml\.com\/changelog\/#[a-z0-9-]+$/.test(url)||!Number.isFinite(date)||date>now||now-date>30*DAY)continue;
  items.push({id:'runway-'+createHash('sha256').update(url).digest('hex').slice(0,20),title,date:new Date(date).toISOString(),cat,sourceId:officialFeed.id,source:officialFeed.n,url,kind:'official'});
 }
 return items;
}
export async function collectSourceNews({registry,site,prior={},now=new Date(),fetcher=globalThis.fetch}){
 const at=now.toISOString(),ts=+now,metadata=new Map((site.sources||[]).map(s=>[s.id,s]));
 const sources=registry.channels.filter(s=>s.enabled).map(s=>({...s,youtubeId:metadata.get(s.id)?.handle===s.handle?metadata.get(s.id)?.youtubeId:null})).filter(s=>idPattern.test(s.youtubeId));
 const known=new Set((site.news||[]).filter(n=>!n.editorialStatus||n.editorialStatus==='approved').map(n=>n.id));
 const previous=(prior.entries||[]).filter(n=>(videoPattern.test(n.id)||/^runway-[a-f0-9]{20}$/.test(n.id))&&!known.has(n.id)&&Number.isFinite(Date.parse(n.date))&&ts-Date.parse(n.date)<=30*DAY);
 const rows=[],items=new Map();let cursor=0;
 async function worker(){
  while(cursor<sources.length){const source=sources[cursor++];try{
   const url='https://www.youtube.com/feeds/videos.xml?channel_id='+source.youtubeId;
   const response=await fetcher(url,{signal:AbortSignal.timeout(18000),redirect:'error'});
   if(!response.ok)throw Error('HTTP '+response.status);
   const found=parseFeed(await response.text(),source,ts);
   rows.push({id:source.id,status:'ok',checkedAt:at,found:found.length});
   // Preserve an original published date rather than treating edits as new releases.
   for(const entry of found){
    if(known.has(entry.id))continue;
    const old=previous.find(p=>p.id===entry.id&&p.sourceId===entry.sourceId);
    if(old&&!entry.description){
     if(old.metadataAttemptedAt)entry.metadataAttemptedAt=old.metadataAttemptedAt;
     if(old.description){
      entry.description=old.description;
      entry.parts=old.parts??chapters(old.description,0);
      entry.metadataSource=old.metadataSource??'youtube-feed';
     }
    }
    items.set(entry.id,{...entry,date:old?.date??entry.date,stale:false});
   }
  }catch(e){rows.push({id:source.id,status:'failed',attemptedAt:at,error:e.message.slice(0,120)});}
  }
 }
 await Promise.all([ ...Array.from({length:Math.min(6,sources.length)},worker), (async()=>{
  try{
   const r=await fetcher(officialFeed.url,{signal:AbortSignal.timeout(18000),redirect:'error'});
   if(!r.ok)throw Error('HTTP '+r.status);
   const found=parseOfficialFeed(await r.text(),ts);
   rows.push({id:officialFeed.id,status:'ok',checkedAt:at,found:found.length});
   for(const entry of found){const old=previous.find(p=>p.id===entry.id);items.set(entry.id,{...entry,date:old?.date??entry.date,stale:false});}
  }catch(e){rows.push({id:officialFeed.id,status:'failed',attemptedAt:at,error:e.message.slice(0,120)});}
 })()]);
 const failed=new Set(rows.filter(r=>r.status==='failed').map(r=>r.id));
 for(const entry of previous)if(failed.has(entry.sourceId)&&!items.has(entry.id))items.set(entry.id,{...entry,stale:true});
 const ok=rows.filter(r=>r.status==='ok').length;
 return {version:1,attemptedAt:at,checkedAt:ok?at:prior.checkedAt??null,status:!ok?'failed':failed.size?'partial':'ok',sources:rows.sort((a,b)=>a.id.localeCompare(b.id)),entries:[...items.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id)).slice(0,80)};
}
// Stop reading as soon as the public page's player data script is complete.
// The decoded page is temporary; the feed stores only the publisher metadata.
async function playerData(response) {
 const reader=response.body?.getReader();
 if(!reader)return null;
 const decoder=new TextDecoder(),limit=5*1024*1024;
 let html='',bytes=0,start=-1,scanFrom=0;
 try {
  while(bytes<limit){
   const {done,value}=await reader.read();
   if(done)break;
   const chunk=value.subarray(0,limit-bytes);
   const priorLength=html.length;
   html+=decoder.decode(chunk,{stream:true});
   bytes+=chunk.byteLength;
   if(start<0){
    const assignment=/\bytInitialPlayerResponse\s*=\s*(?=\{)/.exec(html.slice(scanFrom));
    if(assignment)start=scanFrom+assignment.index+assignment[0].length;
    scanFrom=Math.max(0,html.length-128);
   }
   if(start>=0&&html.indexOf('</script>',Math.max(start,priorLength-8))!==-1)break;
  }
 } finally { await reader.cancel().catch(()=>{}); }
 if(start<0)return null;
 // A page may place other JavaScript after the JSON assignment. Read precisely
 // one JSON object, respecting braces and escaped quotes inside string values.
 let depth=0,quoted=false;
 for(let i=start;i<html.length;i++){
  const c=html[i];
  if(quoted){
   if(c==='\\')i++;
   else if(c==='"')quoted=false;
  }else if(c==='"')quoted=true;
  else if(c==='{')depth++;
  else if(c==='}'&&--depth===0)return JSON.parse(html.slice(start,i+1));
 }
 return null;
}

export async function enrichVideoMetadata(data,{site,now=new Date(),fetcher=globalThis.fetch}) {
 const entries=[...data.entries],at=now.toISOString();
 const channels=new Map((site.sources||[]).map(s=>[s.id,s.youtubeId]));
 const pending=[];
 for(const [index,entry] of entries.entries()){
  if(!videoPattern.test(entry.id)||entry.url!=='https://www.youtube.com/watch?v='+entry.id||entry.description)continue;
  const last=Date.parse(entry.metadataAttemptedAt)||0;
  if(+now-last>=DAY)pending.push({index,last});
 }
 pending.sort((a,b)=>a.last-b.last);
 const queue=pending.slice(0,12);
 async function worker(){
  while(queue.length){
   const {index}=queue.shift(),entry=entries[index];
   entries[index]={...entry,metadataAttemptedAt:at};
   try {
    const response=await fetcher(entry.url,{redirect:'error',signal:AbortSignal.timeout(12000),headers:{Accept:'text/html'}});
    if(!response.ok){await response.body?.cancel();continue;}
    const player=await playerData(response),details=player?.videoDetails;
    const expectedChannel=channels.get(entry.sourceId);
    if(player?.playabilityStatus?.status!=='OK'||details?.videoId!==entry.id||!idPattern.test(details.channelId)||
     (expectedChannel&&details.channelId!==expectedChannel)||typeof details.shortDescription!=='string')continue;
    const description=details.shortDescription.replace(/\r\n?/g,'\n').trim();
    const duration=Number(details.lengthSeconds);
    entries[index]={...entries[index],img:entry.img||videoThumbnail('',entry.id),description,
     parts:chapters(description,Number.isFinite(duration)&&duration>0?duration:0),metadataSource:'youtube-watch'};
   }catch{
    // Unavailable pages, consent flows and unrecognized payloads can be retried
    // on a later day. They do not change the channel feed's own health status.
   }
  }
 }
 await Promise.all([worker(),worker()]);
 return {...data,entries};
}

async function main(){
 const read=async f=>JSON.parse(await readFile(f,'utf8'));
 let prior={};try{prior=await read('source-news.json');}catch(e){if(e.code!=='ENOENT')throw e;}
 const site=await read('site-data.json');
 const links=await collectSourceNews({registry:await read('sources.json'),site,prior});
 const data=await enrichVideoMetadata(links,{site});
 await writeFile('source-news.json.tmp',JSON.stringify(data,null,2)+'\n');await rename('source-news.json.tmp','source-news.json');
 console.log('Free source news:',data.entries.length,'links;',data.sources.filter(s=>s.status==='ok').length,'successful sources,',data.sources.filter(s=>s.status==='failed').length,'failed. No AI calls.');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
