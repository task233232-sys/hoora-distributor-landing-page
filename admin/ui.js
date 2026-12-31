const icons={
  settings:'M10 3h4l.6 2.4 2 1.2 2.4-.7 2 3.5-1.8 1.7v2L21 15l-2 3.4-2.4-.8-2 1.2L14 21h-4l-.6-2.2-2-1.2-2.4.8L3 15l1.8-1.9v-2L3 9.4l2-3.5 2.4.7 2-1.2L10 3ZM15.3 12a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 1 1 6.6 0',
  database:'M4 6a8 3.5 0 1 0 16 0 8 3.5 0 1 0-16 0M4 6v12c0 4.6 16 4.6 16 0V6M4 12c0 4.6 16 4.6 16 0',
  people:'M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7M16 4a3.6 3.6 0 0 1 0 7m2 3a4 4 0 0 1 3 4v2',
  sheet:'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1M3 9h18M3 15h18M10 9v12',
  bars:'M4 20V10h3v10zM11 20V4h3v16zM18 20v-7h3v7z',
  calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M7 3v4m10-4v4M3 10h18M7 14h2m3 0h2m-7 3h2',
  caret:'m6 9 6 6 6-6',
  columns:'M3 5h18v14H3zM9 5v14m6-14v14',
  clock:'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18M12 7v5l3 2',
  funnel:'M3 5h18M6 12h12m-9 7h6',
  chat:'M5 18 3 21l5-1a9 9 0 1 0-3-2ZM8 9h8m-8 5h5',
  menu:'M3 6h18M3 12h18M3 18h18',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2zM3 17l5-5 4 4 4-6 5 6M8 8h.1',
  inbox:'M3 13l3-9h12l3 9v7H3zM3 13h5l2 3h4l2-3h5',
  tag:'M3 4h9l9 9-8 8-10-10zM8 8h.1',
  form:'M6 3h12q2 0 2 2v14q0 2-2 2H6q-2 0-2-2V5q0-2 2-2zM8 8h8M8 12h8M8 16h4',
  warehouse:'M3 21V8l9-5 9 5v13H3zM7 21V11h10v10M7 14h10M7 17h10',
  panel:'M3 4h18v16H3zM3 9h18M9 9v11',
  sliders:'M3 7h5m4 0h9M3 17h10m4 0h4M8 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  history:'M3 5v5h5M3.3 10a9 9 0 1 1 1 7M12 7v5l3 2',
  link:'M6 18 18 6M7 6h11v11',
  eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  hidden:'M3 3l18 18M9 5.5q7-2.5 13 6.5l-3 4M5 8l-3 4q6 9 14 6M9 10q-1 6 5 5',
  edit:'M4 16 16 4a3 3 0 0 1 4 4L8 20l-5 1zM14 6l4 4',
  chevron:'M9 5l7 7-7 7',arrow:'M4 12h16m-7-7 7 7-7 7',close:'M6 6l12 12M18 6 6 18',
  upload:'M12 15V3m-5 5 5-5 5 5M4 14v6h16v-6',
  download:'M12 3v12m5-5-5 5-5-5M4 16v5h16v-5',
  copy:'M9 9h12v12H9zM5 15H3V3h12v2',
  desktop:'M2 4h20v13H2zM8 21h8m-4-4v4',
  mobile:'M8 2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2V4q0-2 2-2zM11 18h2',
  save:'M4 3h13l4 4v14H3V3zM8 3v6h8V3M8 21v-7h8v7',
  refresh:'M4 9a8.5 8.5 0 0 1 15-3l2 3m0-6v6h-6M20 15a8.5 8.5 0 0 1-15 3l-2-3m0 6v-6h6',
  more:'M5 12h.1M12 12h.1M19 12h.1'
};
export function icon(name){
  const path=icons[name]||iconPaths[name]||icons.panel;
  return '<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="'+(name==='more'?3:1.8)+'" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="'+path+'"/></svg>';
}
export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const $=sel=>document.querySelector(sel);
export const money=n=>'₹'+Number(n).toLocaleString('en-IN');
export const date=iso=>iso?new Date(iso).toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'}):'Initial version';
export const action=(label,name,attr,cls='icon-btn')=>'<button type="button" class="'+cls+'" '+attr+' aria-label="'+esc(label)+'" title="'+esc(label)+'">'+icon(name)+'</button>';
export function toast(msg,error=false){
  const el=document.createElement('div');
  el.className='notice'+(error?' error':'');
  el.textContent=msg;
  const container=document.querySelector('dialog[open]:last-of-type')||document.querySelector('dialog[open]')||$('#notices');
  container.append(el);
  if(container.tagName==='DIALOG'&&!error)$('#notices').append(el);
  setTimeout(()=>el.remove(),error?6500:3000);
}
export function confirm(title,body,label='Continue'){
  const d=$('#confirm');
  d.innerHTML='<form method="dialog"><h2 id="confirm-title">'+esc(title)+'</h2><p>'+esc(body)+'</p><div class="modal-actions"><button class="btn" value="cancel" autofocus>Cancel</button><button class="btn '+(/delete|remove|discard/i.test(label)?'danger':'primary')+'" value="ok">'+esc(label)+'</button></div></form>';
  d.returnValue='cancel';d.showModal();
  return new Promise(resolve=>d.addEventListener('close',()=>resolve(d.returnValue==='ok'),{once:true}));
}
export function drawer(title,html,submitLabel,submit){
  const d=$('#drawer');
  d.innerHTML='<form><header><h2 id="drawer-title">'+esc(title)+'</h2>'+action('Close','close','data-close')+'</header><div class="drawer-fields">'+html+'</div><footer class="modal-actions"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn primary">'+esc(submitLabel)+'</button></footer></form>';
  const form=d.querySelector('form');
  let dirty=false;
  form.oninput=()=>dirty=true;
  async function cancel(e){
    e.preventDefault();
    if(!form.querySelector('[type=submit]').disabled&&(!dirty||await confirm('Discard changes?','Your edits in this panel will be lost.','Discard')))d.close();
  }
  d.oncancel=cancel;
  form.querySelectorAll('[data-close]').forEach(b=>b.onclick=cancel);
  form.onsubmit=async e=>{
    e.preventDefault();
    const button=form.querySelector('[type=submit]');
    if(button.disabled)return;
    button.disabled=true;
    try{if(await submit(form))d.close()}
    catch(error){toast(error.message,true)}
    finally{button.disabled=false}
  };
  d.showModal();
  return form;
}
export async function api(route,payload){
  const options={headers:{'X-Hoora-Admin':'1'}};
  if(payload!==undefined){
    const file=payload instanceof Blob;
    options.headers['Content-Type']=file?payload.type:'application/json';
    options.method='POST';
    options.body=file?payload:JSON.stringify(payload);
  }
  const res=await fetch('/api/'+route,options);
  const data=await res.json();
  if(!res.ok)throw new Error(res.status===409?'A newer draft exists. Reload before editing again.':data.errors?.[0]||data.error||'Unable to save changes.');
  return data;
}
export async function upload(file){
  if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5242880)throw new Error('Choose a JPG, PNG or WebP image up to 5 MB.');
  return (await api('upload',file)).path;
}
export function download(filename,data,mime){
  const a=document.createElement('a');
  const url=URL.createObjectURL(new Blob([data],{type:mime}));
  a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
