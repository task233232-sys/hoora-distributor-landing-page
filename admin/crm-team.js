import {icon,esc,toast,drawer,confirm} from './ui.js';
import {day} from './crm-common.js';

const methods=[
  ['equal','Round robin','New leads rotate through available members below their daily limit.'],
  ['weighted','Percentage split','Shares must total 100%, including paused members. Only available members below their limit receive new leads.'],
  ['manual','Manual','New leads stay unassigned until you choose an owner. Daily limits apply only to automatic assignment.']
];
const validLimit=n=>Number.isInteger(n)&&n>=0&&n<=100000;
const validWeight=n=>Number.isFinite(n)&&n>=0&&n<=100&&Number(n.toFixed(2))===n;
const numberLabel=(n,one,many=one+'s')=>n+' '+(n===1?one:many);
const normalizePhone=(value='')=>value.replace(/[\s()-]/g,'').replace(/^\+?91(?=\d{10}$)/,'');
const normalizedEmail=(value='')=>value.trim().toLowerCase();
const initials=name=>name.split(/\s+/).filter(Boolean).slice(0,2).map(word=>Array.from(word)[0]).join('').toUpperCase();
const keyIcon='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 12a6.5 6.5 0 1 1 3 3l-3 3H6v3H3v-4z"/><circle cx="16.5" cy="7.5" r="1"/></svg>';
const usernameOK=name=>/^[a-z0-9][a-z0-9._@+\-]{2,119}$/.test(name)&&name!=='admin';
const loginState=account=>!account?'Set up':account.enabled?'Active':'Disabled';
const loginLink='<a href="/admin/login.html" target="_blank" rel="noopener">Login page '+icon('link')+'</a>';

function suggestedLogin(member,accounts){
  const email=normalizedEmail(member.email);
  const slug=member.name.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'')
    .replace(/[^a-z0-9]+/g,'.').replace(/^\.|\.$/g,'').slice(0,120);
  const base=usernameOK(email)?email:usernameOK(slug)?slug:'member';
  const names=new Set([...accounts.values()].map(a=>a.username));
  let name=base;
  for(let i=2; names.has(name); i++){
    const suffix='-'+i;
    name=base.slice(0,120-suffix.length)+suffix;
  }
  return name;
}

async function copyLoginLink(){
  try{
    await navigator.clipboard.writeText(new URL('/admin/login.html',location.href).href);
    toast('Login link copied');
  }catch{
    toast('Copy the address from the Login page link.',true);
  }
}

