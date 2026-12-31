import test from 'node:test';
import assert from 'node:assert/strict';
import {datePresets,summarize} from '../admin/crm-analytics.js';

const team = [{id:'a',name:'A'},{id:'b',name:'B'},{id:'c',name:'C',available:false}];
const wash = {id:'wash',sku:'W',name:'Wash'}, cloth = {id:'cloth',sku:'C',name:'Cloth'};
const leads = [
  {createdAt:'2024-02-29T18:29:59.999Z',owner:'a',status:'New',amount:60,source:'',products:[wash]},
  {createdAt:'2024-02-29T18:30:00Z',owner:'b',status:'Converted',convertedAt:'2024-03-04T00:00:00Z',amount:150,source:'Meta',products:[wash,cloth,wash]},
  {createdAt:'2024-03-01T18:29:59.999Z',owner:'',status:'Converted',amount:100,source:'meta',products:[]},
  {createdAt:'2024-03-01T18:30:00Z',owner:'b',status:'Interested',amount:200,source:'Referral',products:[cloth]}
];
const data = {team,leads};

test('presets roll over the IST date, month, leap day and year correctly',()=>{
  const march = datePresets(new Date('2024-02-29T18:30Z'));
  assert.deepEqual(march.find(([name])=>name==='Last month'),['Last month','2024-02-01','2024-02-29']);
  const january = datePresets(new Date('2024-12-31T18:30Z'));
  assert.deepEqual(january.find(([name])=>name==='Last 7 days'),['Last 7 days','2024-12-26','2025-01-01']);
});

test('creation dates include both IST boundaries irrespective of the later conversion date',()=>{
  const {total,employees}=summarize(data,{from:'2024-03-01',to:'2024-03-01'});
  assert.equal(total.total,2);
  assert.equal(total.assigned,1);
  assert.equal(total.converted,2);
  assert.equal(total.value,250);
  assert.deepEqual(employees.map(row=>[row.id,row.converted]),[['a',0],['b',1],['c',0],['none',1]]);
});

test('aggregate value, employee and status counts, sources and distinct product interests agree',()=>{
  const {total,employees,sources,products}=summarize(data,{});
  assert.equal(total.total,4);
  assert.equal(total.value,250);
  assert.equal(total.counts.get('Converted'),2);
  assert.equal(employees.reduce((sum,row)=>sum+row.total,0),4);
  assert.equal(employees[1].counts.get('Interested'),1);
  assert.equal(sources[0].converted,2);
  assert.deepEqual(products.map(row=>[row.total,row.converted]),[[2,1],[2,1]]);
});

test('owner, status and one-sided date filters preserve the selected cohort',()=>{
  const unassigned=summarize(data,{owner:'none',status:'Converted',from:'2024-03-01'});
  assert.equal(unassigned.total.value,100);
  assert.equal(unassigned.employees.length,1);
  assert.equal(unassigned.employees[0].id,'none');
  const empty=summarize(data,{owner:'b',status:'Interested',to:'2024-03-01'});
  assert.equal(empty.total.total,0);
  assert.equal(empty.sources.length,0);
});
