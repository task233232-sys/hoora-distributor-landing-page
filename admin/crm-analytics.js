import {esc, icon, money} from './ui.js';
import {day, filterRows, options} from './crm-common.js';

const isoDay = date => date.toISOString().slice(0, 10);
const count = n => n.toLocaleString('en-IN');
const rate = (n,total) => total
  ? (100*n/total).toLocaleString('en-IN',{maximumFractionDigits:1})+'%' : '—';
const won = 'Converted';

export function datePresets(now = new Date()) {
  const today = day(now);
  const [year,month,date] = today.split('-').map(Number);
  const offset = (d,m=month) => isoDay(new Date(Date.UTC(year,m-1,d)));
  return [
    ['All time','',''],
    ['Today',today,today],
    ['Yesterday',offset(date-1),offset(date-1)],
    ['Last 7 days',offset(date-6),today],
    ['Last 30 days',offset(date-29),today],
    ['This month',offset(1),today],
    ['Last month',offset(1,month-1),offset(0)]
  ];
}

function group(id,name) {
  return {id,name,total:0,converted:0,value:0,counts:new Map()};
}
function record(row,lead) {
  row.total++;
  row.counts.set(lead.status,(row.counts.get(lead.status)||0)+1);
  if (lead.status===won) {
    row.converted++;
    row.value+=Number(lead.amount)||0;
  }
}
function addTo(groups,key,name,lead) {
  if (!groups.has(key)) groups.set(key,group(key,name));
  record(groups.get(key),lead);
}
const ranked = groups => [...groups.values()].sort((a,b)=>b.total-a.total || b.converted-a.converted || a.name.localeCompare(b.name));

export function summarize(data,filters) {
  const total = group('', 'Total');
  const employees = new Map(data.team.map(member=>[member.id,group(member.id,member.name)]));
  employees.set('none',group('none','Unassigned'));
  const sources = new Map(), products = new Map();
  for (const lead of filterRows(data,filters)) {
    const id = lead.owner || 'none';
    record(total,lead);
    addTo(employees,id,'Former employee',lead);
    const source = lead.source?.trim() || 'Unknown';
    addTo(sources,source.toLowerCase(),source,lead);
    const seen = new Set();
    for (const product of lead.products) {
      const key = product.id || product.sku || product.name;
      if (seen.has(key)) continue;
      seen.add(key);
      addTo(products,key,product.name,lead);
    }
  }
  total.assigned=total.total-employees.get('none').total;
  return {
    total, employees:[...employees.values()].filter(row=>!filters.owner || row.id===filters.owner),
    sources:ranked(sources), products:ranked(products)
  };
}

