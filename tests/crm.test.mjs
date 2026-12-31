import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHooraServer} from '../server.mjs';
import {createCRM,applyCRM} from '../admin/crm-model.js';

const rep = (id,weight=0,limit=0,available=true) => ({id,name:'Rep '+id,weight,limit,available,email:'',phone:''});
const lead = i => ({name:'Store '+i,phone:String(9000000000+i)});
const setup = (team,mode='equal') => applyCRM(createCRM(),{type:'settings',team,mode});
const add = (state,i,extra={},at) => applyCRM(state,{type:'add',lead:{...lead(i),...extra}},{at});

test('round robin persists between actions, manual assignments do not move the cursor', () => {
  const start = setup([rep('A'),rep('B'),rep('C',0,0,false)]);
  const first = add(start,1);
  const direct = add(first,2,{owner:'C'});
  const empty = add(direct,3,{owner:''});
  const end = add(empty,4);
  assert.deepEqual(end.leads.map(l=>l.owner),['B','','C','A']);
  assert.equal(start.leads.length,0);
  assert.equal(first.leads.length,1);
  const allocated = applyCRM(end,{type:'allocate',ids:[empty.leads[0].id]});
  assert.equal(allocated.leads[1].owner,'A');
  assert.throws(()=>applyCRM(end,{type:'settings',team:[rep('A')],mode:'manual'}),/Reassign/);
  const manual = applyCRM(end,{type:'settings',team:end.team,mode:'manual'});
  assert.equal(add(manual,5).leads[0].owner,'');
  assert.throws(()=>applyCRM(manual,{type:'allocate',ids:[first.leads[0].id]}),/automatic/);
});

test('weighted shares are smooth, normalized over available members and preserved in batches', () => {
  const team = [rep('A',45),rep('B',30),rep('C',25,0,false),rep('D',0)];
  let state = setup(team,'weighted');
  const owners = [];
  for (let i=1;i<=5;i++) {
    state = add(state,i);
    owners.push(state.leads[0].owner);
  }
  assert.deepEqual(owners,['A','B','A','B','A']);
  const leads = Array.from({length:10},(_,i)=>lead(10+i));
  state = applyCRM(state,{type:'import',leads});
  assert.equal(state.leads.filter(l=>l.owner==='A').length,9);
  assert.equal(state.leads.filter(l=>l.owner==='B').length,6);
  assert.throws(()=>setup([rep('A',90)],'weighted'),/100%/);
  assert.throws(()=>setup([rep('A'),rep('A')]),/Duplicate/);
  assert.throws(()=>setup([rep('A',0,-1)]),/limit/);
  assert.throws(()=>setup([{...rep('A'),email:'abc'}]),/email/);
});

test('daily caps survive reassignment and deletion, reset at midnight in India', () => {
  const before = '2026-04-03T18:29:59.000Z', after = '2026-04-03T18:30:00.000Z';
  let state = setup([rep('A',0,1),rep('B',0,1)]);
  state = add(state,1,{},before);
  const id = state.leads[0].id;
  state = applyCRM(state,{type:'edit',id,patch:{owner:'B'}},{at:before});
  state = applyCRM(state,{type:'delete',id},{at:before});
  assert.deepEqual(state.assignmentCounts,{A:1,B:1});
  state = add(state,2,{},before);
  assert.equal(state.leads[0].owner,'');
  state = add(state,3,{},after);
  assert.equal(state.assignmentDay,'2026-04-04');
  assert.equal(state.leads[0].owner,'B');
  assert.deepEqual(state.assignmentCounts,{B:1});
});

test('mobile normalization, duplicate checks and batch validation are atomic', () => {
  const state = add(createCRM(),1,{phone:'+91 90000-00001',demo:true});
  assert.equal(state.leads[0].phone,'9000000001');
  assert.equal(state.leads[0].demo,false);
  assert.throws(()=>add(state,1),/already exists/);
  assert.throws(()=>applyCRM(state,{type:'import',leads:[lead(2),lead(2)]}),/Lead 2/);
  assert.throws(()=>add(state,3,{phone:'1234'}),/mobile/);
  assert.throws(()=>add(state,3,{owner:'unknown'}),/existing/);
  assert.throws(()=>add(state,3,{amount:-10}),/amount/);
  assert.throws(()=>add(state,3,{followUp:'2025-02-31T09:00:00Z'}),/follow-up/);
  const expanded = add(state,2);
  assert.throws(()=>applyCRM(expanded,{type:'edit',id:expanded.leads[0].id,patch:{phone:lead(1).phone}}),/already exists/);
  assert.throws(()=>applyCRM(expanded,{type:'bulk',ids:[expanded.leads[0].id,'missing'],patch:{status:'Converted'}}),/not found/);
  assert.equal(expanded.leads[0].status,'New');
  assert.equal(state.leads.length,1);
});

