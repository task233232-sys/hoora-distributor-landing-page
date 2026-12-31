import {createServer} from 'node:http';
import {randomUUID, createHash} from 'node:crypto';
import {
  existsSync, mkdirSync, readFileSync, realpathSync, renameSync,
  rmSync, statSync, writeFileSync
} from 'node:fs';
import {extname, join, sep} from 'node:path';
import {validate} from './site/validate.js';
import {applyCRM, createCRM} from './admin/crm-model.js';
import {createAccess} from './auth.mjs';
import {createGoogleClient, GoogleSheetsError} from './sheets-google.mjs';
import {SheetTableError} from './sheets-table.mjs';
import {createLeadStore} from './sheets-store.mjs';

const types = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8',
  '.woff2':'font/woff2', '.png':'image/png', '.jpg':'image/jpeg',
  '.jpeg':'image/jpeg', '.webp':'image/webp', '.svg':'image/svg+xml', '.ico':'image/x-icon'
};
const MB = 1024 * 1024;
const stages = ['New', 'Contacted', 'Qualified', 'Closed'];
const now = () => new Date().toISOString();

class ApiError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

function check(condition, status, message) {
  if (!condition) throw new ApiError(status, message);
}

function reply(res, status, data) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(data));
}

async function body(req, limit) {
  check(!(Number(req.headers['content-length']) > limit), 413, 'File or request is too large.');
  const parts = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    check(size <= limit, 413, 'File or request is too large.');
    parts.push(chunk);
  }
  return Buffer.concat(parts);
}

const mediaType = req => req.headers['content-type']?.split(';')[0].trim().toLowerCase();
async function jsonBody(req, limit) {
  check(mediaType(req) === 'application/json', 415, 'Expected JSON.');
  const bytes = await body(req, limit);
  let data;
  try {
    data = JSON.parse(bytes, (key, value) => {
      if (key === '__proto__') throw new Error('Invalid key');
      return value;
    });
  } catch {
    throw new ApiError(400, 'Invalid JSON.');
  }
  check(data && typeof data === 'object' && !Array.isArray(data), 400, 'Expected a JSON object.');
  return data;
}

// Always replace a complete file. The static site can be read by another server.
function writeAtomic(path, data) {
  const temporary = path + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(temporary, data, {flag:'wx', mode:0o600, flush:true});
    renameSync(temporary, path);
  } finally {
    rmSync(temporary, {force:true});
  }
}

