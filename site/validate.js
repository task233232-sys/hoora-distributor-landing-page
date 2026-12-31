// Used by both the local editor and the publish API. Only data fields are accepted.
export const benefitIcons=['trend','bolt','shield','megaphone','box','rupee','shop','truck','car','bike','layers','check','help','pin','tv'];
const text=(max,empty=false)=>v=>typeof v==='string'&&(empty||v.trim())&&v.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);
const number=(min,max,decimal=false)=>v=>Number.isFinite(v)&&(decimal||Number.isInteger(v))&&v>=min&&v<=max;
const bool=v=>typeof v==='boolean';
const list=(schema,min=1,max=50)=>({schema,min,max});
const image=v=>text(200)(v)&&/^assets\/(products|warehouse|brand|uploads)\/[\w-]+\.(jpg|png|jpeg|webp)$/i.test(v);
const url=v=>{try{return text(1500)(v)&&new URL(v).protocol==='https:'}catch{return false}};
const price=number(1,99999999);
const schema={
  products:list({id:v=>text(80)(v)&&/^[a-z][a-z0-9-]*$/.test(v),sku:text(40),name:text(90),pack:text(45),unit:text(24),
    groups:list(text(45),1,100),active:bool,image,mrp:price,price,min:number(1,999999),description:text(800)},1,500),
  categories:list(text(45),1,100),
  hero:{highlight:text(34),audience:text(32),lead:text(35),margin:number(1,100),marginLabel:text(18),subtitle:text(52),investment:price,investmentLabel:text(35),
    button:text(40),howLabel:text(26),image,alt:text(350),animate:bool,benefits:list({accent:text(25),text:text(32,true),icon:v=>benefitIcons.includes(v)},1,8),
    steps:list({title:text(80),text:text(600)},1,10)},
  trust:list({label:text(44),value:text(34)},3,3),
  warehouse:{label:text(50),title:text(95),photos:list({image,title:text(80),alt:text(350)},1,30)},
  catalogue:{rangeTitle:text(70),title:text(70),linkLabel:text(25),speed:number(1,20,true),auto:bool,animateMargin:bool},
  form:{title:text(45),heading:text(48),choose:text(30),edit:text(30),button:text(35),submit:text(48),headerButton:text(24),capture:bool,
    fields:list({key:v=>['name','company','phone','pin'].includes(v),label:text(35),placeholder:text(50),required:bool,visible:bool},4,4)},
  media:{speed:number(5,120),items:list({name:text(60),center:v=>[0,654,1160,1669,2170,2668].includes(v),image:v=>!v&&v===''||image(v),url:v=>v===''||url(v)},1,30)},
  faq:{label:text(45),title:text(80),items:list({question:text(180),answer:text(1500)},1,40)},
  brand:{logo:image,accent:v=>text(7)(v)&&/^#[\da-f]{6}$/i.test(v),title:text(120),description:text(320),
    email:v=>text(150)(v)&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),phone:v=>text(28)(v)&&/^\+?[\d ()-]{7,26}$/.test(v),
    address:text(130),addressUrl:url,privacyUrl:url,termsUrl:url,copyright:text(140),nav:{warehouse:text(25),catalogue:text(25),media:text(25),faq:text(25)}},
  sections:{hero:bool,trust:bool,warehouse:bool,range:bool,media:bool,faq:bool}
};
export function validate(data){
  const errors=[];
  function check(spec,value,path){
    if(errors.length>=10)return;
    if(typeof spec==='function'){
      if(!spec(value))errors.push('Check '+path+'.');
    }else if(Object.hasOwn(spec,'schema')){
      if(!Array.isArray(value)||value.length<spec.min||value.length>spec.max)errors.push('Check '+path+' ('+spec.min+' to '+spec.max+' items).');
      else value.forEach((v,i)=>check(spec.schema,v,path+' '+(i+1)));
    }else if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!Object.hasOwn(spec,k))){
      errors.push('Invalid format for '+(path||'page data')+'.');
    }else{
      for(const [key,sub] of Object.entries(spec))check(sub,value[key],(path+' '+key.replace(/[A-Z]/g,s=>' '+s.toLowerCase())).trim());
    }
  }
  check(schema,data,'');
  if(errors.length)return errors;
  const unique=xs=>new Set(xs.map(s=>s.trim().toLowerCase())).size===xs.length;
  const {products,categories,form,media}=data;
  if(!unique([...categories,'All categories','All products']))errors.push('Choose unique category names.');
  if(!unique(products.map(p=>p.id))||!unique(products.map(p=>p.sku)))errors.push('Each product needs a unique ID and SKU.');
  if(!products.some(p=>p.active))errors.push('Keep at least one product visible.');
  for(const p of products){
    if(p.price>p.mrp)errors.push(p.sku+' wholesale price exceeds MRP.');
    if(!unique(p.groups)||p.groups.some(c=>!categories.includes(c)))errors.push('Check the categories for '+p.sku+'.');
  }
  if(!unique(form.fields.map(f=>f.key))||form.fields.some(f=>f.required&&!f.visible||['phone','name'].includes(f.key)&&!f.required))
    errors.push('Name and mobile must be required. Hidden fields must be optional.');
  if(media.items.some(i=>!i.image&&!i.center))errors.push('Add an image for every media logo.');
  return errors;
}
