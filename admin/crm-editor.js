import {esc,icon,drawer,confirm,download,toast} from './ui.js';
import {csvRows,csvText} from './csv.js';
import {india,asISO,day,dayMs,fullDate,options,owners,modeNames} from './crm-common.js';

const field=(label,name,value='',props='')=>`<label class="field">${label}<input name="${name}" value="${esc(value)}" ${props}></label>`;
const select=(label,name,items,value)=>`<label class="field">${label}<select name="${name}">${options(items,value)}</select></label>`;
const pair=(a,b)=>`<div class="pair mini-pair">${a}${b}</div>`;
const when=stamp=>field('Next follow-up (IST)','followUp',stamp?india(stamp):'','type="datetime-local" min="2000-01-01T00:00" max="2100-12-31T23:59"');
const quickDates=`<div class="quick-dates"><button type="button" data-when="hour">In 1 hour</button><button type="button" data-when="tomorrow">Tomorrow, 10 am</button><button type="button" data-when="clear">Clear</button></div>`;
function enableDates(form){
  form.querySelectorAll('[data-when]').forEach(button=>button.onclick=()=>{
    const input=form.elements.followUp;
    input.value=({hour:india(Date.now()+3600000),tomorrow:day(Date.now()+dayMs)+'T10:00',clear:''})[button.dataset.when];
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
}

function contactActions(phone){
  return `<a class="btn" href="tel:+91${esc(phone)}">${icon('phone')} Call</a><a class="btn" href="https://wa.me/91${esc(phone)}" target="_blank" rel="noopener noreferrer">${icon('chat')} WhatsApp</a>`;
}
const orderValue=amount=>field('Order value (₹)','amount',amount||'','type="number" step="0.01" min="0" max="1000000000000" placeholder="0"');
const remarks=notes=>`<label class="field">Remarks<textarea rows="3" name="notes" maxlength="5000" placeholder="Add a note">${esc(notes)}</textarea></label>`;

// Only send the follow-up fields that actually changed.
function updateAssignedLead(ui,row,form){
  const {status,followUp,notes,amount}=form.elements;
  const patch={};
  if(status.value!==row.status)patch.status=status.value;
  if(notes.value!==(row.notes||''))patch.notes=notes.value;
  if(amount&&Number(amount.value)!==(row.amount||0))patch.amount=Number(amount.value);
  if(followUp.value!==(row.followUp?india(row.followUp):''))patch.followUp=asISO(followUp.value);
  if(!Object.keys(patch).length)return true;
  return ui.mutate({type:'edit',id:row.id,patch},'Lead updated');
}

function assignedLead(ui,row){
  if(!row)return;
  const details=[
    ['Store',row.company],['Location',[row.city,row.pin].filter(Boolean).join(' · ')],
    ['Source',row.source],['Campaign',row.campaign],['Added',fullDate(row.createdAt)+' IST']
  ].filter(([,value])=>value);
  const form=drawer('Lead details',`
    <div class="record-intro my-contact">
      <div><b>${esc(row.name)}</b><span>+91 ${esc(row.phone)}</span></div>
      ${contactActions(row.phone)}
    </div>
    <dl class="my-details">
      ${details.map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}
    </dl>
    ${row.products.length?`<details class="record-extra my-products" ${row.products.length<=3?'open':''}>
      <summary>Products (${row.products.length})</summary>
      ${row.products.map(p=>`<p>${esc(p.name)} <small>${esc(p.sku)}</small></p>`).join('')}
    </details>`:''}
    ${pair(select('Status','status',ui.data.statuses,row.status),orderValue(row.amount))}
    ${when(row.followUp)}${quickDates}
    ${remarks(row.notes)}`,'Save changes',form=>updateAssignedLead(ui,row,form));
  enableDates(form);
}

export function editLead(ui,row){
  if(ui.executive)return assignedLead(ui,row);
  const {team,statuses,mode}=ui.data;
  const current=row??{status:'New',owner:'auto',source:'Manual',products:[],notes:''};
  const {name,company,phone,pin,city,source,campaign,notes,amount,products,owner,status,followUp}=current;
  const list=owners(team);
  if(!row)list.unshift(['auto','Auto · '+modeNames[mode]]);
  const choices=[...products,...ui.products.filter(p=>!products.some(r=>r.id===p.id))];
  const contact=row&&!ui.sample?contactActions(phone):'';
  const intro=row?`<div class="record-intro"><span>${row.demo?'Website test · ':''}${esc(fullDate(row.createdAt))}</span>${contact}</div>`:'';
  const form=drawer(row?'Lead details':'Add lead',intro+
    pair(field('Name *','name',name,'required maxlength="100" autocomplete="off"'),field('Mobile *','phone',phone,'type="tel" required placeholder="10-digit mobile" maxlength="25"'))+
    pair(select('Status','status',statuses,status),select('Executive','owner',list,owner))+
    pair(when(followUp),orderValue(amount))+
    quickDates+
    `<label class="field">Remarks<textarea rows="2" name="notes" maxlength="5000" placeholder="Add a note">${esc(notes)}</textarea></label>`+
    pair(field('Store','company',company,'maxlength="150"'),field('City','city',city,'maxlength="100"'))+
    `<details class="record-extra"><summary>Products (${products.length})</summary>
      <div class="record-products">${choices.map((p,i)=>`<label><input type="checkbox" name="product" value="${i}" ${i<products.length?'checked':''}>${esc(p.name)} <small>${esc(p.sku)}</small></label>`).join('')}</div>
    </details>
    <details class="record-extra"><summary>Source, campaign &amp; PIN</summary>${field('Lead source','source',source,'maxlength="200"')}${pair(field('Campaign','campaign',campaign,'maxlength="200"'),field('PIN code','pin',pin,'inputmode="numeric" maxlength="6"'))}</details>`+
    (row?`<details class="record-extra"><summary>Activity history (${row.history.length})</summary>${row.history.map(e=>`<p>${esc(e.text)}<small>${esc(fullDate(e.at))}</small></p>`).join('')}</details>
      <button class="remove-lead" type="button" data-delete>${icon('trash')} Delete lead</button>`:''),
    row?'Save changes':'Add lead',async form=>{
      const values=new FormData(form);
      const patch=Object.fromEntries(values);
      delete patch.product;
      if(patch.owner==='auto')delete patch.owner;
      patch.products=values.getAll('product').map(i=>{const {id,sku,name}=choices[i];return {id,sku,name}});
      patch.amount=Number(patch.amount);
      patch.followUp=asISO(patch.followUp);
      if(row){
        for(const k of Object.keys(patch))if(k==='products'?JSON.stringify(row.products)===JSON.stringify(patch.products):row[k]===patch[k])delete patch[k];
        if(!Object.keys(patch).length)return true;
        return ui.mutate({type:'edit',id:row.id,patch},'Lead updated');
      }
      return ui.mutate({type:'add',lead:patch},'Lead added');
    });
  enableDates(form);
  if(row)form.querySelector('[data-delete]').onclick=async()=>{
    if(await confirm('Delete this lead?',name+' and the full activity history will be permanently removed.','Delete lead')
      &&await ui.mutate({type:'delete',id:row.id},'Lead deleted'))form.closest('dialog').close();
  };
}

export function setFollowUp(ui,row){
  const form=drawer(row.name,when(row.followUp)+quickDates+
    select('Status','status',ui.data.statuses,row.status)+
    `<label class="field">Remarks<textarea name="notes" rows="3" maxlength="5000">${esc(row.notes)}</textarea></label>`,
    'Save follow-up',form=>{
      if(ui.executive)return updateAssignedLead(ui,row,form);
      const patch=Object.fromEntries(new FormData(form));
      patch.followUp=asISO(patch.followUp);
      return ui.mutate({type:'edit',id:row.id,patch},'Follow-up saved');
    });
  enableDates(form);
}
const header=['Name','Mobile','Store','City','PIN','Source','Campaign','Remarks','Status','Executive','Next follow-up (IST)','Value','SKUs','Created (IST)','Website test'];
export function exportSheet(ui,rows){
  if(ui.executive)return;
  const names=new Map(ui.data.team.map(r=>[r.id,r.name]));
  const data=rows.map(r=>[r.name,r.phone,r.company,r.city,r.pin,r.source,r.campaign,r.notes,r.status,names.get(r.owner)||'Unassigned',
    r.followUp?india(r.followUp):'',r.amount,r.products.map(p=>p.sku).join(' | '),india(r.createdAt),r.demo?'Yes':'No']);
  download('hoora-'+(ui.sample?'sample-':'')+'leads-'+day()+'.csv',csvText([header,...data]),'text/csv;charset=utf-8');
}
export function importSheet(ui){
  if(ui.executive)return;
  const template=header.slice(0,8);
  const form=drawer('Import leads',`<p class="hint">Import up to 2,000 new leads. Name and Mobile are required. New leads use your current allocation mode.</p>
    <button type="button" class="btn" data-example>${icon('download')} Download CSV template</button>
    <label class="field">CSV file<input type="file" required accept=".csv,text/csv" name="file"></label>
    <p class="hint">Only the template columns are imported. A duplicate number stops the import.</p>
    <p class="import-summary" role="status"></p>`,'Import leads',async()=>{
      if(!rows.length){toast('Choose a valid CSV file.',true);return false}
      return ui.mutate({type:'import',leads:rows},rows.length+' leads imported');
    });
  let rows=[];
  form.querySelector('[data-example]').onclick=()=>download('hoora-import.csv',csvText([template]),'text/csv;charset=utf-8');
  const submit=form.querySelector('[type=submit]'),summary=form.querySelector('.import-summary');
  submit.disabled=true;
  form.elements.file.onchange=async e=>{
    const file=e.target.files[0];rows=[];submit.disabled=true;summary.textContent='';
    if(!file)return;
    try{
      if(file.size>5*1024*1024)throw new Error('Choose a CSV file under 5 MB.');
      const [columns,...data]=csvRows(await file.text());
      if(file!==form.elements.file.files[0])return;
      if(!data.length||data.length>2000)throw new Error('Choose 1 to 2,000 new leads.');
      const keys=template.map(name=>columns.findIndex(c=>c.toLowerCase()===name.toLowerCase()));
      if(keys[0]<0||keys[1]<0)throw new Error('Include Name and Mobile columns.');
      rows=data.map(line=>{
        const [name,phone,company,city,pin,source,campaign,notes]=keys.map(i=>line[i]||'');
        return {name,phone,company,city,pin,source:source||'CSV',campaign,notes};
      });
      summary.textContent=rows.length+' leads · '+modeNames[ui.data.mode];
      submit.disabled=false;
    }catch(error){summary.textContent=error.message}
  };
}
