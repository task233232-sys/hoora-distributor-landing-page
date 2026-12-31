import {offlinePage} from '../offline.js';
import {api,download} from './ui.js';
export async function downloadPage(){
  const resource=async path=>{
    const response=await fetch('/'+path,{cache:'no-store'});
    if(!response.ok)throw new Error('Cannot load '+path);
    return response;
  };
  const uri=async path=>{
    const blob=await (await resource(path)).blob();
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(blob);
    });
  };
  const {published}=await api('state');
  const result=await offlinePage(published,async path=>(await resource(path)).text(),uri);
  download('Hoora-Wholesale.html',result,'text/html;charset=utf-8');
}
