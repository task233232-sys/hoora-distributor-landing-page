import assert from 'node:assert/strict';
import {GoogleSheetsError} from '../sheets-google.mjs';

export const cell = text => ({userEnteredValue:{stringValue:text}});
export const row = (...values) => values.map(cell);
export const link = 'https://docs.google.com/spreadsheets/d/TEST_BOOK/edit#gid=7';
export function fakeGoogle({configured=true}={}) {
  const tabs = [
    {id:0,title:'Contacts',cells:[row('Store','Phone','Name','Extra'),row('Retail','9123456789','Ravi','Keep')]},
    {id:7,title:'Retail enquiries',cells:[]},
    {id:9,title:'Other',cells:[row('Unrelated data')]}
  ];
  const title = 'Retailer leads';
  return {
    tabs, writes:0, fail:false, offline:false,
    account() { return configured ? {email:'crm@hoora-test.iam.gserviceaccount.com',managed:false} : null; },
    async configure() { configured=true; },
    async metadata(id) {
      assert.equal(id,'TEST_BOOK');
      return {title,tabs:tabs.map(({id,title})=>({id,title,rows:1000,columns:26}))};
    },
    async read(id,tabId) {
      if(this.offline)throw new GoogleSheetsError(503,'Test server is offline.');
      assert.equal(id,'TEST_BOOK');
      const tab=tabs.find(t=>t.id===tabId);
      const result=structuredClone(tab.cells);
      result.grid={rows:1000,columns:26,title,tabTitle:tab.title};
      return result;
    },
    async batch(id,requests) {
      assert.equal(id,'TEST_BOOK');
      if(this.fail)throw new GoogleSheetsError(403,'Editor permission required.');
      this.writes++;
      for(const {updateCells:u,updateDimensionProperties,updateSheetProperties,appendDimension} of requests){
        if(!u){assert(updateDimensionProperties||updateSheetProperties||appendDimension);continue}
        const cells=tabs.find(t=>t.id===u.start.sheetId).cells;
        for(const [i,{values}] of u.rows.entries()){
          const r=cells[u.start.rowIndex+i]??=[];
          for(const [j,v] of values.entries())r[u.start.columnIndex+j]=structuredClone(v);
        }
      }
    }
  };
}
