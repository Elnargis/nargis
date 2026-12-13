'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const n03=fs.readFileSync('n03.js','utf8'),notices=fs.readFileSync('notices-v52.js','utf8');
const migration=fs.readFileSync('supabase/migrations/20261212193000_nargis_personal_interest_notifications_v1.sql','utf8');
const sessionGuardMigration=fs.readFileSync('supabase/migrations/20261213160000_nargis_personal_interest_notifications_session_guard_v1.sql','utf8');

test('search-interest taxonomy recognizes specific Arabic intent and ignores broad queries',()=>{
 const start=n03.indexOf('const personalInterestAliasesV1='),end=n03.indexOf('// Bounded Arabic spelling alternatives',start);
 assert.ok(start>=0&&end>start,'bounded personal taxonomy is present');
 const ctx=vm.createContext({});
 vm.runInContext(n03.slice(start,end)+';globalThis.infer=personalInterestTopicsV1;',ctx);
 assert.deepEqual(Array.from(ctx.infer('كهربائي')),['electrician']);
 assert.deepEqual(Array.from(ctx.infer('بيتزا')),['pizza']);
 assert.deepEqual(Array.from(ctx.infer('محلات وخدمات')),[]);
});

test('only authenticated result-detail clicks send topic and source identifiers, never raw query text',()=>{
 assert.match(n03,/result\.addEventListener\('click'/);
 assert.match(n03,/if\(!link\|\|!result\.contains\(link\)\|\|!api\.hasSession\(\)\)return/);
 assert.match(n03,/api\.rpc\('record_personal_search_interest_v1'/);
 assert.match(n03,/p_topics:topics,p_source_kind:kind,p_source_id:sourceId/);
 assert.doesNotMatch(n03,/p_query\s*:/);
 assert.doesNotMatch(n03,/record_search_interest_v2/);
});

function fixture(role,personalRows=[]){
 const calls=[],events={},store=new Map();
 const window={addEventListener:(name,fn)=>events[name]=fn,dispatchEvent:e=>events[e.type]?.()};
 const ctx=vm.createContext({
  window,document:{body:{dataset:{appRole:role}}},Event:class{constructor(type){this.type=type}},
  localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
  validId:s=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s),
  queryParams:()=>({status:'eq.approved','businesses.status':'eq.approved','businesses.paused':'eq.false'}),
  api:{hasSession:()=>true,rest:async(table,params)=>{calls.push({table,params});if(table==='personal_interest_notifications_v1')return personalRows;return []},rpc:async()=>[]}
 });
 vm.runInContext(notices,ctx);
 return {window,calls};
}

test('resident relevant feed loads only own personal notices and preserves validated deep links',async()=>{
 const uid='10000000-0000-4000-8000-000000000001',notice='50000000-0000-4000-8000-000000000001',target='20000000-0000-4000-8000-000000000001';
 const now=new Date().toISOString();
 const f=fixture('resident',[
  {id:notice,title:'محل جديد يناسب اهتمامك',body:'نشاط معتمد في منطقتك',destination:'#store/'+target,created_at:now},
  {id:'50000000-0000-4000-8000-000000000002',title:'رابط غير آمن',body:'x',destination:'https://evil.example',created_at:now}
 ]);
 const rows=await f.window.nargisRelevantV52({id:uid});
 assert.equal(rows.length,1);
 assert.equal(rows[0].key,'personal-interest:'+notice);
 assert.equal(rows[0].href,'#store/'+target);
 assert.equal(rows[0].seen,false);
 const call=f.calls.find(x=>x.table==='personal_interest_notifications_v1');
 assert.ok(call);
 assert.equal(call.params.recipient_id,'eq.'+uid);
 assert.equal(call.params.app_role,'eq.resident');
 assert.ok(call.params.created_at.startsWith('gte.'));
 assert.equal(f.window.nargisMarkRelevantV52(uid,'resident',rows[0].key),true);
 assert.equal((await f.window.nargisRelevantV52({id:uid}))[0].seen,true);
});

test('business and control roles never read resident personal-interest notifications',async()=>{
 const f=fixture('business');
 await f.window.nargisRelevantV52({id:'10000000-0000-4000-8000-000000000001'});
 assert.equal(f.calls.some(x=>x.table==='personal_interest_notifications_v1'),false);
 const c=fixture('control');await c.window.nargisRelevantV52({id:'10000000-0000-4000-8000-000000000001'});
 assert.equal(c.calls.length,0);
});


test('personal-interest notification reads and writes require an active authenticated session',()=>{
 assert.match(sessionGuardMigration,/CREATE POLICY nargis_active_session_guard[\\s\\S]*AS RESTRICTIVE[\\s\\S]*FOR ALL[\\s\\S]*TO authenticated/);
 assert.match(sessionGuardMigration,/USING[\\s\\S]*nargis_private\\.is_account_access_allowed/);
 assert.match(sessionGuardMigration,/WITH CHECK[\\s\\S]*nargis_private\\.is_account_access_allowed/);
 assert.match(sessionGuardMigration,/personal_interest_notifications_v1/);
 assert.match(sessionGuardMigration,/permissive = 'RESTRICTIVE'/);
});

test('migration keeps personal signals private, deduplicated, bounded and separate from marketing/push',()=>{
 assert.match(migration,/auth\.uid\(\)/);
 assert.match(migration,/unique\(user_id,topic,source_kind,source_id\)/);
 assert.match(migration,/primary key\(user_id,day,topic,source_kind,source_id\)/);
 assert.match(migration,/>=30/);
 assert.match(migration,/offset 60/);
 assert.match(migration,/last_interacted_at>=now\(\)-interval '30 days'/);
 assert.match(migration,/recipient_id,created_at desc/);
 assert.ok(migration.includes("timezone('Africa/Cairo',n.created_at)::date=d"));
 assert.match(migration,/if v_count>=3/);
 assert.match(migration,/personal_interest_new_business_v1/);
 assert.match(migration,/personal_interest_new_offer_v1/);
 assert.match(migration,/destination ~ '\^#\(store\|listing\/offer\)/);
 assert.match(migration,/grant select on public\.personal_interest_notifications_v1 to authenticated/);
 assert.doesNotMatch(migration,/marketing_enabled|notice_preferences_v2|smart_notice_inbox_v1|push_jobs_v1/);
 assert.doesNotMatch(migration,/create policy .* for (insert|update|all).*personal_interest_notifications/i);
});
