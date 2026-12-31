import {$,icon,esc,money,date,toast,confirm} from './ui.js';
import {auth} from './auth-client.js';
import {startSession,mountAccount,endSession,sessionEnding} from './session.js';
import {renderAnalytics} from './crm-analytics.js';
import {makeGridState,renderGrid} from './crm-grid.js';
import {overdue,day} from './crm-common.js';

const views={
  leads:['Leads','sheet'],follow:['Follow-ups','calendar'],analytics:['Analytics','bars'],team:['Team','people']
};
const sheet=$('#sheet');
let sample=false,renderTeam,applyCRM;
const products=window.HOORA.products.filter(p=>p.active).map(({id,name,sku})=>({id,name,sku}));
const cleanFilters=()=>({owner:'',status:'',from:'',to:''});
let page='',dirty=false,saving=false,loading=false;
const ui={sample,products,esc,icon,money,date,mutate,manageAccount,draw,go,refresh,filters:cleanFilters(),
  setDirty(value){dirty=value},
  openLeads(filters){return go('leads','',filters)}
};

async function request(action,fresh=false){
  try{
    const result=await auth(fresh?'crm?refresh=1':'crm',action?{...action,revision:ui.data.revision}:undefined);
    const adminResponse=Array.isArray(result.accounts);
    if(ui.executive===adminResponse){
      endSession();
      throw new Error('Account changed.');
    }
    $('#storage-warning')?.remove();
    return result;
  }catch(error){
    if(error.status===401)endSession();
    else if(ui.data&&(!action||error.status>=500||error.status===429)&&!$('#storage-warning')){
      const warning=document.createElement('div');
      warning.id='storage-warning';
      warning.setAttribute('role','alert');
      warning.innerHTML='Refresh failed. Leads may be out of date. '+(ui.executive?'':'<a href="/admin/#storage">Check storage</a>');
      sheet.before(warning);
    }
    throw error;
  }
}
async function manageAccount(payload,message){
  if(sample||ui.executive||saving||dirty)return false;
  saving=true;
  try{
    const {accounts}=await auth('accounts',payload);
    ui.data.accounts=accounts;
    draw();
    toast(message);
    return true;
  }catch(error){
    if(error.status===401)endSession();
    else toast(error.message,true);
    return false;
  }finally{saving=false}
}
function refreshSafe(){
  return !dirty&&!saving&&!document.querySelector('dialog[open],.grid-menu')&&
    !document.activeElement?.matches('input,select,textarea,[contenteditable]')&&!ui.grid?.selected.size;
}
async function refresh(explicit=true){
  if(sample){if(explicit){draw();toast('Sample sheet refreshed')}return}
  if(saving||loading||dirty)return;
  const rev=ui.data.revision;
  loading=true;
  try{
    const data=await request(null,explicit);
    if(saving||rev!==ui.data.revision||dirty)return;
    if(ui.executive&&data.revision!==rev){
      const mine=new Set(data.leads.map(l=>l.id));
      if(ui.data.leads.some(l=>!mine.has(l.id))){
        if($('#drawer').open)$('#drawer').close();
        $('#drawer').replaceChildren();
        ui.data=data;draw();toast('Your lead assignments changed.');
        return;
      }
    }
    if(explicit||refreshSafe()){
      const updated=data.revision!==rev||data.capture!==ui.data.capture||data.assignmentDay!==ui.data.assignmentDay||
        JSON.stringify(data.accounts)!==JSON.stringify(ui.data.accounts);
      ui.data=data;
      if(updated||explicit)draw();
      if(explicit)toast('Leads refreshed');
    }
  }catch(e){if(explicit)toast(e.message,true)}
  finally{loading=false}
}
async function mutate(payload,message){
  if(saving){toast('Saving the previous edit. Try again in a moment.',true);return false}
  saving=true;
  try{
    const next=sample?applyCRM(ui.data,payload):await request(payload);
    ui.data=next;dirty=false;
    if(['add','import'].includes(payload.type)){
      page='leads';ui.filters=cleanFilters();ui.grid=makeGridState();
      history.replaceState(null,'','#leads');
      sheet.replaceChildren();
    }
    if(['allocate','bulk'].includes(payload.type))ui.grid.selected.clear();
    if(payload.type==='allocate'){
      const ids=new Set(payload.ids);
      const open=next.leads.filter(r=>ids.has(r.id)&&!r.owner).length;
      if(open)message=open+' still unassigned. Check team availability and limits.';
    }
    draw();
    if(message)toast(message);
    return true;
  }catch(error){
    if(!sessionEnding())toast(error.message,true);
    if(ui.executive&&[403,409].includes(error.status))queueMicrotask(()=>refresh(false));
    return false;
  }
  finally{saving=false}
}
function draw(){
  const due=ui.data.leads.filter(overdue).length;
  if(!ui.executive&&!sample)$('#crm-tools .crm-mode').innerHTML=(ui.data.googleSheets?'Google Sheets':'Local CRM')+icon('database');
  document.title=views[page][0]+' · Hoora CRM';
  $('#crm-tabs').innerHTML=Object.entries(views).map(([key,[name,glyph]])=>
    `<a href="#${key}" ${page===key?'aria-current="page"':''}>${icon(glyph)}${name}${key==='team'?'<span> &amp; allocation</span>':''}${key==='follow'&&due?`<b title="${due} overdue">${due}</b>`:''}</a>`).join('');
  sheet.dataset.view=page;
  sheet.onclick=sheet.onchange=sheet.oninput=null;
  if(page==='team')renderTeam(sheet,ui);
  else if(page==='analytics')renderAnalytics(sheet,ui);
  else renderGrid(sheet,ui,page==='follow');
}
async function go(key,bucket='',filters=null,back=false){
  if(!Object.hasOwn(views,key)){
    key='leads';
    if(back)history.replaceState(null,'','#leads');
  }
  if(saving||dirty&&!await confirm('Discard unsaved changes?','Changes to the team and allocation settings will be lost.','Discard changes')){
    if(back)history.replaceState(null,'','#'+page);
    return;
  }
  dirty=false;
  if(key!==page&&!back)history.pushState(null,'','#'+key);
  if(filters||key==='follow'||page==='follow'||key==='team'||page==='team')ui.filters={...cleanFilters(),...filters};
  page=key;
  ui.grid=makeGridState(page==='follow');
  if(bucket)ui.grid.bucket=bucket;
  sheet.replaceChildren();sheet.scrollTo(0,0);
  draw();
}
async function init(){
  try{
    ui.user=await startSession();
    if(!ui.user)return;
    ui.executive=ui.user.role==='executive';
    const tools=$('#crm-tools');
    if(ui.executive){
      delete views.team;
      views.leads[0]='My leads';
      views.analytics[0]='My performance';
      if(location.search)history.replaceState(null,'',location.pathname+location.hash);
      $('.wordmark').href='#leads';
      $('.wordmark').title='My leads';
      document.body.classList.add('sales-view');
      tools.innerHTML=`<span class="signed-name">${esc(ui.user.name)}</span>`;
    }else{
      const style=document.createElement('link');
      style.rel='stylesheet';style.href='crm-team.css';
      document.head.append(style);
      ({renderTeam}=await import('./crm-team.js'));
      ui.sample=sample=new URLSearchParams(location.search).get('sample')==='1';
      tools.innerHTML=`<a class="crm-mode ${sample?'is-sample':''}" title="${sample?'Examples reset on reload. Open CRM':'Manage lead storage'}" href="${sample?'crm.html':'/admin/#storage'}">${sample?'Sample data':'Lead storage'}${icon('arrow')}</a>
        <a class="admin-back" aria-label="Back to admin" title="Back to admin" href="/admin/">${icon('panel')}<span>Admin</span></a>`;
    }
    mountAccount(tools,ui.user,()=>dirty||saving);
    if(sample){
      ({applyCRM}=await import('./crm-model.js'));
      const {sampleSheet}=await import('./crm-sample.js');
      ui.data=sampleSheet(products);
    }else ui.data=await request();
  }
  catch(error){
    sheet.innerHTML=`<div class="empty-sheet"><h2>Couldn’t load your leads</h2><p>${esc(error.message)}</p><div><a class="btn" href="crm.html">Retry</a>${ui.user?.role==='admin'?'<a class="btn" href="/admin/#storage">Check storage</a>':''}</div></div>`;
    return;
  }
  $('#crm-tabs').onclick=e=>{
    const link=e.target.closest('a');
    if(link){e.preventDefault();go(link.hash.slice(1))}
  };
  window.addEventListener('popstate',()=>{
    document.querySelectorAll('dialog[open]').forEach(d=>d.close());
    go(location.hash.slice(1),'',null,true);
  });
  window.addEventListener('beforeunload',e=>{
    if(!sessionEnding()&&(dirty||saving||$('#drawer').open)){e.preventDefault();e.returnValue=''}
  });
  await go(location.hash.slice(1),'',null,true);
  let lastDay=day();
  const update=()=>{
    if(document.hidden||sessionEnding()||(!ui.executive&&!refreshSafe()))return;
    if(day()!==lastDay){lastDay=day();draw()}
    if(!sample)refresh(false);
  };
  window.addEventListener('focus',update);
  document.addEventListener('visibilitychange',update);
  setInterval(update,ui.executive?15000:30000);
}
init();
