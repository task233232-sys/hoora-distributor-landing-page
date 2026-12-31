import {auth as api} from './auth-client.js';
import {esc,icon,action} from './ui.js';

const leads=n=>Number(n).toLocaleString('en-IN')+' '+(n===1?'lead':'leads');
const upload=replace=>`<button type="button" data-upload class="${replace?'minor':'btn dark'}">${icon('upload')}${replace?'Replace key':'Upload JSON key'}</button>
  <input type="file" accept=".json,application/json" hidden data-file>`;

function accountSetup(account){
  if(!account)return `<div class="gs-setup">
    <div><h3>Connect a Google service account</h3>
    <p class="hint">Enable the <a href="https://console.cloud.google.com/apis/library/sheets.googleapis.com" target="_blank" rel="noopener noreferrer">Google Sheets API</a> and create a
    <a href="https://developers.google.com/workspace/guides/create-credentials#service-account" target="_blank" rel="noopener noreferrer">service account JSON key</a> in the same project. Hoora stores the key on this server.</p></div>
    ${upload(false)}</div>`;
  return `<div class="gs-access">
    <div class="gs-line"><h3>Share the spreadsheet</h3>${account.managed?'':upload(true)}</div>
    <p class="hint">Give this account <strong>Editor</strong> access. Keep the file private to trusted admins.</p>
    <div class="gs-email"><span>${esc(account.email)}</span>${action('Copy email','copy','data-copy')}</div>
  </div>`;
}

function sheetPicker(account,url){
  return `${accountSetup(account)}
  <form class="gs-picker">
    <div class="gs-input">
      <label class="field">Google Sheet link
        <input type="url" name="url" value="${esc(url)}" placeholder="https://docs.google.com/spreadsheets/d/…" required autocomplete="off" spellcheck="false">
      </label>
      <button type="submit" class="btn ${account?'primary':''}" ${account?'':'disabled'}>Load tabs ${icon('arrow')}</button>
    </div>
    <p class="hint">${account?'Choose a blank tab or one with Name and Mobile columns.':'Upload a key above to load tabs from your spreadsheet.'}</p>
    <div data-tabs hidden></div>
  </form>`;
}

function connected({active,account}){
  return `<div class="gs-active">
    <div class="gs-line"><h3>${esc(active.title)}</h3>
    <a class="minor" href="${esc(active.url)}" target="_blank" rel="noopener noreferrer">Open sheet ${icon('link')}</a></div>
    <p class="gs-tab">${icon('sheet')}<strong>${esc(active.tabTitle)}</strong> <span class="badge gray">${leads(active.count)}</span></p>
    ${account?`<p class="hint">Service account · ${esc(account.email)}</p>`:''}
    <p class="hint">The CRM saves changes here and applies your allocation rules to new rows on sync. Disconnect before switching tabs.</p>
    <div class="gs-line"><button class="btn" data-refresh>${icon('refresh')} Refresh leads</button><button class="minor" data-disconnect>Disconnect</button></div>
  </div>`;
}

