import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const configured=[
 {id:'primary',label:'Primary',provider_type:'openrouter',model:'test',is_primary:true,enabled:true},
 {id:'bad-json',label:'Invalid JSON backup',provider_type:'custom',model:'test',is_fallback:true,fallback_order:1,enabled:true},
 {id:'incomplete',label:'Incomplete backup',provider_type:'custom',model:'test',is_fallback:true,fallback_order:2,enabled:true},
 {id:'no-key',label:'Missing key backup',provider_type:'custom',model:'test',is_fallback:true,fallback_order:3,enabled:true},
 {id:'timeout',label:'Timeout backup',provider_type:'custom',model:'test',is_fallback:true,fallback_order:4,enabled:true},
 {id:'working',label:'Working backup',provider_type:'custom',model:'test',is_fallback:true,fallback_order:5,enabled:true},
 {id:'unused',label:'Later backup',provider_type:'custom',model:'test',is_fallback:true,fallback_order:6,enabled:true},
 {id:'disabled',label:'Disabled backup',provider_type:'custom',model:'test',is_fallback:true,fallback_order:0,enabled:false},
];
const events=[];const calls=[];const logs=[];let allFail=false;
const sr={entities:{AiProvider:{list:async()=>configured}}};
globalThis.__backupTest={sr,events,logs,call:async(provider)=>{calls.push(provider.id);if(provider.id==='primary')throw Error('Provider HTTP 503');if(provider.id==='bad-json')return 'invalid JSON';if(provider.id==='timeout')throw Error('Request timed out');if(provider.id==='incomplete')return JSON.stringify({posts:[{title:'Partial'}]});if(allFail)throw Error('Provider unavailable');return JSON.stringify({posts:Array.from({length:4},(_,i)=>({title:'Post '+i,caption:'Saved company content',platform:'facebook'}))});}};
const core=`
export const asArray=r=>Array.isArray(r)?r:r?.items||[];
export const requireUser=async()=>({id:'owner',full_name:'Test owner'});
export const getBrand=async()=>({id:'selected-brand',company_name:'Selected company'});
export const loadCredential=async(sr,scope)=>{globalThis.__backupTest.events.push(scope);return scope==='provider:no-key'?null:'test-key';};
export const logActivity=async(sr,event)=>{globalThis.__backupTest.logs.push(event);};
`;
registerHooks({resolve(specifier,context,next){
 if(specifier.startsWith('npm:@base44/sdk@'))return{url:'data:text/javascript,'+encodeURIComponent('export const createClientFromRequest=()=>({asServiceRole:globalThis.__backupTest.sr});'),shortCircuit:true};
 if(specifier.endsWith('/nbCore.ts'))return{url:'data:text/javascript,'+encodeURIComponent(core),shortCircuit:true};
 if(specifier.endsWith('/nbAi.ts'))return{url:'data:text/javascript,'+encodeURIComponent('export const callProvider=(p)=>globalThis.__backupTest.call(p);export const providerLabel=p=>p.label;export const parseJson=t=>{try{return JSON.parse(t);}catch{return null;}};'),shortCircuit:true};
 return next(specifier,context);
}});
const {default:generate}=await import('../base44/functions/nbAi/entry.ts');
const request=()=>new Request('http://local.test/ai',{method:'POST',body:JSON.stringify({task:'weekly_plan',payload:{brand_id:'selected-brand',count:4,week_start:'2099-01-01',week_end:'2099-01-07',platforms:[{platform:'facebook',count:4}]}})});
let response=await generate(request());let result=await response.json();assert.equal(response.status,200,JSON.stringify(result));assert.equal(result.provider,'Working backup');assert.equal(result.used_fallback,true);assert.equal(result.data.posts.length,4);
assert.deepEqual(events,['provider:primary','provider:bad-json','provider:incomplete','provider:no-key','provider:timeout','provider:working']);
assert.ok(!calls.includes('no-key'));assert.ok(!calls.includes('disabled'));assert.ok(!calls.includes('unused'));assert.equal(logs.filter(x=>x.action==='ai_provider_retry').length,5);assert.equal(result.attempts.length,6);
allFail=true;events.length=0;response=await generate(request());result=await response.json();assert.equal(response.status,502);assert.match(result.error,/All configured providers failed/);assert.ok(events.includes('provider:unused'));assert.ok(!events.includes('provider:disabled'));
console.log('Primary API failure, invalid JSON, incomplete plans, missing keys and timeouts advance through every enabled backup in order. First success stops further API use; total failure is reported clearly. No real API requests were made.');
