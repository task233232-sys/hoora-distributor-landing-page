import test from 'node:test';
import assert from 'node:assert/strict';
import {applyCRM,createCRM} from '../admin/crm-model.js';
import {readTable,SheetTableError,writeTable} from '../sheets-table.mjs';

const at='2026-04-03T11:00:00.105Z', later='2026-04-04T10:01:00.000Z';
const team=[{id:'e1',name:'Priya',available:true}];
const lead={name:'=X()',phone:'9123456789',pin:'441100',city:'Nagpur',company:'ABC',source:'meta',campaign:'Summer',
  followUp:later,amount:5.25,notes:'Details\n+000',products:[{id:'x',name:'Vacuum',sku:'010'}]};
const add = () => applyCRM({...createCRM([],at),team},{type:'add', lead},{at,website:true}).leads;
const cell=v=>({userEnteredValue:typeof v==='number'?{numberValue:v}:{stringValue:v}});
const row=(...fields)=>fields.map(cell);
function apply(cells,requests) {
  for (const {updateCells:u} of requests) {
    if (!u) continue;
    u.rows.forEach(({values},i)=>{
      const r=cells[i+u.start.rowIndex]??=[];
      values.forEach((v,j)=>{r[j+u.start.columnIndex]=v});
    });
  }
  return cells;
}
function sheet() {
  return apply([],writeTable(readTable([]),add(),team,0));
}

test('CRM records, product snapshots, assignments, IST and history survive a spreadsheet round trip',()=>{
  const cells=sheet();
  const table=readTable(cells,team,later);
  assert.equal(table.managed,true);
  assert.deepEqual(table.leads,add().map(r=>({...r,id:table.leads[0].id})));
  assert.equal(table.newIds.size,0);
  assert.deepEqual(writeTable(table,table.leads,team,0),[]);
  assert.equal(cells[1][table.columns.get('name')].userEnteredValue.stringValue,'=X()');
  assert.equal(cells[1][table.columns.get('followUp')].userEnteredValue.stringValue,'2026-04-04 15:31');
  assert.equal(cells[1][table.columns.get('amount')].userEnteredValue.numberValue,5.25);
  assert.equal(cells[1][table.columns.get('executive')].userEnteredValue.stringValue,'Priya');
  const trimmed=readTable(cells,[],later);
  assert.equal(trimmed.leads[0].owner,'');
  assert.equal(trimmed.leads[0].assignedAt,'');
});

test('adopt aliases, preserve extra columns and formulas, handle sorted records and clear only managed cells',()=>{
  const formula={userEnteredValue:{formulaValue:'=1+1'}};
  const cells=[row('Phone No.','Other','Full Name','City','Remarks','Vendor'),[cell(919123456789),formula,...row('A','Mumbai','Ready','xyz')],row('+91 92345 67890','ABC','B')];
  const table=readTable(cells,team,at);
  assert.equal(table.managed,false);
  assert.equal(table.newIds.size,2);
  assert.equal(table.leads[0].phone,'9123456789');
  assert.equal(table.leads[0].notes,'Ready');
  const requests=writeTable(table,table.leads,team,7,{rows:3,columns:6});
  assert.equal(requests[0].appendDimension.dimension,'COLUMNS');
  apply(cells,requests);
  assert.equal(cells[1][0].userEnteredValue.numberValue,919123456789);
  assert.equal(cells[1][1],formula);
  [cells[1],cells[2]]=[cells[2],cells[1]];
  const loaded=readTable(cells,team,later);
  assert.deepEqual(writeTable(loaded,loaded.leads,team,7),[]);
  const after=table.leads.slice(1).map(r=>({...r,city:'Delhi'}));
  apply(cells,writeTable(loaded,after,team,7));
  assert.equal(cells[1][3].userEnteredValue.stringValue,'Delhi');
  assert.equal(cells[2][1],formula);
  assert.equal(cells[2][5].userEnteredValue.stringValue,'xyz');
  assert.deepEqual(readTable(cells,team).leads,after);
});

test('direct edits update conversion milestones and history once, appended rows receive IDs',()=>{
  const cells=sheet();
  const table=readTable(cells,team);
  cells[1][table.columns.get('status')]=cell('converted');
  cells[1][table.columns.get('notes')]=cell('Done');
  cells[1][table.columns.get('followUp')]=cell(46116.5);
  cells.push(row('New lead','9876576543'));
  cells[2][table.columns.get('executive')]=cell('Priya');
  const updated=readTable(cells,team,later);
  assert.equal(updated.newIds.size,1);
  const edited=updated.leads.find(r=>r.name===lead.name);
  assert.equal(updated.leads.find(r=>r.name==='New lead').owner,'');
  assert.equal(edited.convertedAt,later);
  assert.equal(edited.firstContactAt,later);
  assert.equal(edited.updatedAt,later);
  assert.equal(edited.notes,'Done');
  assert.equal(edited.followUp,'2026-04-04T06:30:00.000Z');
  assert.equal(edited.history.length,table.leads[0].history.length+1);
  apply(cells,writeTable(updated,updated.leads,team,0));
  const saved=readTable(cells,team);
  assert.deepEqual(saved.leads,updated.leads);
  assert.deepEqual(writeTable(saved,saved.leads,team,0),[]);
});

test('incompatible sheets, invalid rows, formula inputs, damaged metadata and duplicate IDs are rejected',()=>{
  assert.throws(()=>readTable([row('In use','Budget')]),/Name and Mobile/);
  assert.throws(()=>readTable([row('Name','Mobile','Phone')]),/Multiple/);
  assert.throws(()=>readTable([row('Name','Mobile'),row('Test','123')]),/Row 2/);
  assert.throws(()=>readTable([row('Name','Mobile'),[cell('Test'),{userEnteredValue:{formulaValue:'=1'}}]]),/plain values/);
  const cells=sheet();
  const table=readTable(cells,team);
  assert.throws(()=>readTable([...cells,cells[1]],team),/Duplicate/);
  cells[1][table.columns.get('data')]=cell('{etc');
  assert.throws(()=>readTable(cells,team),SheetTableError);
  cells[0][0]=cell('Wrong');
  assert.throws(()=>readTable(cells,team),SheetTableError);
});

test('bulk append grows the grid and batches contiguous updates',()=>{
  const rows=Array.from({length:300},(_,i)=>({...lead,phone:String(9100000000+i)}));
  const leads=createCRM(rows,at).leads;
  const requests=writeTable(readTable([]),leads,team,7,{rows:4,columns:26});
  assert.deepEqual(requests[0],{appendDimension:{sheetId:7,dimension:'ROWS',length:297}});
  assert.equal(requests.filter(r=>r.updateCells).length,2);
  assert.equal(requests.find(r=>r.updateSheetProperties).updateSheetProperties.properties.gridProperties.frozenRowCount,1);
  const table=readTable(apply([],requests),team,later);
  assert.deepEqual(table.leads,leads);
  assert.deepEqual(writeTable(table,leads,team,7),[]);
});
