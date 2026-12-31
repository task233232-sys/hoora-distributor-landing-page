'use strict';
const modal=$('#modal'), screen=$('#dialog-body'), actions=$('#dialog-actions');
const form=$('#business'), search=$('#search'), menu=$('#main-nav');
const selected=new Set();
const categoriesMenu=$('#categories');
let galleryIndex, currentView;
const countText=()=>selected.size+(selected.size===1?' product':' products');
const items=()=>catalogue.filter(p=>selected.has(p.id));
const get=id=>catalogue.find(p=>p.id===id);
const units=(p,n)=>n+' '+p.unit+(n===1?'':'s');
const pack=p=>`<img class="packshot" data-sku="${p.id}" alt="${escapeText(p.name)} · ${escapeText(p.pack)}" src="${asset(p.image)}" loading="lazy">`;
const margin=p=>`<span class="margin">${icon('trend')}<strong>${p.margin}%</strong> margin</span>`;
const normalise=value=>value.trim().toLowerCase().replaceAll('microfibre','microfiber').replace(/[,–-]/g,'');
const groupNames=['All products',...content.categories];
categoriesMenu.innerHTML=groupNames.map((name,i)=>`<option value="${escapeText(name)}">${i?escapeText(name):'All categories'}</option>`).join('');

// Photos and prices use the same product IDs, even when the table is filtered.
const rangeSettings=content.catalogue;
const slides=$('#product-slides'), prev=$('#slide-prev'), next=$('#slide-next');
slides.innerHTML=catalogue.map(p=>`
  <li>
    <a href="#product-${p.id}" data-margin="${p.id}" aria-label="${escapeText(rangeSettings.linkLabel)} for ${escapeText(p.name)}">
      <span class="slide-photo">${pack(p)}</span>
      <strong>${escapeText(p.name)}</strong>
      <span class="margin-link">${escapeText(rangeSettings.linkLabel)} ${icon('down')}</span>
    </a>
  </li>`).join('');

