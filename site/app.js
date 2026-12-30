'use strict';
const $=selector=>document.querySelector(selector);
const $$=selector=>[...document.querySelectorAll(selector)];
const icon=id=>`<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPaths[id]}"/></svg>`;
$$('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));

const money=value=>'₹'+value.toLocaleString('en-IN');
const modal=$('#modal'), screen=$('#dialog-body'), actions=$('#dialog-actions');
const form=$('#business'), search=$('#search'), menu=$('#main-nav');
const selected=new Set();
const categoriesMenu=$('#categories');
let galleryIndex, currentView;
const countText=()=>selected.size+(selected.size===1?' product':' products');
const items=()=>catalogue.filter(p=>selected.has(p.id));
const get=id=>products.find(p=>p.id===id);
const units=(p,n)=>n+' '+p.unit+(n===1?'':'s');
const pack=p=>`<img class="packshot" data-sku="${p.id}" alt="${p.name} · ${p.pack}" src="assets/products/${p.id}.${p.ext}" loading="lazy">`;
const margin=p=>`<span class="margin">${icon('trend')}${p.margin}% margin</span>`;
const normalise=value=>value.trim().toLowerCase().replaceAll('microfibre','microfiber').replace(/[,–-]/g,'');
const groupNames=Object.keys(categories);
categoriesMenu.innerHTML=groupNames.map((name,i)=>`<option value="${name}">${i?name:'All categories'}</option>`).join('');

// Photos and prices use the same product IDs, even when the table is filtered.
const slides=$('#product-slides'), prev=$('#slide-prev'), next=$('#slide-next');
slides.innerHTML=catalogue.map(p=>`
  <li>
    <a href="#product-${p.id}" data-margin="${p.id}" aria-label="See margin for ${p.name}">
      <span class="slide-photo">${pack(p)}</span>
      <strong>${p.name}</strong>
      <span class="margin-link">See margin ${icon('down')}</span>
    </a>
  </li>`).join('');

function slidePosition(){
  const width=slides.firstElementChild.getBoundingClientRect().width||1;
  const perView=Math.min(catalogue.length,Math.max(1,Math.round(slides.clientWidth/width)));
  const start=Math.max(0,Math.min(catalogue.length-perView,Math.round(slides.scrollLeft/width)));
  return {width,perView,start};
}
function updateSlider(){
  const {start,perView}=slidePosition();
  const end=Math.min(start+perView,catalogue.length);
  prev.disabled=slides.scrollLeft<1;
  next.disabled=slides.scrollLeft+slides.clientWidth>=slides.scrollWidth-1;
  const label=`${start+1}–${end} / ${catalogue.length}`;
  if($('#slide-range').textContent!==label)$('#slide-range').textContent=label;
}
function moveSlides(direction){
  const {width,start,perView}=slidePosition();
  slides.scrollTo({left:(start+direction*perView)*width});
}
prev.addEventListener('click',()=>moveSlides(-1));
next.addEventListener('click',()=>moveSlides(1));
slides.addEventListener('scroll',updateSlider,{passive:true});
new ResizeObserver(updateSlider).observe(slides);
slides.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
  event.preventDefault();
  const item=event.target.closest('li');
  const adjacent=event.key==='ArrowLeft'?item?.previousElementSibling:item?.nextElementSibling;
  adjacent?.querySelector('a').focus();
});
slides.addEventListener('click',event=>{
  const link=event.target.closest('[data-margin]');
  if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  const p=get(link.dataset.margin);
  if(!$(link.hash))selectCategory(groupNames[0]);
  $('#live').textContent=`${p.name}, ${p.margin}% margin at MRP. Wholesale ${money(p.price)}, MRP ${money(p.mrp)}.`;
});

