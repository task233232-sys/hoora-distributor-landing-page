// Credentials live outside the served directories. Sessions live only in this process.
import {randomBytes, scrypt, scryptSync, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';

const derive=promisify(scrypt);
const cost={N:32768,r:8,p:3,maxmem:64*1024*1024};
const salt=()=>randomBytes(16).toString('hex');
const hour=3600000;
const sessionCookie=req=>'hoora_session_'+req.socket.localPort;
const tokenOf=req=>{
  const key=sessionCookie(req)+'=';
  return (req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(key))?.slice(key.length);
};
const usernameOf=value=>typeof value==='string'?value.trim().toLowerCase():'';

export function createAccess({read,write,check,password,member}){
  let db=read();
  const sessions=new Map();
  const attempts=new Map();
  let jobs=0;

  // An optional existing environment password seeds the first local administrator.
  if(password&&!db.admin){
    const key=salt();
    const hash=scryptSync(password,key,32,cost).toString('hex');
    save({...db,admin:{id:'admin',username:'admin',enabled:true,mustChange:false,salt:key,hash}});
  }
  function save(next){
    write(next);
    db=next;
  }
  function checkPassword(value){
    check(typeof value==='string'&&value.trim().length>=12&&value.length<=128,422,'Use a password of 12 to 128 characters.');
  }
  async function digest(value,key){
    check(jobs<4,429,'Please wait a moment before trying again.');
    jobs++;
    try{return await derive(value,key,32,cost)}
    finally{jobs--}
  }
  async function hashPassword(value){
    checkPassword(value);
    const key=salt();
    return {salt:key,hash:(await digest(value,key)).toString('hex')};
  }
  async function verify(record,value,username){
    const now=Date.now();
    for(const [name,entry] of attempts)if(entry.until<=now)attempts.delete(name);
    const bucket=attempts.get(username)||{count:0,until:now+10*60000};
    check(bucket.count<8,429,'Too many attempts. Try again in 10 minutes.');
    check(typeof value==='string'&&value.length>0&&value.length<=1024,401,'Incorrect username or password.');
    bucket.count++;
    attempts.set(username,bucket);
    if(attempts.size>1000)attempts.delete(attempts.keys().next().value);
    const bytes=await digest(value,record?.salt||salt());
    const valid=timingSafeEqual(bytes,record?Buffer.from(record.hash,'hex'):Buffer.alloc(32));
    check(valid&&record?.enabled,401,'Incorrect username or password.');
    attempts.delete(username);
  }
  const account=id=>db.executives.find(a=>a.id===id);
  const identity=record=>{
    if(!record?.enabled)return null;
    const {id,username,mustChange}=record;
    if(record===db.admin)return {role:'admin',id,name:'Administrator',username,mustChange};
    const owner=member(id);
    if(!owner||record!==account(id))return null;
    return {role:'executive',id,name:owner.name,username,mustChange};
  };
  function session(req){
    const token=tokenOf(req),active=sessions.get(token);
    if(!active)return null;
    if(active.expires>Date.now()){
      const user=identity(active.record);
      if(user)return user;
    }
    sessions.delete(token);
    return null;
  }
  function requireUser(req){
    const user=session(req);
    check(user,401,'Sign in to continue.');
    return user;
  }
  function revoke(record){
    for(const [key,active] of sessions)if(active.record===record)sessions.delete(key);
  }
  function issue(req,res,record){
    const user=identity(record);
    check(user,401,'Sign in again.');
    const ttl=user.mustChange?hour/4:8*hour;
    const token=randomBytes(32).toString('base64url');
    for(const [key,s] of sessions)if(s.expires<=Date.now())sessions.delete(key);
    sessions.delete(tokenOf(req));
    sessions.set(token,{record,expires:Date.now()+ttl});
    res.setHeader('Set-Cookie',sessionCookie(req)+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+ttl/1000);
    return {user};
  }
  async function authenticate(action,req,res,input){
    if(action==='logout'){
      sessions.delete(tokenOf(req));
      res.setHeader('Set-Cookie',sessionCookie(req)+'=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
      return {user:null};
    }
    if(action==='setup'){
      check(!db.admin,409,'Admin setup has already been completed.');
      const key=await hashPassword(input.password);
      check(!db.admin,409,'Admin setup has already been completed.');
      const admin={id:'admin',username:'admin',mustChange:false,enabled:true,...key};
      save({...db,admin});
      return issue(req,res,admin);
    }
    if(action==='login'){
      const username=usernameOf(input.username);
      const record=username==='admin'?db.admin:db.executives.find(a=>a.username===username);
      await verify(record,input.password,username.slice(0,120));
      check(record&&identity(record),401,'Incorrect username or password.');
      return issue(req,res,record);
    }
    check(action==='password',404,'Endpoint not found.');
    const user=requireUser(req);
    const record=sessions.get(tokenOf(req)).record;
    await verify(record,input.currentPassword,user.username);
    check(input.password!==input.currentPassword,422,'Choose a different new password.');
    const key=await hashPassword(input.password);
    requireUser(req);
    const next={...record,...key,mustChange:false};
    if(user.role==='admin')save({...db,admin:next});
    else replace(next);
    revoke(record);
    return issue(req,res,next);
  }
  function replace(next){
    save({...db,executives:[...db.executives.filter(a=>a.id!==next.id),next]});
  }
  const metadata=()=>db.executives.map(({id,username,enabled,mustChange})=>({id,username,enabled,mustChange}));
  function reconcile(team){
    const ids=new Set(team.map(m=>m.id));
    const removed=db.executives.filter(a=>!ids.has(a.id));
    if(!removed.length)return;
    removed.forEach(revoke);
    save({...db,executives:db.executives.filter(a=>ids.has(a.id))});
  }
  async function manage(req,input){
    const {action,id}=input;
    check(requireUser(req).role==='admin',403,'Administrator access required.');
    check(member(id),404,'Save the team member before setting up access.');
    const before=account(id);
    const isNew=action==='create';
    if(isNew)check(!before,409,'This person already has a login.');
    else check(before,404,'No account for this team member.');
    const username=(isNew||action==='rename')?usernameOf(input.username):before.username;
    check(/^[a-z0-9][a-z0-9.@_+-]{2,119}$/.test(username)&&username!=='admin',422,'Choose another username with 3 to 120 characters.');
    const next=before?{...before,username}:{id,username,enabled:true};
    if(isNew||action==='reset'){
      Object.assign(next,await hashPassword(input.password),{mustChange:true});
    }else if(action==='enable'||action==='disable'){
      next.enabled=action==='enable';
    }else check(['rename','revoke'].includes(action),422,'Choose a valid account action.');
    // The roster or the active administrator may have changed during password hashing.
    check(requireUser(req).role==='admin',403,'Administrator access required.');
    check(member(id)&&before===account(id),409,'Account changed. Refresh and try again.');
    check(!db.executives.some(a=>a.id!==id&&a.username===username),409,'Username already in use.');
    replace(next);
    if(before)revoke(before);
    attempts.delete(username);
    return {accounts:metadata()};
  }
  return {session,requireUser,authenticate,metadata,manage,reconcile,needsSetup:()=>!db.admin};
}
