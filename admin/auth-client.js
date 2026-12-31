export async function auth(action,body){
  const options={headers:{'X-Hoora-Admin':'1'},cache:'no-store'};
  if(body!==undefined){
    options.method='POST';
    options.headers['Content-Type']='application/json';
    options.body=JSON.stringify(body);
  }
  const response=await fetch('/api/'+action,options);
  const data=await response.json();
  if(!response.ok){
    const error=new Error(data.error||'Please try again.');
    error.status=response.status;
    throw error;
  }
  return data;
}
export function sessionChanged(){
  // Only notify other tabs. Credentials and session IDs never enter browser storage.
  try{localStorage.setItem('hoora:session-change',crypto.randomUUID())}catch{}
}
