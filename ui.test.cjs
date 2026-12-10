const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const file='index.html';
const html=fs.readFileSync(file,'utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
class Element{
 constructor(id){this.id=id;this.innerHTML='';this.value='';this.textContent='';this.dataset={};this.style={setProperty(){}};this.attrs={};this.listeners={};this.classList={add(){},remove(){},toggle(){},contains(){return false}};this.scrollWidth=0;}
 addEventListener(k,f){(this.listeners[k]??=[]).push(f)} removeEventListener(){} setAttribute(k,v){this.attrs[k]=v} getAttribute(k){return this.attrs[k]||null} appendChild(){} remove(){} focus(){} closest(){return this} contains(){return false} getBoundingClientRect(){return {top:0,left:0,width:100,height:100}} querySelectorAll(){return []} querySelector(){return null} getContext(){return {}} 
}
const els=Object.fromEntries([...ids].map(id=>[id,new Element(id)]));
const doc={getElementById(id){return els[id]||null},querySelectorAll(){return []},querySelector(s){return s==='.top'?els[Object.keys(els)[0]]:null},addEventListener(){},removeEventListener(){},body:new Element('body'),documentElement:new Element('html'),createElement(){return new Element('created')},createElementNS(){return new Element('created')}};
const context={document:doc,window:{innerWidth:1280,innerHeight:850,scrollTo(){}},navigator:{language:'sv',languages:['sv']},localStorage:{getItem(){return null},setItem(){}},location:{search:''},URL,URLSearchParams,Date,console,setTimeout(){},setInterval(){},clearInterval(){},clearTimeout(){},requestAnimationFrame(){},cancelAnimationFrame(){},fetch(){return Promise.reject(Error('Offline test'))},getComputedStyle(){return {getPropertyValue(){return ''}}}};
vm.createContext(context);vm.runInContext(script,context,{timeout:5000});

const state=JSON.parse(fs.readFileSync('site-data.json','utf8'));
context.adoptData(state);
assert(context.PLATS.length>=48);
for(const n of state.news){const card=context.newsCard(n,false);for(const part of n.parts||[])assert(card.includes(context.escapeHtml(context.T(part.l))));assert(card.includes(n.full.split('\n\n')[0]));}
for(const p of state.platforms){const detail=context.platDetail(p,state.platforms.indexOf(p));for(const k of ['pros','cons','tags','caps'])for(const v of p[k])assert(detail.includes(v));}
context.showArchive=true;context.feedCat='alla';assert.equal(context.feedData().length,state.news.filter(n=>!n.editorialStatus||n.editorialStatus==='approved').length);assert(context.feedData().every(n=>!n.editorialStatus||n.editorialStatus==='approved'));assert.equal(context.siteState.news.length,state.news.length);
context.feedCat='tech';assert(context.feedData().every(n=>n.cat==='tech'||n.cat==='robot'));
context.cmpToggle(0);context.cmpToggle(1);context.renderCmpCols();assert(els['cmp-cols'].innerHTML.includes(state.platforms[0].caps[0]));
assert.throws(()=>context.adoptData({...state,news:[]}));
assert.throws(()=>context.adoptData({...state,platforms:state.platforms.slice(1)}));
context.adoptData({...state,updatedAt:'2026-09-09T08:00:00Z'});
context.fetchNews().then(ok=>{assert.equal(ok,false);assert.equal(context.lastUpdated.toISOString(),'2026-09-09T08:00:00.000Z');});
assert.equal(context.CHANNELS.reduce((a,g)=>a+g.items.length,0),state.sources.length);
for(const name of ['PiXimperfect','The Dor Brothers','William Faucher','Venus Theory','Two Minute Papers'])assert(els.tgrid.innerHTML.includes(name));
const unrated={...state.platforms[2],rating:null,tech:null,speed:null,pricev:null,benchmark:null};
assert(context.platCard(unrated,0).includes('Inget aktuellt oberoende betyg'));assert(!context.platCard(unrated,0).includes('>null<'));
context.PLATS[0]=unrated;context.renderCmpCols();assert(!els['cmp-chart'].innerHTML.includes('>null<'));
console.log('PASS: full details, all chapters, new channels, comparisons and last-good fallback.');

const anchorDate=new Date().toISOString();
function fixture(index,elo,board='image',task='Text-to-image',label='AA-Image-T2I v2.1'){
 const p={...state.platforms[index]};
 return {...p,benchmark:{model:p.n,variant:p.n,board,task,label,elo,ci:14,provider:'Artificial Analysis',url:'https://artificialanalysis.ai/example-test',checkedAt:anchorDate}};
}
const first=fixture(2,1220), second=fixture(1,1115), video=fixture(1,1000,'video','Image-to-video with audio','AA-Video-I2V v2.1');
const shown=context.platCard(first,0);
for(const value of ['1220 Elo ± 14','AA-Image-T2I v2.1','Artificial Analysis',anchorDate.slice(0,10)])assert(shown.includes(value));
assert(shown.includes('Helhetsbetyg'));
for(const bad of [{...first.benchmark,model:'other'},{...first.benchmark,checkedAt:'2000-01-01'},{...first.benchmark,url:'https://example.com/not-aa'}]){
 assert(context.platCard({...first,benchmark:bad},0).includes('Inget aktuellt oberoende betyg'));
}
context.PLATS[0]=first;context.PLATS[1]=second;context.cmpSet=[0,1];context.renderCmpCols();
assert(els['cmp-cols'].innerHTML.includes('1115 Elo ± 14'));
assert(!els['cmp-cols'].innerHTML.includes('/100'));
assert.equal(els['cmp-chart'].textContent,'Elo är jämförbart inom samma test.');
context.PLATS[1]=video;context.renderCmpCols();
assert.equal(els['cmp-chart'].textContent,'Olika tester: Elo-betygen kan inte jämföras direkt.');
context.PLATS[1]={...second,benchmark:{...second.benchmark,label:'Different version'}};
context.renderCmpCols();assert(els['cmp-chart'].textContent.includes('kan inte jämföras'));
context.LANG='en';assert(context.platCard(unrated,0).includes('No current independent rating'));
console.log('PASS: independent Elo, no scores for stale/wrong variants, and same-test comparison.');



context.LANG='sv';
const editorial={...first,editorialScores:{model:first.n,overall:92,tech:89,speed:83,value:71}};
context.PLATS=[editorial,second,unrated];
const simple=context.platCard(editorial,0), quiet=context.platCard(unrated,2);
assert.equal((simple.match(/rating-classic-disc/g)||[]).length,3);
for(const label of ['Teknik','Snabbhet','Prisvärde','Helhetsbetyg','Pris:','Redaktionella betyg, 0–100'])assert(simple.includes(label));
for(const score of [92,89,83,71])assert(simple.includes('--p:'+score));
assert(!simple.includes('Popularitet'));
assert(simple.indexOf('class="rating-price"')<simple.indexOf('class="pbars rating-rings"'));
assert(simple.indexOf('1220 Elo')>simple.indexOf('<details'));
assert.equal(context.editorialScore({...editorial,n:'Wrong variant'},'value'),null);
assert(quiet.includes('Ej bedömt')&&!quiet.includes('--p:'));
assert(context.compareEditorial({p:editorial},{p:unrated})<0);
console.log('PASS: original tech, speed, value and overall rings, exact editorial origin and no placeholder dash.');

const image26=state.platforms.find(p=>p.n==='ChatGPT Images 2.6');
assert(image26);
const freshMax={...image26,benchmark:{...image26.benchmark,checkedAt:anchorDate}};
const variants=context.scoreContent(freshMax,'full',Date.parse(anchorDate));
assert.equal((variants.match(/rating-classic-disc/g)||[]).length,3);
for(const value of ['--p:75','--p:52','--p:100','0,044 USD/bild','28,7 s','Flare Auto','67,3/100','14,8 s','0,081 USD/bild','Jämför varianter','Sunburst Max · separat test','AIMultiple','Artificial Analysis'])assert(variants.includes(value),value);
assert(!variants.includes('Helhetsbetyg')&&!variants.includes('Ej bedömt'));
assert.equal(context.editorialScore(image26,'overall'),null);
assert(!context.scoreContent({...image26,n:'ChatGPT Images 2.0'},'full').includes('Jämför varianter'));
assert(!context.scoreContent({...image26,id:'other'},'full').includes('Jämför varianter'));
assert(!context.scoreContent(freshMax,'full',Date.parse(anchorDate)+8*86400000).includes('0,21072'));
context.LANG='en';
assert(context.scoreContent(image26,'full',Date.parse(anchorDate)).includes('0.044 USD/image'));
assert(context.scoreContent(image26,'full',Date.parse(anchorDate)).includes('Compare variants'));
console.log('PASS: Images 2.6 Auto scores, exact model guard, separate Max test and bilingual comparison.');
context.LANG='sv';
assert(context.scoreContent(image26,'compact').includes('Testpoäng'));
assert(!context.platDetail(image26,0).includes('kvalitetsbetyg saknas'));
const seed25=state.platforms.find(p=>p.id==='seedance-2-5');
assert(seed25);
const seed=context.scoreContent(seed25,'full');
assert.equal((seed.match(/rating-classic-disc/g)||[]).length,3);
for(const label of ['--p:97','--p:80','--p:65','--p:92','1,39 USD','3,41 USD','255,5 s','1,86 USD','Seedance 2.0','45/53','43/53','Så bedömdes modellen','Artificial Analysis'])assert(seed.includes(label),label);
assert(!seed.includes('Ej bedömt'));
assert(!context.scoreContent({...seed25,n:'Seedance 2.5 Flash'},'full').includes('--p:97'));
assert.equal(context.editorialScore(seed25,'overall'),92);
assert.equal(context.scoreContent(seed25,'compact'),'92');
console.log('PASS: Seedance 2.5 technique, speed, value and exact version scope.');
const dec9=Date.parse('2026-12-10T00:00:00Z');
const dec9Seed={...seed25,benchmark:{model:seed25.n,variant:'Dreamina Seedance 2.5',board:'video',task:'Text-to-video with audio',label:'AA-Video-T2V v2.1',elo:1151,ci:11,provider:'Artificial Analysis',url:'https://artificialanalysis.ai/embed/text-to-video-leaderboard/leaderboard/text-to-video',checkedAt:'2026-12-09T19:00:42.071Z'}};
const dated=context.scoreContent(dec9Seed,'full',dec9);
for(const value of ['Historisk bild-till-video-mätning','7 dec 2026','Text till video med ljud · separat oberoende mätning','AA-Video-T2V v2.1','1151 Elo ± 11','2026-12-09'])assert(dated.includes(value),value);
assert(dated.indexOf('1151 Elo')>dated.indexOf('<details'));
assert(!context.scoreContent(dec9Seed,'full',dec9+8*86400000).includes('1151 Elo'));
assert(!context.scoreContent({...dec9Seed,benchmark:{...dec9Seed.benchmark,task:'Image-to-video with audio',label:'AA-Video-I2V v2.1'}},'full',dec9).includes('1151 Elo'));
assert(!context.scoreContent({...seed25,id:'different'},'full').includes('--p:97'));
assert(context.platCard(seed25,0).includes('--p:92'));
assert(!context.platDetail(seed25,0).includes('kvalitetsbetyg saknas'));
context.PLATS=[seed25,image26];context.cmpSet=[0,1];context.renderCmpCols();
assert(els['cmp-cols'].innerHTML.includes('--p:92'));
context.LANG='en';
const english=context.scoreContent(dec9Seed,'full',dec9);
for(const value of ['1.39 USD','3.41 USD','Text-to-video with audio · separate independent benchmark','1151 Elo ± 11','2026-12-09','Historical image-to-video'])assert(english.includes(value),value);
console.log('PASS: Seedance dates, independent benchmark isolation, stale data, compact/full/compare views and both languages.');
