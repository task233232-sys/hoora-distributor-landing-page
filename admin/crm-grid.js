import {esc,icon,action,drawer,money} from './ui.js';
import {day,dayMs,options,owners,overdue,hasReminder,productsText,statusColors,filterRows,time,shortDate,fullDate,modeNames} from './crm-common.js';
import {editLead,setFollowUp,importSheet,exportSheet} from './crm-editor.js';

const pageSize=100;
const columns=[
  ['name','Lead'],['phone','Mobile'],['status','Status'],['owner','Executive'],['followUp','Next follow-up'],
  ['city','City'],['products','Products'],['source','Source'],['createdAt','Added'],['amount','Value (₹)'],
  ['notes','Remarks'],['company','Store'],['campaign','Campaign'],['pin','PIN']
];
const defaultColumns=columns.slice(0,11).map(c=>c[0]);
const required=['name','status','followUp'];
const personalColumns=['name','phone','status','followUp','notes','amount','products','city','source','createdAt']
  .map(key=>key==='followUp'?[key,'Follow-up']:columns.find(([k])=>k===key));
function matchesFocus(row,focus){
  if(focus.kind==='source')return (row.source?.trim()||'Unknown').toLowerCase()===focus.key;
  if(focus.kind==='product')return row.products.some(p=>(p.id||p.sku||p.name)===focus.key);
  return true;
}
const initial=()=>({query:'',bucket:'all',sort:'createdAt',dir:-1,page:0});
export function makeGridState(follow=false){
  let shown;
  try{shown=JSON.parse(localStorage.getItem('hoora:columns'))}catch{}
  return {...initial(),sort:follow?'followUp':'createdAt',dir:follow?1:-1,selected:new Set(),
    shown:new Set(Array.isArray(shown)?[...required,...shown]:defaultColumns)};
}
function metric(key,label,n,color,active){
  return `<button type="button" data-stat="${key}" class="${color}" aria-pressed="${active}"><span>${label}</span><b>${n}</b></button>`;
}
function reminders(rows){
  const appointments=rows.filter(hasReminder),today=day();
  return {all:appointments.length,today:appointments.filter(l=>day(l.followUp)===today).length,
    overdue:appointments.filter(overdue).length,upcoming:appointments.filter(l=>day(l.followUp)>today).length};
}
function stats(ui,follow,grid){
  const leads=ui.data.leads, due=reminders(leads), {owner,status,from,to}=ui.filters;
  const won=leads.filter(l=>l.status==='Converted').length;
  if(follow)return ['all','overdue','today','upcoming'].map((key,i)=>metric(key,['Scheduled','Overdue','Today','Upcoming'][i],
    due[key],['','red','blue',''][i],grid.bucket===key)).join('');
  return metric('all',ui.executive?'My leads':'All leads',leads.length,'',!(status||owner||from||to||grid.query||ui.filters.focus))+
    metric('new','New',leads.filter(l=>l.status==='New').length,'blue',status==='New')+
    (ui.executive?'':metric('none','Unassigned',leads.filter(l=>!l.owner).length,'gold',owner==='none'))+
    metric('overdue','Overdue',due.overdue,'red',false)+
    metric('won','Converted',won+' <small>'+(leads.length?+(won*100/leads.length).toFixed(1):0)+'%</small>','green',status==='Converted');
}
function head(ui,g,follow){
  const f=ui.filters;
  const filters=[f.from,f.to,f.status,f.owner].filter(Boolean).length;
  const tools=ui.executive?action('Refresh leads','refresh','data-refresh'):`
    ${action('Refresh leads','refresh','data-refresh','icon-btn wide-control')}
    ${action('Choose columns','columns','data-columns','icon-btn wide-control')}
    ${action('Import or export CSV','more','data-more')}
    <button class="btn primary" data-add>${icon('plus')}<span>Add lead</span></button>`;
  return `<div class="sheet-stats">${stats(ui,follow,g)}</div>
    <div class="sheet-controls">
      <label class="sheet-search">${icon('search')}<input type="search" autocomplete="off" aria-label="Search leads" value="${esc(g.query)}" placeholder="Search name, phone, store…"></label>
      ${ui.executive?'':`<select class="wide-control" aria-label="Filter executive" data-filter="owner">${options([['','All executives'],['none','Unassigned'],...ui.data.team.map(m=>[m.id,m.name])],f.owner)}</select>`}
      <select class="wide-control" aria-label="Filter status" data-filter="status">${options([['','All statuses'],...ui.data.statuses],f.status)}</select>
      <button id="filters" aria-label="Filter leads" class="btn ${filters?'filled':''}">${icon('funnel')}<span>Filters</span>${filters||''}</button>
      ${filters? action('Clear filters','close','data-clear'):''}
      <div class="right-tools">${tools}</div>
    </div>
    ${ui.executive?'':'<div class="sheet-bulk" hidden></div>'}
    ${ui.executive&&f.focus?`<div class="my-match"><button type="button" data-unfocus title="Clear this filter">
      <span>${f.focus.kind==='source'?'Source':'Product'} · ${esc(f.focus.label)}</span>${icon('close')}</button></div>`:''}
    <div class="data-grid${ui.executive?' my-grid':''}" tabindex="0" aria-label="${follow?'Follow-ups':ui.executive?'My leads':'Leads'}"></div>
    <div class="sheet-foot"></div>`;
}
function drawCell(key,row,ui,names){
  const name=esc(row.name), value=esc(row[key]),phone=esc(row.phone);
  switch(key){
    case 'name':return `<button class="lead-link" data-record title="${name}${row.company?' · '+esc(row.company):''}"><b>${name}</b>${row.demo?'<small>Test</small>':''}<span>${phone}</span></button>`;
    case 'phone':
      if(ui.executive)return `<div class="contact-cell">
        <a href="tel:+91${phone}" aria-label="Call ${name}">${icon('phone')}<span>${phone}</span></a>
        <a href="https://wa.me/91${phone}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp ${name}">${icon('chat')}</a>
      </div>`;
      return ui.sample?phone:`<div class="contact-cell"><a href="tel:+91${phone}" title="Call ${name}">${phone}</a><a href="https://wa.me/91${phone}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp ${name}">${icon('chat')}</a></div>`;
    case 'status':return `<label class="inline-choice stage-${statusColors[row.status]||'grey'}"><span>${value}</span>${icon('caret')}<select aria-label="Status for ${name}" data-change="status">${options(ui.data.statuses,row.status)}</select></label>`;
    case 'owner':return `<label class="inline-choice executive ${row.owner?'':'unassigned'}"><span>${esc(names.get(row.owner)||'Unassigned')}</span>${icon('caret')}<select aria-label="Executive for ${name}" data-change="owner">${options(owners(ui.data.team),row.owner)}</select></label>`;
    case 'followUp':{
      const date=row.followUp;
      const kind=date?day(date):'', today=day();
      const label=kind===today?'Today':kind===day(Date.now()+dayMs)?'Tomorrow':date?shortDate(date):'';
      return `<button class="due-cell ${date?(overdue(row)?'late':today===kind?'today':''):'dim'}" data-follow aria-label="Follow-up for ${name}" title="${date?esc(fullDate(date))+' IST':'Set follow-up'}">${date?`<span>${label}</span> <small>${time(date)}</small>`:icon('plus')+' Set date'}</button>`;
    }
    case 'createdAt':return `<span title="${esc(fullDate(row.createdAt))} IST">${shortDate(row.createdAt)}</span>`;
    case 'products':return `<button data-record title="${esc(productsText(row))}">${esc(row.products[0]?.name)||'—'}${row.products.length>1?' +'+(row.products.length-1):''}</button>`;
    default:
      if(ui.executive&&key!=='amount'&&key!=='notes')return `<span class="my-value" title="${value}">${value||'—'}</span>`;
      return `<button class="editable" data-edit="${key}" title="${value||'Click to edit'}">${(key==='amount'?(row.amount?money(row.amount):''):value)||'<span class="dim">—</span>'}</button>`;
  }
}
const compareText=new Intl.Collator('en-IN',{numeric:true,sensitivity:'base'});
export function renderGrid(root,ui,follow){
  const g=ui.grid, selected=g.selected, f=ui.filters, names=new Map(ui.data.team.map(m=>[m.id,m.name]));
  if(ui.executive){selected.clear();f.owner=''}
  const old=root.querySelector('.data-grid');
  const scroll=old?[old.scrollLeft,old.scrollTop]:[0,0];
  const active=root.contains(document.activeElement)?document.activeElement:null;
  const focusId=active?.closest('[data-id]')?.dataset.id,focusKey=active?.closest('td')?.className;
  root.innerHTML=head(ui,g,follow);
  const el=s=>root.querySelector(s);
  const table=el('.data-grid'), bulk=el('.sheet-bulk'), foot=el('.sheet-foot');
  const search=el('input[type=search]');
  const visible=ui.executive?personalColumns:columns.filter(([k])=>g.shown.has(k));
  const sortValue=r=>g.sort==='owner'?names.get(r.owner)||'':g.sort==='products'?productsText(r):r[g.sort];
  let rows,pageRows;
  function draw(){
    rows=filterRows(ui.data,f,follow,g.bucket,g.query);
    if(ui.executive&&f.focus)rows=rows.filter(r=>matchesFocus(r,f.focus));
    rows.sort((a,b)=>{
      const x=sortValue(a),y=sortValue(b);
      if(Boolean(x)!==Boolean(y))return !x?1:-1;
      return g.dir*compareText.compare(x,y);
    });
    const byId=new Set(rows.map(r=>r.id));
    for(const id of selected)if(!byId.has(id))selected.delete(id);
    g.page=Math.min(g.page,Math.max(0,Math.ceil(rows.length/pageSize)-1));
    const offset=g.page*pageSize;
    pageRows=rows.slice(offset,offset+pageSize);
    table.innerHTML=`<table class="lead-table"><thead><tr>
      ${ui.executive?'':`<th class="col-index"><input type="checkbox" aria-label="Select page" data-check-all ${rows.length?'':'disabled'}></th>`}
      ${visible.map(([k,label])=>`<th scope="col" class="col-${k}" aria-sort="${k!==g.sort?'none':g.dir>0?'ascending':'descending'}"><button data-sort="${k}">${label}${k===g.sort?icon(g.dir>0?'up':'down'):''}</button></th>`).join('')}
    </tr></thead>
    <tbody>${pageRows.map((row,i)=>`<tr data-id="${esc(row.id)}">
      ${ui.executive?'':`<td class="col-index"><label><span>${i+offset+1}</span><input type="checkbox" aria-label="Select ${esc(row.name)}" data-check ${selected.has(row.id)?'checked':''}></label></td>`}
      ${visible.map(([k])=>`<td class="col-${k}">${drawCell(k,row,ui,names)}</td>`).join('')}
    </tr>`).join('')}</tbody></table>`;
    if(!rows.length){
      const noData=!ui.data.leads.length;
      const hasFilters=g.query||Object.values(f).some(Boolean)||g.bucket!=='all';
      if(ui.executive&&noData){
        table.insertAdjacentHTML('beforeend',`<div class="empty-sheet">${icon('sheet')}<h2>No leads assigned yet</h2>
          <p>New leads will appear here when assigned to you.</p></div>`);
      }else{
        const header=noData?'Start your lead sheet':hasFilters?'No matches':follow?'No follow-ups scheduled':'No leads yet';
        table.insertAdjacentHTML('beforeend',`<div class="empty-sheet">${icon(follow?'calendar':'sheet')}<h2>${header}</h2>
          <p>${noData?'Add a lead or import a CSV. Set up your team for automatic assignment.':hasFilters?'Try a different search or date range.':'Use Set date in the Leads sheet to schedule a call.'}</p>
          <div>${noData?`<button class="btn primary" data-add>${icon('plus')} Add lead</button><button class="btn" data-import>Import CSV</button>${ui.sample?'':'<a class="btn" href="?sample=1">Try sample data</a>'}`:
            hasFilters?'<button class="btn" data-clear>Clear filters</button>':'<button class="btn" data-all>View leads</button>'}</div>
          ${noData&&!ui.sample?`<small>Website test capture ${ui.data.capture?'on':'off'} · <a href="/admin/#form">Form settings</a></small>`:''}
        </div>`);
      }
    }
    foot.innerHTML=`<span>${rows.length?offset+1+'–'+(offset+pageRows.length)+' of ':''}${rows.length} ${follow?'follow-ups':'leads'}</span>
      ${rows.length>pageSize?`<button data-step="-1" aria-label="Previous page" ${g.page===0?'disabled':''}>‹</button><button data-step="1" aria-label="Next page" ${offset+pageRows.length>=rows.length?'disabled':''}>›</button>`:''}
      ${ui.executive?'<small>Times in IST</small>':`<button data-team>${icon('people')} ${modeNames[ui.data.mode]} <span> · ${ui.data.team.filter(m=>m.available).length} available</span></button>
      <small>${ui.sample?'Sample · resets on reload':'<a href="?sample=1">Try sample data</a>'} · IST</small>`}`;
    if(!ui.executive)drawSelected();
  }
  function drawSelected(){
    const n=pageRows.filter(r=>selected.has(r.id)).length,all=el('[data-check-all]');
    all.checked=n>0&&n===pageRows.length;
    all.indeterminate=n>0&&n<pageRows.length;
    bulk.hidden=!selected.size;
    el('.sheet-controls').hidden=Boolean(selected.size);
    bulk.innerHTML=selected.size?`${action('Clear selection','close','data-deselect')}<b>${selected.size} selected</b>
      <button class="btn" data-assign>${icon('people')} Assign</button>
      <button class="btn" data-stage>Status</button>
      <button class="icon-btn" aria-label="Export selection" data-export>${icon('download')}</button>`:'';
  }
  function reloadRows(){
    selected.clear();g.page=0;table.scrollTo(0,0);draw();
    el('.sheet-stats').innerHTML=stats(ui,follow,g);
  }
  function filters(next){
    Object.assign(f,next);
    selected.clear();g.page=0;table.scrollTo(0,0);
    ui.draw();
  }
  function clear(){
    Object.assign(g,initial(),follow?{sort:'followUp',dir:1}:{});
    delete f.focus;
    filters({from:'',to:'',owner:'',status:''});
  }
  draw();
  table.scrollTo(...scroll);
  if(focusId&&focusKey)table.querySelector(`[data-id="${CSS.escape(focusId)}"] .${CSS.escape(focusKey)} :is(button,input,select,a)`)?.focus({preventScroll:true});
  table.onkeydown=e=>{
    const cell=e.target.closest('td');
    if(!cell||e.target.matches('input:not([type=checkbox]),select')||e.altKey||e.ctrlKey||e.metaKey)return;
    const tr=cell.parentElement;
    const dx={ArrowLeft:-1,ArrowRight:1}[e.key];
    const next=dx?tr.cells[cell.cellIndex+dx]:
      (e.key==='ArrowDown'?tr.nextElementSibling:e.key==='ArrowUp'?tr.previousElementSibling:null)?.cells[cell.cellIndex];
    const control=next?.querySelector('button,input,select,a');
    if(control){
      e.preventDefault();
      control.focus();
    }
  };
  search.oninput=()=>{g.query=search.value;reloadRows()};
  root.onchange=async e=>{
    const t=e.target,id=t.closest('tr')?.dataset.id;
    if(ui.executive&&t.dataset.filter!=='status'&&t.dataset.change!=='status')return;
    if(t.dataset.filter)filters({[t.dataset.filter]:t.value});
    if(t.hasAttribute('data-check-all')){
      for(const r of pageRows)t.checked?selected.add(r.id):selected.delete(r.id);
      table.querySelectorAll('[data-check]').forEach(c=>c.checked=t.checked);drawSelected();
    }
    if(t.hasAttribute('data-check')){
      t.checked?selected.add(id):selected.delete(id);
      drawSelected();
    }
    if(t.dataset.change){
      const ok=await ui.mutate({type:'edit',id,patch:{[t.dataset.change]:t.value}});
      if(!ok)t.value=pageRows.find(r=>r.id===id)[t.dataset.change];
    }
  };
  root.onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    const d=b.dataset, row=pageRows.find(r=>r.id===b.closest('tr')?.dataset.id);
    if(ui.executive){
      if('unfocus'in d){delete f.focus;return filters({})}
      if('edit'in d&&!['notes','amount'].includes(d.edit))return;
      if(['add','team','more','columns','import','export','assign','stage','deselect'].some(key=>key in d))return;
    }
    if('record'in d)return editLead(ui,row);
    if('add'in d)return editLead(ui);
    if('follow'in d)return setFollowUp(ui,row);
    if('edit'in d)return inlineEdit(b,row,ui);
    if('clear'in d)return clear();
    if('all'in d)return ui.openLeads({});
    if('team'in d)return ui.go('team');
    if('refresh'in d)return ui.refresh();
    if('more'in d)return toolsMenu(b,ui,rows);
    if('columns'in d)return chooseColumns(ui,g);
    if('import'in d)return importSheet(ui);
    if('export'in d)return exportSheet(ui,rows.filter(r=>selected.has(r.id)));
    if(b.id==='filters')return filterPanel(ui,follow,filters);
    if('deselect'in d){selected.clear();draw();return}
    if('assign'in d||'stage'in d)return batchPanel(ui,selected,'assign'in d);
    if(d.sort){g.dir=g.sort===d.sort?-g.dir:1;g.sort=d.sort;g.page=0;draw();table.scrollTop=0}
    if(d.step){g.page+=Number(d.step);draw();table.scrollTop=0}
    if(d.stat){
      if(follow){g.bucket=d.stat;reloadRows();return}
      if(d.stat==='overdue')return ui.go('follow','overdue');
      clearStat(ui,d.stat);
    }
  };
}
function clearStat(ui,key){
  ui.openLeads(({new:{status:'New'},won:{status:'Converted'},none:{owner:'none'}})[key]||{});
}

