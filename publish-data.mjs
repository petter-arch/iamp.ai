import {mkdir,copyFile,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {applyOfficialReleases} from './release-watch.mjs';
import {trends,articleKey} from './data-core.mjs';
import {publicCatalogue} from './benchmarks.mjs';
await mkdir('_site',{recursive:true});
for(const file of ['news.json','CNAME','profile-health.js'])await copyFile(file,'_site/'+file);
const data=JSON.parse(await readFile('site-data.json','utf8'));
applyOfficialReleases(data);
// Restore only the original editorial scores still attached to this exact record.
// Never republish archived scores after a model version changes.
for(const model of data.platforms){
 const valid=x=>Number.isInteger(x)&&x>=0&&x<=100;
 const editorial=model.ratingBasis?.type==='original-editorial';
 const score=x=>editorial&&valid(x)?x:null;
 const fields={overall:score(model.rating),tech:score(model.tech),speed:score(model.speed),value:score(model.pricev)};
 delete model.editorialScores;
 if(Object.values(fields).some(x=>x!==null))model.editorialScores={model:model.n,...fields};
}
// Source links/briefs remain separate from editorial history. Exact current-model mentions in dated video titles and publisher chapters also inform trend popularity.
try{
 const sourceNews=JSON.parse(await readFile('source-news.json','utf8'));
 if(sourceNews.version!==1||!Array.isArray(sourceNews.entries)||!Array.isArray(sourceNews.sources))throw Error('Invalid source news');
 data.sourceNews=sourceNews;
}catch(e){if(e.code!=='ENOENT')throw e;}
try{
 const briefs=JSON.parse(await readFile('source-briefs.json','utf8'));
 if(!Array.isArray(briefs))throw Error('Invalid official briefs');
 data.sourceNews={...data.sourceNews,briefs};
}catch(e){if(e.code!=='ENOENT')throw e;}
// Count source videos once, using exact version-name matches, not quality claims.
const known=new Set(data.news.filter(n=>!n.editorialStatus||n.editorialStatus==='approved').map(articleKey));
const mentions=(data.sourceNews?.entries||[]).filter(n=>!n.stale&&/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/.test(n.url)&&!known.has(n.id)).map(n=>{
 const words=[n.title,...(n.parts||[]).map(c=>c.l)].join(' ').normalize('NFKC').toLowerCase();
 const platformIds=data.platforms.filter(p=>[p.n,...(p.aliases||[])].some(name=>{
  const nameKey=String(name).normalize('NFKC').toLowerCase();
  if(nameKey.length<5)return false;
  let start=0,i;
  while((i=words.indexOf(nameKey,start))!==-1){const before=words[i-1]||'',after=words[i+nameKey.length]||'';if(!/[\p{L}\p{N}.]/u.test(before)&&!/[\p{L}\p{N}.]/u.test(after))return true;start=i+1;}
  return false;
 })).map(p=>p.id);
 return {id:n.id,url:n.url,date:n.date,chans:[n.source],platformIds};
});
const now=new Date().toISOString();
data.trends={calculatedAt:now,windowDays:30,halfLifeDays:7,scores:trends([...data.news,...mentions],data.platforms,now),sourceCheckedAt:data.sourceNews?.checkedAt||null};
publicCatalogue(data);
// The older editorial profile predates the independent benchmark. Do not publish
// its contradictory claim for this exact version; freshness remains a UI check.
for(const model of data.platforms){
 if(model.id==='seedance-2-5'&&model.n==='Seedance 2.5'&&model.benchmark?.model===model.n)model.cons=model.cons.filter(x=>x!=='Oberoende jämförelsebetyg saknas');
}
await writeFile('_site/site-data.json',JSON.stringify(data,null,2)+'\n');
const html=await readFile('index.html','utf8');
if(!html.includes('</body>'))throw Error('Missing body terminator; refusing an incomplete publication');
const version=createHash('sha256').update(await readFile('profile-health.js')).digest('hex').slice(0,12);
// Keep the approved original layout intact; add the small status enhancement
// after its existing script. Cache-bust the enhancement on each code change.
await writeFile('_site/index.html',html.replace('</body>','<script src="profile-health.js?v='+version+'"></script>\n</body>'));
await writeFile('_site/.nojekyll','');
