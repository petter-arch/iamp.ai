import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdtemp,copyFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {collectSourceNews,parseFeed,parseOfficialFeed} from './source-news.mjs';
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
test('publish composes source data without mutating editorial news, ratings or trends and works with no API keys',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'iamp-free-publish-'));
 try{
  for(const file of ['index.html','site-data.json','news.json','CNAME','profile-health.js','publish-data.mjs','release-watch.mjs','data-core.mjs','benchmarks.mjs','source-news.json','source-briefs.json'])await copyFile(file,join(dir,file));
  const before=await readFile(join(dir,'site-data.json'),'utf8'),archive=await readFile(join(dir,'news.json'),'utf8');
  await run(process.execPath,['publish-data.mjs'],{cwd:dir,env:{...process.env,OPENAI_API_KEY:'',YOUTUBE_API_KEY:''}});
  const pub=JSON.parse(await readFile(join(dir,'_site/site-data.json'),'utf8'));
  assert.deepEqual(pub.news,JSON.parse(before).news);assert.equal(await readFile(join(dir,'site-data.json'),'utf8'),before);assert.equal(await readFile(join(dir,'_site/news.json'),'utf8'),archive);assert(pub.sourceNews.briefs.length);assert(pub.sourceNews.entries.length);
  assert.equal(await readFile(join(dir,'_site/profile-health.js'),'utf8'),await readFile('profile-health.js','utf8'));
 }finally{await rm(dir,{recursive:true,force:true});}
});