function inlineEdit(button,row,ui){
  const key=button.dataset.edit;
  const input=document.createElement('input');
  input.setAttribute('aria-label','Edit '+key+' for '+row.name);
  input.className='cell-input';
  if(key==='amount'){input.type='number'; input.min='0';input.step='0.01'}
  if(key==='notes'&&row.notes.includes('\n'))return editLead(ui,row);
  input.value=row[key];
  const original=input.value;
  const cell=button.parentElement;
  cell.replaceChildren(input);
  input.focus();input.select();
  let cancelled=false;
  input.onkeydown=e=>{
    if(e.key==='Escape'){cancelled=true;input.blur()}
    if(e.key==='Enter'){e.preventDefault();input.blur()}
  };
  input.onblur=async()=>{
    const changed=input.value!==original;
    if(!cancelled&&changed&&input.reportValidity()){
      const patch={[key]:key==='amount'?Number(input.value):input.value};
      if(await ui.mutate({type:'edit',id:row.id,patch}))return;
    }
    if(cell.isConnected)cell.replaceChildren(button);
  };
}
function batchPanel(ui,selected,assign){
  const {mode,team,statuses}=ui.data,ids=[...selected];
  const list=owners(team);
  if(mode!=='manual'&&team.length)list.unshift(['auto','Auto · '+modeNames[mode]]);
  const field=assign?'owner':'status';
  drawer(assign?'Assign leads':'Update status',`<p>${ids.length} selected</p><label class="field">${assign?'Executive':'Status'}
    <select name="${field}"><option value="keep">Choose…</option>${options(assign?list:statuses)}</select></label>
    ${assign?'<p class="hint">Manual assignments override availability and daily limits. Automatic allocation skips anyone unavailable or at their limit.</p>':''}`,
    assign?'Assign':'Update',async form=>{
      const value=form.elements[field].value;
      if(value==='keep')throw new Error('Choose an option first.');
      const payload=value==='auto'?{type:'allocate',ids}:{type:'bulk',ids,patch:{[field]:value}};
      return ui.mutate(payload,assign?'Assignment updated':'Statuses updated');
    });
}
function filterPanel(ui,follow,apply){
  const {team,statuses}=ui.data,f=ui.filters;
  const form=drawer('Filter '+(follow?'follow-ups':'leads'),`
    ${ui.executive?'':`<label class="field">Executive<select name="owner">${options([['','All executives'],['none','Unassigned'],...team.map(m=>[m.id,m.name])],f.owner)}</select></label>`}
    <label class="field">Status<select name="status">${options([['','All statuses'],...statuses],f.status)}</select></label>
    <b>${follow?'Next follow-up':'Lead created'} · IST</b>
    <div class="quick-dates">${['All time','Today','Last 7 days','Last 30 days','This month'].map((label,i)=>`<button type="button" data-days="${i}">${label}</button>`).join('')}</div>
    <div class="pair mini-pair">${['from','to'].map(key=>`<label class="field">${key==='from'?'From':'To'}<input type="date" name="${key}" value="${esc(f[key])}"></label>`).join('')}</div>
    <button type="button" class="btn" data-reset>Clear filters</button>`,'Apply filters',form=>{
      const values=Object.fromEntries(new FormData(form));
      if(values.from&&values.to&&values.from>values.to)throw new Error('Choose an end date on or after the start date.');
      apply(values);return true;
    });
  const {from,to}=form.elements;
  form.querySelectorAll('[data-days]').forEach(b=>b.onclick=()=>{
    const i=Number(b.dataset.days);
    from.value=['',day(),day(Date.now()-6*dayMs),day(Date.now()-29*dayMs),day().slice(0,8)+'01'][i];
    to.value=i?day():'';
  });
  form.querySelector('[data-reset]').onclick=()=>{
    for(const k of ['from','to','owner','status'])if(form.elements[k])form.elements[k].value='';
  };
}
function chooseColumns(ui,g){
  const form=drawer('Visible columns',`<div class="column-checks">${columns.map(([k,label])=>
    `<label><input type="checkbox" name="show" value="${k}" ${g.shown.has(k)?'checked':''} ${required.includes(k)?'disabled':''}>${label}</label>`).join('')}</div>
    <button type="button" class="btn" data-default>Restore default columns</button>`,'Apply',form=>{
    g.shown=new Set([...required,...new FormData(form).getAll('show')]);
    if(!ui.sample)localStorage.setItem('hoora:columns',JSON.stringify([...g.shown]));
    ui.draw();return true;
  });
  form.querySelector('[data-default]').onclick=()=>form.querySelectorAll('input').forEach(c=>c.checked=defaultColumns.includes(c.value));
}
function toolsMenu(b,ui,rows){
  const menu=document.createElement('div');
  menu.className='grid-menu';
  menu.popover='auto';
  menu.innerHTML=`<button data-import>${icon('upload')} Import CSV</button><button data-export ${rows.length?'':'disabled'}>${icon('download')} Export CSV (${rows.length})</button>
    <button data-columns>${icon('columns')} Choose columns</button><button data-refresh>${icon('refresh')} Refresh leads</button>`;
  menu.onclick=e=>{
    const target=e.target.closest('button');
    if(!target)return;
    menu.hidePopover();
    if(target.hasAttribute('data-import'))importSheet(ui);
    if(target.hasAttribute('data-export'))exportSheet(ui,rows);
    if(target.hasAttribute('data-columns'))chooseColumns(ui,ui.grid);
    if(target.hasAttribute('data-refresh'))ui.refresh();
  };
  document.body.append(menu);
  const rect=b.getBoundingClientRect();
  menu.style.cssText=`top:${rect.bottom+4}px;right:${Math.max(6,innerWidth-rect.right)}px`;
  menu.ontoggle=e=>{if(e.newState==='closed')menu.remove()};
  menu.showPopover();
  menu.querySelector('button').focus();
}