function initProductSlider(){
  const showcase=slides.closest('.showcase'), range=$('#slide-range');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const cards=[...slides.children], count=cards.length, msPerCard=rangeSettings.speed*1000;
  slides.style.setProperty('--total',count);
  if(count<2){showcase.querySelector('.slider-controls').hidden=true;return}
  const wrap=value=>(value%count+count)%count;
  // Both ends have room for native swipes. Keep just the originals in the tab order.
  function duplicate(card){
    const copy=card.cloneNode(true);
    copy.setAttribute('aria-hidden','true');
    copy.querySelector('a').tabIndex=-1;
    return copy;
  }
  slides.prepend(...cards.map(duplicate));
  slides.append(...cards.map(duplicate));

  let width, perView, position=0, lastLeft=0, frame=0, lastTime=0, settle=0;
  let visible=false, hovering=false, touching=false;
  function updateRange(){
    const first=Math.round(position)%count+1, end=first+perView-1;
    const span=(a,b)=>a===b?String(a):a+'–'+b;
    const label=(end<=count?span(first,end):span(first,count)+', '+span(1,end-count))+' / '+count;
    if(range.textContent!==label)range.textContent=label;
  }
  function paint(){
    if(perView>=count){slides.scrollLeft=lastLeft=0;return}
    // Keep fractional progress independent of the browser's scroll pixel rounding.
    slides.scrollLeft=(count+position)*width;
    lastLeft=slides.scrollLeft;
    updateRange();
  }
  function tick(time){
    if(lastTime)position=wrap(position+Math.min(time-lastTime,64)/msPerCard);
    lastTime=time;
    paint();
    frame=requestAnimationFrame(tick);
  }
  function sync(){
    const running=rangeSettings.auto&&visible&&!document.hidden&&!reduced.matches&&!hovering&&!touching&&!settle
      &&perView<count&&!showcase.querySelector(':focus-visible');
    if(!running){
      cancelAnimationFrame(frame);
      frame=lastTime=0;
    }else if(!frame)frame=requestAnimationFrame(tick);
  }
  function measure(){
    width=cards[0].getBoundingClientRect().width;
    if(!width)return;
    perView=Math.round(slides.clientWidth/width);
    const fits=perView>=count;
    showcase.querySelector('.slider-controls').hidden=fits;
    slides.classList.toggle('fits',fits);
    if(fits)position=0;
    paint();
    sync();
  }
  // Wait for the user's swipe, trackpad momentum or arrow navigation to finish.
  function hold(){
    clearTimeout(settle);
    settle=setTimeout(()=>{settle=0;sync()},650);
    sync();
  }
  slides.addEventListener('scroll',()=>{
    if(!width||perView>=count||slides.scrollLeft===lastLeft)return;
    lastLeft=slides.scrollLeft;
    position=wrap(lastLeft/width-count);
    hold();
    if(lastLeft<width||lastLeft>slides.scrollWidth-slides.clientWidth-width)paint();
    else updateRange();
  },{passive:true});
  function move(direction){
    hold();
    paint();
    const left=(count+Math.round(position)+direction*perView)*width;
    slides.scrollTo({left,behavior:reduced.matches?'instant':'smooth'});
  }
  prev.addEventListener('click',()=>move(-1));
  next.addEventListener('click',()=>move(1));
  slides.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
    event.preventDefault();
    const index=cards.indexOf(event.target.closest('li'));
    cards[wrap(index+(event.key==='ArrowLeft'?-1:1))].querySelector('a').focus();
  });
  reduced.addEventListener('change',sync);
  showcase.addEventListener('pointerenter',event=>{hovering=event.pointerType==='mouse';sync()});
  showcase.addEventListener('pointerleave',()=>{hovering=false;sync()});
  // Browsers cancel pointer events as soon as a native swipe takes over.
  // Keep the strip still until the finger actually leaves the screen.
  showcase.addEventListener('touchstart',()=>{touching=true;sync()},{passive:true});
  function release(event){
    if(!event.targetTouches.length){touching=false;hold()}
  }
  showcase.addEventListener('touchend',release,{passive:true});
  showcase.addEventListener('touchcancel',release,{passive:true});
  showcase.addEventListener('focusin',sync);
  showcase.addEventListener('focusout',()=>queueMicrotask(sync));
  document.addEventListener('visibilitychange',sync);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(slides);
  new ResizeObserver(measure).observe(cards[0]);
  measure();
}
if(!$('.showcase').hidden)initProductSlider();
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
        <button class="product-link" data-detail="${p.id}" aria-label="View ${escapeText(p.name)} details" aria-describedby="spec-${p.id}" aria-haspopup="dialog">
          <span class="thumb">${pack(p)}</span>
          <span class="title-wrap">
            <strong>${escapeText(p.name)}</strong>
            <span class="product-code">${escapeText(p.sku)}</span>
            <span class="mobile-spec" id="spec-${p.id}"><span class="min-qty">Min qty ${p.min}</span> <span>${escapeText(p.pack)}</span></span>
          </span>
        </button>
      </th>
      <td class="col-category">${escapeText(p.groups[0])}</td>
      <td class="col-pack">${escapeText(p.pack)}</td>
      <td class="col-min"><span class="min-qty">${escapeText(units(p,p.min))}</span></td>
      <td class="col-rate">
        <strong>${money(p.price)}</strong>
        <span class="mobile-mrp">MRP ${money(p.mrp)}</span>
        <span class="mobile-margin profit-rate">${p.margin}% margin</span>
      </td>
      <td class="col-mrp">${money(p.mrp)}</td>
      <td class="col-margin"><span class="profit-rate">${p.margin}%</span></td>
      <td class="col-pick">
        <label class="pick">
          <input type="checkbox" data-pick="${p.id}" aria-label="Select ${escapeText(p.name)}" ${selected.has(p.id)?'checked':''}>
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
  $('#edit-selection').textContent=hasSelection?content.form.edit:content.form.choose;
  const names=items().map(p=>escapeText(p.name)).join(' · ');
  $('#selection-summary').innerHTML=selected.size>2
    ?`<details><summary>${countText()} selected</summary><p>${names}</p></details>`
    :names;
  actionLabel($('#send-otp'),hasSelection?content.form.button:content.form.choose,hasSelection?'right':'up');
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
  display(content.hero.howLabel,'guide','<div class="instructions">'+content.hero.steps
    .map(({title,text},i)=>`<article><span>${i+1}</span><div><h3>${escapeText(title)}</h3><p class="dialog-copy">${escapeText(text)}</p></div></article>`)
    .join('')+'</div>',linkCatalogue);
}
function detail(p){
  display(p.name,'detail',`
    <div class="product-pic detail-shot">${pack(p)}${margin(p)}</div>
    <p class="dialog-copy">${escapeText(p.description)}</p>
    <dl class="detail-grid">
      <div><dt>Wholesale / ${escapeText(p.unit)}</dt><dd>${money(p.price)}</dd></div>
      <div><dt>MRP / ${escapeText(p.unit)}</dt><dd>${money(p.mrp)}</dd></div>
      <div><dt>Pack size</dt><dd>${escapeText(p.pack)}</dd></div>
      <div><dt>Minimum order</dt><dd><span class="min-qty">${escapeText(units(p,p.min))}</span></dd></div>
    </dl>`,
    `<button class="btn ${selected.has(p.id)?'outline':'primary'}" data-toggle="${p.id}">${selected.has(p.id)?'Deselect product':'Select for enquiry'}</button>`);
}