test('status transitions record first contact, follow-up, conversion and notes', () => {
  const a = '2026-03-01T10:00:00.000Z', b = '2026-03-01T11:00:00.000Z';
  let state = applyCRM(createCRM(),{type:'import',leads:[lead(1),lead(2)]});
  const ids = state.leads.map(l=>l.id);
  state = applyCRM(state,{type:'bulk',ids,patch:{status:'Follow-up',followUp:b}},{at:a});
  assert(state.leads.every(l=>l.followUp===b && l.firstContactAt===a));
  state = applyCRM(state,{type:'edit',id:ids[0],patch:{status:'Converted',notes:'Done',amount:12000}},{at:b});
  const row = state.leads[0];
  assert.equal(row.firstContactAt,a);
  assert.equal(row.convertedAt,b);
  assert.equal(row.amount,12000);
  assert.equal(state.leads[1].convertedAt,'');
  assert(row.history.some(h=>h.text.includes('Converted')));
  assert(row.history.some(h=>h.text.includes('Notes')));
});

test('CRM API migrates a local inbox once and routes website enquiries privately', async t => {
  const root = mkdtempSync(join(tmpdir(),'hoora-crm-'));
  const site = join(root,'site');
  const privateDir = join(root,'.hoora');
  const legacy = join(privateDir,'enquiries.json');
  mkdirSync(privateDir);
  cpSync(new URL('../site/',import.meta.url),site,{recursive:true});
  const file = join(site,'content.js');
  const page = JSON.parse(readFileSync(file,'utf8').split('window.HOORA = ')[1].trim().slice(0,-1));
  page.form.capture = true;
  writeFileSync(file,'window.HOORA = '+JSON.stringify(page)+';\n');
  writeFileSync(legacy,JSON.stringify([{id:'old',...lead(1),status:'Qualified',demo:true}]));
  const server = createHooraServer({root,password:''});
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    rmSync(root,{recursive:true,force:true});
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin = 'http://127.0.0.1:'+server.address().port;
  let cookie;
  async function api(endpoint, data, expected=200) {
    const headers = {Origin:origin,'Content-Type':'application/json'};
    if (endpoint!=='enquiry') {
      headers['X-Hoora-Admin']='1';
      if (cookie) headers.Cookie=cookie;
    }
    const response = await fetch(origin+'/api/'+endpoint,{headers,method:data?'POST':'GET',body:JSON.stringify(data)});
    const result = await response.json();
    assert.equal(response.status,expected,result.error);
    if (endpoint==='setup') cookie=response.headers.get('set-cookie').split(';')[0];
    return result;
  }
  assert.equal((await fetch(origin+'/api/crm')).status,403);
  await api('setup',{password:'Only-for-temporary-test'});
  const initial = await api('crm');
  assert.equal(initial.capture,true);
  assert.equal(initial.revision,0);
  assert(initial.statuses.includes('Qualified'));
  assert(existsSync(legacy));
  const settings = {type:'settings',team:[rep('A'),rep('B')],mode:'equal',revision:0};
  await api('crm',settings);
  assert(existsSync(join(privateDir,'crm.json')));
  assert(!existsSync(legacy));
  await api('crm',settings,409);
  const manual = await api('crm',{type:'add',lead:lead(2),revision:1});
  assert.equal(manual.leads[0].owner,'A');
  await api('enquiries',{id:manual.leads[0].id,remove:true},404);
  const web = { ...lead(3), products:[page.products.find(p=>p.active).id],company:'Demo',pin:'440001',owner:'A'};
  const {id} = await api('enquiry',web);
  const saved = await api('crm');
  assert.equal(saved.leads[0].owner,'B');
  assert(saved.leads[0].demo);
  assert.equal(saved.revision,3);
  assert.equal((await api('enquiries')).enquiries.length,2);
  await api('enquiries',{id,status:'Contacted',notes:'Test'});
  assert.equal((await api('crm')).leads[0].notes,'Test');
  await api('enquiry',web);
  await api('crm',{revision:5,type:'add',lead:lead(3)},422);
  await api('crm',{revision:5,type:'delete',id});
  assert.equal((await api('enquiries')).enquiries.length,2);
});
