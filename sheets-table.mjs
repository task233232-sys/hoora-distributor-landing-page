import {createHash} from 'node:crypto';
import {createCRM} from './admin/crm-model.js';

export class SheetTableError extends Error {}
function check(ok, message) {
  if (!ok) throw new SheetTableError(message);
}

// First spelling is used for new columns. Unrecognised columns belong to the user.
const headings = {
  name:['Name','Full name','Contact name','Customer name','Lead name'],
  phone:['Mobile','Phone','Mobile number','Mobile no','Phone number','Phone no','Contact number','WhatsApp number'],
  company:['Store','Company','Store name','Business name','Shop name'], city:['City'], pin:['PIN','Pin code','Postal code'],
  status:['Status','Lead status'], executive:['Hoora executive'], followUp:['Follow-up (IST)','Next follow-up (IST)','Follow-up','Next follow-up'],
  amount:['Order value','Amount','Value'], notes:['Notes','Remarks'], source:['Source','Lead source'], campaign:['Campaign','Campaign name'],
  products:['Hoora products'], createdAt:['Created (IST)'], updatedAt:['Updated (IST)'], id:['Hoora ID'], data:['Hoora data']
};
const keys = Object.keys(headings);
const normal = label => label.toLowerCase().replace(/[^a-z0-9]/g,'');
const aliases = new Map(keys.flatMap(key => headings[key].map(label=>[normal(label),key])));
const statuses = [...createCRM().statuses,'Qualified','Closed'];
const present = cell => cell?.userEnteredValue ?? cell?.effectiveValue;
const filled = cell => present(cell) && present(cell).stringValue !== '';
const string = value => String(value ?? '').trim();

function value(cell) {
  const v = present(cell);
  if (!v) return '';
  check(v.formulaValue == null && cell.userEnteredValue, 'Use plain values in CRM columns. Formulas can stay in other columns.');
  check(v.stringValue != null || v.numberValue != null, 'Use text or numbers in CRM columns.');
  return v.stringValue ?? v.numberValue;
}

const offset = 330 * 60000;
const showTime = date => date ? new Date(Date.parse(date)+offset).toISOString().slice(0,-1)
  .replace('T',' ').replace(/\.000$/,'').replace(/(\d\d:\d\d):00$/,'$1') : '';
