import {auth,sessionChanged} from './auth-client.js';
const $=selector=>document.querySelector(selector);
const form=$('form'),username=$('#username'),submit=$('button[type=submit]');
const modes={
  setup:['Set up admin access','Choose a password for the admin account on this computer.','Create admin account'],
  login:['Sign in','Use your admin or sales executive login.','Sign in'],
  password:['Set your password','Replace your temporary password to open your leads.','Save password']
};
function secret(id,label,isNew){
  return `<label for="${id}">${label}</label><div class="secret">
    <input type="password" name="${id}" id="${id}" autocomplete="${isNew?'new-password':'current-password'}" required ${isNew?'minlength="12" maxlength="128"':''}>
    <button type="button" aria-controls="${id}" aria-label="Show ${label.toLowerCase()}">Show</button></div>`;
}
function openWorkspace(user){
  const search=new URLSearchParams(location.search);
  const crm=user.role==='executive'||search.get('next')==='crm';
  const target=crm?'/admin/crm.html':'/admin/';
  const fragment=/^#[a-z]+$/.test(location.hash)?location.hash:'';
  location.replace(target+(user.role==='admin'&&search.get('sample')==='1'?'?sample=1':'')+fragment);
}
function show(mode,user){
  const [title,intro,action]=modes[mode];
  document.title=title+' · Hoora';
  $('h1').textContent=title;
  $('#intro').textContent=intro;
  $('#help').textContent=mode==='login'?'Forgot your password? Contact your admin.':'Use 12 to 128 characters.';
  $('#error').textContent='';
  $('#sign-out').hidden=mode!=='password';
  username.value=user?.username||(mode==='setup'?'admin':'');
  username.readOnly=mode!=='login';
  $('#fields').innerHTML=mode==='login'?secret('password','Password',false):
    (mode==='password'?secret('currentPassword','Temporary password',false):'')+
    secret('password',mode==='setup'?'Admin password':'New password',true)+secret('repeat','Confirm password',true);
  submit.textContent=action;
  form.hidden=false;
  (username.readOnly?$('#fields input'):username).focus();
  form.onsubmit=async event=>{
    event.preventDefault();
    if(submit.disabled)return;
    const {username,password,currentPassword,repeat}=Object.fromEntries(new FormData(form));
    if(mode!=='login'&&repeat!==password){
      $('#error').textContent='Passwords do not match.';
      return;
    }
    submit.disabled=true;
    $('#error').textContent='';
    try{
      const result=await auth(mode,{username,password,currentPassword});
      form.reset();
      sessionChanged();
      if(result.user.mustChange)show('password',result.user);
      else openWorkspace(result.user);
    }catch(error){
      if(error.status===409||mode==='password'&&error.status===401&&error.message==='Sign in to continue.')return location.reload();
      $('#error').textContent=error.message;
    }finally{submit.disabled=false}
  };
}
$('#fields').onclick=e=>{
  const button=e.target.closest('button');
  if(!button)return;
  const input=button.previousElementSibling;
  input.type=input.type==='password'?'text':'password';
  button.textContent=input.type==='password'?'Show':'Hide';
  button.setAttribute('aria-label',button.textContent+' '+input.closest('.secret').previousElementSibling.textContent.toLowerCase());
};
$('#sign-out').onclick=async()=>{
  try{await auth('logout',{});sessionChanged();location.reload()}
  catch(error){$('#error').textContent=error.message}
};
try{
  const {user,setup}=await auth('session');
  if(user&&!user.mustChange)openWorkspace(user);
  else show(setup?'setup':user?'password':'login',user);
}catch(error){$('#intro').textContent='Could not open your workspace. Refresh to try again.'}
