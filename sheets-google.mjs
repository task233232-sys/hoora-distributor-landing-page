// Google Sheets v4 transport. Only the server can read credentials or issue tokens.
import {createPrivateKey, randomUUID, sign} from 'node:crypto';
import {mkdirSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';

const tokens = 'https://oauth2.googleapis.com/token';
const sheets = 'https://sheets.googleapis.com/v4/spreadsheets/';
const scope = 'https://www.googleapis.com/auth/spreadsheets';
const bookId = /^[a-zA-Z0-9_-]{1,256}$/;
const validTab = id => Number.isInteger(id) && id >= 0 && id <= 2147483647;
const properties = 'properties(sheetId,title,sheetType,gridProperties(rowCount,columnCount))';
const gridFields = 'data(startRow,startColumn,rowData(values(userEnteredValue,effectiveValue,formattedValue)))';
const missingTab = 'This tab is unavailable. Load the tabs again and choose a grid sheet.';

export class GoogleSheetsError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function fail(status, message) { throw new GoogleSheetsError(status, message); }

// Extract identifiers only. Never send credentials to a URL supplied by a user or key file.
export function sheetsLink(link) {
  const badLink = 'Paste the Google Sheets link from the address bar or Share menu.';
  if (typeof link !== 'string') fail(400, badLink);
  let url;
  try { url = new URL(link); } catch { fail(400, badLink); }
  const path = url.pathname.match(/^\/(?:a\/[^/]+\/)?spreadsheets\/(?:u\/\d+\/)?d\/([^/]+)(?:\/(?:edit|view|preview|copy|htmlview))?\/?$/);
  if (url.origin !== 'https://docs.google.com' || url.username || url.password || !path || !bookId.test(path[1]))
    fail(400, badLink);
  const gid = new URLSearchParams(url.hash.slice(1)).get('gid') ?? url.searchParams.get('gid');
  if (gid !== null && (!/^\d+$/.test(gid) || !validTab(Number(gid)))) fail(400, badLink);
  return {id:path[1], gid:gid === null ? null : Number(gid)};
}

function keyFile(input) {
  const {type, client_email, private_key} = input ?? {};
  const badKey = 'Choose a Google service account JSON key file.';
  if (type !== 'service_account' || typeof client_email !== 'string' ||
      !/^[a-z0-9._-]+@[a-z0-9.-]+\.gserviceaccount\.com$/i.test(client_email) ||
      typeof private_key !== 'string' || private_key.length > 16384 ||
      !private_key.startsWith('-----BEGIN PRIVATE KEY-----')) fail(422, badKey);
  let key;
  try { key = createPrivateKey(private_key); } catch { fail(422, badKey); }
  if (key.asymmetricKeyType !== 'rsa') fail(422, badKey);
  return {key, file:{type, client_email, private_key}};
}

function assertion({key, file}) {
  const iat = Math.floor(Date.now()/1000);
  const encode = json => Buffer.from(JSON.stringify(json)).toString('base64url');
  const payload = encode({alg:'RS256',typ:'JWT'}) + '.' +
    encode({iss:file.client_email, scope, aud:tokens, iat, exp:iat+3600});
  return payload + '.' + sign('RSA-SHA256', Buffer.from(payload), key).toString('base64url');
}

function tabInfo({properties:p}) {
  if (!p || p.sheetType !== 'GRID' || !validTab(p.sheetId) || !p.gridProperties) return null;
  const {rowCount:rows, columnCount:columns} = p.gridProperties;
  if (!Number.isInteger(rows) || !Number.isInteger(columns) || rows < 1 || columns < 1) return null;
  return {id:p.sheetId, title:p.title, rows, columns};
}

export function createGoogleClient({root, credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS,
    fetchImpl = globalThis.fetch}) {
  const managed = Boolean(credentialsPath);
  const path = credentialsPath || join(root, '.hoora', 'google-service-account.json');
  let identity;
  function current() {
    if (!identity) {
      try { identity = keyFile(JSON.parse(readFileSync(path, 'utf8'))); }
      catch (error) {
        if (!managed && error.code === 'ENOENT') return null;
        fail(503, managed ? 'Check the server’s GOOGLE_APPLICATION_CREDENTIALS file.'
          : 'The saved Google credentials are invalid. Upload a new key file.');
      }
    }
    return identity;
  }
  function account() {
    const saved = current();
    return saved && {email:saved.file.client_email, managed};
  }

  // Don't forward upstream diagnostics. They may contain request values or key details.
  async function request(url, options, writing = false) {
    let response, data;
    try {
      response = await fetchImpl(url, {...options, redirect:'error', signal:AbortSignal.timeout(20000)});
      data = await response.json();
    } catch {
      fail(503, writing ? 'Google did not confirm the save. Check the tab before trying again.'
        : 'Could not reach Google. Check the connection and try again.');
    }
    if (response.ok && data && typeof data === 'object') return data;
    if (response.status === 429) fail(429, 'Google’s request limit was reached. Retry in a minute.');
    if (response.status >= 500) fail(503, 'Google is temporarily unavailable. Please try again later.');
    if (url === tokens) fail(422, 'Google rejected this service account. Check the key and server clock.');
    if (response.status === 401) {
      identity.token = null;
      fail(502, 'Google rejected the access token. Try again or update the service account.');
    }
    if (data?.error?.details?.some?.(d => d?.reason === 'SERVICE_DISABLED'))
      fail(403, 'Enable the Google Sheets API in the service account’s Cloud project.');
    if (response.status === 403 || response.status === 404)
      fail(403, 'Check the spreadsheet link and share it with the service account as Editor.');
    if (response.status === 400)
      fail(422, writing ? 'Google could not save changes. Check the tab and its protected ranges.' : missingTab);
    fail(502, 'Unexpected response from Google Sheets.');
  }

  async function token(owner) {
    if (owner.token && Date.now() < owner.expires) return owner.token;
    const body = new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion:assertion(owner)});
    const data = await request(tokens, {method:'POST', body});
    if (typeof data.access_token !== 'string' || !data.access_token || !Number.isFinite(data.expires_in))
      fail(502, 'Google did not return a valid access token.');
    owner.expires = Date.now() + (data.expires_in - 60)*1000;
    return owner.token = data.access_token;
  }

  async function configure(input) {
    if (managed) fail(409, 'This Google account is managed by the server.');
    const next = keyFile(input);
    await token(next);
    const temp = path + '.' + randomUUID() + '.tmp';
    try {
      mkdirSync(dirname(path), {recursive:true, mode:0o700});
      writeFileSync(temp, JSON.stringify(next.file), {flag:'wx', mode:0o600, flush:true});
      renameSync(temp, path);
    } catch { fail(500, 'Could not save Google credentials. Check server file permissions.'); }
    finally { rmSync(temp, {force:true}); }
    identity = next;
    return account();
  }
  async function api(id, suffix, body) {
    if (typeof id !== 'string' || !bookId.test(id)) fail(400, 'Invalid spreadsheet ID.');
    const owner = current();
    if (!owner) fail(422, 'Set up a Google service account first.');
    const headers = {Authorization:'Bearer ' + await token(owner), 'Content-Type':'application/json'};
    const options = body ? {method:'POST', headers, body:JSON.stringify(body)} : {method:'GET', headers};
    return request(sheets + id + suffix, options, suffix === ':batchUpdate');
  }
  async function metadata(id) {
    const book = await api(id, '?fields=properties(title),sheets(' + properties + ')');
    if (!book.properties?.title || !Array.isArray(book.sheets)) fail(502, 'Unable to load spreadsheet tabs.');
    return {title:book.properties.title, tabs:book.sheets.map(tabInfo).filter(Boolean)};
  }
  async function read(id, tabId) {
    if (!validTab(tabId)) fail(400, missingTab);
    const fields = 'properties(title),sheets(' + properties + ',' + gridFields + ')';
    const book = await api(id, ':getByDataFilter?fields=' + fields,
      {dataFilters:[{gridRange:{sheetId:tabId}}]});
    const sheet = book.sheets?.find(s => s.properties?.sheetId === tabId);
    const tab = sheet && tabInfo(sheet);
    if (!tab) fail(422, missingTab);
    const cells = [];
    for (const {startRow = 0, startColumn = 0, rowData = []} of sheet.data ?? []) {
      rowData.forEach(({values = []}, index) => {
        for (const [col, cell] of values.entries()) {
          if (!cell.userEnteredValue && !cell.effectiveValue && !cell.formattedValue) continue;
          const row = cells[index+startRow] ??= [];
          while (row.length < col+startColumn) row.push({});
          row[col+startColumn] = cell;
        }
      });
    }
    for (let i=0; i<cells.length; i++) cells[i] ??= [];
    Object.defineProperty(cells, 'grid', {value:{rows:tab.rows, columns:tab.columns,
      title:book.properties.title, tabTitle:tab.title}});
    return cells;
  }
  const batch = (id, requests) => api(id, ':batchUpdate', {requests});
  return {account, configure, metadata, read, batch};
}
