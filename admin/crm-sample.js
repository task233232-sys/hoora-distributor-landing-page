// This data only lives in the sample tab. Use normal CRM edits to build each timeline.
import {applyCRM,createCRM} from './crm-model.js';
import {dayMs,day,asISO} from './crm-common.js';

export function sampleSheet(products){
  const team=['Rahul Shah','Priya Desai','Aman Verma','Neha Rao'].map((name,i)=>({
    id:crypto.randomUUID(),name,available:i!==3,email:'',phone:'',weight:25,limit:0
  }));
  const entries=[
    ['Ankit Sharma','Pune','New',0,0,''],
    ['Rohit Kumar','Delhi','Follow-up',1,5,'Asked for pricing on 2 cartons.'],
    ['Neeraj Patel','Surat','Interested',2,6,'Wants the starter range.'],
    ['Imran Khan','Mumbai','Quotation sent',0,1,'Shared wholesale rates.'],
    ['Deepa Joshi','Nagpur','New',-1,2,''],
    ['Vikas Jain','Indore','Converted',1,3,'First order confirmed.'],
    ['Arjun Reddy','Hyderabad','Contacted',2,4,'Check stock with store manager.'],
    ['Amit Gupta','Jaipur','Not reachable',0,7,'Try again after lunch.'],
    ['Manish Rao','Bengaluru','Interested',1,8,'Interested in monthly restocks.'],
    ['Kunal Mehta','Ahmedabad','Follow-up',2,9,'Requested a call tomorrow.'],
    ['Hari Nair','Kochi','Converted',0,10,'Order confirmed.'],
    ['Sneha Singh','Lucknow','Not interested',1,0,'Budget below starter range.'],
    ['Vivek Iyer','Chennai','New',-1,1,''],
    ['Pooja Shetty','Thane','Contacted',2,2,'Needs a store display.'],
    ['Sumit Bansal','Noida','Quotation sent',0,3,'Checking landed cost.'],
    ['Aditi Roy','Kolkata','Interested',1,4,'Asked for display material.'],
    ['Gaurav Yadav','Nashik','Invalid',2,5,'Incorrect number.'],
    ['Rahul Sinha','Patna','Follow-up',0,11,'Discuss order size.'],
    ['Samar Singh','Bhopal','Converted',2,3,'Payment received.'],
    ['Anita Rao','Mysuru','Not reachable',3,5,'No answer.'],
    ['Meera Kapoor','Gurugram','Converted',3,8,'Starter order confirmed for two stores.'],
    ['Dev Malhotra','Chandigarh','Follow-up',1,4,'Call the owner about delivery.'],
    ['Ritu Shah','Vadodara','Quotation sent',0,2,'Shared a quote for a mixed carton.'],
    ['Kavya Menon','Kozhikode','Not interested',2,1,'Already stocks another brand.'],
    ['Akash Gupta','Kanpur','Converted',0,9,'Confirmed a bulk order for three outlets.'],
    ['Farhan Ali','Bhopal','Contacted',1,7,'Needs details of the retailer offer.'],
    ['Nisha Bhat','Mangaluru','Interested',3,10,'Requested a product demonstration.'],
    ['Sonal Agarwal','Raipur','Converted',1,11,'Approved after a store visit.'],
    ['Kabir Das','Guwahati','Not interested',0,6,'No shelf space this quarter.'],
    ['Mohit Rao','Visakhapatnam','Quotation sent',2,5,'Checking freight to the second store.']
  ];
  const start=Date.now();
  const today=Date.parse(asISO(day(start)+'T00:00'));
  const daysAgo=[0,0,0,0,1,1,1,2,2,3,3,4,5,5,6,7,8,9,11,13,14,16,18,21,23,26,28,31,34,39];
  const callbackDays={3:1,7:-1,9:1,13:-1};
  let data={...createCRM(),team};
  for(let i=entries.length-1;i>=0;i--){
    const [name,city,status,idx,sku,notes]=entries[i];
    const created=daysAgo[i]?today-daysAgo[i]*dayMs+(17-i%6)*3600000:Math.max(today,start-(i+1)*900000);
    const at=minutes=>new Date(Math.min(start,created+minutes*60000)).toISOString();
    const owner=team[idx]?.id||'';
    const items=Array.from({length:Math.min(products.length,1+i%3)},(_,j)=>{
      const {id,sku:code,name}=products[(sku+j)%products.length];
      return {id,sku:code,name};
    });
    const source=['Meta','Website','Referral','Meta'][i%4];
    const lead={name,company:city+' Auto Care',city,phone:'90000000'+String(i+1).padStart(2,'0'),
      source,campaign:source==='Meta'?(i%2?'Wholesale catalogue':'Retailer offer'):'',owner,products:items};
    data=applyCRM(data,{type:'add',lead},{at:at(0)});
    if(status==='New')continue;
    const id=data.leads[0].id;
    if(!['Contacted','Invalid','Not reachable'].includes(status)){
      data=applyCRM(data,{type:'edit',id,patch:{status:'Contacted'}},{at:at(5)});
    }
    const followUp=['Follow-up','Interested','Quotation sent','Contacted','Not reachable'].includes(status)?
      asISO(day(start+dayMs*(callbackDays[i]??i%3))+['T10:30','T15:00','T12:15'][i%3]):'';
    const amount=status==='Converted'?25000+1250*i:0;
    data=applyCRM(data,{type:'edit',id,patch:{status,notes,followUp,amount}},{at:at(status==='Converted'?210:12)});
  }
  return data;
}
