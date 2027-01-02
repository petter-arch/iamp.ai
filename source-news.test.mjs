import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdtemp,copyFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {collectSourceNews,enrichVideoMetadata,parseFeed,parseOfficialFeed,topic} from './source-news.mjs';
const require=createRequire(import.meta.url),ui=require('./profile-health.js');
const run=promisify(execFile),now=new Date('2026-12-23T09:00:00Z'),channel='UC'+'x'.repeat(22),source={id:'curiousrefuge',n:'Curious Refuge',handle:'@curiousrefuge',enabled:true,youtubeId:channel};
const feed=(body)=>'<feed><yt:channelId>'+channel.slice(2)+'</yt:channelId>'+body+'</feed>';
const entry=(id,title,date='2026-12-22T13:00:00Z')=>'<entry><yt:videoId>'+id+'</yt:videoId><title>'+title+'</title><published>'+date+'</published></entry>';
const rss='<rss><channel><title>Runway Dev changelog</title><item><title>Tripo H3.5 on Runway Dev</title><link>https://docs.dev.runwayml.com/changelog/#2026-12-21-tripo-h3-5-on-runway-dev</link><pubDate>Mon, 21 Dec 2026 00:00:00 GMT</pubDate></item></channel></rss>';
function mediaEntry(id, {description, thumbnail} = {}) {
 const media = [
  thumbnail && `<media:thumbnail url="${thumbnail}"/>`,
  description && `<media:description>${description}</media:description>`
 ].filter(Boolean).join('');
 return entry(id,'AI video editing').replace('</entry>',`<media:group>${media}</media:group></entry>`);
}

test('a video links to the publisher’s chapter times and shows its thumbnail in the news feed', () => {
 const id = 'video123456';
 const thumbnail = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
 const description = [
  'An interview about AI video &amp; film.',
  '0:00 Introduktion',
  '1:45 Ljus &amp; färg',
  '1:45 Upprepad tidskod',
  '02:78 Ogiltig tidskod',
  '1:02:03 Efterbearbetning'
 ].join('\n');
 const entries = parseFeed(feed(mediaEntry(id,{description,thumbnail})),source,+now);
 assert.equal(entries.length,1);
 const video = entries[0];
 assert.equal(video.img,thumbnail);
 assert.match(video.description,/AI video & film/);
 assert.deepEqual(video.parts,[
  {t:0,l:'Introduktion'},
  {t:105,l:'Ljus & färg'},
  {t:3723,l:'Efterbearbetning'}
 ]);

 const html = ui.sourceNewsMarkup({news:[],sourceNews:{entries}},+now,'sv','film');
 assert.match(html,/<img\b[^>]*\bsrc="https:\/\/i\.ytimg\.com\/vi\/video123456\/mqdefault\.jpg"/);
 assert.ok(html.includes('href="https://www.youtube.com/watch?v=video123456"'));
 assert.ok(html.includes('href="https://www.youtube.com/watch?v=video123456&amp;t=105s"'));
 assert.ok(html.includes('href="https://www.youtube.com/watch?v=video123456&amp;t=3723s"'));
 assert.ok(html.includes('Ljus &amp; färg'));
});

test('missing chapter metadata stays empty and untrusted or unrelated thumbnail URLs cannot replace the video image', () => {
 const id = 'video123456';
 const fallback = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
 for (const thumbnail of [undefined,'https://example.com/cover.jpg','https://i.ytimg.com/vi/other123456/hqdefault.jpg']) {
  const description = '<![CDATA[Source text says we filmed for 2:30 in one take.]]>';
  const [video] = parseFeed(feed(mediaEntry(id,{description,thumbnail})),source,+now);
  assert.equal(video.img,fallback);
  assert.deepEqual(video.parts,[]);
  assert.ok(video.description.includes('filmed for 2:30'));
 }
 const [withoutMetadata] = parseFeed(feed(entry(id,'Seedance 2.6')),source,+now);
 assert.equal(withoutMetadata.description,'');
 assert.deepEqual(withoutMetadata.parts,[]);
 const [official] = parseOfficialFeed(rss,+now);
 assert.equal(official.img,undefined);
 assert.equal(official.parts,undefined);
});