function renderCatalogue(){
  const query=normalise(search.value), category=categoriesMenu.value;
  const matches=catalogue.filter(p=>{
    if(category!==groupNames[0]&&!p.groups.includes(category))return false;
    const text=normalise([p.name,p.sku,p.pack,...p.groups,p.description].join(' '));
    return query.split(/\s+/).every(word=>text.includes(word));
  });
  if(query||category!==groupNames[0])$('#live').textContent=matches.length+(matches.length===1?' matching product':' matching products');
  $('#no-matches').hidden=matches.length!==0;
  $('.price-list').hidden=!matches.length;
  $('#products').innerHTML=matches.map(p=>`
    <tr id="product-${p.id}" tabindex="-1">
      <th scope="row">
        <button class="product-link" data-detail="${p.id}" aria-label="View ${p.name} details" aria-haspopup="dialog">
          <span class="thumb">${pack(p)}</span>
          <span class="title-wrap">
            <strong>${p.name}</strong>
            <span class="product-code">${p.sku}</span>
            <span class="mobile-spec">${p.pack} · Min. ${p.min}</span>
          </span>
        </button>
      </th>
      <td class="col-category">${p.groups[0]}</td>
      <td class="col-pack">${p.pack}</td>
      <td class="col-min">${units(p,p.min)}</td>
      <td class="col-rate">
        <strong>${money(p.price)}</strong>
        <span class="mobile-mrp">MRP ${money(p.mrp)}</span>
        <span class="mobile-margin">${p.margin}% margin</span>
      </td>
      <td class="col-mrp">${money(p.mrp)}</td>
      <td class="col-margin">${p.margin}%</td>
      <td class="col-pick">
        <label class="pick">
          <input type="checkbox" data-pick="${p.id}" aria-label="Select ${p.name}" ${selected.has(p.id)?'checked':''}>
          <span>${icon('check')}</span>
        </label>
      </td>
    </tr>`).join('');
}
function updateSelection(){
  const hasSelection=selected.size>0;
  $('#enquiry-bar').hidden=!hasSelection;
  $('#bar-count').textContent=countText()+' selected';
  $('#header-enquire').href=hasSelection?'#enquire':'#prices';
  $('#edit-selection').textContent=hasSelection?'Edit selection':'Choose products';
  $('#selection-summary').innerHTML=hasSelection?
    `<strong>${countText()} selected</strong><p>${items().map(p=>p.name).join(' · ')}</p>`:'';
  $('#send-otp').innerHTML=hasSelection?'Send OTP '+icon('right'):'Choose products '+icon('up');
  $('#send-otp').formNoValidate=!hasSelection;
}
function setPicked(p,value){
  if(form.hidden){form.hidden=false;$('#receipt').hidden=true}
  if(value)selected.add(p.id);
  else selected.delete(p.id);
  const box=$('[data-pick="'+p.id+'"]');
  if(box)box.checked=value;
  updateSelection();
  if(box&&value&&box.getBoundingClientRect().bottom>$('#enquiry-bar').getBoundingClientRect().top){
    box.scrollIntoView({block:'nearest'});
  }
  $('#live').textContent=p.name+(value?' selected. ':' removed. ')+countText()+' selected.';
}
$('#products').addEventListener('change',e=>{
  if(e.target.dataset.pick)setPicked(get(e.target.dataset.pick),e.target.checked);
});
function selectCategory(label){
  categoriesMenu.value=label;
  search.value='';
  renderCatalogue();
}
$$('.hero [data-range]').forEach(link=>link.addEventListener('click',event=>{
  if(!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey)selectCategory(link.dataset.range);
}));
categoriesMenu.addEventListener('change',renderCatalogue);
search.addEventListener('input',renderCatalogue);
$('#edit-selection').addEventListener('click',()=>selectCategory(groupNames[0]));
function display(title,view,body,buttons='',className=''){
  currentView=view;
  modal.className=className;
  $('#modal-title').textContent=title;
  screen.innerHTML=body;
  actions.innerHTML=buttons;
  if(!modal.open)modal.showModal();
  screen.scrollTop=0;
}
const linkCatalogue=`<button class="btn primary" data-browse>Browse products ${icon('down')}</button>`;
function showGuide(){
  display('How it works','guide','<div class="instructions">'+[
    ['Browse the catalogue','Choose See margin under a photo to jump to its wholesale price, MRP and margin. In the list, tap a product name for details.'],
    ['Select products','Tick the products you want to discuss. Your selection stays with you as you search or switch categories. Choose Enquire now to continue.'],
    ['Verify your mobile','Enter your business details and verify your number with an OTP. The team can then confirm rates and delivery. No payment is required.']
  ].map(([t,d],i)=>`<article><span>${i+1}</span><div><h3>${t}</h3><p class="dialog-copy">${d}</p></div></article>`).join('')+'</div>',linkCatalogue);
}
function detail(p){
  display(p.name,'detail',`
    <div class="product-pic detail-shot">${pack(p)}${margin(p)}</div>
    <p class="dialog-copy">${p.description}</p>
    <dl class="detail-grid">
      <div><dt>Wholesale / ${p.unit}</dt><dd>${money(p.price)}</dd></div>
      <div><dt>MRP / ${p.unit}</dt><dd>${money(p.mrp)}</dd></div>
      <div><dt>Pack size</dt><dd>${p.pack}</dd></div>
      <div><dt>Minimum order</dt><dd>${units(p,p.min)}</dd></div>
    </dl>
    <p class="small-note">Sample SKU ${p.sku} · Rates include GST. Margin assumes sale at MRP, before costs.</p>`,
    `<button class="btn ${selected.has(p.id)?'outline':'primary'}" data-toggle="${p.id}">${selected.has(p.id)?'Deselect product':'Select for enquiry'}</button>`);
}