function timestamp(value) {
  if (value === '') return '';
  // Sheets stores native dates as serial days. These columns use Indian wall time.
  if (typeof value==='number' && value>=1 && value<2900000)
    return new Date(Math.round((value-25569)*86400000)-offset).toISOString();
  const s = string(value).replace(' ','T');
  const valid = /^\d{4}-\d\d-\d\d(T\d\d:\d\d(:\d\d(\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)?)?$/.test(s);
  const ms = Date.parse(s.length===10 ? s+'T00:00+05:30' : /Z$|[+-]\d\d:\d\d$/.test(s) ? s : s+'+05:30');
  check(valid && Number.isFinite(ms) && new Date(s.slice(0,10)).toISOString().slice(0,10)===s.slice(0,10),
    'Use dates like 2026-04-30 14:00 (IST).');
  return new Date(ms).toISOString();
}

// Store CRM-only data beside each lead so sorting whole rows keeps the record intact.
// A display name in the sheet must never grant access to an executive.
function metadata(id, raw) {
  if (!id && !raw) return {};
  const message = 'Invalid Hoora ID or Hoora data. Restore both cells from the sheet history.';
  let info;
  try { info=JSON.parse(raw) } catch { throw new SheetTableError(message) }
  check(/^[\w-]{1,100}$/.test(id) && info?.id===id && info.version===1 && Array.isArray(info.history)
    && Array.isArray(info.products) && typeof info.owner==='string' && typeof info.digest==='string', message);
  info.history = info.history.map(e=>{
    check(typeof e?.text==='string' && timestamp(e.at),message);
    return {at:timestamp(e.at),text:e.text};
  });
  return info;
}

const editable = ['name','phone','company','city','pin','status','followUp','amount','notes','source','campaign'];
const digest = row => createHash('sha256').update(JSON.stringify(editable.map(k=>row[k]))).digest('base64url');
function encode(row, names) {
  const {id,owner,products,demo,history,assignedAt,firstContactAt,convertedAt} = row;
  const data = JSON.stringify({version:1,id,owner,products,demo,history,assignedAt,firstContactAt,convertedAt,digest:digest(row)});
  check(data.length<=50000,'Lead history and products exceed the Google Sheets cell limit.');
  return {...row, executive:names.get(owner)||'', products:products.map(p=>p.name).join(', '),
    createdAt:showTime(row.createdAt), updatedAt:showTime(row.updatedAt), followUp:showTime(row.followUp), data};
}

function parse(fields, names, at) {
  const id = string(fields.id);
  const info = metadata(id,fields.data);
  const owner = names.has(info.owner) ? info.owner : '';
  const status = string(fields.status) || 'New';
  const createdAt = timestamp(fields.createdAt) || at;
  const contact = timestamp(info.firstContactAt??''), converted = timestamp(info.convertedAt??'');
  const raw = {
    ...Object.fromEntries(editable.map(k=>[k,string(fields[k])])),
    status:statuses.find(s=>s.toLowerCase()===status.toLowerCase())||status, amount:fields.amount||0,
    followUp:timestamp(fields.followUp), id, createdAt, updatedAt:timestamp(fields.updatedAt)||createdAt,
    owner, assignedAt:owner ? timestamp(info.assignedAt) : '', firstContactAt:contact, convertedAt:converted,
    demo:info.demo, history:info.history, products:info.products
  };
  let row;
  try { [row] = createCRM([raw], at).leads }
  catch (e) { throw new SheetTableError(e.message) }
  if (id && info.digest!==digest(row)) {
    row.updatedAt=at;
    if (row.convertedAt && !converted) row.convertedAt=at;
    if (row.firstContactAt && !contact) row.firstContactAt=at;
    row.history.unshift({at,text:'Lead updated in Google Sheets'});
  }
  return row;
}

function teamNames(team) {
  return new Map(team.map(m=>[m.id,m.name]));
}

export function readTable(cells, team=[], at=new Date().toISOString()) {
  let height=0,width=0;
  cells.forEach((row,i)=>row.forEach((c,j)=>{
    if (filled(c)) {height=i+1; width=Math.max(width,j+1)}
  }));
  const columns = new Map();
  (cells[0]||[]).forEach((c,j)=>{
    const key=aliases.get(normal(string(present(c)?.stringValue)));
    if (!key) return;
    check(!columns.has(key),'Multiple '+headings[key][0]+' columns. Use one heading for each CRM field.');
    columns.set(key,j);
  });
  check(!height || columns.has('name') && columns.has('phone'),
    'Choose an empty tab or a lead list with Name and Mobile headers in the first row.');
  const managed = ['id','data','executive','products'].some(key=>columns.has(key));
  check(!managed || columns.size===keys.length,'Some CRM headers are missing. Restore the headers in row 1.');
  const missing=keys.filter(k=>!columns.has(k));
  for (const key of missing) columns.set(key,width++);
  const names=teamNames(team), records=new Map(), newIds=new Set(), leads=[];
  for (let i=1; i<height; i++) {
    const cellsInRow=cells[i]||[];
    if (!keys.some(k=>filled(cellsInRow[columns.get(k)]))) continue;
    try {
      const fields=Object.fromEntries(keys.map(k=>[k,value(cellsInRow[columns.get(k)])]));
      const row=parse(fields,names,at);
      check(!records.has(row.id),'Duplicate Hoora ID. Restore the original ID and data cells.');
      if (!fields.id) newIds.add(row.id);
      // Compare normalised values, keeping the user's formatting and original phone strings.
      for (const key of editable) if (fields[key] !== '') fields[key] = key==='followUp' ? showTime(row.followUp) : row[key];
      for (const key of ['createdAt','updatedAt']) if (fields[key] !== '') fields[key]=showTime(timestamp(fields[key]));
      records.set(row.id,{index:i,fields});
      leads.push(row);
    } catch (error) {
      const message = error instanceof SheetTableError ? error.message : 'Check the lead details.';
      throw new SheetTableError('Row '+(i+1)+'. '+message);
    }
  }
  leads.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
  return {leads,empty:!height,managed,newIds,columns,missing,records,width,height};
}

const style = {backgroundColor:{red:0.08,green:0.09,blue:0.1}, textFormat:{bold:true,foregroundColor:{red:1,green:1,blue:1}}};
function cell(value) {
  if (value==='') return {};
  check(typeof value==='number' || typeof value==='string' && value.length<=50000,'A lead field exceeds the Google Sheets cell limit.');
  return {userEnteredValue:typeof value==='number' ? {numberValue:value} : {stringValue:value}};
}

// Patch only changed cells. Group adjacent updates so bulk imports don't need a
// separate batch request per cell. Clearing a lead never shifts unrelated rows.
export function writeTable(table, nextLeads, team, sheetId, size={}) {
  const {columns,missing,records,width}=table;
  const names=teamNames(team), ids=new Set(), updates=[], requests=[];
  let height=Math.max(1,table.height);
  function update(index, keys, fields, header=false) {
    const ordered=keys.sort((a,b)=>columns.get(a)-columns.get(b));
    let range;
    for (const key of ordered) {
      const column=columns.get(key);
      if (!range || range.column+range.values.length!==column) {
        range={index,column,values:[],styled:header && table.empty};
        updates.push(range);
      }
      const data=cell(fields[key]??'');
      if (range.styled) data.userEnteredFormat=style;
      range.values.push(data);
    }
  }
  update(0,[...missing],Object.fromEntries(missing.map(k=>[k,headings[k][0]])),true);
  for (const row of nextLeads) {
    check(row.id && !ids.has(row.id),'Each lead needs a unique ID.');
    ids.add(row.id);
    const old=records.get(row.id);
    const fields=encode(row,names);
    update(old?.index ?? height++,keys.filter(k=>!old || old.fields[k]!==fields[k]),fields);
  }
  for (const [id,old] of records) if (!ids.has(id)) update(old.index,[...keys],{});
  for (const [dimension,length] of [['ROWS',height-size.rows],['COLUMNS',width-size.columns]]) {
    if (length>0) requests.push({appendDimension:{sheetId,dimension,length}});
  }
  updates.sort((a,b)=>a.column-b.column || a.values.length-b.values.length || a.index-b.index);
  let block;
  for (const {index,column,values,styled} of updates) {
    const fields=styled ? 'userEnteredValue,userEnteredFormat' : 'userEnteredValue';
    if (!block || block.start.columnIndex!==column || block.rows[0].values.length!==values.length ||
      block.start.rowIndex+block.rows.length!==index || block.fields!==fields) {
      block={start:{sheetId,rowIndex:index,columnIndex:column},rows:[],fields};
      requests.push({updateCells:block});
    }
    block.rows.push({values});
  }
  if (missing.includes('data')) requests.push({updateDimensionProperties:{
    range:{sheetId,dimension:'COLUMNS',startIndex:columns.get('data'),endIndex:columns.get('data')+1},
    properties:{hiddenByUser:true},fields:'hiddenByUser'
  }});
  if (table.empty) {
    // Format newly created tables only. Never change existing column widths or frozen rows.
    if (Math.max(height,size.rows)>1) requests.push({updateSheetProperties:{
      properties:{sheetId,gridProperties:{frozenRowCount:1}},fields:'gridProperties.frozenRowCount'
    }});
    const widths = {name:160,phone:126,company:170,status:138,executive:158,followUp:184,
      notes:240,campaign:160,products:220,createdAt:184,updatedAt:184};
    for (const [key,pixelSize] of Object.entries(widths)) {
      const startIndex=columns.get(key);
      requests.push({updateDimensionProperties:{
        range:{sheetId,dimension:'COLUMNS',startIndex,endIndex:startIndex+1},
        properties:{pixelSize},fields:'pixelSize'
      }});
    }
  }
  return requests;
}
