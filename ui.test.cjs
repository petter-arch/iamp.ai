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
const unrated={...state.platforms[0],rating:null,tech:null,speed:null,pricev:null,benchmark:null};
assert(context.platCard(unrated,0).includes('Inget aktuellt oberoende betyg'));assert(!context.platCard(unrated,0).includes('>null<'));
context.PLATS[0]=unrated;context.renderCmpCols();assert(!els['cmp-chart'].innerHTML.includes('>null<'));
console.log('PASS: full details, all chapters, new channels, comparisons and last-good fallback.');

const anchorDate=new Date().toISOString();
function fixture(index,elo,board='image',task='Text-to-image',label='AA-Image-T2I v2.1'){
 const p={...state.platforms[index]};
 return {...p,benchmark:{model:p.n,variant:p.n,board,task,label,elo,ci:14,provider:'Artificial Analysis',url:'https://artificialanalysis.ai/example-test',checkedAt:anchorDate}};
}
const first=fixture(0,1220), second=fixture(1,1115), video=fixture(1,1000,'video','Image-to-video with audio','AA-Video-I2V v2.1');
const shown=context.platCard(first,0);
for(const value of ['1220 Elo ± 14','AA-Image-T2I v2.1','Artificial Analysis',anchorDate.slice(0,10)])assert(shown.includes(value));
assert(!shown.includes('class="prating'));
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
const editorial={...first,editorialScores:{model:first.n,value:71,performance:89}};
context.PLATS=[editorial,second,{...video,id:'video-test'},unrated];
context.siteState={trends:{calculatedAt:anchorDate,scores:{[first.id]:2,[second.id]:4,'video-test':0}}};
const simple=context.platCard(editorial,0), quiet=context.platCard(unrated,3);
assert.equal((simple.match(/class="rating-disc/g)||[]).length,3);
assert(simple.includes('Prisvärde')&&simple.includes('Prestanda')&&simple.includes('Popularitet'));
assert(simple.includes('stroke-dasharray="71 100"')&&simple.includes('stroke-dasharray="89 100"')&&simple.includes('stroke-dasharray="50 100"'));
assert(simple.indexOf('class="rating-price"')<simple.indexOf('class="rating-rings"'));
assert(simple.indexOf('1220 Elo')>simple.indexOf('<details'));
assert.equal(context.popularityScore(second),100);
assert.equal(context.popularityScore(context.PLATS[2]),0);
assert.equal(context.popularityScore(editorial,Date.parse(anchorDate)+27*3600000),null);
assert.equal(context.editorialScore({...editorial,n:'Wrong variant'},'value'),null);
assert(quiet.includes('Saknas'));
console.log('PASS: three % arcs, exact editorial origin, scoped popularity, price first and optional Elo.');
