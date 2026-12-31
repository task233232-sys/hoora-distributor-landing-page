import {icon,action,esc} from './ui.js';
import {benefitIcons} from '/validate.js';
const prototypes={
  'hero.benefits':{accent:'',text:'',icon:'check'}, 'hero.steps':{title:'',text:''},
  'media.items':{name:'',image:'',center:0,url:''}, 'warehouse.photos':{image:'',title:'',alt:''},
  'faq.items':{question:'',answer:''}
};
const imageTypes='image/jpeg,image/png,image/webp';
export function renderEditor(root,ui,page,status){
  let data=structuredClone(ui.content), uploading=false;
  const get=path=>path.split('.').reduce((obj,key)=>obj[key],data);
  function set(path,val){
    const parts=path.split('.'),last=parts.pop();
    parts.reduce((obj,key)=>obj[key],data)[last]=val;
  }
  const dirty=()=>uploading||JSON.stringify(data)!==JSON.stringify(ui.content);
  const card=(title,content,hint='')=>`<section class="card pad settings"><h2>${title}</h2>${hint?`<p class="hint">${hint}</p>`:''}${content}</section>`;
  const pair=(...items)=>`<div class="pair">${items.join('')}</div>`;
  function field(path,label,max=50,type='text',optional=false){
    const value=esc(get(path)), attr=`data-bind="${path}" ${optional?'':'required'}`;
    let control;
    if(type==='textarea')control=`<textarea ${attr} rows="3" maxlength="${max}">${value}</textarea>`;
    else if(type==='number')control=`<input type="number" ${attr} min="${path==='media.speed'?5:1}" max="${max}" step="${path==='catalogue.speed'?0.1:1}" value="${value}">`;
    else control=`<input type="${type}" ${attr} maxlength="${max}" value="${value}">`;
    return `<label class="field">${esc(label)}${control}</label>`;
  }
  function toggle(path,label,locked=false){
    return `<label class="toggle-line">${esc(label)}<input class="switch" type="checkbox" role="switch" data-bind="${path}" ${get(path)?'checked':''} ${locked?'disabled':''}></label>`;
  }
  function picture(path,label,style=''){
    const src=get(path);
    const center=path.startsWith('media.')?get(path.replace('.image','.center')):0;
    const visual=src?`<img alt="${esc(label)}" src="/${esc(src)}">`:center?`<span class="sprite" style="--center:${center}"></span>`:icon('image');
    return `<div class="picture ${style}"><div>${visual}</div><label class="btn">${icon('upload')}${src||center?'Replace':'Upload'} ${label}<input class="file-pick" type="file" accept="${imageTypes}" data-picture="${path}" aria-label="Upload ${label}"></label></div>`;
  }
  function repeat(path,title,render,addLabel,tip='',max=30){
    const rows=get(path);
    const list=rows.map((item,index)=>{
      const base=path+'.'+index;
      const move=(key,i,label,disabled)=>action(label+' '+(index+1),i,`data-row="${base}" data-move="${key}" ${disabled?'disabled':''}`);
      return `<div class="repeat-row" data-row-id="${base}"><div class="repeat-head"><b>${esc(title)} ${index+1}</b>${move('up','up','Move up',!index)}${move('down','down','Move down',index===rows.length-1)}${move('delete','trash','Remove',rows.length===1)}</div>${render(base,item)}</div>`;
    }).join('');
    return `${tip?`<p class="hint">${tip}</p>`:''}<div class="repeat-list">${list}</div><button type="button" class="btn" data-add="${path}" ${rows.length>=max?'disabled':''}>${icon('plus')}${addLabel}</button>`;
  }
  function hero(){
    const peak=Math.max(...data.products.filter(p=>p.active).map(p=>Math.round((1-p.price/p.mrp)*100)));
    return card('Retailer offer',toggle('sections.hero','Show hero banner')+
      pair(field('hero.highlight','Highlighted offer',34),field('hero.audience','Audience',32))+
      pair(field('hero.lead','Opening line',35),field('hero.subtitle','Product line',52))+
      pair(field('hero.margin','Advertised margin (%)',100,'number'),field('hero.marginLabel','Margin label',18))+
      `<p class="hint">Highest margin in the active catalogue is ${peak}% at MRP.</p>`+
      pair(field('hero.investmentLabel','Investment label',35),field('hero.investment','Starting investment (₹)',99999999,'number'))+
      pair(field('hero.button','Main button',40),field('hero.howLabel','Guide button',26))+
      toggle('hero.animate','Animate the highlighted offer'))+
      card('Hero image',picture('hero.image','image','hero-img')+field('hero.alt','Image description',350,'textarea'),'Use a 3:2 landscape photo. Keep all products inside the edges.')+
      card('Retailer benefits',repeat('hero.benefits','Benefit',(base,item)=>
        `<div class="benefit"><label class="field">Icon<select data-bind="${base}.icon">${benefitIcons.map(name=>`<option ${item.icon===name?'selected':''}>${name}</option>`).join('')}</select></label>${field(base+'.accent','Highlight',25)}${field(base+'.text','Following text',32,'text',true)}</div>`,'Add benefit','',8))+
      card('How it works',repeat('hero.steps','Step',base=>field(base+'.title','Title',80)+field(base+'.text','Instructions',600,'textarea'),'Add step','Shown when visitors open the desktop guide.',10));
  }
  function warehouse(){
    return card('Warehouse gallery',toggle('sections.warehouse','Show warehouse section')+field('warehouse.label','Section label',50)+field('warehouse.title','Heading',95))+
      card('Gallery order',repeat('warehouse.photos','Photo',base=>`<div class="photo-row">${picture(base+'.image','photo')}<div>${field(base+'.title','Caption',80)}${field(base+'.alt','Image description',350)}</div></div>`,'Add photo','The first three photos appear on the page. Tap a photo to open the full gallery.'));
  }
  function trust(){
    return card('Trust figures',toggle('sections.trust','Show trust figures')+data.trust.map((_,i)=>pair(field('trust.'+i+'.label','Label '+(i+1),44),field('trust.'+i+'.value','Value '+(i+1),34))).join(''),'Use figures and media references you can verify.')+
      card('Media coverage',toggle('sections.media','Show media logos')+field('media.speed','Seconds per loop',120,'number')+
      repeat('media.items','Publication',(base,i)=>`<div class="photo-row">${picture(base+'.image','logo','press-img')}<div>${field(base+'.name','Publication name',60)}${field(base+'.url','Article URL (optional)',1500,'url',true)}</div></div>`,'Add publication','Use a white logo on a transparent background. Article links must use HTTPS.'));
  }
  function faq(){
    return card('Frequently asked questions',toggle('sections.faq','Show FAQs')+field('faq.label','Section label',45)+field('faq.title','Heading',80))+
      card('Questions',repeat('faq.items','FAQ',base=>field(base+'.question','Question',180)+field(base+'.answer','Answer',1500,'textarea'),'Add question','',40));
  }
  function range(){
    return card('Price list',field('catalogue.title','Price table heading',70)+toggle('catalogue.animateMargin','Animate margin in product details')+
      `<button type="button" class="btn" data-products>${icon('box')}Edit prices by product</button>`,'Margins are calculated from the wholesale price and MRP for each product.')+
      card('Product carousel',toggle('sections.range','Show the carousel')+pair(field('catalogue.rangeTitle','Heading',70),field('catalogue.linkLabel','Product link',25))+
      toggle('catalogue.auto','Scroll automatically')+field('catalogue.speed','Seconds per product',20,'number'),'The carousel follows the catalogue order. Hover or touch to pause.');
  }
  function form(){
    return card('Enquiry form',pair(field('form.title','Section heading',45),field('form.heading','Form heading',48))+
      pair(field('form.headerButton','Enquiry button',24),field('form.button','OTP button',35))+
      pair(field('form.choose','Choose products link',30),field('form.edit','Edit selection link',30))+
      field('form.submit','Verification button',48))+
      card('Store details',data.form.fields.map((f,i)=>{
        const base='form.fields.'+i, locked=['name','phone'].includes(f.key);
        return `<div class="repeat-row">${pair(field(base+'.label','Field name',35),field(base+'.placeholder','Placeholder',50))}<div class="field-opts">${toggle(base+'.visible','Visible',locked)}${toggle(base+'.required','Required',locked||!f.visible)}</div></div>`;
      }).join(''),'Full name and mobile number are required. You can hide the store name and PIN code.')+
      card('Website enquiries',toggle('form.capture','Save test enquiries to Sales CRM')+`<p class="hint">After publishing, the <a href="/#prices" target="_blank" rel="noopener">local landing page</a> on port 8041 saves to your selected <a href="#storage">lead storage</a>. Draft previews and static copies skip collection. Use fictional details only.</p>`,'The OTP is simulated. No SMS or notification goes to the sales team.');
  }
  function brand(){
    return card('Brand identity',picture('brand.logo','logo','brand-img')+`<div class="color-picker">${field('brand.accent','Accent colour',7,'color')}<span>${esc(data.brand.accent.toUpperCase())}</span></div>`,'Choose a light accent for dark text and a wide, transparent logo.')+
      card('Page information',field('brand.title','Browser title',120)+field('brand.description','Page description',320,'textarea'))+
      card('Header navigation',pair(...Object.keys(data.brand.nav).map(k=>field('brand.nav.'+k,({warehouse:'Warehouse',catalogue:'Catalogue',media:'Media',faq:'FAQs'})[k],25))))+
      card('Contact details',pair(field('brand.email','Support email',150,'email'),field('brand.phone','Phone',28,'tel'))+field('brand.address','Location',130)+field('brand.addressUrl','Contact link',1500,'url'))+
      card('Legal links',field('brand.privacyUrl','Privacy policy URL',1500,'url')+field('brand.termsUrl','Terms URL',1500,'url')+field('brand.copyright','Copyright',140),'Use HTTPS links for contact and legal pages.');
  }
  const holder=document.createElement('form');
  holder.className='editor';
  root.append(holder);
  function draw(){
    holder.innerHTML=`${({hero,warehouse,trust,range,faq,brand,form})[page]()}<div class="save-bar"><p></p><button type="button" class="btn" data-revert>Cancel</button><button class="btn dark" type="submit">${icon('save')}Save draft</button></div>`;
    refresh();
  }
  function refresh(){
    const edited=dirty();
    holder.querySelector('.save-bar p').textContent=uploading?'Uploading image…':edited?'Unsaved edits':'Preview before publishing';
    holder.querySelectorAll('.save-bar button').forEach(b=>b.disabled=uploading||!edited);
    status();
  }
  holder.oninput=e=>{
    const el=e.target,path=el.dataset.bind;
    if(!path)return;
    set(path,el.type==='checkbox'?el.checked:el.type==='number'?el.valueAsNumber:el.value);
    if(el.type==='color')holder.querySelector('.color-picker span').textContent=el.value.toUpperCase();
    if(path.endsWith('.visible')){
      const k=path.replace('.visible','.required');
      const req=holder.querySelector(`[data-bind="${k}"]`);
      req.disabled=!el.checked;
      if(req.disabled){req.checked=false;set(k,false)}
    }
    refresh();
  };
  holder.onchange=async e=>{
    const path=e.target.dataset.picture,file=e.target.files?.[0];
    if(!path||!file||uploading)return;
    uploading=true;refresh();
    try{
      const src=await ui.upload(file);
      set(path,src);
      draw();
    }catch(err){ui.toast(err.message,true)}
    finally{uploading=false;refresh()}
  };
  holder.onclick=async e=>{
    const b=e.target.closest('button');if(!b||uploading)return;
    const {add,row,move}=b.dataset;
    if('products'in b.dataset)return ui.go('products');
    if('revert'in b.dataset){
      if(await ui.confirm('Discard unsaved edits?','Your saved draft will stay intact.','Discard edits')){data=structuredClone(ui.content);draw()}
      return;
    }
    let dest;
    if(add){
      const rows=get(add);
      rows.push({...prototypes[add]});dest=add+'.'+(rows.length-1);
    }else if(row){
      const path=row.slice(0,row.lastIndexOf('.')),i=Number(row.split('.').at(-1));
      const rows=get(path);
      if(move==='delete'){
        if(!await ui.confirm('Remove this item?','This change takes effect when published.','Remove'))return;
        rows.splice(i,1);
      }else{
        const index=i+(move==='up'?-1:1);
        rows.splice(index,0,...rows.splice(i,1));dest=path+'.'+index;
      }
    }else return;
    draw();
    if(dest){
      const el=holder.querySelector(`[data-row-id="${dest}"]`);
      el.scrollIntoView({block:'center'});
      el.querySelector('input:not([type=file]),textarea,select')?.focus({preventScroll:true});
    }
  };
  function read(){return !uploading&&holder.reportValidity()?structuredClone(data):null}
  holder.onsubmit=async e=>{
    e.preventDefault();const draft=read();if(!draft)return;
    if(await ui.save(draft))refresh();
  };
  draw();
  return {read,dirty};
}