if(!$('#warehouse').hidden){
  $('#warehouse-images').innerHTML=warehousePhotos.slice(0,3).map(({image,title,alt},i)=>
    `<button class="shot" data-gallery="warehouse" data-index="${i}" aria-label="Enlarge ${escapeText(title)}">
      <img loading="${i===0?'eager':'lazy'}" src="${asset(image)}" alt="${escapeText(alt)}">
      <span>${escapeText(title)} ${icon('expand')}</span>
    </button>`).join('');
}
function photo(i){
  const all=warehousePhotos;
  galleryIndex=(i+all.length)%all.length;
  const {image,title,alt}=all[galleryIndex];
  const controls=all.length<2?'':`<div class="between">
      <button aria-label="Previous photo" data-shift="-1" class="icon-btn">${icon('left')}</button>
      <span>Inside the warehouse · ${galleryIndex+1} / ${all.length}</span>
      <button aria-label="Next photo" data-shift="1" class="icon-btn">${icon('right')}</button>
    </div>`;
  display(title,'photos',`<img src="${asset(image)}" alt="${escapeText(alt)}">`,controls,'lightbox');
}
function initMediaSlider(){
  const viewport=$('#media-window'), track=$('.media-track'), logos=$('.media-logos');
  const toggle=$('#media-toggle'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
  if(logos.children.length===1){
    viewport.classList.add('single');
    return;
  }
  // Keep enough copies to fill wide screens as one complete set moves out of view.
  const sets=Math.max(3,1+Math.ceil(7/logos.children.length));
  for(let i=1;i<sets;i++){
    const copy=logos.cloneNode(true);
    copy.setAttribute('aria-hidden','true');
    copy.querySelectorAll('a').forEach(a=>a.tabIndex=-1);
    track.append(copy);
  }
  const duration=content.media.speed*1000;
  const motion=track.animate(
    [{transform:'translateX(0)'},{transform:`translateX(calc(-100% / ${sets}))`}],
    {duration,iterations:Infinity}
  );
  let paused=reduced.matches, hovering=false, visible=false, drag;
  function sync(){
    if(paused||hovering||drag||!visible||viewport.matches(':focus-within'))motion.pause();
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
  viewport.addEventListener('focusin',sync);
  viewport.addEventListener('focusout',()=>queueMicrotask(sync));
  viewport.addEventListener('dragstart',e=>e.preventDefault());
  viewport.addEventListener('pointerenter',e=>{hovering=e.pointerType==='mouse';sync()});
  viewport.addEventListener('pointerleave',()=>{hovering=false;sync()});
  viewport.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    drag={x:e.clientX,time:motion.currentTime,width:logos.getBoundingClientRect().width};
    if(!e.target.closest('a'))viewport.setPointerCapture(e.pointerId);
    sync();
  });
  viewport.addEventListener('pointermove',e=>{
    if(!drag||!e.isPrimary||Math.abs(drag.x-e.clientX)<5)return;
    if(!viewport.hasPointerCapture(e.pointerId))viewport.setPointerCapture(e.pointerId);
    seek(drag.time+(drag.x-e.clientX)*duration/drag.width);
  });
  for(const event of ['lostpointercapture','pointerup','pointercancel']){
    viewport.addEventListener(event,()=>{drag=null;sync()});
  }
}
if(!$('#media').hidden)initMediaSlider();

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
const sections=$$('#main-nav a:not([hidden])').map(link=>({link,section:$(link.hash)}));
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
modal.addEventListener('cancel',e=>{if(modal.ariaBusy==='true')e.preventDefault()});
modal.addEventListener('click',e=>{if(e.target===modal&&modal.ariaBusy!=='true')modal.close()});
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

