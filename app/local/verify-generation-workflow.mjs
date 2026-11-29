import assert from 'node:assert/strict';
import { savePlanThenArtwork } from '../src/lib/generationWorkflow.js';
const drafts = [
 { title:'Company A', platform:'facebook', brand_id:'a', publish_provider:'zernio', publish_channel_ids:['a-account'] },
 { title:'Company B', platform:'instagram', brand_id:'b', publish_provider:'buffer', publish_channel_ids:['b-account'] },
];
let saved=false; let active=0; let maxActive=0; const updated=[];
const result=await savePlanThenArtwork(drafts,{
 withArtwork:true,
 save:async rows=>{saved=true;return rows.map((p,i)=>({...p,id:String(i)}));},
 generate:async p=>{assert.ok(saved);active++;maxActive=Math.max(maxActive,active);await new Promise(r=>setTimeout(r,2));active--;if(p.brand_id==='a')throw Error('Image provider failed');return {url:'/image.png'};},
 attach:async(p,m)=>({...p,media_url:m.url}),onUpdated:p=>updated.push(p),
});
assert.equal(result.failed,1);assert.equal(result.posts.length,2);assert.equal(maxActive,1);
assert.equal(updated[0].brand_id,'b');assert.deepEqual(updated[0].publish_channel_ids,['b-account']);
let generated=false;
await assert.rejects(savePlanThenArtwork(drafts,{withArtwork:true,save:async()=>{throw Error('Database unavailable');},generate:async()=>{generated=true;}}),/Database unavailable/);
assert.equal(generated,false);
await assert.rejects(savePlanThenArtwork(drafts,{withArtwork:true,save:async()=>drafts,generate:async()=>{generated=true;}}),/not confirmed saved/);
assert.equal(generated,false);
let calls=0;
const stopped=await savePlanThenArtwork(drafts,{withArtwork:true,save:async rows=>rows.map((p,i)=>({...p,id:String(i)})),shouldStop:()=>calls>0,generate:async()=>{calls++;return {url:'/image.png'};},attach:async p=>p});
assert.equal(calls,1);assert.equal(stopped.stopped,true);
console.log('Drafts save before artwork; media jobs run one at a time; one image failure preserves every draft and does not stop other companies; cancelling stops later jobs; destinations remain unchanged.');
