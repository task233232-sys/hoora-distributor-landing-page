import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync, verify} from 'node:crypto';
import {mkdtempSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createGoogleClient, GoogleSheetsError, sheetsLink} from '../sheets-google.mjs';

// Ephemeral test key and mock Google responses only.
const {publicKey,privateKey} = generateKeyPairSync('rsa',{modulusLength:2048});
const email = 'sync@fixture.iam.gserviceaccount.com';
const credentials = {type:'service_account', client_email:email,
  private_key:privateKey.export({format:'pem',type:'pkcs8'}), token_uri:'https://example.test/ignore'};
const token = {access_token:'fixture-token', expires_in:3600};
const endpoint = 'https://oauth2.googleapis.com/token';
const sheets = 'https://sheets.googleapis.com/v4/spreadsheets/Book_id-1';
const tab = {properties:{title:'Leads',sheetId:0,sheetType:'GRID',gridProperties:{rowCount:1000,columnCount:32}}};
const book = {properties:{title:'Retail'}, sheets:[tab, {properties:{sheetId:1,sheetType:'OBJECT'}}]};
const status = code => error => error instanceof GoogleSheetsError && error.status === code;

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(),'hoora-google-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  const calls = [], responses = [];
  const fetchImpl = async (url, options) => {
    calls.push({url,...options});
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  const client = (credentialsPath='') => createGoogleClient({root,credentialsPath,fetchImpl});
  return {client, calls, responses, path:join(root,'.hoora','google-service-account.json')};
}

test('only Google Sheets workbook URLs are accepted and gid zero is retained', () => {
  const base = 'https://docs.google.com/spreadsheets/';
  assert.deepEqual(sheetsLink(base+'d/Book_id-1/edit?usp=sharing'),{id:'Book_id-1',gid:null});
  assert.deepEqual(sheetsLink(base+'u/1/d/abc/edit?gid=42#gid=0&range=C5'),{id:'abc',gid:0});
  assert.deepEqual(sheetsLink(base+'d/abc?gid=42'),{id:'abc',gid:42});
  for (const link of [null, 'Book_id-1', base+'d/e/published/pubhtml', base+'d/abc/edit#gid=-2',
    base+'d/abc%2Fxyz', 'https://docs.google.com.example.test/spreadsheets/d/b',
    'https://user@docs.google.com/spreadsheets/d/b', 'http://docs.google.com/spreadsheets/d/b'])
    assert.throws(() => sheetsLink(link),status(400));
});

test('validates and saves private credentials only after a scoped token exchange', async t => {
  const {client,calls,responses,path} = fixture(t);
  const google = client();
  assert.equal(google.account(),null);
  await assert.rejects(google.metadata('abc'),status(422));
  await assert.rejects(google.configure({...credentials,private_key:'wrong'}),status(422));
  assert.equal(calls.length,0);
  responses.push(Response.json(token));
  assert.deepEqual(await google.configure(credentials),{email,managed:false});
  const call = calls[0];
  assert.equal(call.url,endpoint);
  assert.equal(call.method,'POST');
  assert.equal(call.redirect,'error');
  assert.equal(call.body.get('grant_type'),'urn:ietf:params:oauth:grant-type:jwt-bearer');
  const [header,body,signature] = call.body.get('assertion').split('.');
  assert.ok(verify('RSA-SHA256',Buffer.from(header+'.'+body),publicKey,Buffer.from(signature,'base64url')));
  const claims = JSON.parse(Buffer.from(body,'base64url'));
  assert.deepEqual(claims,{iss:email,aud:endpoint,scope:'https://www.googleapis.com/auth/spreadsheets',
    iat:claims.iat,exp:claims.iat+3600});
  assert.equal(statSync(path).mode & 0o777,0o600);
  const saved = readFileSync(path,'utf8');
  assert.doesNotMatch(saved,/token_uri|fixture-token/);
  responses.push(Response.json({error:'sensitive detail'},{status:400}));
  await assert.rejects(google.configure({...credentials,client_email:'other@fixture.iam.gserviceaccount.com'}),
    e => status(422)(e) && !e.message.includes('sensitive'));
  assert.ok(saved === readFileSync(path,'utf8'));
  assert.deepEqual(client().account(),{email,managed:false});
  const managed = client(path);
  assert.deepEqual(managed.account(),{email,managed:true});
  await assert.rejects(managed.configure(credentials),status(409));
  writeFileSync(path,'invalid');
  assert.throws(() => client(path).account(),status(503));
  assert.throws(() => client(path+'.missing').account(),status(503));
});