function manageLogin(ui,member,accounts){
  const account=accounts.get(member.id);
  const username=account?.username||suggestedLogin(member,accounts);
  const actions={
    create:['Create login','Login created'],
    rename:['Change username','Username changed','Changing the username signs this member out on all devices.'],
    reset:['Reset password','Temporary password set',account?.enabled?'Resetting the password signs this member out on all devices.':'This login will stay disabled until you enable it.'],
    enable:['Enable login','Login enabled','Allow this member to sign in again.'],
    disable:['Disable login','Login disabled','Sign this member out and block further sign-ins. They keep their leads and current allocation settings.'],
    revoke:['Sign out everywhere','Member signed out','End all sessions for this member. Their username and password stay the same.']
  };
  const options=account?['reset','rename',account.enabled?'disable':'enable','revoke']:['create'];
  let selected=options[0];
  const form=drawer(account?'Manage login':'Set up login',`
    <div class="ct-account">
      <div class="ct-login-person">
        <div><b>${esc(member.name)}</b>${account?`<small>${esc(account.username)}</small>`:''}</div>
        ${account?`<span class="badge ${account.enabled?'green':'gray'}">${loginState(account)}</span>`:''}
      </div>
      ${account?.mustChange?'<p class="hint">A password change is required at the next sign-in.</p>':''}
      <div class="ct-login-address">${loginLink}
        <button type="button" class="btn" data-copy>${icon('copy')} Copy login link</button>
      </div>
      <p class="hint">This local link works on this computer. Availability controls new lead assignments separately.</p>
      ${account?`<div class="ct-login-options" role="group" aria-label="Account action">
        ${options.map(key=>`<button type="button" data-login-action="${key}">${actions[key][0]}</button>`).join('')}
      </div>`:''}
      <label class="field" data-username>Username
        <input name="username" value="${esc(username)}" minlength="3" maxlength="120" required autocomplete="off" autocapitalize="none" spellcheck="false">
        <span class="hint">Use 3–120 lowercase letters, numbers or . _ - @ +. Start with a letter or number. “admin” is reserved.</span>
      </label>
      <div class="field" data-temporary>
        <label for="ct-password">Temporary password</label>
        <div class="ct-password">
          <input id="ct-password" type="password" name="password" minlength="12" maxlength="128" required autocomplete="new-password" spellcheck="false" autocapitalize="none">
          <button type="button" class="icon-btn" aria-label="Show temporary password" data-show>${icon('eye')}</button>
        </div>
        <span class="hint">Use 12–128 characters. Share it privately. The member must choose a new password when signing in.</span>
      </div>
      <p class="hint" data-effect></p>
      <p class="ct-edit-error" role="alert"></p>
    </div>`,actions[selected][0],async()=>{
      const payload={id:member.id,action:selected};
      const fail=(field,message)=>{
        error.textContent=message;
        field.focus();
        return false;
      };
      error.textContent='';
      if(!name.disabled){
        const value=name.value.trim().toLowerCase();
        if(!usernameOK(value))return fail(name,'Enter a valid username other than “admin”.');
        if(account?.username===value)return fail(name,'Enter a different username.');
        if([...accounts.values()].some(a=>a.username===value))return fail(name,'This username is already in use.');
        payload.username=value;
      }
      if(!password.disabled){
        if(password.value.trim().length<12||password.value.length>128)return fail(password,'Use 12–128 characters. Leading and trailing spaces do not count towards the minimum.');
        payload.password=password.value;
      }
      panel.inert=true;
      try{return await ui.manageAccount(payload,actions[selected][1])}
      finally{panel.inert=false}
    });
  const panel=form.querySelector('.ct-account'), submit=form.querySelector('[type=submit]');
  const error=form.querySelector('.ct-edit-error'), effect=form.querySelector('[data-effect]');
  const name=form.elements.username, password=form.elements.password;
  const show=form.querySelector('[data-show]');
  function reveal(visible){
    password.type=visible?'text':'password';
    show.setAttribute('aria-label',(visible?'Hide':'Show')+' temporary password');
    show.innerHTML=icon(visible?'hidden':'eye');
  }
  function select(action){
    selected=action;
    error.textContent='';
    for(const button of form.querySelectorAll('[data-login-action]')){
      button.setAttribute('aria-pressed',String(button.dataset.loginAction===action));
    }
    name.disabled=form.querySelector('[data-username]').hidden=!['create','rename'].includes(action);
    password.disabled=form.querySelector('[data-temporary]').hidden=!['create','reset'].includes(action);
    if(password.disabled)password.value='';
    reveal(false);
    submit.textContent=actions[action][0];
    submit.classList.toggle('primary',action!=='disable');
    submit.classList.toggle('danger',action==='disable');
    effect.textContent=actions[action][2]||'';
    effect.hidden=!effect.textContent;
  }
  form.querySelector('[data-copy]').onclick=copyLoginLink;
  show.onclick=()=>reveal(password.type==='password');
  form.querySelectorAll('[data-login-action]').forEach(button=>{
    button.onclick=()=>select(button.dataset.loginAction);
  });
  form.closest('dialog').addEventListener('close',()=>{password.value='';reveal(false)},{once:true});
  select(selected);
}

