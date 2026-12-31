import {esc} from './ui.js';

// Use the same Indian business day for filters, reminders and daily limits.
export const dayMs=86400000;
export const india=(stamp=Date.now())=>new Date(new Date(stamp).getTime()+330*60000).toISOString().slice(0,16);
export const day=stamp=>india(stamp).slice(0,10);
export const asISO=value=>value?new Date(value+'+05:30').toISOString():'';
const fmt=(input,options)=>new Date(input).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',...options});
export const shortDate=stamp=>fmt(stamp,{day:'numeric',month:'short',...(day(stamp).slice(0,4)!==day().slice(0,4)?{year:'2-digit'}:{})});
export const time=stamp=>fmt(stamp,{hour:'numeric',minute:'2-digit',hour12:true}).replace(/\s+/,' ').toLowerCase();
export const fullDate=stamp=>fmt(stamp,{day:'numeric',month:'short',year:'numeric'})+' · '+time(stamp);
export const isOpen=row=>!['Converted','Not interested','Closed','Invalid'].includes(row.status);
export const hasReminder=row=>isOpen(row)&&Boolean(row.followUp);
export const overdue=row=>hasReminder(row)&&Date.parse(row.followUp)<Date.now();
export function options(entries,selected){
  return entries.map(entry=>{
    const [id,label]=Array.isArray(entry)?entry:[entry,entry];
    return `<option value="${esc(id)}"${id===selected?' selected':''}>${esc(label)}</option>`;
  }).join('');
}
export const owners=team=>[['','Unassigned'],...team.map(m=>[m.id,m.name+(m.available?'':' · Away')])];
export const productsText=r=>r.products.map(p=>p.name).join(', ');
export const statusColors={'New':'blue','Interested':'cyan','Contacted':'violet','Converted':'green','Qualified':'cyan','Not reachable':'peach','Follow-up':'gold','Quotation sent':'indigo','Not interested':'red','Invalid':'grey','Closed':'grey'};
export const modeNames={equal:'Round robin',weighted:'Percentage',manual:'Manual'};
export function filterRows(data,filters,follow=false,bucket='all',query=''){
  const words=query.toLowerCase().trim().split(/\s+/);
  const today=day();
  return data.leads.filter(row=>{
    if(filters.owner && (row.owner||'none')!==filters.owner)return false;
    if(filters.status && row.status!==filters.status)return false;
    if(follow&&!hasReminder(row))return false;
    if(bucket==='overdue'&&!overdue(row))return false;
    if(bucket==='today'&&day(row.followUp)!==today)return false;
    if(bucket==='upcoming'&&day(row.followUp)<=today)return false;
    const date=day(follow?row.followUp:row.createdAt);
    if(filters.from&&date<filters.from||filters.to&&date>filters.to)return false;
    if(!query)return true;
    const text=[row.name,row.phone,row.company,row.city,row.pin,row.source,row.campaign,row.notes,productsText(row),...row.products.map(p=>p.sku)].join(' ').toLowerCase();
    return words.every(w=>text.includes(w));
  });
}
