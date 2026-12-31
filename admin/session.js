import {auth,sessionChanged} from './auth-client.js';
import {esc,icon,drawer,toast,confirm} from './ui.js';

let leaving=false;
export function endSession(){
  if(leaving)return;
  leaving=true;
  document.documentElement.hidden=true;
  document.body.replaceChildren();
  location.replace('/admin/login.html');
}
export const sessionEnding=()=>leaving;

function passwordEditor(){
  const form=drawer('Change password',`
    <label class="field">Current password<input type="password" name="currentPassword" autocomplete="current-password" required></label>
    <label class="field">New password<input type="password" name="password" autocomplete="new-password" minlength="12" maxlength="128" required></label>
    <label class="field">Confirm new password<input type="password" name="repeat" autocomplete="new-password" minlength="12" maxlength="128" required></label>
    <p class="hint">Use 12 to 128 characters. Changing the password signs you out on other devices.</p>`,'Change password',async form=>{
      const {currentPassword,password,repeat}=Object.fromEntries(new FormData(form));
      if(password!==repeat)throw new Error('Passwords do not match.');
      await auth('password',{currentPassword,password});
      sessionChanged();
      toast('Password updated');
      return true;
    });
  form.closest('dialog').addEventListener('close',()=>form.reset(),{once:true});
}
export function mountAccount(container,user,isDirty){
  const trigger=document.createElement('button');
  trigger.type='button';
  trigger.className='profile-button';
  trigger.setAttribute('aria-label','Account for '+user.name);
  trigger.title=user.name+' · Account';
  trigger.textContent=user.name.split(/\s+/).filter(Boolean).slice(0,2).map(s=>s[0]).join('').toUpperCase();
  const menu=document.createElement('div');
  menu.className='profile-popup';
  menu.id='profile-menu';
  menu.popover='auto';
  trigger.setAttribute('popovertarget',menu.id);
  menu.innerHTML=`<div><b>${esc(user.name)}</b><small>${esc(user.username)} · ${user.role==='admin'?'Admin':'Sales executive'}</small></div>
    <button data-password>${icon('shield')} Change password</button>
    <button data-logout>${icon('arrow')} Sign out</button>`;
  container.append(trigger);
  document.body.append(menu);
  menu.onbeforetoggle=()=>menu.style.top=(trigger.getBoundingClientRect().bottom+8)+'px';
  menu.querySelector('[data-password]').onclick=()=>{menu.hidePopover();passwordEditor()};
  menu.querySelector('[data-logout]').onclick=async()=>{
    menu.hidePopover();
    if(isDirty()&&!await confirm('Sign out?','Unsaved changes will be lost.','Sign out'))return;
    try{
      await auth('logout',{});
      sessionChanged();
      endSession();
    }catch(error){toast(error.message,true)}
  };
}
export async function startSession(){
  const {user}=await auth('session');
  if(!user||user.mustChange){endSession();return null}
  let checking=false;
  const check=async()=>{
    if(leaving||document.hidden||checking)return;
    checking=true;
    try{
      const {user:active}=await auth('session');
      if(!active||active.mustChange||active.id!==user.id||active.username!==user.username||active.role!==user.role)endSession();
    }catch{endSession()}
    finally{checking=false}
  };
  window.addEventListener('storage',e=>{if(e.key==='hoora:session-change')check()});
  window.addEventListener('focus',check);
  document.addEventListener('visibilitychange',check);
  window.addEventListener('pagehide',()=>{document.documentElement.hidden=true});
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  setInterval(check,15000);
  return user;
}