const readJSON = (path, fallback) => existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback;
function fileInside(base, file) {
  return existsSync(file) && realpathSync(file).startsWith(realpathSync(base) + sep) && statSync(file).isFile();
}
function validateContent(root, content) {
  const errors = validate(content);
  if (errors.length) throw new ApiError(422, errors[0], errors);
  const base = join(root, 'site');
  const images = [content.brand.logo, content.hero.image, ...content.products.map(p => p.image),
    ...content.warehouse.photos.map(p => p.image), ...content.media.items.map(p => p.image).filter(Boolean)];
  for (const path of new Set(images)) {
    check(fileInside(base, join(base, path)), 422, 'Image missing. Upload a replacement for ' + path + '.');
  }
}
function storage(root, password, google) {
  const dir = join(root, '.hoora');
  const siteFile = join(root, 'site', 'content.js');
  const stateFile = join(dir, 'state.json');
  const pending = join(dir, 'publishing.json');
  const inbox = join(dir, 'enquiries.json');
  const crmFile = join(dir, 'crm.json');
  const accessFile = join(dir, 'accounts.json');
  mkdirSync(dir, {recursive:true, mode:0o700});
  const access = createAccess({
    check, password,
    read: () => readJSON(accessFile, {admin:null,executives:[]}),
    write: data => writeAtomic(accessFile, JSON.stringify(data)),
    member: id => readCRM().team.find(member => member.id === id)
  });
  access.reconcile(readCRM().team);
  const store = createLeadStore({google, readLocal:readCRM, writeLocal:writeCRM, check,
    capture:() => readSite().form.capture===true});

  function readSite() {
    const match = readFileSync(siteFile, 'utf8').trim().match(/^window\.HOORA\s*=\s*([\s\S]+);$/);
    if (!match) throw new Error('Invalid content.js');
    return JSON.parse(match[1]);
  }
  function state() {
    const published = readSite();
    // Recover either side of an interruption between the two publication renames.
    if (existsSync(pending)) {
      if (JSON.stringify(readJSON(pending).draft) === JSON.stringify(published)) {
        renameSync(pending, stateFile);
      } else {
        rmSync(pending);
      }
    }
    const data = readJSON(stateFile, {revision:0, updatedAt:null, publishedAt:null, history:[]});
    return {...data, published, draft:data.draft ?? published};
  }
  function view({history, ...data}) {
    return {...data, history:history.map(({id, at}) => ({id, at}))};
  }
  // No await between reading a revision, checking it and committing the update.
  function update(action, input) {
    const {published, ...data} = state();
    check(input.revision === data.revision, 409, 'Another edit was saved. Reload before saving again.');
    const at = now();
    if (action === 'restore') {
      const snapshot = data.history.find(item => item.id === input.id);
      check(snapshot, 404, 'Version not found.');
      data.draft = snapshot.content;
    } else if (action === 'discard') {
      data.draft = null;
    } else {
      data.draft = input.content;
    }
    if (action !== 'discard') validateContent(root, data.draft);
    data.revision++;
    data.updatedAt = at;
    if (action === 'publish') {
      data.history.unshift({id:randomUUID(), at:data.publishedAt ?? at, content:published});
      data.history = data.history.slice(0, 10);
      data.publishedAt = at;
      // Also safe to embed in the standalone HTML export.
      const source = 'window.HOORA = ' + JSON.stringify(data.draft, null, 2).replaceAll('<', '\\u003c') + ';\n';
      writeAtomic(pending, JSON.stringify(data));
      writeAtomic(siteFile, source);
      renameSync(pending, stateFile);
    } else {
      writeAtomic(stateFile, JSON.stringify(data));
    }
    return view(state());
  }
  function readCRM() {
    if (existsSync(crmFile)) return readJSON(crmFile);
    // Legacy entries all came from the local website test form.
    return createCRM(readJSON(inbox, []).map(row => ({...row, demo:true})));
  }
  function writeCRM(state) {
    const migrate = !existsSync(crmFile) && existsSync(inbox);
    writeAtomic(crmFile, JSON.stringify(state));
    if (migrate) rmSync(inbox, {force:true});
  }
  function crmView(user, data) {
    const {revision, team, mode, leads, statuses, assignmentDay, assignmentCounts} = data;
    if (user.role === 'executive') {
      const own = leads.filter(lead => lead.owner === user.id).map(lead => ({
        ...lead,
        history: lead.history.map(event => event.text.startsWith('Assigned to ')
          ? {...event, text:'Assignment updated'} : event)
      }));
      const visible = {
        team:[{id:user.id, name:user.name}], leads:own,
        statuses:statuses.filter(status => !['Closed','Qualified'].includes(status) || own.some(l => l.status === status))
      };
      // Unrelated team changes must not invalidate an executive's in-progress edit.
      const version = createHash('sha256').update(JSON.stringify(visible)).digest('hex');
      return {...visible, revision:version};
    }
    const capture = readSite().form.capture === true;
    return {revision, team, mode, leads, statuses, capture, assignmentDay, assignmentCounts,
      accounts:access.metadata(),googleSheets:Boolean(data.sheet)};
  }
  async function commitCRM({state,commit}, action, website = false) {
    let next;
    try { next = applyCRM(state, action, {website}); }
    catch (error) { throw new ApiError(422, error.message); }
    await commit(next);
    return next;
  }
  async function mutateCRM(user, action, transaction) {
    const {state} = transaction;
    if (user.role === 'executive') {
      const {type, id, patch, revision} = action;
      const allowed = ['status','followUp','amount','notes'];
      check(type === 'edit' && patch && typeof patch === 'object' && !Array.isArray(patch) &&
        Object.keys(patch).length && Object.keys(patch).every(key => allowed.includes(key)),
        403, 'You can only update status, remarks, follow-up and order value.');
      check(state.leads.some(row => row.id === id && row.owner === user.id), 403, 'This lead is not assigned to you.');
      check(revision === crmView(user,state).revision, 409, 'Lead data changed. Refresh and try again.');
      return crmView(user, await commitCRM(transaction, {type, id, patch}));
    }
    check(action.revision === state.revision, 409, 'Lead data changed. Refresh and try again.');
    const next = await commitCRM(transaction, action);
    if (action.type === 'settings') access.reconcile(next.team);
    return crmView(user,next);
  }
  const enquiries = state => state.leads.filter(row => row.demo === true);
  async function addEnquiry(input) {
    const site = readSite();
    const authorized = () => check(readSite().form.capture === true, 403, 'Enquiry collection is disabled.');
    authorized();
    const entry = {};
    const limits = {name:60, company:80, phone:10, pin:6};
    for (const [key, limit] of Object.entries(limits)) {
      const field = site.form.fields.find(f => f.key === key);
      const value = field?.visible && typeof input[key] === 'string' ? input[key].trim() : '';
      check(value.length <= limit && (value || !field?.visible || !field.required), 422, 'Check your store details.');
      entry[key] = value;
    }
    check(entry.name && /^[6-9]\d{9}$/.test(entry.phone), 422, 'Enter a name and a valid mobile number.');
    check(!entry.pin || /^[1-9]\d{5}$/.test(entry.pin), 422, 'Enter a valid PIN code.');
    for (const key of ['source','campaign']) {
      entry[key] = typeof input[key] === 'string' ? input[key].trim().slice(0, 200) : '';
    }
    const ids = input.products;
    check(Array.isArray(ids) && ids.length > 0, 422, 'Choose at least one product.');
    const products = new Map(site.products.filter(p => p.active).map(p => [p.id, p]));
    entry.products = [...new Set(ids)].map(id => {
      const product = products.get(id);
      check(product, 422, 'One of the selected products is unavailable. Refresh and try again.');
      return {id, sku:product.sku, name:product.name};
    });
    const tx = await store.open({write:true,authorize:authorized});
    authorized();
    const next = await commitCRM(tx, {type:'add', lead:entry}, true);
    return {id:next.leads[0].id};
  }
  async function editEnquiry(input, transaction) {
    const {state} = transaction;
    const row = enquiries(state).find(item => item.id === input.id);
    check(row, 404, 'Enquiry not found.');
    const {id, status = row.status, notes = row.notes} = input;
    check((status === row.status || stages.includes(status)) && typeof notes === 'string', 422, 'Check status and notes.');
    const action = input.remove === true ? {type:'delete', id} : {type:'edit', id, patch:{status,notes}};
    return {enquiries:enquiries(await commitCRM(transaction, action))};
  }
  async function leads(action, input, authorize, fresh) {
    return store.serial(async () => {
      authorize();
      if (action==='storage') return input ? store.configure(input,authorize) : store.status();
      if (action==='enquiry') return addEnquiry(input);
      const tx = await store.open({write:Boolean(input),fresh,authorize});
      const user = authorize();
      if (action==='enquiries') return input ? editEnquiry(input,tx) : {enquiries:enquiries(tx.state)};
      return input ? mutateCRM(user,input,tx) : crmView(user,tx.state);
    });
  }
  return {state:() => view(state()), update, leads, access};
}

