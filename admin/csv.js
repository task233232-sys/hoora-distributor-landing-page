export function csvRows(text){
  const rows=[];
  let quoted=false,afterQuote=false,row=[],cell='';
  text=text.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n')+'\n';
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){
      if(c!=='"')cell+=c;
      else if(text[i+1]==='"'){cell+='"';i++}
      else{quoted=false;afterQuote=true}
    }else if(c===','||c==='\n'){
      row.push(cell.trim());
      cell='';
      afterQuote=false;
      if(c==='\n'){
        if(row.some(Boolean))rows.push(row);
        row=[];
      }
    }else if(c==='"'&&!cell&&!afterQuote)quoted=true;
    else if(c==='"'||afterQuote)throw new Error('Check the quotation marks in the CSV file.');
    else cell+=c;
  }
  if(quoted)throw new Error('A quoted cell is missing its closing quotation mark.');
  return rows;
}

export function csvText(rows){
  const escape=value=>{
    const text=String(value??'');
    // Keep cells that start with spreadsheet operators as text in Excel.
    const safe=/^[\s\uFEFF]*[=+@\-]/.test(text)?"'"+text:text;
    return '"'+safe.replaceAll('"','""')+'"';
  };
  return '\uFEFF'+rows.map(row=>row.map(escape).join(',')).join('\r\n');
}