// All numeric links preserve the cohort. Only the clicked employee or status changes.
function drill(label,number,owner,status,focus) {
  if (!number) return '<span class="ca-zero">0</span>';
  const member=owner===undefined?'':`data-owner="${esc(owner)}"`;
  const detail=focus?`data-kind="${focus.kind}" data-key="${esc(focus.key)}" data-label="${esc(focus.label)}"`:'';
  return `<button type="button" ${member} ${detail} data-status="${esc(status)}"
    aria-label="${esc(label)}" title="${esc(label)}">${count(number)}</button>`;
}
function bar(number,total) {
  const pct = total ? Math.max(0,Math.min(100,100*number/total)) : 0;
  return `<span class="ca-track" aria-hidden="true"><i style="width:${pct}%"></i></span>`;
}
function summary(total,filters,personal) {
  return `<dl class="ca-summary">
    <div><dt>${personal?'My leads':'Assigned / total'}</dt><dd>${personal?'':count(total.assigned)+' / '}${drill('View matching leads',total.total,filters.owner,filters.status)}</dd></div>
    <div><dt>Converted</dt><dd>${drill('View converted leads',total.converted,filters.owner,won)}</dd></div>
    <div><dt>Conversion rate</dt><dd>${rate(total.converted,total.total)}</dd></div>
    <div><dt>Converted value</dt><dd>${money(total.value)}</dd></div>
  </dl>`;
}
function employeeTable({employees,total},statuses,filters) {
  const others = statuses.filter(status=>status!==won);
  function row(person) {
    const id = person.id || filters.owner;
    const label = person.id ? person.name : 'Total';
    const cell = status => drill(label+' · '+status,person.counts.get(status),id,status);
    return `<tr>
      <th scope="row">${esc(label)}</th>
      <td>${drill(label+' · View leads',person.total,id,filters.status)}</td>
      <td class="ca-win">${cell(won)}</td>
      <td class="ca-win"><span class="ca-rate">${bar(person.converted,person.total)}${rate(person.converted,person.total)}</span></td>
      <td>${money(person.value)}</td>
      ${others.map(status=>`<td>${cell(status)}</td>`).join('')}
    </tr>`;
  }
  return `<section class="ca-panel">
    <h2>Employee performance <small>Click any count to view leads</small></h2>
    <div class="ca-scroll" tabindex="0" role="region" aria-label="Employee performance by current status">
      <table class="ca-employees">
        <thead><tr><th scope="col">Employee</th><th scope="col">Leads</th>
          <th scope="col" class="ca-win">Converted</th><th scope="col" class="ca-win">Rate</th><th scope="col">Converted value</th>
          ${others.map(status=>`<th scope="col">${esc(status)}</th>`).join('')}
        </tr></thead>
        <tbody>${employees.map(row).join('')}</tbody>
        <tfoot>${row(total)}</tfoot>
      </table>
    </div>
  </section>`;
}
function statusTable(total,statuses,filters) {
  return `<section class="ca-panel">
    <h2>Lead status</h2>
    <div class="ca-scroll"><table>
      <thead><tr><th scope="col">Status</th><th scope="col">Leads</th><th scope="col">Share</th></tr></thead>
      <tbody>${statuses.map(status=>{
        const n = total.counts.get(status)||0;
        return `<tr><th scope="row">${esc(status)}</th>
          <td>${drill('View '+status+' leads',n,filters.owner,status)}</td>
          <td class="${status===won?'ca-win':''}"><span class="ca-rate">${bar(n,total.total)}${rate(n,total.total)}</span></td></tr>`;
      }).join('')}</tbody>
    </table></div>
  </section>`;
}
function rankingTable(title,column,groups,focusKind,status) {
  function value(row,converted=false) {
    const n=converted?row.converted:row.total;
    if(!focusKind)return count(n);
    const label='View '+(converted?'converted ':'')+'leads · '+row.name;
    return drill(label,n,undefined,converted?won:status,{kind:focusKind,key:row.id,label:row.name});
  }
  return `<section class="ca-panel">
    <h2>${title}</h2>
    <div class="ca-scroll ca-ranking" tabindex="0" role="region" aria-label="${title}">
      <table>
        <thead><tr><th scope="col">${column}</th><th scope="col">Leads</th><th scope="col">Converted</th><th scope="col">Rate</th></tr></thead>
        <tbody>${groups.map(row=>`<tr>
          <th scope="row">${esc(row.name)}</th><td>${value(row)}</td>
          <td class="ca-win">${value(row,true)}</td><td>${rate(row.converted,row.total)}</td>
        </tr>`).join('')}</tbody>
      </table>
      ${groups.length?'':'<p class="ca-empty">No products selected.</p>'}
    </div>
  </section>`;
}