export function renderStorage(root,ui){
  const panel=document.createElement('div');
  panel.className='editor gs-storage';
  root.replaceChildren(panel);
  panel.innerHTML=`<section class="card pad settings">
    <div data-content class="settings"></div>
    <p class="hint" role="status" hidden></p>
    <div class="gs-alert" role="alert" hidden></div>
  </section><div data-capture></div>`;
  const find=selector=>panel.querySelector(selector);
  const content=find('[data-content]'),progress=find('[role=status]'),error=find('[role=alert]');
  let state,busy=false;

  async function run(label,task){
    if(busy||!panel.isConnected)return;
    busy=true;
    const focus=document.activeElement;
    content.inert=true;
    progress.textContent=label;
    progress.hidden=false;
    error.hidden=true;
    try{await task()}
    catch(e){
      if(!panel.isConnected)return;
      error.textContent=e.message;
      if(!state||e.status===409){
        const retry=document.createElement('button');
        retry.className='minor';
        retry.textContent='Reload settings';
        retry.onclick=load;
        error.append(retry);
      }
      error.hidden=false;
    }finally{
      progress.hidden=true;
      content.inert=false;
      busy=false;
      if(content.contains(focus)&&document.activeElement===document.body)focus.focus({preventScroll:true});
    }
  }
  const request=(action,fields={})=>api('storage',{action,version:state.version,...fields});
  const load=()=>run('Loading storage settings…',async()=>show(await api('storage')));

  async function change(action,fields,message){
    const next=await request(action,fields);
    if(!panel.isConnected)return;
    show(next);
    ui.toast(message);
    await ui.refresh();
  }

  function show(next,url=''){
    if(!panel.isConnected)return;
    state=next;
    const {active,account,accountError,capture,localCount}=state;
    content.innerHTML=`
      <div class="gs-line gs-heading"><span class="tile leads">${icon('sheet')}</span>
        <div><h2>Google Sheets</h2>
        ${active?'':`<p class="hint">${leads(localCount)} stored locally</p>`}</div>
        <span class="badge ${active?'green':'gray'}">${active?'Connected':'Local storage'}</span>
      </div>
      ${accountError?`<p class="gs-alert">${esc(accountError)}</p>`:''}
      ${active?connected(state):accountError&&state.managed?'':sheetPicker(account,url)}`;
    find('[data-capture]').innerHTML=`<section class="card pad gs-line">
      <div><h3>Website enquiries <span class="badge ${capture?'green':'gray'}">${capture?'On':'Off'}</span></h3>
        <p class="hint">${capture?'The landing page saves test enquiries to the CRM.':'Enable collection and publish the form to save website leads.'} OTP is simulated.</p></div>
      <button class="minor" data-form>Enquiry form ${icon('arrow')}</button></section>`;
    find('[data-form]').onclick=()=>ui.go('form');
    if(active){
      find('[data-refresh]').onclick=()=>run('Checking Google Sheets…',()=>change('refresh',{},'Leads refreshed'));
      find('[data-disconnect]').onclick=async()=>{
        const ok=await ui.confirm('Return to local storage?',
          `The CRM will return to the previous local data (${leads(localCount)}). Leads in Google Sheets stay there and won’t be copied back.`,'Disconnect');
        if(ok)run('Disconnecting…',()=>change('disconnect',{},'Local storage restored'));
      };
      return;
    }

    if(accountError&&state.managed)return;
    const form=find('form'),link=form.elements.url,tabs=find('[data-tabs]');
    form.onsubmit=e=>e.preventDefault();
    const file=find('[data-file]');
    if(file){
      find('[data-upload]').onclick=()=>file.click();
      file.onchange=async()=>{
        const key=file.files[0];
        file.value='';
        if(!key)return;
        if(account&&!await ui.confirm('Replace the service account?','Share the spreadsheet with the new account before loading tabs.','Replace key'))return;
        run('Verifying service account…',async()=>{
          let credentials;
          try{if(key.size<=65536)credentials=JSON.parse(await key.text())}catch{}
          if(credentials?.type!=='service_account'||!credentials.client_email||!credentials.private_key)
            throw new Error('Choose a Google service account JSON key file.');
          if(!panel.isConnected)return;
          show(await request('credentials',{credentials}),link.value);
          if(panel.isConnected)ui.toast('Service account saved');
        });
      };
    }
    if(!account)return;
    find('[data-copy]').onclick=async()=>{
      try{await navigator.clipboard.writeText(account.email);ui.toast('Email copied')}
      catch{ui.toast('Select the email address to copy it.',true)}
    };
    link.oninput=()=>{tabs.hidden=true;tabs.replaceChildren();error.hidden=true};
    form.onsubmit=e=>{
      e.preventDefault();
      const url=link.value.trim();
      run('Loading tabs…',async()=>{
        tabs.hidden=true;
        const book=await api('storage',{action:'tabs',url});
        if(!panel.isConnected)return;
        if(!book.tabs.length)throw new Error('This spreadsheet has no usable tabs.');
        const preferred=book.tabs.find(t=>t.id===book.gid)??(book.tabs.length===1?book.tabs[0]:null);
        tabs.innerHTML=`<h3>${esc(book.title)}</h3>
          <label class="field">Lead collection tab
            <select><option value="">Choose a tab</option>
            ${book.tabs.map(t=>`<option value="${esc(t.id)}" ${t===preferred?'selected':''}>${esc(t.title)}</option>`).join('')}</select>
          </label><div data-preview></div>`;
        tabs.hidden=false;
        const select=tabs.querySelector('select');
        select.onchange=()=>run('Checking tab…',()=>inspect(url,select));
        if(preferred){progress.textContent='Checking tab…';await inspect(url,select)}
      });
    };
  }

  async function inspect(url,select){
    const preview=find('[data-preview]');
    preview.replaceChildren();
    if(select.value==='')return;
    const tabId=Number(select.value),title=select.selectedOptions[0].textContent;
    const {count,empty,token}=await api('storage',{action:'inspect',url,tabId});
    if(!panel.isConnected)return;
    preview.innerHTML=`<p><span class="badge green">${empty?'Empty tab':leads(count)}</span>
        The CRM will read and save leads here and add missing columns.${count?' First-time imports start unassigned.':''}</p>
      ${empty&&state.localCount?`<label class="gs-check"><input type="checkbox"> Copy ${leads(state.localCount)} from local storage</label>`:''}
      <button type="button" class="btn primary">Use this tab ${icon('arrow')}</button>`;
    preview.querySelector('button').onclick=async()=>{
      const copyLocal=preview.querySelector('input')?.checked===true;
      const message=copyLocal?`Hoora will copy ${leads(state.localCount)} to this tab and keep the local originals.`:
        'The CRM will switch to this tab. Existing local leads will stay in local storage.';
      if(await ui.confirm('Use “'+title+'” for leads?',message+' Anyone with spreadsheet access can see all leads.','Connect tab'))
        run('Connecting tab…',()=>change('connect',{url,tabId,token,copyLocal},'Google Sheets connected'));
    };
  }
  load();
}
