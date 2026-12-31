import {validate} from '/validate.js';
import {startSession,mountAccount,sessionEnding} from './session.js';
import {$,action,api,esc,icon,money,toast,confirm,drawer,upload} from './ui.js';
import {renderProducts} from './products.js';
import {renderEditor} from './editors.js';
import {renderHistory} from './operations.js';
import {renderStorage} from './sheets.js';
const pages={
  overview:['Overview','grid',''],leads:['Sales CRM','sheet',''],storage:['Lead storage','database',''],
  products:['Products','box','#prices'],categories:['Categories','layers','#prices'],range:['Prices & carousel','sliders','#catalogue'],
  hero:['Hero & offer','image','#hero'],trust:['Trust & media','shield','#trust'],warehouse:['Warehouse','warehouse','#warehouse'],form:['Enquiry form','form','#enquire'],faq:['FAQs','help','#faq'],
  brand:['Brand & footer','shop','#footer'],history:['Version history','history','']
};
const groups=[['Workspace','overview','leads','storage'],['Catalogue','products','categories','range']];
const settingsPages=['hero','trust','warehouse','form','faq','brand','history'];
const labels={hero:'Hero banner',trust:'Trust figures',warehouse:'Warehouse',range:'Product carousel',media:'Media logos',faq:'FAQs'};
const sectionPage=k=>k==='media'?'trust':k;
const root=$('#workspace');
let state, leads=[], page='', editor, busy=false, unavailable=false;
const ui={get content(){return state.draft},get state(){return state},get leads(){return leads},icon,esc,toast,drawer,confirm,upload,go,preview,
  async save(content){return change('draft',{content})},
  async version(action,params){if(await change(action,params))render()},
  async refresh(){
    try{leads=(await api('crm')).leads;unavailable=false}
    catch{leads=[];unavailable=true}
    status();
  },
};
const different=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
function changed(content){
  const names={...Object.fromEntries(Object.entries(pages).map(([k,[title]])=>[k,title])),media:'Media logos',catalogue:'Prices & carousel',sections:'Page visibility'};
  return Object.keys(content).filter(key=>different(content[key],state.published[key])).map(k=>names[k]||k);
}
function status(){
  const dirty=editor?.dirty(), pending=changed(state.draft).length;
  $('#sync').className=dirty||pending?'pending':'';
  $('#sync').textContent=busy?'Saving…':dirty?'Unsaved edits':pending?'Draft saved':'Up to date';
  $('#publish').disabled=busy||!(pending||dirty);
  $('#publish').title=pending||dirty?'Review changes for the local page':'No changes to publish';
  $('#preview').disabled=busy;
  const count=leads.filter(e=>e.status==='New').length;
  $('#inbox-count').textContent=count||'';
  $('#inbox-count').hidden=!count;
}
async function change(action,params={}){
  if(busy)return false;
  if(params.content){
    const errors=validate(params.content);
    if(errors.length){toast(errors[0],true);return false}
  }
  busy=true;status();
  try{
    state=await api(action,{revision:state.revision,...params});
    toast({draft:'Draft saved',publish:'Changes published locally',discard:'Draft discarded',restore:'Version loaded into your draft'}[action]);
    return true;
  }catch(error){toast(error.message,true);return false}
  finally{busy=false;status()}
}
function menu(open){
  $('#menu').setAttribute('aria-expanded',String(open));$('#scrim').hidden=!open;
  document.body.classList.toggle('nav-open',open);
}
function toggleSettings(open){
  $('#settings-toggle').setAttribute('aria-expanded',String(open));
  $('#settings-links').hidden=!open;
}
async function go(key,productId,back=false){
  if(!Object.hasOwn(pages,key))key='overview';
  menu(false);
  if(busy||editor?.dirty()&&!await confirm('Leave without saving?','Your unsaved edits on this screen will be lost.','Discard edits')){
    if(back)history.pushState(null,'','#'+page);
    return;
  }
  if(key==='leads'){editor=null;location.href='crm.html';return}
  if(!back&&key!==page)history.pushState(null,'','#'+key);
  page=key;
  toggleSettings(settingsPages.includes(page));
  render(productId);
}
async function refreshLeads(){
  try{
    const before=leads,failed=unavailable;
    await ui.refresh();
    if(page==='overview'&&(failed!==unavailable||different(before,leads))&&!document.querySelector('dialog[open]')&&!root.contains(document.activeElement))render();
  }catch(e){toast(e.message,true)}
}
function render(productId){
  editor=null;root.replaceChildren();root.onclick=root.onchange=root.oninput=root.onsubmit=null;
  document.title=pages[page][0]+' · Hoora Admin';
  $('#title').textContent=pages[page][0];
  for(const id of ['sync','publish','preview'])$('#'+id).hidden=page==='storage';
  document.querySelectorAll('#navigation a').forEach(a=>{
    if(a.hash==='#'+page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  });
  window.scrollTo(0,0);
  if(page==='overview')overview();
  else if(page==='storage')renderStorage(root,ui);
  else if(['products','categories'].includes(page))renderProducts(root,ui,page,productId);
  else if(page==='history')renderHistory(root,ui);
  else editor=renderEditor(root,ui,page,status);
  status();
}
function overview(){
  const {hero,products,sections,categories}=state.draft;
  const visible=products.filter(p=>p.active);
  const open=leads.filter(e=>e.status==='New').length;
  const metrics=[
    ['products','box',visible.length,'Active products'],
    ['categories','layers',categories.length,'Categories'],
    unavailable?['storage','database','—','Check lead storage']:['leads','inbox',open,'New leads']
  ];
  root.innerHTML=`
    <section class="feature">
      <img src="/${esc(hero.image)}" alt="${esc(hero.alt)}">
      <div><small>${sections.hero?'Retailer offer':'Hero hidden'}</small>
      <h2>${esc(hero.lead)} <b>${hero.margin}%</b> ${esc(hero.marginLabel)}</h2>
      <p>${esc(hero.investmentLabel)} <strong>${money(hero.investment)}</strong></p>
      <button data-page="hero" class="btn primary">${icon('edit')} Edit offer</button></div>
    </section>
    <div class="metrics">${metrics.map(([key,ic,count,label])=>`
      <button class="card metric" data-page="${key}"><span class="tile ${key}">${icon(ic)}</span><span><strong>${count}</strong>${label}</span>${icon('chevron')}</button>`).join('')}</div>
    <div class="overview-grid">
      <section class="card">
        <div class="card-title"><h2>Product catalogue</h2><button class="minor" data-page="products">View all ${icon('arrow')}</button></div>
        <div class="product-mini">
          <div><span>Product</span><span>Wholesale</span><span>Margin</span></div>
          ${visible.slice(0,5).map(p=>`<button data-product="${p.id}"><span><img src="/${esc(p.image)}" alt=""><span>${esc(p.name)}<small>${esc(p.sku)}</small></span></span><strong>${money(p.price)}</strong><span class="badge green">${Math.round(100*(1-p.price/p.mrp))}%</span></button>`).join('')}
        </div>
      </section>
      <section class="card">
        <div class="card-title"><h2>Page sections</h2><span class="hint">Visible</span></div>
        ${Object.entries(labels).map(([k,label])=>`<div class="section-row">
          <button data-page="${sectionPage(k)}">${icon(pages[sectionPage(k)][1])}${label}${icon('chevron')}</button>
          <input type="checkbox" class="switch" role="switch" aria-label="Show ${label}" data-section="${k}" ${sections[k]?'checked':''}>
        </div>`).join('')}
      </section>
    </div>`;
  root.onclick=e=>{
    const b=e.target.closest('button');
    if(b?.dataset.page)go(b.dataset.page);
    if(b?.dataset.product)go('products',b.dataset.product);
  };
  root.onchange=async e=>{
    const k=e.target.dataset.section;
    if(!k)return;
    const next=structuredClone(state.draft);
    next.sections[k]=e.target.checked;
    if(await ui.save(next)){
      if(page==='overview')overview();
    }else e.target.checked=!e.target.checked;
  };
}
function read(){
  const content=editor?editor.read():state.draft;
  if(!content)return;
  const [error]=validate(content);
  if(error){toast(error,true);return}
  return content;
}
async function publish(){
  const content=read();if(!content)return;
  const list=changed(content);
  if(!list.length)return toast('There are no changes to publish.');
  const max=Math.max(...content.products.filter(p=>p.active).map(p=>Math.round(100*(1-p.price/p.mrp))));
  const warning=content.sections.hero&&content.hero.margin!==max?` The hero shows ${content.hero.margin}%, while the highest product margin is ${max}%.`:'';
  if(!await confirm('Publish to the local page?',`Updated sections include ${list.join(', ')}. The previous version will be saved.${warning}`,'Publish changes'))return;
  if(await change('publish',{content}))render();
}
function preview(hash){
  const content=read();if(!content)return;
  const d=$('#preview-sheet');
  window.HOORA_PREVIEW=structuredClone(content);
  const dest=(hash??pages[page][2])||'';
  const target=dest.startsWith('?')?'&'+dest.slice(1):dest;
  d.innerHTML=`<header><h2>Draft preview</h2><div class="tabs">${['mobile','desktop'].map(size=>`<button data-device="${size}" aria-label="${size} preview">${icon(size)} <span>${size}</span></button>`).join('')}</div>${action('Close preview','close','data-close')}</header>
    <div class="stage"><div class="device"><iframe title="Retailer landing page" src="/index.html?preview=1${esc(target)}"></iframe></div></div>`;
  const frame=d.querySelector('iframe'),stage=d.querySelector('.stage'),device=d.querySelector('.device');
  let mode=localStorage.getItem('hoora:view')||'mobile';
  function size(){
    const mobile=mode==='mobile';
    const w=mobile?390:Math.max(1280,stage.clientWidth-36);
    const scale=Math.min(1,(stage.clientWidth-24)/w);
    const h=Math.min(mobile?844:1080,(stage.clientHeight-28)/scale);
    device.style.cssText=`width:${w*scale}px;height:${h*scale}px`;
    frame.style.cssText=`width:${w}px;height:${h}px;transform:scale(${scale})`;
    d.querySelectorAll('[data-device]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.device===mode));
  }
  d.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(!b.dataset.device){d.close();return}
    mode=b.dataset.device;localStorage.setItem('hoora:view',mode);size();
    if(dest.startsWith('#'))requestAnimationFrame(()=>frame.contentDocument?.getElementById(dest.slice(1))?.scrollIntoView());
  };
  const observer=new ResizeObserver(size);
  d.onclose=()=>{observer.disconnect();d.replaceChildren();delete window.HOORA_PREVIEW};
  d.showModal();size();observer.observe(stage);
}
function navLink(key){
  const [title,glyph]=pages[key];
  return `<a href="${key==='leads'?'crm.html':'#'+key}">${icon(glyph)}${title}${key==='leads'?'<span id="inbox-count" hidden></span>':''}</a>`;
}
async function start(){
  $('#navigation').innerHTML=groups.map(([title,...keys])=>
    `<div class="nav-group"><p>${title}</p>${keys.map(navLink).join('')}</div>`).join('')+`
    <div class="nav-group nav-settings">
      <button type="button" id="settings-toggle" aria-expanded="false" aria-controls="settings-links">
        ${icon('settings')}Settings${icon('chevron')}
      </button>
      <div id="settings-links" hidden>${settingsPages.map(navLink).join('')}</div>
    </div>`;
  $('#settings-toggle').onclick=()=>toggleSettings($('#settings-links').hidden);
  $('#site-link').innerHTML=icon('link')+'View landing page';
  $('#menu').innerHTML=icon('menu');
  $('#preview').innerHTML=icon('eye')+'<span>Preview</span>';
  $('#preview').setAttribute('aria-label','Preview');
  $('#publish').innerHTML=icon('upload')+'Publish';
  $('#menu').onclick=()=>menu(true);$('#scrim').onclick=()=>menu(false);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});
  try{
    const user=await startSession();
    if(!user)return;
    if(user.role!=='admin')return location.replace('/admin/crm.html');
    mountAccount($('#topbar'),user,()=>busy||editor?.dirty());
    state=await api('state');
  }catch(e){
    root.innerHTML=`<div class="card pad"><h2>Couldn’t open Hoora Admin</h2><p>${esc(e.message)}</p><a class="btn" href="/admin/">Retry</a></div>`;return;
  }
  $('#navigation').onclick=e=>{const a=e.target.closest('a');if(a&&a.hash){e.preventDefault();go(a.hash.slice(1))}};
  window.addEventListener('popstate',()=>go(location.hash.slice(1),null,true));
  window.addEventListener('beforeunload',e=>{if(!sessionEnding()&&editor?.dirty()){e.preventDefault();e.returnValue=''}});
  window.addEventListener('focus',()=>{if(page==='overview')refreshLeads()});
  $('#preview').onclick=()=>preview();$('#publish').onclick=publish;
  go(location.hash.slice(1),null,true);
  refreshLeads();
}
start();
