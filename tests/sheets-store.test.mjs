import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHooraServer} from '../server.mjs';
import {cell,row,link,fakeGoogle} from './fake-google.mjs';

const team=['A','B'].map(id=>({id,name:'Agent '+id,available:true}));
const lead={name:'Amit',phone:'9111111111'};
const enquiry={name:'Website',phone:'9222222222',products:['sample'],source:'meta',campaign:'test'};
async function fixture(t) {
  const root=mkdtempSync(join(tmpdir(),'hoora-storage-'));
  mkdirSync(join(root,'site'));
  writeFileSync(join(root,'site/content.js'),'window.HOORA = '+JSON.stringify({
    form:{capture:true,fields:['name','phone'].map(key=>({key,visible:true,required:true}))},
    products:[{id:'sample',sku:'001',active:true,name:'Test product'}]
  })+';');
  const google=fakeGoogle({configured:false});
  const password=randomUUID();
  let server,origin;
  async function start(){
    if(server)await new Promise(resolve=>server.close(resolve));
    server=createHooraServer({root,google,password});
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    origin='http://127.0.0.1:'+server.address().port;
  }
  t.after(async()=>{
    if(server)await new Promise(resolve=>server.close(resolve));
    rmSync(root,{force:true,recursive:true});
  });
  function client(){
    let cookie='';
    return async (action,data,status=200)=>{
      const headers=action==='enquiry'?{}:{'X-Hoora-Admin':'1',Cookie:cookie};
      const options={headers};
      if(data!==undefined){
        headers.Origin=origin;
        headers['Content-Type']='application/json';
        options.method='POST';
        options.body=JSON.stringify(data);
      }
      const res=await fetch(origin+'/api/'+action,options);
      if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
      const json=await res.json();
      assert.equal(res.status,status,action+' returned '+res.status+' '+(json.error||''));
      return json;
    };
  }
  const admin=client();
  const restart=async()=>{await start();await admin('login',{username:'admin',password})};
  await restart();
  const settings=()=>admin('storage');
  const store=async(action,data={},status)=>admin('storage',{version:(await settings()).version,action,...data},status);
  assert.equal((await settings()).account,null);
  await store('credentials',{credentials:{}});
  const inspect=tabId=>store('inspect',{url:link,tabId});
  const connect=async(tabId,copyLocal=false)=>{
    const {token}=await inspect(tabId);
    return store('connect',{url:link,tabId,token,copyLocal});
  };
  const mutate=async(action,status)=>admin('crm',{revision:(await admin('crm')).revision,...action},status);
  return {root,google,admin,client,settings,store,inspect,connect,mutate,restart};
}

test('select a tab, reject stale previews and preserve original local leads on disconnect',async t=>{
  const {admin,client,settings,store,inspect,connect,mutate,google}=await fixture(t);
  await client()('storage',undefined,401);
  await mutate({type:'add',lead});
  const book=await store('tabs',{url:link});
  assert.deepEqual(book.tabs.map(tab=>tab.id),[0,7,9]);
  assert.equal(book.gid,7);
  await store('inspect',{url:link,tabId:9},422);
  const {token}=await inspect(7);
  google.tabs[1].cells.push(row('Name','Mobile'));
  await store('connect',{url:link,tabId:7,token,copyLocal:true},409);
  google.tabs[1].cells=[];
  assert.equal(google.writes,0);
  google.fail=true;
  await store('connect',{url:link,tabId:7,token},403);
  assert.equal((await settings()).active,null);
  google.fail=false;
  const {active,version}=await connect(7,true);
  assert.equal(active.count,1);
  assert.equal(active.tabId,7);
  assert.equal(google.tabs[1].cells[1][0].userEnteredValue.stringValue,'Amit');
  const data=await admin('crm');
  assert(data.googleSheets);
  await mutate({type:'edit',id:data.leads[0].id,patch:{name:'Edited in CRM'}});
  assert.equal(google.tabs[1].cells[1][0].userEnteredValue.stringValue,'Edited in CRM');
  await store('credentials',{credentials:{}},409);
  google.offline=true;
  await admin('crm?refresh=1',undefined,503);
  assert.equal((await store('disconnect')).active,null);
  assert.equal((await admin('crm')).leads[0].name,'Amit');
  assert.equal(google.tabs[1].cells[1][0].userEnteredValue.stringValue,'Edited in CRM');
  await admin('storage',{action:'disconnect',version},409);
});