test('the free refresh enriches an existing link and keeps the original date and metadata through an outage', async () => {
 const id = 'video123456';
 const originalDate = '2026-12-20T08:00:00.000Z';
 const old = {id,sourceId:source.id,source:source.n,url:`https://www.youtube.com/watch?v=${id}`,title:'Seedance video',date:originalDate,cat:'film'};
 const inputs = {registry:{channels:[source]},site:{sources:[source],news:[]},now};
 const fresh = await collectSourceNews({...inputs, prior:{entries:[old]}, fetcher:async url => {
  if (url === 'https://docs.dev.runwayml.com/changelog.xml') return new Response(rss);
  assert.equal(url,`https://www.youtube.com/feeds/videos.xml?channel_id=${channel}`);
  return new Response(feed(mediaEntry(id,{description:'<![CDATA[Chapter list\n0:00 Intro\n0:30 Final render]]>'})));
 }});
 const video = fresh.entries.find(row => row.id === id);
 assert.equal(video.date,originalDate);
 assert.deepEqual(video.parts,[{t:0,l:'Intro'},{t:30,l:'Final render'}]);
 assert.ok(video.img);
 const offline = await collectSourceNews({...inputs,prior:fresh,fetcher:async () => new Response('',{status:503})});
 assert.equal(offline.status,'failed');
 assert.deepEqual(offline.entries.find(row => row.id === id),{...video,stale:true});
});

function sourceVideo(id) {
 return {
  id,title:'Seedance video',date:'2026-12-20T08:00:00.000Z',cat:'film',
  sourceId:source.id,source:source.n,url:`https://www.youtube.com/watch?v=${id}`,stale:true
 };
}
function watchPage(id, overrides = {}) {
 const videoDetails = {
  videoId:id,channelId:channel,lengthSeconds:'180',title:'Seedance video',
  shortDescription:'Filmed by the creator\n0:00 Intro\n1:40 Render\n3:00 Outside the video',
  ...overrides
 };
 return new Response(`<html><script>var ytInitialPlayerResponse = ${JSON.stringify({playabilityStatus:{status:'OK'},videoDetails})};</script></html>`);
}

test('a public watch page can restore chapters after an outage without changing feed freshness or publishing date', async () => {
 const video = sourceVideo('video123456');
 const data = {status:'failed',sources:[{id:source.id,status:'failed'}],checkedAt:null,entries:[video]};
 const site = {sources:[source]};
 const requested = [];
 const enriched = await enrichVideoMetadata(data,{site,now,fetcher:async (url,options) => {
  requested.push(url);
  assert.equal(options?.headers?.authorization,undefined);
  return watchPage(video.id);
 }});
 assert.deepEqual(requested,[video.url]);
 const row = enriched.entries[0];
 assert.deepEqual(row.parts,[{t:0,l:'Intro'},{t:100,l:'Render'}]);
 assert.match(row.description,/Filmed by the creator/);
 assert.equal(row.metadataSource,'youtube-watch');
 assert.equal(row.stale,true);
 assert.equal(row.date,video.date);
 assert.equal(enriched.status,'failed');
 assert.deepEqual(enriched.sources,data.sources);
 assert.equal(enriched.checkedAt,null);

 // A newer Atom entry can temporarily omit its media group. Retain the verified
 // publisher text until the publisher supplies a new description.
 const restored = await collectSourceNews({
  registry:{channels:[source]},site,prior:enriched,now,fetcher:async url =>
   url.startsWith('https://www.youtube.com/feeds/') ? new Response(feed(entry(video.id,'Seedance video'))) : new Response(rss)
 });
 const retained = restored.entries.find(item => item.id === video.id);
 assert.equal(retained.description,row.description);
 assert.deepEqual(retained.parts,row.parts);
 assert.equal(retained.date,video.date);
 const repeated = [];
 await enrichVideoMetadata(restored,{site,now,fetcher:async url => { repeated.push(url); return watchPage(video.id); }});
 assert.deepEqual(repeated,[]);
});

