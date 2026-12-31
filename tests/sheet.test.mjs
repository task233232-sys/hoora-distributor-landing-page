import test from 'node:test';
import assert from 'node:assert/strict';
import {csvRows,csvText} from '../admin/csv.js';
import {asISO,filterRows,india,day,dayMs,overdue} from '../admin/crm-common.js';
import {sampleSheet} from '../admin/crm-sample.js';
import {applyCRM} from '../admin/crm-model.js';
import {summarize} from '../admin/crm-analytics.js';

test('CSV rows preserve embedded line breaks, double quotes and commas, and protect formulas',()=>{
  const data=[['Name','Notes'],['ABC, Ltd','Told me "1, 2"\n3'],['  +SUM(1,2)','=1+1']];
  assert.deepEqual(csvRows(csvText(data)),[...data.slice(0,2),["'  +SUM(1,2)","'=1+1"]]);
  assert.throws(()=>csvRows('Name\n"broken'),/quotation/);
});

test('lead search combines owner, multi-field terms, status and inclusive date boundaries',()=>{
  const state=sampleSheet([{id:'vac',sku:'HR-008',name:'Vacuum'}]);
  const [lead]=state.leads;
  const result=filterRows(state,{from:day(lead.createdAt),to:day(lead.createdAt),owner:lead.owner,status:lead.status},false,'all','ANKIT pune hr-008');
  assert.deepEqual(result,[lead]);
  assert.equal(filterRows(state,{owner:'none'}).length,2);
});

test('open callbacks use Indian time and won leads leave the schedule',()=>{
  const today=day(), tomorrow=day(Date.now()+dayMs);
  assert.equal(india(asISO(today+'T00:01')),today+'T00:01');
  const callback=(date,status='Follow-up')=>({status,followUp:asISO(date+'T10:00')});
  const next=callback(tomorrow), past=callback(day(Date.now()-dayMs));
  const data={leads:[callback(today,'Converted'),callback(today,'Invalid'),past,next,callback(today)]};
  assert.equal(filterRows(data,{},true,'today').length,1);
  assert.deepEqual(filterRows(data,{},true,'upcoming'),[next]);
  assert.ok(overdue(past));
  assert.deepEqual(filterRows(data,{from:tomorrow,to:tomorrow},true),[next]);
});

test('sample bulk assignment and conversion agree with the employee breakdown and filter',()=>{
  const state=sampleSheet([]),owner=state.team[2].id;
  const ids=state.leads.slice(0,2).map(l=>l.id);
  const next=applyCRM(state,{type:'bulk',ids,patch:{owner,status:'Converted'}});
  const filters={owner,status:'Converted'};
  const stats=summarize(next,filters);
  assert.equal(stats.total.converted,filterRows(next,filters).length);
  assert.equal(stats.total.converted,3);
  assert.equal(state.leads[0].status,'New');
});

test('sample CRM covers the pipeline, multi-product orders and follow-up views',()=>{
  const state=sampleSheet(['Wash','Cloth','Vacuum'].map(name=>({id:name,sku:name,name})));
  const {total}=summarize(state,{});
  assert.equal(total.total,30);
  assert.equal(total.converted,6);
  assert.equal(total.counts.size,state.statuses.length);
  assert.equal(new Set(state.leads.map(l=>l.phone)).size,30);
  assert.ok(state.leads.some(l=>l.products.length===3&&l.history.length>3));
  for(const bucket of ['today','upcoming','overdue'])assert.ok(filterRows(state,{},true,bucket).length);
  for(const lead of state.leads)assert.equal(lead.updatedAt,lead.history[0].at);
});
