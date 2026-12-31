/* Native CSV parsing, employee normalization, filtering and export helpers. */
(function(){
  'use strict';
  const fields=['FusionId','GlobalId','EmployeeName','Email','EmploymentStatus','EmploymentType','WorkerCategory','Location','JobCode','JobTitle','JobEntryDate','UnionCode','Shift','SupervisorFusionId','SupervisorName','CostCenter','CostCenterName','ServiceDate','HireDate','RehireDate','TermDate','LastUpdatedDateTime','DistinctEmployee','Sr. Manager','Manager','Supervisor','Lead','Lead_Agent','CV3 Shifts','CV3 Employment Status','CV3 Employment Type','ContactNumber','Level 4','Level 3','Level 2','Level 1'];
  function parseCSV(text){
    const rows=[];let row=[],field='',quoted=false,afterQuote=false;
    for(let i=0;i<text.length;i++){
      const ch=text[i];
      if(quoted){
        if(ch==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;afterQuote=true;}}
        else field+=ch;
        continue;
      }
      if(ch==='"'&&field.trim()===''&&!afterQuote){field='';quoted=true;continue;}
      if(ch===','){row.push(field.trim());field='';afterQuote=false;continue;}
      if(ch==='\r'||ch==='\n'){
        row.push(field.trim());field='';afterQuote=false;
        if(row.some(value=>value!==''))rows.push(row);
        row=[];if(ch==='\r'&&text[i+1]==='\n')i++;continue;
      }
      field+=ch;afterQuote=false;
    }
    if(quoted)throw new Error('The CSV ends inside a quoted field. Check the source file for an unmatched quotation mark.');
    if(field!==''||row.length){row.push(field.trim());if(row.some(value=>value!==''))rows.push(row);}
    if(!rows.length)throw new Error('The selected CSV has no header or employee records.');
    const headers=rows.shift().map((name,index)=>name.replace(/^\uFEFF/,'').trim()||`Column ${index+1}`);
    const headerIndex=new Map(headers.map((name,index)=>[name.toLowerCase(),index]));
    return rows.map((cells,rowIndex)=>{
      const record={};
      for(const name of fields){const idx=headerIndex.get(name.toLowerCase());record[name]=idx===undefined?'':String(cells[idx]??'').trim();}
      const contactHeaders=['contact number','contactnumber','contact no','phone','phone number','phonenumber','telephone','telephone number','mobile','mobile number','mobile phone','business phone','work phone'];
      const contactIndex=contactHeaders.map(name=>headerIndex.get(name)).find(index=>index!==undefined);
      record.ContactNumber=contactIndex===undefined?'':String(cells[contactIndex]??'').trim();
      record['Level 4']=record['Level 4']||record['Sr. Manager']||'';
      record['Level 3']=record['Level 3']||record.Manager||'';
      record['Level 2']=record['Level 2']||record.Supervisor||record.SupervisorName||'';
      record['Level 1']=record['Level 1']||record.Lead||'';
      record._rowNumber=rowIndex+2;
      record._headerAvailable=headerIndex.has('fusionid')||headerIndex.has('employeename');
      return record;
    });
  }
  function displayName(value){return String(value||'').replace(/\s*\(\s*\d+\s*\)\s*/g,' ').replace(/\s+/g,' ').trim();}
  function normalizeEmployee(record,index){
    const status=String(record['CV3 Employment Status']||record.EmploymentStatus||'').trim();
    const employmentType=String(record['CV3 Employment Type']||record.EmploymentType||'').trim();
    const level=record['Level 1']&&record['Level 1'].toUpperCase()!=='NA'?'Agents':record['Level 2']?'Supervisor':record['Level 3']?'Manager':record['Level 4']?'Sr. Manager':'Unassigned';
    const e={...record,_index:index,_name:displayName(record.EmployeeName),_supervisor:displayName(record.SupervisorName),_shift:String(record['CV3 Shifts']||record.Shift||'').trim(),_status:status,_employmentType:employmentType,_contactNumber:String(record.ContactNumber||'').trim(),_cost:record.CostCenter||'',_costName:record.CostCenterName||'',_level:level,_levelName:displayName(record['Level 1']&&record['Level 1'].toUpperCase()!=='NA'?record['Level 1']:record['Level 2']||record['Level 3']||record['Level 4']||'Unassigned')};
    return e;
  }
  function unique(values){return [...new Set(values.filter(value=>String(value??'').trim()!==''))].sort((a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true,sensitivity:'base'}));}
  function groupBy(records,keyFn){const groups=new Map();for(const record of records){const key=keyFn(record)||'Not specified';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(record);}return groups;}
  function csvEscape(value){const text=String(value??'');return /[",\r\n]/.test(text)?`"${text.replace(/"/g,'""')}"`:text;}
  function downloadCSV(records,columns,filename){const content='\uFEFF'+[columns.map(csvEscape).join(','),...records.map(r=>columns.map(c=>csvEscape(r[c])).join(','))].join('\r\n');const blob=new Blob([content],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);}
  function statusLabel(value){const text=String(value||'').trim();if(/^a$/i.test(text))return 'Active';if(/^(?:l|leave)$/i.test(text))return 'On Leave';if(/^t$/i.test(text))return 'Terminated';if(/^i$/i.test(text))return 'Inactive';return text||'Not specified';}
  function isActive(record){return /^a(?:ctive)?$/i.test(String(record._status||record['CV3 Employment Status']||record.EmploymentStatus||'').trim());}
  function levelLabel(level){return ({4:'Sr. Manager',3:'Manager',2:'Supervisor',1:'Agents'})[level]||'CV3 workforce';}
  window.CV3Data={fields,parseCSV,displayName,normalizeEmployee,unique,groupBy,csvEscape,downloadCSV,statusLabel,isActive,levelLabel};
})();