form.addEventListener('submit',e=>{
  e.preventDefault();
  if(!selected.size){goTo('prices');return}
  verify(false);
});
// Only the local server can accept optional demo submissions. Never write leads from an admin draft or offline copy.
const localCapture=content.form.capture&&!previewRequested&&!window.HOORA_FILES
  &&['http://127.0.0.1:8041','http://localhost:8041'].includes(location.origin);
async function captureEnquiry(){
  const fields=new FormData(form);
  const payload=Object.fromEntries(['name','company','phone','pin'].map(key=>[key,String(fields.get(key)||'').trim()]));
  payload.products=items().map(p=>p.id);
  payload.source=(pageQuery.get('utm_source')||'').slice(0,200);
  payload.campaign=(pageQuery.get('utm_campaign')||'').slice(0,200);
  const result=await fetch('/api/enquiry',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(!result.ok)throw new Error('Enquiry could not be saved');
}
let demoCode='246810';
function verify(resend){
  demoCode=resend&&demoCode==='246810'?'482610':'246810';
  const ending=form.elements.phone.value.slice(-4);
  display('Verify your mobile','otp',`<p class="dialog-copy">${escapeText(content.form.title)} · ${countText()}</p>
    <p class="demo-code">Preview only. No SMS will be sent. ${localCapture?'Submitting saves these details in the CRM for testing. Use fictional details. ':''}${resend?'New demo':'Demo'} code <strong>${demoCode}</strong></p>
    <form id="verify-demo" autocomplete="off">
      <label class="otp-label">OTP for +91 ••••••${escapeText(ending)}<input class="otp" id="otp" type="text" inputmode="numeric" maxlength="6" required placeholder="6 digits" aria-describedby="otp-error"></label>
      <p class="error" id="otp-error" role="alert"></p>
      <div class="between"><button type="button" class="text-link" data-edit>Change number</button><button type="button" class="text-link" data-resend>Resend demo OTP</button></div>
    </form>`,`<button class="btn primary" form="verify-demo">${escapeText(content.form.submit)} ${icon('right')}</button>`);
  $('#otp').focus();
  $('#verify-demo').onsubmit=async e=>{
    e.preventDefault();
    if($('#otp').value!==demoCode){
      $('#otp-error').textContent='Try again using the demo code shown above.';
      $('#otp').select();
      return;
    }
    if(localCapture){
      if(modal.ariaBusy==='true')return;
      modal.ariaBusy='true';
      const controls=$$('#modal button, #modal input');
      controls.forEach(el=>el.disabled=true);
      try{
        await captureEnquiry();
      }catch{
        $('#otp-error').textContent='Unable to save this enquiry. Check the local server and try again.';
        return;
      }finally{
        modal.removeAttribute('aria-busy');
        controls.forEach(el=>el.disabled=false);
      }
    }
    const confirmation=localCapture?'Your test enquiry was saved in the CRM. No SMS was sent.':
      'In the live flow, the Hoora team would follow up about pricing and delivery. No enquiry was sent.';
    $('#receipt').innerHTML=`<div class="done-icon">${icon('check')}</div><h3>Enquiry preview complete</h3>
      <p class="dialog-copy">${confirmation}</p>
      <ul class="done-items">${items().map(p=>`<li>${escapeText(p.name)} · ${escapeText(p.pack)}</li>`).join('')}</ul>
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