test('loads grid metadata, preserves cell positions and writes a single batch with a cached token', async t => {
  const {client,calls,responses} = fixture(t);
  const google = client();
  const formula = {userEnteredValue:{formulaValue:'=2+2'},effectiveValue:{numberValue:4},formattedValue:'4'};
  const data = [{startRow:1,startColumn:1,rowData:[{values:[formula,{}]}, {}, {values:[{}]}]}];
  responses.push(Response.json(token), Response.json(book),
    Response.json({...book,sheets:[{...tab,data}]}), Response.json({replies:[{}]}));
  await google.configure(credentials);
  assert.deepEqual(await google.metadata('Book_id-1'),
    {title:'Retail',tabs:[{title:'Leads',id:0,rows:1000,columns:32}]});
  const cells = await google.read('Book_id-1',0);
  assert.deepEqual(cells,[[],[{},formula]]);
  assert.deepEqual(cells.grid,{rows:1000,columns:32,title:'Retail',tabTitle:'Leads'});
  const requests = [{appendCells:{sheetId:0, rows:[], fields:'userEnteredValue'}}];
  assert.deepEqual(await google.batch('Book_id-1',requests),{replies:[{}]});
  assert.equal(calls.length,4);
  assert.equal(calls[1].url.split('?')[0],sheets);
  assert.equal(calls[2].url.split('?')[0],sheets+':getByDataFilter');
  assert.match(calls[2].url,/userEnteredValue,effectiveValue,formattedValue/);
  assert.deepEqual(JSON.parse(calls[2].body),{dataFilters:[{gridRange:{sheetId:0}}]});
  assert.equal(calls[3].url,sheets+':batchUpdate');
  assert.deepEqual(JSON.parse(calls[3].body),{requests});
  for (const call of calls.slice(1)) assert.equal(call.headers.Authorization,'Bearer '+token.access_token);
});

test('rejects missing tabs, sanitizes Google errors and never silently retries a write', async t => {
  const {client,calls,responses} = fixture(t);
  const google = client();
  responses.push(Response.json(token),Response.json(book),
    Response.json({error:'private details'},{status:403}),Response.json({},{status:429}),
    new Error('private network details'));
  await google.configure(credentials);
  await assert.rejects(google.metadata('abc#bad'),status(400));
  await assert.rejects(google.read('abc',null),status(400));
  await assert.rejects(google.read('abc',42),status(422));
  await assert.rejects(google.metadata('abc'),e => status(403)(e) && !e.message.includes('private'));
  await assert.rejects(google.metadata('abc'),status(429));
  await assert.rejects(google.batch('abc',[{}]),e => status(503)(e) && !e.message.includes('private'));
  assert.equal(calls.length,5);
});

test('renews expiring or rejected tokens without issuing an app sign-out response', async t => {
  const {client,calls,responses} = fixture(t);
  const google = client();
  responses.push(Response.json({...token,expires_in:30}), Response.json(token),
    Response.json({},{status:401}),Response.json({...token,access_token:'renewed'}),Response.json(book));
  await google.configure(credentials);
  await assert.rejects(google.metadata('abc'),status(502));
  await google.metadata('abc');
  assert.equal(calls.filter(call=>call.url===endpoint).length,3);
  assert.equal(calls.at(-1).headers.Authorization,'Bearer renewed');
});
