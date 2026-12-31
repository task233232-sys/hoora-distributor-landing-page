import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHooraServer} from '../server.mjs';

// Keep all fixtures, secrets, cookies and requests local to a temporary test instance.
async function fixture(t, password = '') {
  const root = mkdtempSync(join(tmpdir(), 'hoora-auth-'));
  t.after(() => rmSync(root, {recursive:true, force:true}));
  for (const dir of ['admin','site']) mkdirSync(join(root, dir));
  for (const page of ['site/index','admin/index','admin/login','admin/crm']) {
    writeFileSync(join(root, page+'.html'), '<title>Test</title>');
  }
  writeFileSync(join(root,'site/content.js'), 'window.HOORA = {"form":{"capture":false}};\n');
  const server = createHooraServer({root, password});
  t.after(() => new Promise(resolve => server.close(resolve)));
  server.listen(0, '127.0.0.1');
  await once(server,'listening');
  const origin = 'http://127.0.0.1:'+server.address().port;
  const request = (path,options={}) => fetch(origin+path, {redirect:'manual',...options});

  // Each client has its own cookie jar. A snapshot can check server-side revocation.
  function client(cookie = '') {
    async function api(path, input, status=200) {
      const headers = {'X-Hoora-Admin':'1'};
      if (cookie) headers.Cookie = cookie;
      const options = {headers};
      if (input!==undefined) {
        headers.Origin = origin;
        headers['Content-Type'] = 'application/json';
        options.method = 'POST';
        options.body = JSON.stringify(input);
      }
      const response = await request('/api/'+path, options);
      assert.equal(response.status, status, path+' returned '+response.status+' instead of '+status);
      if (status===200 && ['login','setup','password'].includes(path)) {
        const header = response.headers.get('set-cookie');
        assert.match(header, /;\s*HttpOnly\b/i);
        assert.match(header, /;\s*SameSite=Strict\b/i);
        const next = header.split(';')[0];
        assert.notEqual(next, cookie);
        cookie = next;
      }
      if (path==='logout') cookie = '';
      return response.json();
    }
    api.snapshot = () => client(cookie);
    return api;
  }
  return {client,request};
}

test('first visit requires one-time setup, session checks and sign-out invalidate old cookies', async t => {
  const {client,request} = await fixture(t);
  const guest = client(), admin = client();
  assert.equal((await request('/')).status,200);
  const redirect = await request('/admin/');
  assert.equal(redirect.status,302);
  assert.equal(redirect.headers.get('location').split('?')[0],'/admin/login.html');
  assert.equal((await request('/admin/login.html')).status,200);
  assert.equal((await request('/api/session')).status,403);
  const headers = {'X-Hoora-Admin':'1','Content-Type':'application/json'};
  const body = JSON.stringify({password:randomUUID()});
  assert.equal((await request('/api/setup',{method:'POST',headers,body})).status,403);
  assert.equal((await request('/api/setup',{method:'POST',headers:{...headers,Origin:'https://example.test'},body})).status,403);
  assert.deepEqual(await guest('session'),{setup:true,user:null});
  await guest('state', undefined, 401);
  await guest('crm', undefined, 401);
  await admin('setup',{password:'a'.repeat(11)},422);
  await admin('setup',{password:'a'.repeat(129)},422);
  const password = 'Test-only-12';
  const {user} = await admin('setup',{password});
  assert.equal(user.role,'admin');
  assert.equal(user.username,'admin');
  assert.equal(user.mustChange,false);
  assert.deepEqual(await admin('session'),{setup:false,user});
  assert.deepEqual(await guest('session'),{setup:false,user:null});
  await guest('setup',{password:randomUUID()},409);
  await admin('state');

  const prior = admin.snapshot();
  const changed = randomUUID().repeat(4).slice(0,128);
  await admin('password',{currentPassword:password,password:changed});
  await prior('state',undefined,401);
  await admin('state');
  const signedIn = admin.snapshot();
  await admin('logout',{});
  await signedIn('crm',undefined,401);
  await admin('login',{username:'admin',password:changed});
  await admin('state');
});

test('a configured admin password skips setup and still requires a cookie', async t => {
  const password = randomUUID();
  const {client,request} = await fixture(t,password);
  const admin = client();
  assert.deepEqual(await admin('session'),{setup:false,user:null});
  await admin('setup',{password:randomUUID()},409);
  const headers = {'X-Hoora-Admin':'1',Authorization:'Basic '+Buffer.from('admin:'+password).toString('base64')};
  assert.equal((await request('/api/state',{headers})).status,401);
  await admin('login',{username:'admin',password:randomUUID()},401);
  const {user} = await admin('login',{username:'admin',password});
  assert.equal(user.role,'admin');
  assert.equal(user.mustChange,false);
  await admin('crm');
});

const team = ['alpha','beta'].map(id=>({id,name:'Rep '+id,available:true,weight:50,limit:5,
  email:id+'@example.test',phone:''}));