export function renderAnalytics(root,ui) {
  const {team, statuses} = ui.data;
  const filters = ui.filters;
  const personal=ui.executive;
  if(personal){
    delete filters.owner;
    delete filters.focus;
  }
  const presets = datePresets();
  const panel = document.createElement('div');
  panel.className=personal?'crm-analytics ca-personal':'crm-analytics';
  panel.innerHTML=`
    <div class="ca-toolbar" role="group" aria-label="Filter analytics">
      <select name="range" aria-label="Date range">
        ${options(presets.map(([label],i)=>[i,label]))}<option value="custom">Custom dates</option>
      </select>
      <div class="ca-dates">
        <input type="date" name="from" aria-label="Created from, IST">
        <span aria-hidden="true">–</span>
        <input type="date" name="to" aria-label="Created to, IST">
      </div>
      ${personal?'':`<select name="owner" aria-label="Filter by employee">
        ${options([['','All employees'],['none','Unassigned'],...team.map(m=>[m.id,m.name])])}
      </select>`}
      <select name="status" aria-label="Filter by status">
        ${options([['','All statuses'],...statuses])}
      </select>
      <button type="button" class="btn" data-reset>Reset</button>
      <button type="button" class="btn primary" data-view>View leads ${icon('arrow')}</button>
    </div>
    <div class="ca-report"></div>`;
  root.replaceChildren(panel);
  const get = sel=>panel.querySelector(sel);
  const report=get('.ca-report'), range=get('[name="range"]');
  const fields=personal?['from','to','status']:['from','to','owner','status'];
  const field = key=>get('[name="'+key+'"]');
  const reset=get('[data-reset]'), view=get('[data-view]');
  let custom=false;
  function render() {
    const current = Object.fromEntries(fields.map(key=>[key,field(key).value]));
    const {from,to} = current;
    const match = presets.findIndex(([,a,b])=>a===from&&b===to);
    range.value=custom||match<0?'custom':String(match);
    panel.classList.toggle('ca-custom',range.value==='custom');
    reset.disabled=!Object.values(current).some(Boolean);
    view.disabled=true;
    if (from && to && from>to) {
      report.innerHTML='<p class="ca-error" role="alert">Choose an end date on or after the start date.</p>';
      return;
    }
    Object.assign(filters,current);
    const rows=summarize(ui.data,filters);
    const n=rows.total.total;
    view.disabled=!n;
    const note = personal?'Your leads by creation date (IST) and current status. Select a count to see the matching leads.':'Created dates in IST · Current owners and statuses · Conversion rate = converted ÷ filtered leads';
    report.innerHTML=`<p class="ca-note">${note}</p>
      ${summary(rows.total,filters,personal)}
      ${n?`${personal?'':employeeTable(rows,statuses,filters)}
        <div class="ca-insights">
          ${statusTable(rows.total,statuses,filters)}
          ${rankingTable('Lead sources','Source',rows.sources,personal&&'source',filters.status)}
          ${rankingTable('Products requested','Product',rows.products,personal&&'product',filters.status)}
        </div>
        <p class="ca-note">A lead can request several products. Each product counts once per lead.</p>`
        :`<p class="ca-empty" role="status">${ui.data.leads.length?'No matching leads. Change the dates or reset filters.':personal?'Your report will appear once you receive leads.':'No leads yet. Reports will appear when you add leads.'}</p>`}`;
  }
  function setDates(from,to) {
    field('from').value=from;
    field('to').value=to;
    render();
  }
  for (const key of fields) {
    field(key).value=filters[key]||'';
    field(key).onchange=render;
  }
  range.onchange=()=>{
    custom=range.value==='custom';
    if(custom){
      panel.classList.add('ca-custom');
      return field('from').focus();
    }
    const [,from,to]=presets[Number(range.value)];
    setDates(from,to);
  };
  reset.onclick=()=>{
    custom=false;
    if(!personal)field('owner').value='';
    field('status').value='';
    setDates('','');
  };
  function open(owner,status,focus) {
    const match={status,from:filters.from,to:filters.to};
    if(!personal)match.owner=owner;
    if(personal&&focus)match.focus=focus;
    ui.openLeads(match);
  }
  view.onclick=()=>open(filters.owner,filters.status);
  report.onclick=e=>{
    const button=e.target.closest('button[data-status]');
    if(!button)return;
    const {owner,status,kind,key,label}=button.dataset;
    open(owner,status,kind?{kind,key,label}:null);
  };
  render();
}