test('fallback verifies both video and channel, throttles failed attempts and ignores unrelated URLs and existing descriptions', async () => {
 const wrongVideo = sourceVideo('video123450'), wrongChannel = sourceVideo('video123451'), unavailable = sourceVideo('video123452');
 const feedOnly = {...sourceVideo('video123453'),description:'An original description without any chapter markers.',parts:[]};
 const unrelated = {...sourceVideo('video123454'),url:'https://example.com/video123454'};
 const [official] = parseOfficialFeed(rss,+now);
 const site = {sources:[source]}, data = {entries:[wrongVideo,wrongChannel,unavailable,feedOnly,unrelated,official]};
 const requested = [];
 const fetcher = async url => {
  requested.push(url);
  if (url === wrongVideo.url) return watchPage('other123456');
  if (url === wrongChannel.url) return watchPage(wrongChannel.id,{channelId:'UC'+'z'.repeat(22)});
  return new Response('',{status:503});
 };
 const result = await enrichVideoMetadata(data,{site,now,fetcher});
 assert.deepEqual(requested.slice().sort(),[wrongVideo.url,wrongChannel.url,unavailable.url].sort());
 for (const original of [wrongVideo,wrongChannel,unavailable]) {
  const updated = result.entries.find(item => item.id === original.id);
  assert.equal(updated.description || '','');
  assert.deepEqual(updated.parts || [],[]);
  assert.equal(updated.metadataAttemptedAt,now.toISOString());
 }
 requested.length = 0;
 await enrichVideoMetadata(result,{site,now:new Date(+now+3600000),fetcher});
 assert.deepEqual(requested,[]);
 const refreshed = await collectSourceNews({
  registry:{channels:[source]},site,prior:result,now:new Date(+now+3600000),fetcher:async url =>
   url.startsWith('https://www.youtube.com/feeds/') ? new Response(feed(entry(unavailable.id,'Seedance video'))) : new Response(rss)
 });
 await enrichVideoMetadata(refreshed,{site,now:new Date(+now+3600000),fetcher});
 assert.deepEqual(requested,[]);
 await enrichVideoMetadata(result,{site,now:new Date(+now+25*3600000),fetcher});
 assert.deepEqual(requested.sort(),[wrongVideo.url,wrongChannel.url,unavailable.url].sort());
});

