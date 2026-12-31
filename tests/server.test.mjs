import test from 'node:test';
import assert from 'node:assert/strict';
import {cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createHooraServer} from '../server.mjs';

async function fixture(t) {
  // Exercise the real file operations in a temporary workspace, never against the user's site.
  const root = mkdtempSync(join(tmpdir(), 'hoora-admin-'));
  cpSync(new URL('../site/', import.meta.url), join(root, 'site'), {recursive:true});
  mkdirSync(join(root, 'admin'));
  writeFileSync(join(root, 'admin', 'index.html'), '<title>Admin</title>');
  const server = createHooraServer({root, password:''});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    rmSync(root, {recursive:true, force:true});
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const request = (path, options) => fetch(origin + path, options);
  const headers = {'X-Hoora-Admin':'1'};
  async function api(path, data, expected=200) {
    const options = {headers:path === 'enquiry' ? {} : {...headers}};
    if (data !== undefined) {
      options.method = 'POST';
      options.headers.Origin = origin;
      if (Buffer.isBuffer(data)) {
        options.headers['Content-Type'] = 'image/png';
        options.body = data;
      } else {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(data);
      }
    }
    const res = await request('/api/' + path, options);
    const result = await res.json();
    assert.equal(res.status, expected, result.error);
    if (path === 'setup') headers.Cookie = res.headers.get('set-cookie').split(';')[0];
    return result;
  }
  await api('setup', {password:'Only-for-temporary-test'});
  return {root, request, api, headers};
}

test('draft, publish, restore and discard are separate durable revisions', async t => {
  const {api, root, request} = await fixture(t);
  const {published, draft, revision} = await api('state');
  assert.equal(revision, 0);
  assert.deepEqual(published, draft);
  const original = await (await request('/content.js')).text();
  draft.hero.highlight = 'An offer </script> & more';
  const saved = await api('draft', {revision, content:draft});
  assert.equal(saved.revision, 1);
  assert.deepEqual(saved.published, published);
  assert.deepEqual((await api('state')).draft, draft);
  assert.equal(await (await request('/content.js')).text(), original);
  await api('publish', {revision, content:draft}, 409);
  const live = await api('publish', {revision:1, content:draft});
  assert.deepEqual(live.published, draft);
  assert.equal(live.history.length, 1);
  const source = readFileSync(join(root, 'site', 'content.js'), 'utf8');
  assert(!source.includes('</script>'));
  assert.deepEqual(JSON.parse(source.trim().slice('window.HOORA = '.length, -1)), draft);
  const restored = await api('restore', {revision:2, id:live.history[0].id});
  assert.deepEqual(restored.draft, published);
  assert.deepEqual(restored.published, draft);
  const reset = await api('discard', {revision:3});
  assert.deepEqual(reset.draft, draft);
  assert.equal(reset.revision, 4);
});

test('local site and admin are separate and enforcements reject unrelated requests', async t => {
  const {request, headers} = await fixture(t);
  assert.equal((await request('/admin/', {headers,redirect:'manual'})).status, 200);
  assert.equal((await request('/index.html')).status, 200);
  assert.equal((await request('/.hoora/state.json')).status, 404);
  assert.equal((await request('/server.mjs')).status, 404);
  assert.equal((await request('/api/state')).status, 403);
  assert.equal((await request('/api/state', {headers:{...headers,Origin:'https://example.org'}})).status, 403);
  assert.equal((await request('/api/publish', {headers,method:'POST'})).status, 403);
});

test('validate products and assets before writing, then use an uploaded image', async t => {
  const {api,request} = await fixture(t);
  const {draft:content} = await api('state');
  const price = content.products[0].price;
  content.products[0].price = content.products[0].mrp + 1;
  await api('publish', {revision:0,content}, 422);
  content.products[0].price = price;
  content.hero.image = 'assets/uploads/missing.png';
  await api('draft', {revision:0,content}, 422);
  await api('upload', Buffer.from('<svg></svg>'), 415);
  const image = readFileSync(new URL('../site/assets/brand/logo.png', import.meta.url));
  const {path} = await api('upload', image);
  assert.match(path, /^assets\/uploads\/[0-9a-f-]+\.png$/);
  assert.deepEqual(Buffer.from(await (await request('/' + path)).arrayBuffer()), image);
  content.hero.image = path;
  const state = await api('publish', {revision:0,content});
  assert.equal(state.published.hero.image, path);
});

test('demo enquiries require explicit published capture and use current catalogue values', async t => {
  const {api} = await fixture(t);
  const {draft:content} = await api('state');
  const product = content.products.find(p => p.active);
  const lead = {name:'Test', phone:'9000000000', company:'Example', pin:'440001', products:[product.id]};
  content.form.capture = false;
  await api('publish', {revision:0,content});
  await api('enquiry', lead, 403);
  content.form.capture = true;
  Object.assign(content.form.fields.find(field => field.key === 'pin'), {required:false,visible:false});
  await api('publish', {revision:1,content});
  await api('enquiry', {...lead, phone:'123'}, 422);
  await api('enquiry', {...lead, products:['__invalid']}, 422);
  const {id} = await api('enquiry', lead);
  const {enquiries:[item]} = await api('enquiries');
  assert.equal(item.demo, true);
  assert.equal(item.status, 'New');
  assert.equal(item.pin, '');
  assert.equal(item.products[0].sku, product.sku);
  await api('enquiries', {id,status:'Invalid'}, 422);
  const revised = await api('enquiries', {id,status:'Contacted',notes:'Call back'});
  assert.equal(revised.enquiries[0].notes, 'Call back');
  assert.deepEqual(await api('enquiries', {id,remove:true}), {enquiries:[]});
});