test('existing columns, renamed tab, direct changes, new rows and stale CRM updates',async t=>{
  const {admin,google,store,connect,mutate,restart}=await fixture(t);
  await mutate({type:'settings',mode:'equal',team});
  const s=await connect(0);
  assert.equal(s.active.count,1);
  const cells=google.tabs[0].cells;
  const data=await admin('crm');
  assert.equal(data.leads[0].owner,'');
  cells[1][2]=cell('Retail lead');
  cells.push(row('New store','9333333333','New contact','Also keep'));
  google.tabs[0].title='New name';
  await admin('crm',{revision:data.revision,type:'edit',id:data.leads[0].id,patch:{name:'Stale edit'}},409);
  assert.equal((await store('refresh')).active.tabTitle,'New name');
  const updated=await admin('crm');
  assert.equal(updated.leads.find(l=>l.name==='New contact').owner,'A');
  assert.equal(updated.leads.find(l=>l.name==='Retail lead').id,data.leads[0].id);
  assert.equal(cells[1][3].userEnteredValue.stringValue,'Keep');
  const writes=google.writes;
  await restart();
  assert.deepEqual((await admin('crm')).leads,updated.leads);
  assert.equal(google.writes,writes);
  await mutate({type:'delete',id:data.leads[0].id});
  assert.equal(cells[1][3].userEnteredValue.stringValue,'Keep');
  assert.equal((await admin('crm?refresh=1')).leads.length,1);
  google.tabs[0].cells=[];
  await admin('crm?refresh=1',undefined,409);
});

test('website and CRM write the selected tab, executive access is scoped and failures cannot silently divert leads',async t=>{
  const {admin,client,google,connect,mutate,root}=await fixture(t);
  await mutate({type:'settings',mode:'equal',team});
  await connect(7);
  const username='sales-a', temporary=randomUUID();
  await admin('accounts',{id:'A',action:'create',username,password:temporary});
  const agent=client();
  await agent('login',{username,password:temporary});
  await agent('password',{currentPassword:temporary,password:randomUUID()});
  await agent('storage',undefined,403);
  await agent('storage',{action:'disconnect'},403);
  const [a,b]=await Promise.all([admin('enquiry',enquiry),admin('enquiry',{...enquiry,phone:'9444444444'})]);
  const all=(await admin('crm?refresh=1')).leads;
  assert.deepEqual(new Set(all.map(l=>l.id)),new Set([a.id,b.id]));
  assert.equal(google.tabs[1].cells.length,3);
  assert.equal(google.tabs[0].cells.length,2);
  assert(!readFileSync(join(root,'.hoora/crm.json'),'utf8').includes(enquiry.phone));
  const mine=await agent('crm');
  assert.equal(mine.leads.length,1);
  assert.equal(mine.leads[0].owner,'A');
  assert.equal(mine.leads[0].products[0].sku,'001');
  assert.equal(mine.leads[0].source,'meta');
  assert(!('googleSheets' in mine));
  assert(!JSON.stringify(mine).includes('TEST_BOOK'));
  const patch={status:'Follow-up',followUp:'2027-01-02T10:00:00.000Z',notes:'Call again'};
  await agent('crm',{revision:mine.revision,type:'edit',id:mine.leads[0].id,patch});
  const {enquiries}=await admin('enquiries?refresh=1');
  assert.equal(enquiries.find(l=>l.owner==='A').notes,patch.notes);
  const data=await admin('crm');
  google.fail=true;
  await admin('enquiry',enquiry,503);
  await admin('crm',{revision:data.revision,type:'add',lead},403);
  google.fail=false;
  assert.deepEqual((await admin('crm?refresh=1')).leads,data.leads);
  await mutate({type:'edit',id:mine.leads[0].id,patch:{owner:'B'}});
  assert.equal((await agent('crm')).leads.length,0);
  await agent('crm',{revision:mine.revision,type:'edit',id:mine.leads[0].id,patch},403);
});
