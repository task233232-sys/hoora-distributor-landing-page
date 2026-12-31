// Shared by the local service and the in-browser sandbox. Never change the caller's data.
const stages = ['New','Contacted','Not reachable','Interested','Follow-up','Quotation sent','Converted','Not interested','Invalid'];
const legacy = ['Qualified','Closed'];
const modes = ['equal','weighted','manual'];
const fields = ['name','company','phone','city','pin','source','campaign','products','status','notes','owner','followUp','amount'];
const clock = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();
const istDay = time => new Date(Date.parse(time) + 330*60000).toISOString().slice(0,10);
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const distinct = values => new Set(values).size === values.length;
const statuses = leads => [...stages,...legacy.filter(status => leads.some(l => l.status === status))];

function check(condition, message) {
  if (!condition) throw new Error(message);
}
function text(value, label, max, required=false) {
  if (value == null) value = '';
  check(typeof value === 'string' && value.trim().length <= max, label+' must be text up to '+max+' characters.');
  const trimmed = value.trim();
  check(!required || trimmed, label+' is required.');
  return trimmed;
}
function mobile(value, optional=false) {
  const raw = text(typeof value === 'number' ? String(value) : value, 'Mobile number', 32, !optional);
  if (!raw && optional) return '';
  const number = raw.replace(/[\s()-]/g,'').replace(/^\+?91(?=\d{10}$)/,'');
  check(/^[6-9]\d{9}$/.test(number), 'Enter a valid 10-digit Indian mobile number.');
  return number;
}
function number(value, label, max, digits=0) {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value;
  const scale = 10 ** digits;
  check(Number.isFinite(n) && n>=0 && n<=max && Math.round(n*scale)/scale===n, 'Check '+label+'.');
  return n;
}
function when(value) {
  if (!value) return '';
  check(typeof value==='string' && /^\d{4}-\d\d-\d\dT/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value.slice(0,10)).toISOString().slice(0,10)===value.slice(0,10), 'Choose a valid follow-up time.');
  return new Date(value).toISOString();
}