function balance(team){
  // Divide 10,000 hundredths of a percent. Keep the remainder in roster order.
  const count=team.length;
  team.forEach((m,i)=>{m.weight=(Math.floor(10000/count)+(i<10000%count?1:0))/100});
}
function memberTotals(data){
  const today=day();
  const totals=new Map(data.team.map(m=>[m.id,{all:0,today:0}]));
  let waiting=0;
  for(const lead of data.leads){
    const counts=totals.get(lead.owner);
    if(!counts){waiting++;continue}
    counts.all++;
    if(lead.assignedAt&&day(lead.assignedAt)===today)counts.today++;
  }
  // The daily ledger also includes leads subsequently reassigned to someone else.
  if(data.assignmentDay===today&&data.assignmentCounts){
    for(const [id,counts] of totals)counts.today=data.assignmentCounts[id]??0;
  }
  return {totals,waiting};
}

export function renderTeam(root,ui){
  const initial={mode:ui.data.mode,team:structuredClone(ui.data.team)};
  const accounts=new Map((ui.data.accounts||[]).map(a=>[a.id,a]));
  const {totals,waiting}=memberTotals(ui.data);
  const pane=document.createElement('section');
  pane.className='crm-team';
  pane.setAttribute('aria-label','Sales team and lead allocation');
  root.replaceChildren(pane);
  let draft=structuredClone(initial);
  let saving=false;
  const changed=()=>JSON.stringify(initial)!==JSON.stringify(draft);
  const totalShare=()=>draft.team.reduce((sum,m)=>sum+Math.round((m.weight??0)*100),0)/100;
  const today=m=>totals.get(m.id)?.today||0;
  const atLimit=m=>m.limit>0&&today(m)>=m.limit;
  const eligible=m=>m.available&&!atLimit(m)&&(draft.mode!=='weighted'||m.weight>0);
  const selector=s=>pane.querySelector(s);
  const modeIsWeighted=()=>draft.mode==='weighted';
  const control=(action,symbol,label,extra='')=>`<button type="button" data-act="${action}" class="icon-btn" title="${esc(label)}" aria-label="${esc(label)}" ${extra}>${icon(symbol)}</button>`;
  function memberRow(m,index){
    const linked=totals.get(m.id)?.all||0;
    const phone=esc(m.phone||'');
    const email=esc(m.email||'');
    const name=esc(m.name);
    const account=accounts.get(m.id);
    const login=loginState(account);
    const accountLabel=esc((account?'Manage':'Set up')+' login for '+m.name+(account?' · '+login:''));
    const label=linked?'Reassign leads before removing '+m.name:'Remove '+m.name;
    return `<tr data-index="${index}">
      <th scope="row" class="ct-member">
        <button type="button" data-act="edit" aria-label="Edit details for ${name}">
          <span class="ct-avatar" aria-hidden="true">${esc(initials(m.name))}</span>
          <span class="ct-identity"><b>${name}</b>
            ${email?`<small class="ct-contact" title="${email}">${email}</small>`:''}
            ${phone?`<small class="ct-narrow-phone">${phone}</small>`:''}
          </span>
        </button>
      </th>
      <td class="ct-phone">${phone||'—'}</td>
      <td class="ct-login">
        <button type="button" data-act="login" data-state="${login}" aria-label="${accountLabel}" title="${accountLabel}">${keyIcon}${login}</button>
      </td>
      <td class="ct-availability">
        <label><input type="checkbox" role="switch" class="switch" data-prop="available" aria-label="Available for new leads, ${name}" ${m.available?'checked':''}><span></span></label>
      </td>
      ${draft.mode==='manual'?'':`<td class="ct-weight"><span class="ct-caption">Share</span>
        ${modeIsWeighted()?`<label class="ct-value"><input type="number" data-prop="weight" inputmode="decimal" min="0" max="100" step=".01" required value="${m.weight??''}" aria-label="Lead share for ${name} in percent"><span>%</span></label>`:'<span class="ct-equal"></span>'}
      </td>`}
      <td class="ct-limit"><span class="ct-caption">Daily limit</span><input type="number" data-prop="limit" min="0" max="100000" step="1" required inputmode="numeric" value="${m.limit??''}" aria-label="Daily lead limit for ${name}" title="0 means unlimited"></td>
      <td class="ct-today"><span class="ct-caption">Today</span><span class="ct-count">${today(m)}</span></td>
      <td class="ct-leads"><span class="ct-caption">Leads</span>${linked?`<button type="button" data-act="leads" aria-label="View ${numberLabel(linked,'lead')} for ${name}">${linked}${icon('arrow')}</button>`:'0'}</td>
      <td class="ct-actions"><div>
        ${control('edit','edit','Edit '+m.name)}
        ${control('remove','trash',label,linked?'aria-disabled="true"':'')}
      </div></td>
    </tr>`;
  }

  function draw(){
    const {team,mode}=draft;
    const weighted=modeIsWeighted();
    const assigned=ui.data.leads.length-waiting;
    pane.innerHTML=`
      <form class="ct-form" autocomplete="off">
        <div class="ct-toolbar">
          <div class="ct-title"><h2>Sales team</h2><span class="ct-size">${team.length}</span></div>
          <div class="ct-controls">
            <button type="button" class="btn" data-act="add" ${team.length>=100?'disabled title="Up to 100 team members"':''}>${icon('plus')} Add member</button>
            <button type="button" class="btn ct-reset" data-act="reset" hidden>Discard</button>
            <button type="submit" class="btn primary" data-save disabled>${icon('save')} Save changes</button>
          </div>
        </div>
        <div class="ct-routing">
          <div class="ct-methods">
            <span>Allocation</span>
            <div role="group" aria-label="Lead allocation method">${methods.map(([key,label])=>`<button type="button" data-act="mode" value="${key}" aria-pressed="${mode===key}">${label}</button>`).join('')}</div>
            ${weighted?`<button type="button" data-act="balance" class="ct-link" ${team.length?'':'disabled'}>Split evenly</button>`:''}
          </div>
          <button class="ct-waiting" type="button" data-act="waiting">${waiting} unassigned ${icon('arrow')}</button>
        </div>
        <div class="ct-guide">${methods.find(([key])=>mode===key)[2]}</div>
        <div class="ct-access">
          <span data-access-note role="status"></span>
          ${ui.sample?'':loginLink}
        </div>
        <div class="ct-sheet">
          <table>
            <thead><tr><th scope="col" class="ct-member">Team member</th>
              <th scope="col" class="ct-phone">Mobile</th>
              <th scope="col" class="ct-login">CRM login</th>
              <th scope="col" class="ct-availability">Availability</th>
              ${mode==='manual'?'':'<th scope="col" class="ct-weight">Share</th>'}
              <th scope="col" class="ct-limit">Daily limit</th>
              <th scope="col" class="ct-today">Today</th>
              <th scope="col" class="ct-leads">All leads</th>
              <th scope="col" class="ct-actions" aria-label="Actions"></th>
            </tr></thead>
            <tbody>${team.map(memberRow).join('')}</tbody>
            ${team.length?`<tfoot><tr>
              <th scope="row" class="ct-member">Team total</th><td class="ct-phone"></td><td class="ct-login"></td>
              <td class="ct-availability" data-available></td>
              ${mode==='manual'?'':'<td class="ct-weight" data-share></td>'}
              <td class="ct-limit"></td>
              <td class="ct-today"><span class="ct-caption">Today</span>${team.reduce((n,m)=>n+today(m),0)}</td>
              <td class="ct-leads"><span class="ct-caption">Leads</span>${assigned}</td><td class="ct-actions"></td>
            </tr></tfoot>`:''}
          </table>
          ${team.length?'':`<div class="ct-empty"><b>No team members yet</b><p>Add a sales rep to start assigning enquiries.</p><button type="button" class="btn" data-act="add">${icon('plus')} Add the first member</button></div>`}
        </div>
        <div class="ct-note">
          <span>Daily limits reset at midnight IST. Enter 0 for unlimited.</span>
          <span data-summary role="status"></span>
        </div>
      </form>`;
    refresh();
  }

  function validation(){
    if(draft.team.some(m=>!validLimit(m.limit)))return 'Daily limits must be whole numbers from 0 to 100,000.';
    if(modeIsWeighted()){
      if(!draft.team.length)return 'Add a member before setting percentages.';
      if(draft.team.some(m=>!validWeight(m.weight)))return 'Enter a share from 0 to 100, with up to two decimal places.';
      const total=totalShare();
      if(total!==100){
        const delta=Number(Math.abs(total-100).toFixed(2));
        return total<100?`Allocate ${delta}% more to reach 100%.`:`Reduce the total by ${delta}% to reach 100%.`;
      }
    }
    return '';
  }
  function refresh(){
    const error=validation();
    const dirty=changed();
    ui.setDirty(dirty);
    const {team,mode}=draft;
    const ready=team.filter(eligible).length;
    const available=team.filter(m=>m.available).length;
    const summary=selector('[data-summary]');
    const noOwners=mode!=='manual'&&team.length&&!ready;
    summary.textContent=error||(noOwners?'No eligible members. New leads will stay unassigned.':dirty?'Unsaved changes':'');
    summary.classList.toggle('ct-warning',Boolean(error||noOwners));
    selector('[data-save]').disabled=saving||!dirty||!!error;
    selector('[data-act=reset]').hidden=!dirty;
    const accessNote=selector('[data-access-note]');
    accessNote.textContent=ui.sample?'Logins are unavailable in the sample sheet.':dirty?'Save team changes before managing logins.':'Login access and lead availability are separate.';
    accessNote.classList.toggle('ct-warning',dirty&&!ui.sample);
    if(team.length){
      selector('[data-available]').textContent=available+' available';
      const total=selector('[data-share]');
      if(total){
        const share=modeIsWeighted()?totalShare():(ready?100:0);
        total.textContent=share+'%';
        total.classList.toggle('ct-warning',modeIsWeighted()&&share!==100);
      }
    }
    for(const row of pane.querySelectorAll('tbody tr')){
      const m=team[row.dataset.index];
      const capped=mode!=='manual'&&atLimit(m);
      row.classList.toggle('ct-paused',!m.available);
      row.classList.toggle('ct-capped',capped);
      row.querySelector('.ct-availability span').textContent=!m.available?'Paused':capped?'At limit':'Available';
      row.querySelector('[data-act=login]').disabled=Boolean(ui.sample||dirty||saving);
      const equal=row.querySelector('.ct-equal');
      if(equal)equal.textContent=(eligible(m)?Number((100/ready).toFixed(2)):0)+'%';
    }
  }

  function edit(index){
    const original=draft.team[index];
    const member=original||{id:crypto.randomUUID(),name:'',email:'',phone:'',available:true,weight:0,limit:0};
    const form=drawer(original?'Edit team member':'Add team member',`
      <label class="field">Full name<input name="person" maxlength="80" required autocomplete="off" placeholder="Full name" value="${esc(member.name)}"></label>
      <label class="field">Mobile number (optional)<input name="phone" type="tel" maxlength="24" placeholder="10-digit mobile number" value="${esc(member.phone)}"></label>
      <label class="field">Email (optional)<input name="email" type="email" maxlength="160" placeholder="name@example.com" value="${esc(member.email)}"></label>
      <label class="toggle-line">Available for new leads<input name="available" type="checkbox" class="switch" ${member.available?'checked':''}></label>
      <label class="field">Daily limit<input name="limit" type="number" min="0" max="100000" step="1" required inputmode="numeric" value="${member.limit??''}"><span class="hint">Enter 0 for unlimited.</span></label>
      ${modeIsWeighted()?`<label class="field">Lead share (%)<input name="weight" type="number" min="0" max="100" step=".01" required inputmode="decimal" value="${original?(member.weight??''):Math.max(0,Number((100-totalShare()).toFixed(2)))}"><span class="hint">Adjust the team split before saving changes.</span></label>`:''}
      <p class="ct-edit-error" role="alert"></p>
      <p class="hint">Use Save changes on the team page to apply these settings.</p>`,
      original?'Apply edits':'Add member',el=>{
        const fields=new FormData(el);
        const name=fields.get('person').trim();
        const email=normalizedEmail(fields.get('email'));
        const rawPhone=fields.get('phone').trim();
        const phone=normalizePhone(rawPhone);
        const other=draft.team.filter(m=>m.id!==member.id);
        const fail=(field,msg)=>{
          el.querySelector('.ct-edit-error').textContent=msg;
          el.elements[field].focus();
          return false;
        };
        if(!name)return fail('person','Enter a name.');
        if(rawPhone&&!/^[6-9]\d{9}$/.test(phone))return fail('phone','Enter a 10-digit Indian mobile number.');
        if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return fail('email','Enter a valid email address.');
        if(phone&&other.some(m=>normalizePhone(m.phone)===phone))return fail('phone','This mobile number is already on the team.');
        if(email&&other.some(m=>normalizedEmail(m.email)===email))return fail('email','This email is already on the team.');
        const next={...member,name,email,phone,available:fields.has('available'),limit:Number(fields.get('limit'))};
        if(modeIsWeighted())next.weight=Number(fields.get('weight'));
        if(original)draft.team[index]=next;
        else draft.team.push(next);
        draw();
        return true;
      });
    form.addEventListener('input',()=>ui.setDirty(true));
    form.closest('dialog').addEventListener('close',()=>{
      if(root.contains(pane))ui.setDirty(changed());
    },{once:true});
  }

  pane.addEventListener('input',e=>{
    const input=e.target;
    if(!input.dataset.prop)return;
    const row=input.closest('tr');
    const m=draft.team[row.dataset.index];
    m[input.dataset.prop]=input.type==='checkbox'?input.checked:input.value===''?null:input.valueAsNumber;
    refresh();
  });
  pane.addEventListener('click',async e=>{
    const button=e.target.closest('button[data-act]');
    if(!button||saving)return;
    const index=Number(button.closest('tr')?.dataset.index);
    const member=draft.team[index];
    switch(button.dataset.act){
      case 'waiting':return ui.openLeads({owner:'none'});
      case 'leads':return ui.openLeads({owner:member.id});
      case 'add':return edit();
      case 'edit':return edit(index);
      case 'login':
        if(ui.sample||changed())return;
        return manageLogin(ui,member,accounts);
      case 'remove':{
        if(totals.get(member.id)?.all)return toast('Reassign this member’s leads before removing them.',true);
        const consequence=accounts.has(member.id)?'Saving changes permanently deletes their login.':'This takes effect when you save changes.';
        if(!await confirm('Remove team member?','Remove '+member.name+' from the team? '+consequence,'Remove'))return;
        draft.team.splice(index,1);
        if(modeIsWeighted()&&!draft.team.length)draft.mode='equal';
        break;
      }
      case 'mode':{
        if(button.value===draft.mode)return;
        // A partially typed percentage must not invalidate a different routing method.
        for(const m of draft.team)if(!validWeight(m.weight))m.weight=initial.team.find(v=>v.id===m.id)?.weight||0;
        draft.mode=button.value;
        if(modeIsWeighted()&&totalShare()===0)balance(draft.team);
        break;
      }
      case 'balance':balance(draft.team);break;
      case 'reset':{
        if(!await confirm('Discard team changes?','Restore the saved members and allocation settings?','Discard changes'))return;
        draft=structuredClone(initial);
        break;
      }
    }
    draw();
  });
  pane.addEventListener('submit',async e=>{
    e.preventDefault();
    if(saving||!changed()||validation())return;
    saving=true;
    selector('[data-save]').disabled=true;
    selector('.ct-form').inert=true;
    try{
      if(await ui.mutate({type:'settings',team:draft.team,mode:draft.mode},'Team and allocation saved'))ui.setDirty(false);
    }catch(error){toast(error.message,true)}
    finally{
      saving=false;
      if(root.contains(pane)){selector('.ct-form').inert=false;refresh()}
    }
  });
  draw();
}
