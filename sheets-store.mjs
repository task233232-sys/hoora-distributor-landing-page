import {createHash, randomUUID} from 'node:crypto';
import {applyCRM, createCRM} from './admin/crm-model.js';
import {sheetsLink, GoogleSheetsError} from './sheets-google.mjs';
import {readTable, writeTable} from './sheets-table.mjs';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
// The order of rows in Sheets can change without changing any lead.
const fingerprint = rows => digest(rows.map(l => digest(l)).sort());
const cacheMs = 10_000;

// The local dataset stays in crm.json during a connection. Only the team, CRM
// settings, revision, and a reference to the remote tab persist for the sheet.
export function createLeadStore({google, readLocal, writeLocal, capture, check}) {
  let cache, generation = randomUUID();
  let tail = Promise.resolve();
  function serial(job) {
    const next = tail.then(job);
    tail = next.catch(() => {});
    return next;
  }
  function status() {
    const state = readLocal();
    let account = null, accountError;
    try { account = google.account(); }
    catch (error) {
      if (!(error instanceof GoogleSheetsError)) throw error;
      accountError = error.message;
    }
    return {account, accountError, managed:account?.managed ?? Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS),
      active:state.sheet?.target ?? null, localCount:state.leads.length,
      capture:capture(), version:digest([generation,account?.email,state.leads.length])};
  }
  function remember(state) {
    cache = {state, until:Date.now()+cacheMs};
    return state;
  }
  function remoteState(local, target, leads) {
    const normalized = createCRM(leads);
    return {...local,leads:normalized.leads,statuses:normalized.statuses,
      sheet:{target:{...target,count:leads.length}, hash:fingerprint(normalized.leads)}};
  }
  function persist(local, state) {
    writeLocal({...state,leads:local.leads,statuses:local.statuses});
    remember(state);
  }
  async function send(target, requests) {
    if (!requests.length) return;
    cache = null;
    await google.batch(target.spreadsheetId, requests);
  }
  async function open({fresh=false,write=false,authorize}) {
    const local = readLocal();
    if (!local.sheet) return {state:local,commit:writeLocal};
    if (!fresh && !write && cache?.until>Date.now()) return {state:cache.state};
    cache = null;
    const {target} = local.sheet;
    const {spreadsheetId,tabId} = target;
    const cells = await google.read(spreadsheetId,tabId);
    authorize();
    const table = readTable(cells,local.team);
    check(table.managed,409,'The linked tab is missing CRM headers. Restore them or reconnect in Lead storage.');
    const {title,tabTitle} = cells.grid;
    let state = remoteState(local,{...target,title,tabTitle},table.leads);
    if (table.newIds.size && state.mode!=='manual') {
      state = applyCRM(state,{type:'allocate',ids:[...table.newIds]});
      state.sheet.hash = fingerprint(state.leads);
    }
    const updates = writeTable(table,state.leads,state.team,tabId,cells.grid);
    // Adopt new sheet rows and record direct edits before checking client revisions.
    if (updates.length || digest(state.sheet)!==digest(local.sheet)) {
      await send(target,updates);
      state.revision = local.revision+1;
      persist(local,state);
      if (write && updates.length) return open({fresh:true,write:false,authorize});
    } else remember(state);
    return {state, async commit(next) {
      const requests = writeTable(table,next.leads,next.team,tabId,cells.grid);
      await send(target,requests);
      persist(local,remoteState(next,state.sheet.target,next.leads));
    }};
  }
  async function configure(input, authorize) {
    const {action,url,tabId} = input;
    const local = readLocal();
    if (!['tabs','inspect'].includes(action)) {
      check(input.version===status().version,409,'Lead storage changed. Reload before trying again.');
    }
    if (action==='disconnect') {
      check(local.sheet,409,'Local storage is already active.');
      delete local.sheet;
      const ids = new Set(local.team.map(member => member.id));
      for (const lead of local.leads) {
        if (lead.owner && !ids.has(lead.owner)) { lead.owner=''; lead.assignedAt=''; }
      }
      local.revision++;
      writeLocal(local);
      cache = null;
      generation = randomUUID();
      return status();
    }
    if (action==='refresh') {
      check(local.sheet,409,'Connect a sheet first.');
      await open({fresh:true,authorize});
      return status();
    }
    check(!local.sheet,409,'Disconnect the active tab before changing lead storage.');
    if (action==='credentials') {
      await google.configure(input.credentials);
      generation = randomUUID();
      return status();
    }
    check(['tabs','inspect','connect'].includes(action),400,'Choose a storage action.');
    const {id,gid} = sheetsLink(url);
    const book = await google.metadata(id);
    if (action==='tabs') return {id,gid,title:book.title,tabs:book.tabs.map(({id,title}) => ({id,title}))};
    check(book.tabs.some(tab => tab.id===tabId),422,'Select an available tab.');
    const cells = await google.read(id,tabId);
    const table = readTable(cells,local.team);
    const {title,tabTitle} = cells.grid;
    const token = digest([generation,id,tabId,title,tabTitle,local.revision,cells.map(row=>row.map(c=>c?.userEnteredValue))]);
    if (action==='inspect') return {count:table.leads.length,empty:table.empty,token};
    check(input.token===token,409,'The tab or your leads changed. Load the tabs and review your selection again.');
    check(!input.copyLocal || table.empty,422,'Only an empty tab can receive a copy of local leads.');
    const target = {spreadsheetId:id,tabId,title,tabTitle,url:`https://docs.google.com/spreadsheets/d/${id}/edit#gid=${tabId}`};
    const leads = input.copyLocal===true ? local.leads : table.leads;
    const state = remoteState(local,target,leads);
    state.revision++;
    const requests = writeTable(table,state.leads,state.team,tabId,cells.grid);
    if (!requests.length) {
      // Reconnecting an initialized sheet must also verify write permission.
      const columnIndex = table.columns.get('id');
      const userEnteredValue = cells[0][columnIndex].userEnteredValue;
      requests.push({updateCells:{start:{sheetId:tabId,rowIndex:0,columnIndex},
        rows:[{values:[{userEnteredValue}]}],fields:'userEnteredValue'}});
    }
    authorize();
    await send(target,requests);
    persist(local,state);
    generation = randomUUID();
    return status();
  }
  return {serial,open,configure,status};
}