function settings(state, action) {
  const {team,mode} = action;
  check(modes.includes(mode), 'Choose an allocation method.');
  check(Array.isArray(team) && team.length<=100, 'A team can have up to 100 members.');
  const members = team.map(m => {
    check(record(m) && typeof m.id==='string' && /^[\w-]{1,80}$/.test(m.id) && m.id!=='__proto__', 'Check team member ID.');
    check(typeof m.available==='boolean', 'Set availability for each member.');
    const email = text(m.email,'Email',160).toLowerCase();
    check(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Check the team email address.');
    return {id:m.id, name:text(m.name,'Member name',80,true), email, phone:mobile(m.phone,true),
      available:m.available, weight:number(m.weight??0,'allocation percentage',100,2), limit:number(m.limit??0,'daily limit',100000)};
  });
  for (const key of ['id','email','phone']) {
    check(distinct(members.map(m=>m[key]).filter(Boolean)), 'Duplicate team member '+key+'.');
  }
  if (mode==='weighted' && members.length) {
    check(members.reduce((n,m)=>n+Math.round(m.weight*100),0)===10000, 'Allocation percentages must total 100%.');
  }
  const ids = new Set(members.map(m=>m.id));
  check(!state.leads.some(l=>l.owner && !ids.has(l.owner)), 'Reassign the member’s leads before removing them.');
  const shares = rows => rows.map(m=>[m.id,mode==='weighted'?m.weight:1]);
  if (state.mode!==mode || JSON.stringify(shares(state.team))!==JSON.stringify(shares(members))) state.credits = {};
  state.mode = mode;
  state.team = members;
}

// Smooth weighted round-robin. Only eligible members get credit this turn, so
// remaining shares are normalized automatically. Equal mode gives each one vote.
function chooseOwner(state) {
  if (state.mode==='manual') return '';
  let best = '', score = -Infinity, total = 0;
  for (const member of state.team) {
    const {id,available,limit} = member;
    const count = Object.hasOwn(state.assignmentCounts,id) ? state.assignmentCounts[id] : 0;
    const votes = state.mode==='weighted' ? Math.round(member.weight*100) : 1;
    if (!available || !votes || (limit && count>=limit)) continue;
    const balance = Object.hasOwn(state.credits,id) ? state.credits[id] : 0;
    const credit = state.credits[id] = balance + votes;
    total += votes;
    if (credit>score) { score = credit; best = id }
  }
  if (best) state.credits[best] -= total;
  return best;
}
function countAssignment(state, id) {
  const counts = state.assignmentCounts;
  counts[id] = (Object.hasOwn(counts,id) ? counts[id] : 0) + 1;
}
function details(input) {
  check(record(input), 'Check the lead details.');
  const {products=[],status='New',owner=''} = input;
  check([...stages,...legacy].includes(status), 'Choose a valid lead status.');
  check(typeof owner==='string', 'Choose a team member or leave unassigned.');
  check(Array.isArray(products) && products.length<=500, 'Check the selected products.');
  const pin = text(typeof input.pin==='number' ? String(input.pin) : input.pin,'PIN code',6);
  check(!pin || /^[1-9]\d{5}$/.test(pin), 'Enter a six-digit PIN code.');
  return {
    name:text(input.name,'Name',100,true), company:text(input.company,'Store',150),
    phone:mobile(input.phone), pin, city:text(input.city,'City',100),
    source:text(input.source,'Source',200), campaign:text(input.campaign,'Campaign',200),
    products:products.map(p=>{
      check(record(p), 'Check product details.');
      return {id:text(p.id,'Product ID',80,true), sku:text(p.sku,'SKU',40,true), name:text(p.name,'Product',90,true)};
    }), status, owner, notes:text(input.notes,'Notes',5000), followUp:when(input.followUp),
    amount:number(input.amount??0,'amount',1e12,2)
  };
}
function milestones(row, at) {
  if (!['New','Invalid','Not reachable'].includes(row.status)) row.firstContactAt ||= at;
  row.convertedAt = row.status==='Converted' ? row.convertedAt||at : '';
}

export function createCRM(leads=[], at=clock()) {
  const state = {revision:0,mode:'equal',team:[],leads:[],capture:false,credits:{},assignmentDay:istDay(at),assignmentCounts:{}};
  state.leads = leads.map(source=>{
    const createdAt = source.createdAt||at;
    const row = {...details(source), id:source.id||uuid(), createdAt, updatedAt:source.updatedAt||createdAt, demo:source.demo===true,
      firstContactAt:source.firstContactAt||'', convertedAt:source.convertedAt||'',
      assignedAt:source.owner ? source.assignedAt||createdAt : '',
      history:structuredClone(source.history||[{at:createdAt,text:'Lead received'}])};
    milestones(row,createdAt);
    if (row.owner && istDay(row.assignedAt)===state.assignmentDay) countAssignment(state,row.owner);
    return row;
  });
  state.statuses = statuses(state.leads);
  return state;
}

function changeRow(state, row, patch, at, auto=false) {
  const changed = details({...row,...patch});
  if (auto) changed.owner = chooseOwner(state) || row.owner;
  const keys = fields.filter(k=>JSON.stringify(row[k])!==JSON.stringify(changed[k]));
  if (!keys.length) return;
  if (keys.includes('owner')) {
    const member = state.team.find(m=>m.id===changed.owner);
    check(!changed.owner || member, 'Choose an existing team member.');
    row.assignedAt = member ? at : '';
    if (member) countAssignment(state,member.id);
    row.history.unshift({at,text:member ? 'Assigned to '+member.name : 'Assignment cleared'});
  }
  if (keys.includes('status')) row.history.unshift({at,text:'Status changed from '+row.status+' to '+changed.status});
  if (keys.includes('followUp')) row.history.unshift({at,text:changed.followUp?'Follow-up scheduled':'Follow-up cleared'});
  if (keys.includes('notes')) row.history.unshift({at,text:'Notes updated'});
  if (keys.some(k=>!['owner','status','followUp','notes'].includes(k))) row.history.unshift({at,text:'Lead details updated'});
  Object.assign(row,changed,{updatedAt:at});
  milestones(row,at);
}

export function applyCRM(previous, action, {at=clock(), website=false, makeId=uuid}={}) {
  check(record(action),'Choose a CRM action.');
  check(action.revision===undefined || action.revision===previous.revision,'Refresh leads before saving again.');
  const state = structuredClone(previous);
  if (state.assignmentDay!==istDay(at)) {
    state.assignmentDay = istDay(at);
    state.assignmentCounts = {};
  }
  state.credits ??= {};
  const {type,patch} = action;
  if (type==='settings') {
    settings(state,action);
  } else if (type==='add' || type==='import') {
    const batch = type==='add' ? [action.lead] : action.leads;
    check(Array.isArray(batch) && batch.length && batch.length<=2000, 'Choose between 1 and 2,000 leads.');
    const phones = new Set(state.leads.map(l=>l.phone));
    const created = batch.map((input,index)=>{
      try {
        const clean = details(input);
        check(website || !phones.has(clean.phone), 'A lead with this mobile number already exists.');
        phones.add(clean.phone);
        const row = {...clean, id:makeId(), createdAt:at, updatedAt:at, demo:website,
          firstContactAt:'', convertedAt:'', assignedAt:'', owner:'',
          history:[{at,text:website?'Website test enquiry received':type==='import'?'Lead imported':'Lead added'}]};
        milestones(row,at);
        changeRow(state,row,{owner:clean.owner},at,input.owner===undefined);
        return row;
      } catch (error) {
        if (type==='import') throw new Error('Lead '+(index+1)+'. '+error.message);
        throw error;
      }
    });
    state.leads = created.concat(state.leads);
  } else if (type==='delete') {
    const index = state.leads.findIndex(l=>l.id===action.id);
    check(index>=0, 'Lead not found.');
    state.leads.splice(index,1);
  } else {
    check(['edit','bulk','allocate'].includes(type), 'Unknown CRM action.');
    if (type==='allocate') check(state.mode!=='manual', 'Choose an automatic allocation method first.');
    else check(record(patch) && Object.keys(patch).some(k=>fields.includes(k)), 'Choose fields to update.');
    const ids = type==='edit' ? [action.id] : action.ids;
    check(Array.isArray(ids) && ids.length && distinct(ids), 'Choose one or more distinct leads.');
    const byId = new Map(state.leads.map(l=>[l.id,l]));
    for (const id of ids) {
      const row = byId.get(id);
      check(row, 'Lead not found.');
      const oldPhone = row.phone;
      changeRow(state,row,type==='allocate'?{}:patch,at,type==='allocate');
      if (row.phone!==oldPhone) check(!state.leads.some(l=>l!==row && l.phone===row.phone),'A lead with this mobile number already exists.');
    }
  }
  state.statuses = statuses(state.leads);
  state.revision++;
  return state;
}
