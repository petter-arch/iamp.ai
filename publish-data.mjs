import {mkdir,copyFile,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {applyOfficialReleases} from './release-watch.mjs';
import {trends} from './data-core.mjs';
import {publicCatalogue} from './benchmarks.mjs';
await mkdir('_site',{recursive:true});
for(const file of ['news.json','CNAME','profile-health.js'])await copyFile(file,'_site/'+file);
const data=JSON.parse(await readFile('site-data.json','utf8'));
if(applyOfficialReleases(data))data.trends={calculatedAt:new Date().toISOString(),windowDays:30,halfLifeDays:7,scores:trends(data.news,data.platforms,new Date().toISOString())};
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
// Source links/briefs are an independent channel, never editorial history or trend inputs.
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
publicCatalogue(data);
await writeFile('_site/site-data.json',JSON.stringify(data,null,2)+'\n');
const html=await readFile('index.html','utf8');
if(!html.includes('</body>'))throw Error('Missing body terminator; refusing an incomplete publication');
const version=createHash('sha256').update(await readFile('profile-health.js')).digest('hex').slice(0,12);
// Keep the approved original layout intact; add the small status enhancement
// after its existing script. Cache-bust the enhancement on each code change.
await writeFile('_site/index.html',html.replace('</body>','<script src="profile-health.js?v='+version+'"></script>\n</body>'));
await writeFile('_site/.nojekyll','');