async function salesTeam(t) {
  const {client} = await fixture(t);
  const admin = client();
  await admin('setup',{password:randomUUID()});
  await admin('crm',{type:'settings',team,mode:'weighted',revision:0});
  async function executive(id) {
    const username = 'sales-'+id, temporary = randomUUID(), password = randomUUID();
    const {accounts} = await admin('accounts',{id,action:'create',username,password:temporary});
    assert.deepEqual(accounts.find(a=>a.id===id),{id,username,enabled:true,mustChange:true});
    const api = client();
    const {user} = await api('login',{username,password:temporary});
    assert.equal(user.role,'executive');
    assert.equal(user.mustChange,true);
    await api('crm',undefined,403);
    const before = api.snapshot();
    await api('password',{currentPassword:temporary,password});
    await before('crm',undefined,401);
    assert.equal((await api('session')).user.mustChange,false);
    return {api,username,password};
  }
  return {admin,client,executive};
}

test('executives see only their own leads, can edit permitted fields, and lose access on reassignment', async t => {
  const {admin,executive} = await salesTeam(t);
  const {api:alpha} = await executive('alpha');
  const {api:beta} = await executive('beta');
  const initial = await admin('crm');
  assert.equal(initial.accounts.length,2);
  const data = await admin('crm',{type:'import',revision:initial.revision,leads:['alpha','beta',''].map((owner,i)=>
    ({owner,name:'Lead '+i,phone:String(9000000000+i)}))});
  const own = data.leads.find(l=>l.owner==='alpha').id;
  const other = data.leads.find(l=>l.owner==='beta').id;
  const view = await alpha('crm');
  assert.deepEqual(view.leads.map(l=>l.id),[own]);
  assert.deepEqual(view.team,[{id:'alpha',name:'Rep alpha'}]);
  for (const key of ['accounts','mode','assignmentCounts','assignmentDay','credits']) {
    assert(!Object.hasOwn(view,key),key+' must be private');
  }
  const betaView = await beta('crm');
  assert.deepEqual(betaView.leads.map(l=>l.id),[other]);
  const patch = {status:'Interested',notes:'Agreed to follow up',amount:23500,followUp:'2030-01-01T10:00:00.000Z'};
  const edit = {type:'edit',id:own,revision:view.revision,patch};
  await alpha('crm',{...edit,id:other},403);
  await alpha('crm',{...edit,patch:{notes:'Rejected',owner:'beta'}},403);
  await alpha('crm',{...edit,patch:{phone:'9000000100'}},403);
  for (const action of [
    {type:'bulk',ids:[own],patch}, {type:'allocate',ids:[own]}, {type:'delete',id:own},
    {type:'settings',team,mode:'manual'}, {type:'add',lead:{}}, {type:'import',leads:[]}
  ]) await alpha('crm',{...action,revision:view.revision},403);
  for (const path of ['state','enquiries']) await alpha(path,undefined,403);
  for (const path of ['draft','publish','discard','restore','upload','enquiries','accounts']) await alpha(path,{},403);

  const saved = await alpha('crm',edit);
  assert.deepEqual(saved.leads.map(l=>l.id),[own]);
  assert.equal((await beta('crm')).revision,betaView.revision);
  await alpha('crm',edit,409);
  const savedAdmin = await admin('crm');
  const updated = savedAdmin.leads.find(l=>l.id===own);
  for (const [key,value] of Object.entries(patch)) assert.equal(updated[key],value);
  await admin('crm',{...edit,revision:savedAdmin.revision,patch:{owner:'beta'}});
  const previousOwner = await alpha('crm'), newOwner = await beta('crm');
  assert.deepEqual(previousOwner.leads,[]);
  await alpha('crm',{...edit,revision:previousOwner.revision},403);
  assert.deepEqual(newOwner.leads.map(l=>l.id).sort(),[own,other].sort());
  await beta('crm',{...edit,revision:newOwner.revision,patch:{notes:'Reassigned'}});
});

test('disable, revoke, rename and reset invalidate executive sessions and enforce the new login', async t => {
  const {admin,client,executive} = await salesTeam(t);
  const id = 'alpha';
  const {api,username,password} = await executive(id);
  await admin('accounts',{id:'beta',action:'create',username,password:randomUUID()},409);
  const manage = (action,fields={})=>admin('accounts',{id,action,...fields});
  const disabled = await manage('disable');
  assert.equal(disabled.accounts[0].enabled,false);
  await api('crm',undefined,401);
  const secondDevice = client();
  await secondDevice('login',{username,password},401);
  await manage('enable');
  await api('crm',undefined,401);
  await api('login',{username,password});
  await secondDevice('login',{username,password});
  await manage('revoke');
  await api('crm',undefined,401);
  await secondDevice('crm',undefined,401);
  await api('login',{username,password});
  const renamed = 'rep-alpha';
  await manage('rename',{username:renamed});
  await api('crm',undefined,401);
  await api('login',{username:renamed,password});
  const reset = randomUUID();
  await manage('reset',{password:reset});
  await api('crm',undefined,401);
  const {user} = await api('login',{username:renamed,password:reset});
  assert.equal(user.mustChange,true);
  await api('crm',undefined,403);
  await api('password',{currentPassword:reset,password:randomUUID()});
  await api('crm');
  const current = await admin('crm');
  assert.equal(current.accounts[0].mustChange,false);
  await admin('crm',{type:'settings',revision:current.revision,mode:'manual',team:team.slice(1)});
  assert.deepEqual((await admin('crm')).accounts,[]);
  await api('crm',undefined,401);
});