$('#warehouse-images').innerHTML=warehousePhotos.slice(0,3).map(([url,title,description],i)=>`<button class="shot" data-gallery="warehouse" data-index="${i}" aria-label="Enlarge ${title}">
    <img loading="lazy" src="assets/${url}.jpg" alt="${description}"><span>${title} ${icon('expand')}</span></button>`).join('');
function photo(i){
  const all=warehousePhotos;
  galleryIndex=(i+all.length)%all.length;
  const [url,title,alt]=all[galleryIndex];
  display(title,'photos',`<img src="assets/${url}.jpg" alt="${alt}">`,`<div class="between">
      <button aria-label="Previous photo" data-shift="-1" class="icon-btn">${icon('left')}</button>
      <span>Inside the warehouse · ${galleryIndex+1} / ${all.length}</span>
      <button aria-label="Next photo" data-shift="1" class="icon-btn">${icon('right')}</button>
    </div>`,'lightbox');
}
function initMediaSlider(){
  const viewport=$('#media-window'), track=$('.media-track'), logos=$('.media-logos');
  const toggle=$('#media-toggle'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
  // Keep enough copies to fill wide screens as one complete set moves out of view.
  for(let i=0;i<2;i++){
    const copy=logos.cloneNode(true);
    copy.setAttribute('aria-hidden','true');
    track.append(copy);
  }
  const duration=24000;
  const motion=track.animate(
    [{transform:'translateX(0)'},{transform:'translateX(calc(-100% / 3))'}],
    {duration,iterations:Infinity}
  );
  let paused=reduced.matches, hovering=false, visible=false, drag;
  function sync(){
    if(paused||hovering||drag||!visible)motion.pause();
    else motion.play();
  }
  function setPaused(value){
    paused=value;
    toggle.innerHTML=icon(paused?'play':'pause');
    toggle.setAttribute('aria-label',paused?'Play media slider':'Pause media slider');
    toggle.classList.toggle('paused',paused);
    sync();
  }
  function seek(time){
    motion.currentTime=((time%duration)+duration)%duration;
  }
  setPaused(paused);
  toggle.hidden=false;
  toggle.onclick=()=>setPaused(!paused);
  toggle.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
    event.preventDefault();
    setPaused(true);
    seek(motion.currentTime+(event.key==='ArrowLeft'?-1:1)*duration/logos.children.length);
  });
  reduced.addEventListener('change',e=>setPaused(e.matches));
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(viewport);
  viewport.addEventListener('pointerenter',e=>{hovering=e.pointerType==='mouse';sync()});
  viewport.addEventListener('pointerleave',()=>{hovering=false;sync()});
  viewport.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    drag={x:e.clientX,time:motion.currentTime,width:logos.getBoundingClientRect().width};
    viewport.setPointerCapture(e.pointerId);
    sync();
  });
  viewport.addEventListener('pointermove',e=>{
    if(drag&&e.isPrimary)seek(drag.time+(drag.x-e.clientX)*duration/drag.width);
  });
  viewport.addEventListener('lostpointercapture',()=>{drag=null;sync()});
}
initMediaSlider();

function toggleMenu(value){
  menu.classList.toggle('open',value);
  const btn=$('#hamburger');
  btn.setAttribute('aria-expanded',String(value));
  btn.setAttribute('aria-label',value?'Close menu':'Open menu');
  btn.innerHTML=icon(value?'x':'menu');
}
$('#hamburger').onclick=()=>toggleMenu(!menu.classList.contains('open'));
function goTo(id){
  if(modal.open)modal.close();
  $('#'+id).scrollIntoView({block:'start'});
}
// A single reference line keeps the short media strip from activating adjacent links.
const sections=$$('#main-nav a').map(link=>({link,section:$(link.hash)}));
function updateNav(){
  const y=Math.max(innerHeight*.42,$('.header').offsetHeight+1);
  const current=sections.find(({section})=>{
    const box=section.getBoundingClientRect();
    return box.top<=y&&box.bottom>y;
  });
  sections.forEach(item=>item.link.classList.toggle('active',item===current));
}
window.addEventListener('scroll',updateNav,{passive:true});
window.addEventListener('resize',updateNav);
window.addEventListener('load',updateNav);