test('free ingestion accepts credential-free public sources, filters irrelevant, future and duplicates',async()=>{
 const requested=[];
 const site={sources:[source],news:[{id:'abcdefghijk',editorialStatus:'approved'}],platforms:[{rating:97}],trends:{scores:{x:1}}};
 const before=JSON.stringify(site);
 const data=await collectSourceNews({registry:{channels:[source]},site,now,fetcher:async(url,options)=>{
  requested.push(url);assert(!options.headers?.authorization);
  if(url.includes('youtube.com/feeds/'))return new Response(feed(entry('abcdefghijk','Seedance 2.6')+entry('abcdefghij2','AI Video &amp; film')+entry('abcdefghij3','New camera lens')+entry('abcdefghij4','Seedance sale')+entry('abcdefghij5','AI image update','2027-01-01T00:00:00Z')));
  if(url==='https://docs.dev.runwayml.com/changelog.xml')return new Response(rss);
  throw Error('Forbidden network path');
 }});
 assert.equal(requested.length,2);assert.equal(JSON.stringify(site),before);
 assert.equal(data.entries.length,2);assert.equal(data.entries[0].title,'AI Video & film');assert.equal(data.entries[1].cat,'3d');
 assert.equal(data.status,'ok');assert.equal(data.sources.length,2);
 assert.throws(()=>parseFeed(feed('').replace(channel.slice(2),'wrong'),source,+now),/identity/);
 assert.throws(()=>parseOfficialFeed(rss.replace('Runway Dev changelog','Other'),+now),/Invalid/);
 const failed=await collectSourceNews({registry:{channels:[source]},site,prior:data,now:new Date(+now+3600000),fetcher:async()=>new Response('',{status:503})});
 assert.equal(failed.status,'failed');assert.equal(failed.checkedAt,data.checkedAt);assert.deepEqual(failed.entries.map(x=>x.date),data.entries.map(x=>x.date));assert(failed.entries.every(x=>x.stale));
 const partial=await collectSourceNews({registry:{channels:[source]},site,prior:data,now:new Date(+now+3600000),fetcher:async url=>url.includes('youtube')?new Response(feed(entry('abcdefghij2','AI Video updated','2026-12-23T08:00:00Z'))):new Response('',{status:500})});
 assert.equal(partial.status,'partial');assert.equal(partial.entries[0].date,data.entries[0].date);assert.equal(partial.entries[1].stale,true);
});
test('source UI safely separates reviewed updates from links, filters category and ignores unsafe URLs',()=>{
 const data={news:[],sourceNews:{status:'ok',checkedAt:now.toISOString(),sources:[{status:'ok'}],entries:[{id:'abc12345678',title:'<script>Unsafe</script>',url:'https://www.youtube.com/watch?v=abc12345678',source:'Creator',date:'2026-12-22',cat:'film'},{id:'bad',title:'Malicious',url:'javascript:alert(1)',source:'bad',date:'2026-12-22',cat:'film'}],briefs:[]}};
 const html=ui.sourceNewsMarkup(data,+now,'sv','film');assert(html.includes('Nytt från källorna'));assert(html.includes('&lt;script&gt;Unsafe&lt;/script&gt;'));assert(!html.includes('javascript:'));assert(!html.includes('Malicious'));assert(!ui.sourceNewsMarkup(data,+now,'en','foto').includes('Unsafe'));
});
test('publish retains editorial content, composes trends from source videos and works with no API keys',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'iamp-free-publish-'));
 try{
  for(const file of ['index.html','site-data.json','news.json','CNAME','profile-health.js','publish-data.mjs','release-watch.mjs','data-core.mjs','benchmarks.mjs','source-news.json','source-briefs.json'])await copyFile(file,join(dir,file));
  const before=await readFile(join(dir,'site-data.json'),'utf8'),archive=await readFile(join(dir,'news.json'),'utf8');
  await run(process.execPath,['publish-data.mjs'],{cwd:dir,env:{...process.env,OPENAI_API_KEY:'',YOUTUBE_API_KEY:''}});
  const pub=JSON.parse(await readFile(join(dir,'_site/site-data.json'),'utf8'));
  const withoutLinks=n=>{const {platformIds,...rest}=n;return rest;};assert.deepEqual(pub.news.map(withoutLinks),JSON.parse(before).news.map(withoutLinks));assert.equal(await readFile(join(dir,'site-data.json'),'utf8'),before);assert.equal(await readFile(join(dir,'_site/news.json'),'utf8'),archive);assert(pub.sourceNews.briefs.length);assert(pub.sourceNews.entries.length);assert.equal(pub.trends.sourceCheckedAt,pub.sourceNews.checkedAt);assert.equal(pub.platforms.find(p=>p.id==='seedance-2-5').editorialScores.overall,92);assert(pub.platforms.some(p=>p.n==='Seedance 2.6'&&!p.editorialScores));
  assert.equal(await readFile(join(dir,'_site/profile-health.js'),'utf8'),await readFile('profile-health.js','utf8'));
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('free title filter retains creative short films, AI drama and game development without broad irrelevant news',()=>{
 for(const title of ['The Goldfish | An AI Short Film','How to Make Addictive AI Dramas (Full Course)',"Opus 5.6 Makes INSANE Videos Now (It’s Over)"])assert.equal(topic(title),'film',title);
 for(const title of ['ChatGPT Built an Underwater Game in 12 Hours','ChatGPT 6.3 Astra Makes Insane Games (Full Tutorial)','Claude Opus 5.6 Is a 3D Game Dev Genius'])assert.equal(topic(title),'3d',title);
 assert.equal(topic('The insane progress of AI','00:36 Video generation\n03:38 Image generation\n05:53 Math'),'tech');
 for(const title of ['I Tested An AI Travel Agent On My Business Trip','Fine, Amazon. I’m Impressed.','AI video sale','Blender 3D Holiday Cookies Animation Tutorial'])assert.equal(topic(title,'Thanks to sponsor Higgsfield'),null,title);
 const entries=parseFeed(feed(mediaEntry('video123456',{description:'An AI short film made with Muse Video 2.'}).replace('AI video editing','The Goldfish | An AI Short Film')),source,+now);
 assert.equal(entries.length,1);
});

test('general creative AI news includes substantial publisher chapters while keeping the scope narrow', () => {
 const demo = ['0:00 Intro','1:45 Pricing, Availability and Claude 3D Builds','12:31 Letting Claude Control Blender','23:32 Chip to City and an Opus Music Video'].join('\n');
 const roundup = ['0:00 Intro','13:03 Meta Muse Video','25:06 Lyria 4 in Flow Music','25:28 Google Flow’s Video Agent'].join('\n');
 assert.equal(topic('I Asked Claude Opus 5.6 to Impress Me...',demo),'tech');
 assert.equal(topic('AI News: We Got A Flood of New AI This Week!',roundup),'tech');
 assert.equal(topic('I Tried an AI Travel Agent','0:00 Intro\n1:23 My itinerary\n5:00 Sponsor: Claude 3D Builds\n8:00 Sponsor: Lyria 4'),null);
 assert.equal(topic('AI News','0:00 Intro\n1:00 Claude 3D Builds\n2:00 Letting Claude Control Blender'),null);
 assert.equal(topic('AI News','Thanks to Claude 3D Builds and Lyria 4'),null);
 assert.equal(topic('AI News giveaway',demo),null);
 assert.equal(topic('New camera lens',demo),null);
 assert.equal(topic('Music video editing'),null,'chapter-only vocabulary does not broaden titles');
 const [video]=parseFeed(feed(mediaEntry('video123456',{description:demo}).replace('AI video editing','I Asked Claude Opus 5.6 to Impress Me...')),source,+now);
 assert.equal(video.cat,'tech');
 assert.equal(video.parts.length,4);
 assert.equal(video.parts[2].t,751);
 assert.equal(video.img,'https://i.ytimg.com/vi/video123456/hqdefault.jpg');
});

test('named image versions and hands-free Photoshop workflows qualify without admitting generic AI roundups or ads',()=>{
 const intro='I made my next YouTube thumbnail in Photoshop without touching my mouse ONCE.\n\nWith @OpenAI new Skydive feature, you can control your computer just by talking to ChatGPT.\n\nDiscover More:\nBrand sponsorship inquiries';
 assert.equal(topic('I Used Photoshop With NO HANDS',intro),'foto');
 assert.equal(topic('Qwen Image 3.5 editing test'),'foto');
 assert.equal(topic('AI News: Anthropic Really Messed This Up','0:00 Intro\n0:47 Privacy news\n15:29 ChatGPT and Codex Get Stereo Sound\n15:54 Qwen Image 3.5\n16:15 DrivingBench Puts AI Behind the Wheel'),'tech');
 for(const [title,desc] of [
  ['I Used Photoshop With NO HANDS','Skydive #AI #Photoshop'],
  ['I Used Photoshop With NO HANDS','I made my next thumbnail. Discover more tools.'],
  ['I Used Photoshop With NO HANDS','Sponsored by Skydive. I made a thumbnail.'],
  ['I Used Photoshop With NO HANDS','I made a thumbnail.\nDiscover More:\nSkydive'],
  ['Photoshop keyboard shortcuts',intro],
  ['AI News','0:00 Intro\n3:00 Qwen Image 3.5\n4:00 Sponsor: ChatGPT and Codex Get Stereo Sound'],
  ['AI News','0:00 Intro\n3:00 Qwen Image 3.5\n4:00 Nano Banana'],
  ['AI News','0:00 Intro\n3:00 Stereo Sound\n4:00 Qwen Image 3.5'],
  ['AI News','Qwen Image 3.5 and ChatGPT and Codex Get Stereo Sound']
 ])assert.equal(topic(title,desc),null,title+' / '+desc);
 const descriptions=[
  ['gkcx22Z7lqs','I Used Photoshop With NO HANDS',intro,'foto'],
  ['djqWBt0TY1A','AI News: Anthropic Really Messed This Up','0:00 Intro\n15:29 ChatGPT and Codex Get Stereo Sound\n15:54 Qwen Image 3.5','tech']
 ];
 const xml=feed(descriptions.map(([id,title,desc])=>entry(id,title).replace('</entry>','<media:group><media:description><![CDATA['+desc+']]></media:description></media:group></entry>')).join(''));
 const parsed=parseFeed(xml,source,+now);
 assert.deepEqual(parsed.map(e=>[e.id,e.cat]),descriptions.map(([id,,,cat])=>[id,cat]));
 assert.ok(parsed.every(e=>e.img.includes(e.id)));
 assert.equal(parsed[1].parts.find(p=>p.t===954).l,'Qwen Image 3.5');
});
