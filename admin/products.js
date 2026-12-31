import {csvRows} from './csv.js';
// Catalogue changes are made to a copy and only reach the storefront when published.
const rupees=n=>'₹'+n.toLocaleString('en-IN');
const margin=p=>Math.round((1-p.price/p.mrp)*100);
const productsLabel=n=>n+' product'+(n===1?'':'s');
const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
const fileLimit=5*1024*1024;

function move(list,from,to){
  list.splice(to,0,...list.splice(from,1));
}

function suggestSku(products){
  const used=new Set(products.map(p=>p.sku.toUpperCase()));
  let n=products.length+1;
  while(used.has('HR-'+String(n).padStart(3,'0')))n++;
  return 'HR-'+String(n).padStart(3,'0');
}

export function renderProducts(root,ui,mode='products',productId){
  const {esc,icon}=ui;
  const pane=document.createElement('section');
  pane.className='pc';
  root.replaceChildren(pane);
  const categories=mode==='categories';
  const search={query:'',category:'',status:'all'};
  let saving=false;
  const btn=(action,iconName,title,style='',attr='')=>`<button class="btn ${style}" type="button" data-do="${action}" ${attr}>${icon(iconName)}${title}</button>`;
  const tool=(action,iconName,title,attr='')=>`<button type="button" class="icon-btn" aria-label="${esc(title)}" title="${esc(title)}" data-do="${action}" ${attr}>${icon(iconName)}</button>`;
  const photo=p=>`<img class="pc-thumb" src="/${esc(p.image)}" alt="" loading="lazy">`;
  const selectOptions=(items,value)=>items.map(x=>`<option value="${esc(x)}"${x===value?' selected':''}>${esc(x)}</option>`).join('');
  const orderTools=(index,count,label)=>`<div class="pc-order-tools">${tool('up','up','Move '+label+' up',index===0?'disabled':'')}${tool('down','down','Move '+label+' down',index===count-1?'disabled':'')}</div>`;

  async function save(data,clearFilters=false){
    if(saving)return false;
    if(!data.products.some(p=>p.active)){
      ui.toast('Keep at least one product visible.',true);
      return false;
    }
    saving=true;
    try{
      if(!await ui.save(data))return false;
      if(clearFilters)Object.assign(search,{query:'',category:'',status:'all'});
      if(root.contains(pane))render();
      return true;
    }finally{ saving=false }
  }
  function productRow(p,index){
    return `<tr data-index="${index}">
      <th scope="row"><button data-do="edit" type="button" class="pc-name">${photo(p)}
        <span><b>${esc(p.name)}</b><small>${esc(p.sku)} <span>·</span> ${esc(p.pack)}</small></span>
      </button></th>
      <td class="pc-group"><span title="${esc(p.groups.join(', '))}">${esc(p.groups[0])}${p.groups.length>1?` <small>+${p.groups.length-1}</small>`:''}</span></td>
      <td class="pc-price"><b>${rupees(p.price)}</b><small>MRP ${rupees(p.mrp)}</small></td>
      <td class="pc-mrp">${rupees(p.mrp)}</td>
      <td class="pc-min"><span><i>Min </i>${p.min}</span></td>
      <td class="pc-margin"><span class="badge green">${margin(p)}%<i>&nbsp;margin</i></span></td>
      <td class="pc-active"><button type="button" role="switch" aria-checked="${p.active}" aria-label="Show ${esc(p.name)} on the landing page" title="${p.active?'Hide product':'Show product'}" data-do="toggle" class="pc-toggle"><span></span></button></td>
      <td class="pc-actions"><div>${tool('edit','edit','Edit '+p.name)}${tool('more','more','More actions for '+p.name,'aria-expanded="false" aria-controls="pc-menu"')}</div></td>
    </tr>`;
  }
  function filterRows(){
    const {products}=ui.content;
    const words=search.query.toLowerCase().trim().split(/\s+/);
    const results=products.flatMap((p,i)=>{
      if(search.category&&!p.groups.includes(search.category))return [];
      if(search.status!=='all'&&p.active!==(search.status==='visible'))return [];
      const text=[p.name,p.sku,p.pack,...p.groups].join(' ').toLowerCase();
      return words.every(word=>text.includes(word))?[productRow(p,i)]:[];
    });
    pane.querySelector('tbody').innerHTML=results.join('');
    pane.querySelector('.pc-empty').hidden=results.length>0;
    pane.querySelector('.pc-count').textContent=results.length===products.length?productsLabel(products.length):results.length+' of '+productsLabel(products.length);
    pane.querySelectorAll('[data-status]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.status===search.status)));
  }
  function render(){
    if(categories)return renderCategories();
    const {products,categories:groups}=ui.content;
    const active=products.filter(p=>p.active).length;
    pane.innerHTML=`
      <div class="pc-bar">
        <div class="pc-tabs" role="group" aria-label="Filter by visibility">
          ${[['all','All',products.length],['visible','Visible',active],['hidden','Hidden',products.length-active]].map(([key,name,n])=>
            `<button type="button" data-do="filter" data-status="${key}">${name} <span>${n}</span></button>`).join('')}
        </div>
        <div class="pc-tools">${btn('export','download','Export CSV')}${btn('import','upload','Import prices')}${btn('add','plus','Add product','primary')}</div>
      </div>
      <div class="card pc-card">
        <div class="pc-filters">
          <label class="pc-search">${icon('search')}<input type="search" placeholder="Search by product or SKU" aria-label="Search products or SKUs" value="${esc(search.query)}"></label>
          <select aria-label="Filter by category"><option value="">All categories</option>${selectOptions(groups,search.category)}</select>
          ${btn('reorder','up','Reorder','pc-reorder',products.length<2?'disabled':'')}
        </div>
        <table class="pc-table">
          <thead><tr><th scope="col">Product</th><th class="pc-group" scope="col">Category</th><th class="pc-price" scope="col">Wholesale</th><th class="pc-mrp" scope="col">MRP</th><th class="pc-min" scope="col">Min qty</th><th class="pc-margin" scope="col">Margin</th><th class="pc-active" scope="col">Visible</th><th class="pc-actions" scope="col" aria-label="Actions"></th></tr></thead>
          <tbody></tbody>
        </table>
        <div class="pc-empty" hidden>${icon('search')}<b>No matching products</b><button class="btn" type="button" data-do="reset">Clear filters</button></div>
        <div class="pc-foot"><span class="pc-count" role="status"></span><button data-do="categories" type="button">Manage categories ${icon('arrow')}</button></div>
      </div>
      <div class="pc-menu" id="pc-menu" popover="auto"></div>`;
    pane.querySelector('input[type=search]').oninput=e=>{search.query=e.target.value; filterRows()};
    pane.querySelector('.pc-filters select').onchange=e=>{search.category=e.target.value; filterRows()};
    filterRows();
  }

  function renderCategories(){
    const {products,categories:groups}=ui.content;
    pane.innerHTML=`
      <div class="pc-bar"><span class="subtle">Set the order of categories in the price filter.</span>${btn('add','plus','Add category','primary')}</div>
      <div class="card pc-card">
        ${groups.map((group,i)=>{
          const linked=products.filter(p=>p.groups.includes(group));
          return `<div class="pc-category-row" data-index="${i}">
            <span class="pc-index">${i+1}</span>
            <button class="pc-category-name" type="button" data-do="edit"><b>${esc(group)}</b><small>${productsLabel(linked.length)}</small></button>
            <div class="pc-samples">${linked.slice(0,3).map(photo).join('')}</div>
            ${orderTools(i,groups.length,group)}
            ${tool('edit','edit','Edit '+group)}
            ${tool('delete','trash','Delete '+group,groups.length===1?'disabled':'')}
          </div>`;
        }).join('')}
        <div class="pc-foot">${groups.length} ${groups.length===1?'category':'categories'}<button type="button" data-do="products">View products ${icon('arrow')}</button></div>
      </div>`;
  }

  function showMenu(trigger,index,p){
    const menu=pane.querySelector('#pc-menu');
    menu.dataset.index=index;
    menu.innerHTML=[
      p.active?btn('preview','eye','Preview product'):'',
      btn('duplicate','copy','Duplicate'),
      btn('first','up','Move to top','',index===0?'disabled':''),
      btn('delete','trash','Delete product','pc-delete')
    ].join('');
    menu.showPopover({source:trigger});
    trigger.setAttribute('aria-expanded','true');
    const rect=trigger.getBoundingClientRect();
    menu.style.left=Math.max(8,rect.right-menu.offsetWidth)+'px';
    menu.style.top=(rect.bottom+menu.offsetHeight+8>innerHeight?rect.top-menu.offsetHeight-4:rect.bottom+4)+'px';
    const dismiss=()=>{if(menu.matches(':popover-open'))menu.hidePopover()};
    window.addEventListener('scroll',dismiss,true);
    window.addEventListener('resize',dismiss);
    menu.onbeforetoggle=event=>{
      if(event.newState==='closed'){
        trigger.setAttribute('aria-expanded','false');
        window.removeEventListener('scroll',dismiss,true);
        window.removeEventListener('resize',dismiss);
      }
    };
    menu.querySelector('button').focus({preventScroll:true});
  }

  function reorder(){
    const order=[...ui.content.products];
    const form=ui.drawer('Product order',`
      <p class="hint">This order applies to both the photo carousel and the price list. Hidden products keep their place.</p>
      <div class="pc-order"></div>`,'Save order',()=>{
        const data=structuredClone(ui.content);
        data.products=order.map(p=>data.products.find(item=>item.id===p.id));
        return save(data);
      });
    const list=form.querySelector('.pc-order');
    const draw=()=>list.innerHTML=order.map((p,i)=>`<div data-index="${i}" class="pc-order-row">
      <span class="pc-index">${i+1}</span>${photo(p)}
      <span class="pc-order-name"><b>${esc(p.name)}</b><small>${esc(p.sku)}${p.active?'':' · Hidden'}</small></span>
      ${orderTools(i,order.length,p.name)}
    </div>`).join('');
    draw();
    list.onclick=e=>{
      const b=e.target.closest('button[data-do]');
      if(!b)return;
      const i=Number(b.closest('[data-index]').dataset.index);
      const target=i+(b.dataset.do==='up'?-1:1);
      move(order,i,target);
      form.dispatchEvent(new Event('input'));
      draw();
      const row=list.children[target];
      (row.querySelector('[data-do="'+b.dataset.do+'"]:enabled')||row.querySelector('button:enabled')).focus({preventScroll:true});
      row.scrollIntoView({block:'nearest'});
    };
  }

  function editCategory(index){
    const draft=structuredClone(ui.content);
    const old=draft.categories[index];
    const used=draft.products.filter(p=>p.groups.includes(old)).length;
    ui.drawer(old?'Edit category':'Add category',`
      <label class="field">Category name<input name="category" required maxlength="45" value="${esc(old||'')}" placeholder="e.g. Car care"></label>
      ${used?`<p class="hint">Renaming updates ${productsLabel(used)} automatically.</p>`:''}
      <p role="alert" class="pc-error"></p>`,old?'Save changes':'Add category',form=>{
        const name=form.elements.category.value.trim();
        const duplicate=draft.categories.some((c,i)=>i!==index&&same(c,name))||['all categories','all products'].includes(name.toLowerCase());
        if(!name||duplicate){
          form.querySelector('.pc-error').textContent=duplicate?'Choose a unique category name.':'Enter a category name.';
          return false;
        }
        const data=structuredClone(draft);
        if(old){
          data.categories[index]=name;
          data.products.forEach(p=>{p.groups=p.groups.map(c=>c===old?name:c)});
        }else data.categories.push(name);
        return save(data);
      });
  }
  async function deleteCategory(index){
    const data=structuredClone(ui.content);
    const [old]=data.categories.splice(index,1);
    if(!data.categories.length)return ui.toast('At least one category is required.');
    const linked=data.products.filter(p=>p.groups.includes(old));
    if(!linked.length){
      if(await ui.confirm('Delete category?','Remove “'+old+'” from the draft?','Delete category'))await save(data);
      return;
    }
    ui.drawer('Delete category',`
      <p>Choose a replacement for <b>${esc(old)}</b> on ${productsLabel(linked.length)}. All other category assignments are preserved.</p>
      <label class="field">Move products to<select name="replacement" required><option value="">Select category</option>${selectOptions(data.categories)}</select></label>`,
      'Move products and delete',form=>{
        const next=structuredClone(data);
        next.products.forEach(p=>{p.groups=[...new Set(p.groups.map(c=>c===old?form.elements.replacement.value:c))]});
        return save(next);
      });
  }

  function editProduct(index,duplicate=false){
    const {products,categories:groups}=ui.content;
    const original=products[index];
    const editing=!!original&&!duplicate;
    const p=original?structuredClone(original):{name:'',groups:[groups[0]],pack:'',unit:'unit',mrp:'',price:'',min:1,description:'',image:'',active:true};
    if(!editing){
      p.id='p-'+crypto.randomUUID();
      p.sku=suggestSku(products);
    }
    if(duplicate)p.name=(p.name.slice(0,83)+' (copy)');
    const cap=products.length+(editing?0:1);
    const text=(label,name,max,placeholder='')=>`<label class="field">${label}<input name="${name}" required maxlength="${max}" value="${esc(p[name])}" placeholder="${esc(placeholder)}"></label>`;
    const number=(label,name,value,max=99999999)=>`<label class="field">${label}<input name="${name}" required inputmode="numeric" type="number" min="1" max="${max}" step="1" value="${value}"></label>`;
    const photos=[...new Map(products.map(item=>[item.image,item])).values()];
    let pendingFile;
    const form=ui.drawer(editing?'Edit product':duplicate?'Duplicate product':'Add product',`
      <div class="pc-photo-row">
        <div class="pc-cover">${p.image?photo(p):icon('image')}</div>
        <div><label class="btn pc-upload">${icon('upload')} Upload photo<input type="file" name="photo" accept="image/png,image/jpeg,image/webp" aria-label="Upload photo"></label>
        <p class="hint">JPG, PNG or WebP up to 5 MB</p></div>
      </div>
      <details class="pc-library"><summary>Choose an existing photo</summary><div>${photos.map((item,i)=>`<button type="button" data-image="${i}" aria-label="Use photo of ${esc(item.name)}">${photo(item)}</button>`).join('')}</div></details>
      ${text('Product name','name',90,'e.g. Ceramic Wash')}
      <div class="pair">${text('SKU','sku',40)}${number('Display position','position',editing?index+1:cap,cap)}</div>
      <label class="field">Primary category<select name="primary">${selectOptions(groups,p.groups[0])}</select></label>
      ${groups.length>1?`<fieldset class="pc-groups"><legend>Additional categories</legend>${groups.map((group,i)=>`<label><input type="checkbox" name="extra" value="${i}" ${p.groups.slice(1).includes(group)?'checked':''}>${esc(group)}</label>`).join('')}</fieldset>`:''}
      <div class="pair">${text('Pack size','pack',45,'500 ml')}${text('Unit','unit',24,'bottle')}</div>
      <div class="pair">${number('Wholesale (₹)','price',p.price)}${number('MRP (₹)','mrp',p.mrp)}</div>
      <div class="pc-spread" aria-live="polite"></div>
      <div class="pair">${number('Min quantity','min',p.min,999999)}<label class="pc-check"><input type="checkbox" name="active" ${p.active?'checked':''}>Visible on page</label></div>
      <label class="field">Description<textarea name="description" rows="3" maxlength="800" required>${esc(p.description)}</textarea></label>
      <p class="pc-error" role="alert"></p>`,editing?'Save changes':'Add product',async el=>{
        const data=structuredClone(ui.content);
        const fields=new FormData(el);
        const next={...p};
        for(const field of ['name','sku','unit','pack','description']){
          next[field]=fields.get(field).trim();
          if(!next[field])return fail('Enter a value for '+field+'.',field);
        }
        if(products.some(item=>item.id!==p.id&&same(item.sku,next.sku)))return fail('A product already uses that SKU.','sku');
        next.groups=[fields.get('primary'),...fields.getAll('extra').map(i=>groups[i])];
        next.price=Number(fields.get('price'));
        next.mrp=Number(fields.get('mrp'));
        next.min=Number(fields.get('min'));
        if(next.price>next.mrp)return fail('Wholesale price cannot exceed MRP.','price');
        next.active=fields.has('active');
        if(!next.active&&!products.some(item=>item.id!==p.id&&item.active))return fail('Keep at least one product visible.','active');
        if(!pendingFile&&!p.image)return fail('Upload a photo or choose one from the catalogue.','photo');
        if(pendingFile){
          try{ p.image=await ui.upload(pendingFile); pendingFile=null }
          catch(error){return fail(error.message,'photo')}
        }
        next.image=p.image;
        if(editing)data.products.splice(index,1);
        data.products.splice(Number(fields.get('position'))-1,0,next);
        return save(data,true);
      });
    function fail(message,key){
      form.querySelector('.pc-error').textContent=message;
      form.elements.namedItem(key).focus();
      return false;
    }
    const cover=form.querySelector('.pc-cover');
    const file=form.elements.photo;
    file.addEventListener('change',()=>{
      const selected=file.files[0];
      if(!selected)return;
      if(!['image/png','image/jpeg','image/webp'].includes(selected.type)||selected.size>fileLimit){
        file.value='';
        return fail('Choose a JPG, PNG or WebP up to 5 MB.','photo');
      }
      pendingFile=selected;
      const reader=new FileReader();
      reader.onload=()=>{
        if(pendingFile!==selected)return;
        const img=new Image();
        img.alt='';
        img.src=reader.result;
        cover.replaceChildren(img);
      };
      reader.readAsDataURL(selected);
    });
    form.querySelector('.pc-library').onclick=e=>{
      const b=e.target.closest('[data-image]');
      if(!b)return;
      p.image=photos[b.dataset.image].image;
      pendingFile=null;
      file.value='';
      cover.innerHTML=photo(p);
      b.closest('details').open=false;
      form.dispatchEvent(new Event('input'));
    };
    function refresh(){
      const current=new FormData(form);
      for(const input of form.querySelectorAll('[name=extra]')){
        input.disabled=input.parentElement.hidden=groups[input.value]===current.get('primary');
        if(input.disabled)input.checked=false;
      }
      const price=Number(current.get('price')), mrp=Number(current.get('mrp'));
      const spread=form.querySelector('.pc-spread');
      spread.hidden=!(price>0&&mrp>0);
      spread.textContent=price>mrp?'Wholesale price cannot exceed MRP.':margin({price,mrp})+'% margin · '+rupees(mrp-price)+' per '+(current.get('unit').trim()||'unit')+' at MRP';
      spread.classList.toggle('is-error',price>mrp);
      form.querySelector('.pc-error').textContent='';
    }
    form.addEventListener('input',refresh);
    refresh();
  }

  pane.addEventListener('click',async event=>{
    const button=event.target.closest('button[data-do]');
    if(!button||saving)return;
    const action=button.dataset.do;
    const index=Number(button.closest('[data-index]')?.dataset.index);
    const current=ui.content.products[index];
    const menu=pane.querySelector('#pc-menu');
    if(menu?.contains(button))menu.hidePopover();
    switch(action){
      case 'edit':return categories?editCategory(index):editProduct(index);
      case 'add':return categories?editCategory():editProduct();
      case 'categories':case 'products':return ui.go(action);
      case 'filter':search.status=button.dataset.status;return filterRows();
      case 'reset':Object.assign(search,{query:'',category:'',status:'all'});return render();
      case 'export':return exportPrices(ui.content.products);
      case 'import':return importPrices(ui,save);
      case 'reorder':return reorder();
      case 'more':return showMenu(button,index,current);
      case 'preview':return ui.preview('?product='+current.id);
      case 'duplicate':return editProduct(index,true);
      case 'delete':{
        if(categories)return deleteCategory(index);
        if(current.active&&ui.content.products.filter(p=>p.active).length===1)return ui.toast('Keep at least one product visible.');
        if(!await ui.confirm('Delete product?','Remove “'+current.name+'” from the draft catalogue?','Delete product'))return;
        const data=structuredClone(ui.content);
        data.products.splice(index,1);
        return save(data);
      }
      case 'toggle':{
        const data=structuredClone(ui.content);
        data.products[index].active=!current.active;
        return save(data);
      }
      case 'first':{
        const data=structuredClone(ui.content);
        move(data.products,index,0);
        return save(data,true);
      }
      case 'up':case 'down':{
        const data=structuredClone(ui.content);
        move(data.categories,index,index+(action==='up'?-1:1));
        return save(data);
      }
    }
  });
  render();
  if(productId){
    const index=ui.content.products.findIndex(p=>p.id===productId);
    if(index>=0)editProduct(index);
  }
}

// The price sheet deliberately matches existing SKUs. Row order never changes the catalogue.
function exportPrices(products){
  const rows=[['SKU','Product','Wholesale','MRP','Min qty','Margin %','Visible'],
    ...products.map(p=>[p.sku,p.name,p.price,p.mrp,p.min,margin(p),p.active?'Yes':'No'])];
  const cell=value=>{
    let text=String(value);
    // Prevent a SKU or product name from being interpreted as a spreadsheet formula.
    if(/^[\s]*[=+@\-\t\r]/.test(text))text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  };
  const sheet=rows.map(row=>row.map(cell).join(',')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff',sheet],{type:'text/csv;charset=utf-8'}));
  a.download='hoora-prices.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

function priceChanges(text,products){
  const [first,...rows]=csvRows(text);
  if(!first||!rows.length)throw new Error('Choose a CSV with column headings and at least one product.');
  const header=first.map(s=>s.toLowerCase());
  if(new Set(header).size!==header.length)throw new Error('Remove duplicate column headings.');
  for(const name of ['sku','wholesale','mrp','min qty'])if(!header.includes(name))throw new Error('Missing column “'+name+'”. Use the exported CSV as a template.');
  const seen=new Set(),changes=[];
  for(const [i,row] of rows.entries()){
    const error=msg=>{throw new Error('Row '+(i+2)+' — '+msg)};
    if(row.length!==header.length)error('Check the column count.');
    const get=name=>row[header.indexOf(name)];
    const key=get('sku');
    const p=products.find(item=>same(item.sku,key)||same("'"+item.sku,key)&&/^[=+@-]/.test(item.sku));
    if(!p)error('Unknown SKU. Add the product first.');
    if(seen.has(p.id))error('The same SKU appears twice.');
    seen.add(p.id);
    const price=Number(get('wholesale')),mrp=Number(get('mrp')),min=Number(get('min qty'));
    if(![price,mrp,min].every(x=>Number.isSafeInteger(x)&&x>0)||price>mrp||mrp>99999999||min>999999)error('Use positive whole numbers and keep wholesale at or below MRP.');
    const visible=get('visible')?.toLowerCase();
    if(visible&&!['yes','no'].includes(visible))error('Visible must be Yes or No.');
    const active=visible?visible==='yes':p.active;
    const update={price,mrp,min,active};
    if(Object.keys(update).some(k=>p[k]!==update[k]))changes.push({id:p.id,update});
  }
  if(!changes.length)throw new Error('The uploaded prices, quantities and visibility already match the draft.');
  const next=new Map(changes.map(c=>[c.id,c.update]));
  if(!products.some(p=>(next.get(p.id)||p).active))throw new Error('Keep at least one product visible.');
  return next;
}

function importPrices(ui,save){
  let changes;
  const form=ui.drawer('Import prices',`
    <p>Match products by SKU. Edit <b>Wholesale</b>, <b>MRP</b>, <b>Min qty</b> or <b>Visible</b> in your price sheet. Product names stay the same and margins recalculate automatically.</p>
    <button type="button" class="btn pc-template">${ui.icon('download')} Download current prices</button>
    <label class="field">Price sheet (.csv)<input type="file" accept=".csv,text/csv" name="csv" required></label>
    <p class="pc-error" role="alert"></p>
    <div class="pc-review" aria-live="polite"></div>`,'Apply to draft',()=>{
      if(!changes){
        form.querySelector('.pc-error').textContent='Choose a valid price sheet and review the changes first.';
        return false;
      }
      const data=structuredClone(ui.content);
      for(const p of data.products)if(changes.has(p.id))Object.assign(p,changes.get(p.id));
      return save(data,true);
    });
  const review=form.querySelector('.pc-review'),error=form.querySelector('.pc-error');
  form.querySelector('.pc-template').onclick=()=>exportPrices(ui.content.products);
  const picker=form.elements.csv;
  picker.onchange=async()=>{
    changes=null;
    review.replaceChildren();
    error.textContent='';
    const file=picker.files[0];
    if(!file)return;
    if(file.size>1024*1024){error.textContent='Choose a CSV up to 1 MB.';return}
    try{
      const text=await file.text();
      if(file!==picker.files[0])return;
      changes=priceChanges(text,ui.content.products);
      review.innerHTML='<b>Review changes to '+productsLabel(changes.size)+'</b>'+
        ui.content.products.filter(p=>changes.has(p.id)).map(p=>{
          const next=changes.get(p.id);
          const fields=[['Wholesale','price',rupees],['MRP','mrp',rupees],['Min qty','min',String],['Visible','active',v=>v?'Yes':'No']];
          const lines=fields.filter(([,key])=>p[key]!==next[key]).map(([name,key,format])=>name+' '+format(p[key])+' → '+format(next[key]));
          return `<div><b>${ui.esc(p.name)} · ${ui.esc(p.sku)}</b><p class="hint">${lines.join(' · ')}</p></div>`;
        }).join('');
    }catch(err){changes=null; error.textContent=err.message}
  };
}