document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&menu.classList.contains('open'))toggleMenu(false);
  if(modal.open&&currentView==='photos'&&['ArrowLeft','ArrowRight'].includes(e.key))photo(galleryIndex+(e.key==='ArrowLeft'?-1:1));
});
modal.addEventListener('click',e=>{if(e.target===modal)modal.close()});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(menu.classList.contains('open') && b!==$('#hamburger'))toggleMenu(false);
  if(!b)return;
  const d=b.dataset;
  if(d.open==='guide')showGuide();
  else if('close' in d)modal.close();
  else if('browse' in d)goTo('catalogue');
  else if(d.gallery)photo(Number(d.index));
  else if(d.shift)photo(galleryIndex+Number(d.shift));
  else if('reset' in d)selectCategory(groupNames[0]);
  else if(d.detail)detail(get(d.detail));
  else if(d.toggle){
    modal.close();
    setPicked(get(d.toggle),!selected.has(d.toggle));
  }
  else if('clear' in d){
    selected.clear();
    $$('#products input:checked').forEach(input=>input.checked=false);
    updateSelection();
    $('#live').textContent='Selection cleared';
    if(!e.detail)search.focus();
  }
  else if('resend' in d)verify(true);
  else if('edit' in d){modal.close();form.elements.phone.focus()}
  else if('again' in d){
    $('#receipt').hidden=true;
    form.hidden=false;
    selectCategory(groupNames[0]);
    goTo('catalogue');
  }
});

$('#fill-example').onclick=()=>{
  const sample={name:'Aarav Shah',company:'Example Auto Care',pin:'440001',phone:'9000000000'};
  Object.entries(sample).forEach(([key,value])=>form.elements[key].value=value);
};
form.addEventListener('submit',e=>{
  e.preventDefault();
  if(!selected.size){goTo('prices');return}
  verify(false);
});
let demoCode='246810';
function verify(resend){
  demoCode=resend&&demoCode==='246810'?'482610':'246810';
  const ending=form.elements.phone.value.slice(-4);
  display('Verify your mobile','otp',`<p class="dialog-copy">${countText()} · ${form.elements.role.value} enquiry</p>
    <p class="demo-code">Preview only. No SMS will be sent. ${resend?'New demo':'Demo'} code <strong>${demoCode}</strong></p>
    <form id="verify-demo" autocomplete="off">
      <label class="otp-label">OTP for +91 ••••••${ending}<input class="otp" id="otp" type="text" inputmode="numeric" maxlength="6" required placeholder="6 digits" aria-describedby="otp-error"></label>
      <p class="error" id="otp-error" role="alert"></p>
      <div class="between"><button type="button" class="text-link" data-edit>Change number</button><button type="button" class="text-link" data-resend>Resend demo OTP</button></div>
    </form>`,`<button class="btn primary" form="verify-demo">Verify &amp; submit enquiry ${icon('right')}</button>`);
  $('#otp').focus();
  $('#verify-demo').onsubmit=e=>{
    e.preventDefault();
    if($('#otp').value!==demoCode){
      $('#otp-error').textContent='Try again using the demo code shown above.';
      $('#otp').select();
      return;
    }
    $('#receipt').innerHTML=`<div class="done-icon">${icon('check')}</div><h3>Enquiry preview complete</h3>
      <p class="dialog-copy">In the live flow, the Hoora team would follow up about pricing and delivery. No enquiry was sent.</p>
      <ul class="done-items">${items().map(p=>`<li>${p.name} · ${p.pack}</li>`).join('')}</ul>
      <button class="btn dark" data-again>Start another enquiry ${icon('right')}</button>`;
    form.reset();form.hidden=true;$('#receipt').hidden=false;
    selected.clear();updateSelection();renderCatalogue();goTo('enquire');
  };
}
renderCatalogue();
updateSelection();
const requested=get(new URLSearchParams(location.search).get('product'));
if(requested){
  $('#product-'+requested.id).scrollIntoView({block:'center',behavior:'instant'});
  detail(requested);
}
