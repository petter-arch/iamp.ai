import test from 'node:test';import assert from 'node:assert/strict';import {parseElo,publicCatalogue,refreshBenchmarks} from './benchmarks.mjs';
test('exact variant and interval required',()=>{assert.deepEqual(parseElo('GPT Image 2.6 Sunburst (max) 1263±14 95% interval 1249 to 1277','GPT Image 2.6 Sunburst (max)'),{elo:1263,ci:14});assert.equal(parseElo('GPT Image 2.6 Flare (max) 1227±12 95% interval','GPT Image 2.6 Sunburst (max)'),null);});
test('public data drops legacy ratings; failed fetch does not renew timestamp',async()=>{const s={platforms:[{id:'chatgpt-images-2-0',n:'ChatGPT Images 2.6',rating:95}]};publicCatalogue(s);assert.equal(s.platforms[0].rating,null);assert.equal(s.platforms[0].benchmark.elo,1263);const old=s.platforms[0].benchmark.checkedAt;await refreshBenchmarks(s,async()=>{throw Error('blocked')},'2026-11-26');assert.equal(s.platforms[0].benchmark.checkedAt,old);});

test('Seedance 2.6 separate audio boards and version-safe defaults; failed refresh preserves each observation',async()=>{
 const s={platforms:[{id:'seedance-2-6',n:'Seedance 2.6',rating:null,tech:null,speed:null,pricev:null},{id:'seedance-2-5',n:'Seedance 2.5',editorialScores:{model:'Seedance 2.5',overall:92,tech:97,speed:80,value:65}}]};
 publicCatalogue(s);const [p,old]=s.platforms;
 assert.equal(p.benchmark.elo,1238);assert.equal(p.benchmark.rank,3);assert.equal(p.benchmarkI2V.elo,1217);assert.equal(p.benchmarkI2V.rank,2);assert.equal(p.rating,null);assert.equal(old.editorialScores.tech,97);assert.equal(old.benchmarkI2V,undefined);
 const t='2026-12-28T07:00:00Z';
 let report=await refreshBenchmarks(s,async url=>url.includes('image-to-video')?'AA-Video-I2V v2.1 Overall Ranks models on animating a source image into video with audio. 3 2-4 Dreamina Seedance 2.6 1220 ±16 95% interval 1204 to 1236':'AA-Video-T2V v2.1 Overall Ranks models on generating video with audio. 4 3-5 Dreamina Seedance 2.6 1240 ±14 95% interval 1226 to 1254',t);
 assert.equal(p.benchmark.rank,4);assert.equal(p.benchmark.elo,1240);assert.equal(p.benchmarkI2V.rank,3);assert.equal(p.benchmarkI2V.elo,1220);assert.equal(report['video-i2v'].updated,1);
 const oldI2V=structuredClone(p.benchmarkI2V);
 await refreshBenchmarks(s,async url=>url.includes('image-to-video')?'AA-Video-I2V-Silent v2.1 Overall Ranks without audio 1 1 Dreamina Seedance 2.6 1500 ±5 95% interval 1495 to 1505':'AA-Video-T2V v2.1 Overall Ranks video with audio 3 3 Dreamina Seedance 2.6 1241 ±14 95% interval 1227 to 1255','2026-12-29');
 assert.equal(p.benchmark.elo,1241);assert.deepEqual(p.benchmarkI2V,oldI2V);
 p.n='Seedance 2.7';publicCatalogue(s);assert.equal(p.benchmark,undefined);assert.equal(p.benchmarkI2V,undefined);
});