function upload(root, bytes, declared) {
  let ext;
  if (bytes.length > 32 && bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) &&
      bytes.toString('ascii', 12, 16) === 'IHDR' && bytes.includes('IEND')) ext = '.png';
  if (bytes.length > 16 && bytes.readUInt16BE(0) === 0xffd8 && bytes[2] === 0xff &&
      bytes.includes(Buffer.from([0xff,0xd9]))) ext = '.jpg';
  if (bytes.length > 20 && bytes.toString('ascii', 0, 4) === 'RIFF' &&
      bytes.toString('ascii', 8, 15) === 'WEBPVP8' && bytes.readUInt32LE(4) + 8 === bytes.length) ext = '.webp';
  check(ext && (!declared || declared === 'application/octet-stream' || declared === types[ext]),
    415, 'Choose a JPEG, PNG or WebP image.');
  const path = 'assets/uploads/' + randomUUID() + ext;
  mkdirSync(join(root, 'site', 'assets', 'uploads'), {recursive:true});
  writeAtomic(join(root, 'site', path), bytes);
  return {path};
}

function serve(root, req, res, path, admin) {
  check(req.method === 'GET' || req.method === 'HEAD', 405, 'Use GET or HEAD.');
  if (path === '/admin') {
    res.writeHead(302, {Location:'/admin/'});
    return res.end();
  }
  const base = join(root, admin ? 'admin' : 'site');
  const relative = admin ? path.slice('/admin/'.length) : path.slice(1);
  const file = join(base, relative || 'index.html');
  const type = types[extname(file)];
  check(type && fileInside(base, file), 404, 'File not found.');
  res.setHeader('Content-Type', type);
  if (relative.startsWith('assets/uploads/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  if (type.startsWith('text/html')) {
    const scripts = path === '/preview.html' ? "'self' 'unsafe-inline'" : "'self'";
    res.setHeader('Content-Security-Policy', "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'self'; " +
      "img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src " + scripts);
  }
  res.end(req.method === 'HEAD' ? undefined : readFileSync(file));
}

export function createHooraServer({root = import.meta.dirname, password = process.env.HOORA_ADMIN_PASSWORD,
  google = createGoogleClient({root})} = {}) {
  const db = storage(root,password,google);
  const {access} = db;
  const publicFiles = new Set(['/admin/login.html','/admin/login.css','/admin/login.js','/admin/auth-client.js']);
  const executiveFiles = new Set(['crm.html','crm.js','crm.css','crm-analytics.js','crm-analytics.css',
    'crm-common.js','crm-grid.js','crm-editor.js','crm-executive.css','csv.js','session.js','ui.js','styles.css']);
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'same-origin');
    let adminRequest = false;
    try {
      const {method, headers} = req;
      const port = req.socket.localPort;
      check(['127.0.0.1:' + port, 'localhost:' + port].includes(headers.host), 403, 'Local access only.');
      const origin = 'http://' + headers.host;
      check((!headers.origin && method !== 'POST') || headers.origin === origin, 403, 'Same-origin requests only.');
      let path;
      try { path = decodeURIComponent(req.url.split('?')[0]); }
      catch { throw new ApiError(400, 'Bad URL.'); }
      check(path.startsWith('/') && !/[\\\x00]/.test(path) && !path.includes('//') &&
        !path.split('/').some(part => part.startsWith('.')), 404, 'File not found.');
      if (!path.startsWith('/api/')) {
        const admin = path === '/admin' || path.startsWith('/admin/');
        if (admin && !publicFiles.has(path)) {
          const user = access.session(req);
          const isCRM = path === '/admin/crm.html';
          const redirect = location => { res.writeHead(302, {Location:location}); res.end() };
          if (!user || user.mustChange) {
            const sample=isCRM&&new URL(req.url,origin).searchParams.get('sample')==='1';
            return redirect('/admin/login.html'+(isCRM?'?next=crm':'')+(sample?'&sample=1':''));
          }
          if (user.role !== 'admin' && !executiveFiles.has(path.slice(7))) {
            if (['/admin','/admin/','/admin/index.html'].includes(path)) return redirect('/admin/crm.html');
            throw new ApiError(403, 'Administrator access required.');
          }
        }
        return serve(root, req, res, path, admin);
      }
      const action = path.slice(5);
      if (action === 'enquiry' && method === 'POST')
        return reply(res, 200, await db.leads(action,await jsonBody(req, 32*1024),()=>{}));
      check(headers['x-hoora-admin'] === '1', 403, 'Open the local sign-in page.');
      if (method === 'GET' && action === 'session')
        return reply(res, 200, {setup:access.needsSetup(), user:access.session(req)});
      if (method === 'POST' && ['login','setup','password','logout'].includes(action)) {
        const input = await jsonBody(req, 8*1024);
        return reply(res, 200, await access.authenticate(action, req, res, input));
      }
      const authorized = () => {
        const user = access.requireUser(req);
        check(!user.mustChange, 403, 'Set your personal password before continuing.');
        check(user.role === 'admin' || action === 'crm', 403, 'Administrator access required.');
        return user;
      };
      adminRequest = authorized().role==='admin';
      if (['crm','enquiries','storage'].includes(action) && ['GET','POST'].includes(method)) {
        const input = method==='POST' ? await jsonBody(req,action==='crm'?5*MB:64*1024) : null;
        const fresh = new URL(req.url,origin).searchParams.get('refresh')==='1';
        const result = await db.leads(action,input,authorized,fresh);
        authorized();
        return reply(res,200,result);
      }
      if (method === 'GET' && action === 'state') return reply(res, 200, db.state());
      check(method === 'POST', 405, 'Unsupported method.');
      // Check the session again at commit time in case access changed during a request.
      const input = action === 'upload' ? await body(req, 5*MB)
        : await jsonBody(req, action === 'accounts' ? 8*1024 : 2*MB);
      authorized();
      if (action === 'accounts') return reply(res, 200, await access.manage(req,input));
      if (['draft','publish','discard','restore'].includes(action)) return reply(res, 200, db.update(action,input));
      if (action === 'upload') return reply(res, 200, upload(root, input, mediaType(req)));
      throw new ApiError(404, 'Endpoint not found.');
    } catch (error) {
      if (error instanceof GoogleSheetsError || error instanceof SheetTableError) {
        if (adminRequest) reply(res,error.status || 422,{error:error.message});
        else reply(res,503,{error:'Lead storage is unavailable. Try again or contact the administrator.'});
      }
      else if (error instanceof ApiError) reply(res, error.status, {error:error.message, errors:error.errors});
      else reply(res, 500, {error:'Local storage error. Check file access and try again.'});
    }
  });
}

if (import.meta.main) {
  const port = Number(process.env.PORT || 8041);
  const server = createHooraServer();
  server.listen(port, '127.0.0.1', () => {
    console.log('Hoora local admin at http://127.0.0.1:' + server.address().port + '/admin/');
  });
}
