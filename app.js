/* Application state, local-file CSV workflows, filters, navigation and employee detail modal. */
(function(){
  'use strict';
  let rawEmployees=[],employees=[],draftFilters={},activeFilters={},sourceLabel='',lastLoaded=null,sourceModified=null,retainedFileHandle=null,toastTimer;
  const filterIds={supervisor:'filterSupervisor',shift:'filterShift',cost:'filterCostCenter',job:'filterJobTitle',status:'filterStatus',level:'filterLevel'};
  const titles={dashboard:'Workforce overview',orgchart:'Organization chart',directory:'Employee directory',supervisors:'Supervisor view',shifts:'Shift analysis'};
  const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const initials=name=>String(name||'?').trim().split(/\s+/).slice(0,2).map(p=>p[0]||'').join('').toUpperCase()||'?';
  function toast(message){const element=document.getElementById('toast');element.textContent=message;element.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>element.classList.remove('show'),3700);}
  function setNotice(message,visible=true){const el=document.getElementById('dataNotice');el.querySelector('span:nth-child(2)').innerHTML=message;el.hidden=!visible;}
  function populateFilters(){
    const values={supervisor:CV3Data.unique(employees.map(e=>e._supervisor)),shift:CV3Data.unique(employees.map(e=>e._shift)),cost:CV3Data.unique(employees.map(e=>e._costName||'Cost center name not specified')),job:CV3Data.unique(employees.map(e=>e.JobTitle)),status:CV3Data.unique(employees.map(e=>CV3Data.statusLabel(e._status))),level:CV3Data.unique(employees.map(e=>e._level))};
    for(const [key,id] of Object.entries(filterIds)){const select=document.getElementById(id),old=draftFilters[key]||'',options=values[key].map(value=>({value,label:key==='shift'?`Shift ${value}`:value}));select.innerHTML=`<option value="">All ${key==='cost'?'cost centers':key==='job'?'job titles':key==='level'?'organizational roles':key==='status'?'statuses':key==='shift'?'shifts':'supervisors'}</option>`+options.map(option=>`<option value="${esc(option.value)}">${esc(option.label)}</option>`).join('');select.value=options.some(option=>option.value===old)?old:'';draftFilters[key]=select.value;}
  }
  function getFiltered(){
    return employees.filter(e=>{
      if(activeFilters.supervisor&&e._supervisor!==activeFilters.supervisor)return false;
      if(activeFilters.shift&&e._shift!==activeFilters.shift)return false;
      if(activeFilters.cost&&(e._costName||'Cost center name not specified')!==activeFilters.cost)return false;
      if(activeFilters.job&&e.JobTitle!==activeFilters.job)return false;
      if(activeFilters.status&&CV3Data.statusLabel(e._status)!==activeFilters.status)return false;
      if(activeFilters.level&&e._level!==activeFilters.level)return false;
      return true;
    });
  }
  function renderCurrent(){
    const filtered=getFiltered();CV3Dashboard.render(filtered);CV3Directory.render(filtered);CV3OrgChart.render(filtered);
    document.getElementById('filterCount').textContent=filtered.length===employees.length?'All roster':`${filtered.length.toLocaleString()} of ${employees.length.toLocaleString()}`;
    document.getElementById('chartVisibleCount').textContent=filtered.length.toLocaleString();
    document.getElementById('rosterChipText').textContent=employees.length?`${employees.length.toLocaleString()} roster records`:'Roster not loaded';
  }
  function applyFilters(){activeFilters={...draftFilters};renderCurrent();}
  function setQuickFilter(field,value){
    const id=filterIds[field];if(!id)return;const select=document.getElementById(id);let selected=String(value||'');
    if(field==='cost'){const match=employees.find(e=>e._cost===selected||e._costName===selected);selected=match?(match._costName||'Cost center name not specified'):selected;}
    if(field==='status')selected=CV3Data.statusLabel(selected);
    if(![...select.options].some(option=>option.value===selected)){toast(`No matching ${field} filter is available in this roster.`);return;}
    select.value=selected;draftFilters[field]=selected;activeFilters[field]=selected;renderCurrent();
  }
  function navigate(page){if(!titles[page])return;document.querySelectorAll('.nav-item').forEach(button=>button.classList.toggle('active',button.dataset.page===page));document.querySelectorAll('.page-view').forEach(view=>view.classList.toggle('active',view.id===`page-${page}`));document.title=`${titles[page]} | CV3 Workforce Manager`;if(location.hash!==`#${page}`)history.replaceState(null,'',`#${page}`);if(page==='orgchart')requestAnimationFrame(()=>CV3OrgChart.fit());}
  function readableFileTime(file){return file&&Number.isFinite(file.lastModified)?new Date(file.lastModified).toLocaleString():'Not provided by browser';}
  function updateHeader(){document.getElementById('rosterChipText').textContent=employees.length?`${employees.length.toLocaleString()} roster records`:'Roster not loaded';}
  function refreshNotice(){if(!employees.length)return;const modified=sourceModified?`<b>Source file modified:</b> ${esc(sourceModified)}`:'<b>Source file modified:</b> Not provided by browser';const refreshHint=sourceLabel==='data.csv'?' · Refresh reloads this default project-folder file.':retainedFileHandle?' · Saved file access is available in this browser when permitted.':' · Select the updated CSV only when switching to another file.';setNotice(`<b>Loaded:</b> ${esc(sourceLabel||'CSV file')} · ${employees.length.toLocaleString()} roster records. ${modified}${refreshHint}`,true);}
  function parseAndCommit(text,filename,modified){
    const parsed=CV3Data.parseCSV(text);if(!parsed.length)throw new Error('No employee records were found. The previous valid roster is unchanged.');if(!parsed[0]._headerAvailable)throw new Error('This CSV does not contain FusionId or EmployeeName columns. The previous valid roster is unchanged.');if(!parsed.some(row=>row.FusionId||row.EmployeeName))throw new Error('No employee identifiers or names were found in this CSV. The previous valid roster is unchanged.');
    rawEmployees=parsed;employees=parsed.map(CV3Data.normalizeEmployee);sourceLabel=filename;sourceModified=modified||null;lastLoaded=new Date();draftFilters={};activeFilters={};document.getElementById('directorySearch').value='';populateFilters();for(const id of Object.values(filterIds))document.getElementById(id).value='';
    if(window.CV3Directory)CV3Directory.resetPage();updateHeader();renderCurrent();refreshNotice();toast(`Loaded ${employees.length.toLocaleString()} employee records from ${filename}.`);
  }
  function readFile(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result??''));reader.onerror=()=>reject(new Error(reader.error?.message||'The browser could not read this file.'));reader.onabort=()=>reject(new Error('File reading was cancelled.'));reader.readAsText(file);});}
  async function loadFile(file){if(!file)return;try{const text=await readFile(file);parseAndCommit(text,file.name,readableFileTime(file));}catch(error){toast(error.message||'Unable to load this CSV.');setNotice(`<b>CSV could not be loaded.</b> ${esc(error.message||'Check the file and try again.')} Your last valid roster is still available.`,true);}}
  const idb={
    open(){return new Promise((resolve,reject)=>{if(!('indexedDB'in window)){reject(new Error('Browser file-handle storage is unavailable.'));return;}const request=indexedDB.open('cv3-workforce',1);request.onupgradeneeded=()=>request.result.createObjectStore('handles');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});},
    async get(){const db=await this.open();return new Promise((resolve,reject)=>{const request=db.transaction('handles','readonly').objectStore('handles').get('roster');request.onsuccess=()=>resolve(request.result||null);request.onerror=()=>reject(request.error);});},
    async put(handle){const db=await this.open();return new Promise((resolve,reject)=>{const request=db.transaction('handles','readwrite').objectStore('handles').put(handle,'roster');request.onsuccess=()=>resolve();request.onerror=()=>reject(request.error);});}
  };
  async function loadFromHandle(handle,askPermission){
    if(!handle)throw new Error('No saved file handle is available. Select the CSV again.');
    let permission=await handle.queryPermission({mode:'read'});
    if(permission!=='granted'&&askPermission)permission=await handle.requestPermission({mode:'read'});
    if(permission!=='granted')throw new Error('Browser permission is unavailable. Please select the CSV file again.');
    const file=await handle.getFile();await loadFile(file);
  }
  async function chooseCSV(){
    if(window.showOpenFilePicker){try{const [handle]=await window.showOpenFilePicker({multiple:false,excludeAcceptAllOption:false,types:[{description:'CSV roster',accept:{'text/csv':['.csv']}}]});retainedFileHandle=handle;try{await idb.put(handle);}catch{}await loadFromHandle(handle,false);return;}catch(error){if(error.name==='AbortError')return;if(error.name==='NotAllowedError'||error.name==='SecurityError'){toast('File Access API is restricted here. Choose the CSV in the browser file picker.');}else if(error.message&&!/cancel/i.test(error.message)){toast(error.message);return;}}}
    document.getElementById('csvFileInput').click();
  }
  async function refreshData(){
    if(sourceLabel==='data.csv'){try{await loadDefaultCSV(true);return;}catch(error){toast(error.message);}}
    if(retainedFileHandle){try{await loadFromHandle(retainedFileHandle,true);return;}catch(error){setNotice(`<b>Saved file access is no longer permitted.</b> ${esc(error.message)} Use <b>Load / Update CSV</b> to select the file again. The last valid roster remains available.`,true);toast(error.message);return;}}
    if(sourceLabel){toast('Please select the updated data.csv again; this browser did not grant a persistent file handle.');document.getElementById('csvFileInput').click();return;}
    try{await loadDefaultCSV(true);}catch(error){toast(error.message);}
  }
  async function loadDefaultCSV(manual=false){
    try{const response=await fetch('data.csv',{cache:'no-store'});if(!response.ok)throw new Error(`Could not load data.csv (HTTP ${response.status}).`);const text=await response.text();const modifiedHeader=response.headers.get('Last-Modified');parseAndCommit(text,'data.csv',modifiedHeader?new Date(modifiedHeader).toLocaleString():null);}
    catch(error){if(manual)throw new Error('Automatic data.csv access is blocked or unavailable. Select the roster with “Load / Update CSV”.');setNotice('<b>Local CSV access is blocked by this browser.</b> Choose data.csv with <b>Load / Update CSV</b>. No browser security settings need to be changed.',true);}
  }
  function showEmployee(employee){
    const fields=[['Employee ID',employee.FusionId],['Global ID',employee.GlobalId],['Email',employee.Email],['Supervisor',employee._supervisor],['Supervisor ID',employee.SupervisorFusionId],['CV3 Shifts',employee._shift],['CV3 Employment Status',employee._status],['CV3 Employment Type',employee._employmentType],['Job code',employee.JobCode],['Job title',employee.JobTitle]];
    document.getElementById('modalContent').innerHTML=`<div class="modal-employee-head"><span class="avatar">${esc(initials(employee._name))}</span><div><h2 id="modalTitle">${esc(employee._name||'Name missing')}</h2><p>${esc(employee.JobTitle||'Job title not specified')} · ${esc(employee._supervisor||'Supervisor not specified')}</p></div></div><div class="modal-data-grid">${fields.map(([name,value])=>`<div class="modal-data-field"><small>${esc(name)}</small><b>${esc(value||'—')}</b></div>`).join('')}</div><div class="modal-actions"><button class="button button-primary" id="downloadEmployeeCsv">↓ Download employee CSV</button><button class="button button-secondary" id="closeEmployee">Close</button></div>`;
    document.getElementById('modalBackdrop').hidden=false;document.getElementById('downloadEmployeeCsv').addEventListener('click',()=>{const safeName=(employee._name||'employee').normalize('NFKD').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'')||'employee';CV3Data.downloadCSV([employee],CV3Data.fields,`cv3-${safeName}-${employee.FusionId||'record'}.csv`);toast(`Downloaded CSV for ${employee._name||'employee'}.`);});document.getElementById('closeEmployee').addEventListener('click',()=>document.getElementById('modalBackdrop').hidden=true);
  }
  const loginBackdrop=document.getElementById('loginBackdrop'),loginForm=document.getElementById('loginForm'),loginUsername=document.getElementById('loginUsername'),loginPassword=document.getElementById('loginPassword'),loginError=document.getElementById('loginError'),appShell=document.getElementById('appShell');
  appShell.classList.add('locked');
  function unlockApp(){loginBackdrop.classList.add('hidden');appShell.classList.remove('locked');appShell.removeAttribute('aria-hidden');navigate('dashboard');}
  loginForm.addEventListener('submit',event=>{event.preventDefault();if(loginUsername.value.trim()==='cv3roster'&&loginPassword.value==='cvgcrn123'){sessionStorage.setItem('cv3Authenticated','true');unlockApp();}else{loginError.textContent='Incorrect username or password.';loginPassword.select();}});
  if(sessionStorage.getItem('cv3Authenticated')==='true')unlockApp();else setTimeout(()=>loginUsername.focus(),50);
  document.querySelectorAll('.nav-item').forEach(button=>button.addEventListener('click',()=>navigate(button.dataset.page)));
  document.getElementById('applyFilters').addEventListener('click',applyFilters);
  document.getElementById('clearFilters').addEventListener('click',()=>{draftFilters={};activeFilters={};for(const id of Object.values(filterIds))document.getElementById(id).value='';applyFilters();});
  for(const [key,id] of Object.entries(filterIds))document.getElementById(id).addEventListener('change',event=>{draftFilters[key]=event.target.value;});
  document.addEventListener('keydown',event=>{if(event.key==='Escape')document.getElementById('modalBackdrop').hidden=true;});
  document.getElementById('loadCsvButton').addEventListener('click',chooseCSV);document.getElementById('refreshButton').addEventListener('click',refreshData);document.getElementById('csvFileInput').addEventListener('change',event=>{const file=event.target.files?.[0];if(file){retainedFileHandle=null;loadFile(file);}event.target.value='';});
  document.getElementById('dismissNotice').addEventListener('click',()=>document.getElementById('dataNotice').hidden=true);
  document.getElementById('modalClose').addEventListener('click',()=>document.getElementById('modalBackdrop').hidden=true);document.getElementById('modalBackdrop').addEventListener('click',event=>{if(event.target.id==='modalBackdrop')event.currentTarget.hidden=true;});
  window.CV3App={getFiltered,renderCurrent,setQuickFilter,showEmployee,navigate,toast};
  async function startup(){const initialPage=location.hash.replace('#','');if(titles[initialPage])navigate(initialPage);await loadDefaultCSV(false);if(employees.length)return;try{const handle=await idb.get();if(handle){retainedFileHandle=handle;const permission=await handle.queryPermission({mode:'read'});if(permission==='granted')await loadFromHandle(handle,false);else setNotice('<b>The default data.csv could not be opened and saved-file access needs permission.</b> Click <b>Refresh</b> to re-authorize, or choose the roster with <b>Load / Update CSV</b>.',true);}}catch{}}
  startup();
})();
