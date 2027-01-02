/* Interactive, dependency-free SVG organization chart. */
(function(){
  'use strict';
  const W=218,H=94,EMP_H=72,GAP_X=28,GAP_Y=32,START_X=24,START_Y=24;
  let records=[],tree=null,expanded=new Set(),transform={x:24,y:24,scale:.8},drag=null,searchText='',selectedKey='',initialized=false;
  const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const keyOf=(level,name,parent)=>`${parent}/${level}:${name}`;
  function cleanLevel(record,level){const value=CV3Data.displayName(record[`Level ${level}`]);return !value||value.toUpperCase()==='NA'?'':value;}
  function normalizeLeadName(value){
    const name=CV3Data.displayName(value).trim();
    const comma=name.indexOf(',');
    const reordered=comma>=0?`${name.slice(comma+1)} ${name.slice(0,comma)}`:name;
    return reordered.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');
  }
  function displayLeadName(value){const name=CV3Data.displayName(value).trim();const comma=name.indexOf(',');return comma>=0?`${name.slice(comma+1).trim()} ${name.slice(0,comma).trim()}`:name;}
  function employeeNode(employee,parent){return{key:`${parent.key}/employee:${employee.FusionId||'missing'}:${employee._index}`,name:employee._name||'Name missing',level:0,type:'employee',employee,employees:[employee],children:[],parent,depth:4};}
  function leadGroupNode({name,leadEmployee=null,employees},parentKey){
    const node={key:keyOf(1,name,parentKey),name,level:1,type:'group',employees,leadEmployee,children:[],parent:null,depth:3};
    node.children=employees.slice().sort((a,b)=>String(a._name).localeCompare(String(b._name),undefined,{sensitivity:'base'})).map(employee=>employeeNode(employee,node));
    for(const child of node.children)child.parent=node;
    return node;
  }
  function makeLeadTeams(items,parentKey){
    const leadEmployees=items.filter(e=>String(e.Lead_Agent||'').trim().toLowerCase()==='lead');
    const agents=items.filter(e=>String(e.Lead_Agent||'').trim().toLowerCase()!=='lead');
    const leadByName=new Map();
    for(const lead of leadEmployees)leadByName.set(normalizeLeadName(lead._name),lead);
    const assignedBuckets=new Map(),unassignedActive=[],termed=[],otherUnassigned=[];
    for(const agent of agents){
      const leadName=String(agent.Lead||'').trim();
      const status=CV3Data.statusLabel(agent._status).toLowerCase();
      if(status==='terminated'){termed.push(agent);continue;}
      if(!leadName||/^na$/i.test(leadName)||/^open position$/i.test(leadName)){
        if(!leadName||/^na$/i.test(leadName)){
          if(CV3Data.isActive(agent))unassignedActive.push(agent);
          else otherUnassigned.push(agent);
        }else{
          const groupName='Open Position';
          if(!assignedBuckets.has(groupName))assignedBuckets.set(groupName,[]);
          assignedBuckets.get(groupName).push(agent);
        }
        continue;
      }
      const groupName=displayLeadName(leadName)||'Unassigned Lead';
      if(!assignedBuckets.has(groupName))assignedBuckets.set(groupName,[]);
      assignedBuckets.get(groupName).push(agent);
    }
    const groups=[];
    for(const [name,team] of assignedBuckets){
      if(/^open position$/i.test(name)||team.length===0){groups.push({name,leadEmployee:null,employees:team});continue;}
      const lead=leadByName.get(normalizeLeadName(name));
      if(lead&&team.length>0)groups.push({name:lead._name||name,leadEmployee:lead,employees:team});
    }
    if(unassignedActive.length)groups.push({name:'Active employees',leadEmployee:null,employees:unassignedActive});
    if(termed.length)groups.push({name:'Termed employees',leadEmployee:null,employees:termed});
    if(otherUnassigned.length)groups.push({name:'Other employment status',leadEmployee:null,employees:otherUnassigned});
    if(!groups.length)groups.push({name:'Active employees',leadEmployee:null,employees:agents.filter(e=>CV3Data.statusLabel(e._status).toLowerCase()!=='terminated')});
    return groups.map(group=>leadGroupNode(group,parentKey));
  }
  function makeLevel(items,level,parentKey){
    const grouped=level===2
      ?CV3Data.groupBy(items,e=>`${e.SupervisorFusionId||'No Supervisor ID'}||${cleanLevel(e,2)||e._supervisor||'Unassigned · Level 2'}`)
      :CV3Data.groupBy(items,e=>cleanLevel(e,level)||`Unassigned · Level ${level}`);
    return [...grouped].sort((a,b)=>a[0].localeCompare(b[0],undefined,{sensitivity:'base'})).map(([groupKey,group])=>{
      const name=level===2?(cleanLevel(group[0],2)||group[0]._supervisor||'Unassigned · Level 2'):groupKey;
      const key=keyOf(level,name,parentKey);const node={key,name,level,type:'group',employees:group,children:[],parent:null,depth:5-level};
      if(level===2&&records.some(e=>String(e.Lead_Agent||'').trim()!==''))node.children=makeLeadTeams(group,key);
      else if(level>1)node.children=makeLevel(group,level-1,key);
      else node.children=group.slice().sort((a,b)=>String(a._name).localeCompare(String(b._name),undefined,{sensitivity:'base'})).map(e=>employeeNode(e,node));
      for(const child of node.children)child.parent=node;
      return node;
    });
  }
  function buildTree(){
    if(!records.length){tree=null;return;}
    const top=makeLevel(records,4,'root');
    tree={key:'root',name:'CV3 Workforce',level:0,type:'root',employees:records,children:top,parent:null,depth:0};
    if(!initialized){expanded.add(tree.key);const init=node=>{if(node.type==='group'&&(node.level===4||node.level===3))expanded.add(node.key);node.children.forEach(init);};init(tree);initialized=true;}
  }
  function visibleNodes(node,depth=0){if(!node)return[];node.depth=depth;const result=[node];if(expanded.has(node.key))for(const child of node.children)result.push(...visibleNodes(child,depth+1));return result;}
  function countSpan(node){if(!expanded.has(node.key)||!node.children.length)return 1;return node.children.reduce((sum,c)=>sum+countSpan(c),0);}
  function positions(){
    const visible=visibleNodes(tree),map=new Map(),supervisors=[];
    const collect=node=>{if(node.type==='group'&&node.level===2)supervisors.push(node);node.children.forEach(collect);};collect(tree);
    let laneIndex=0;const branchLanes=new Map(),supervisorLanes=new Map();
    for(const supervisor of supervisors){
      const groups=supervisor.children;
      const first=laneIndex;
      for(const group of groups)branchLanes.set(group.key,laneIndex++);
      supervisorLanes.set(supervisor.key,groups.length?{first,last:laneIndex-1}:null);
    }
    const laneCount=Math.max(1,laneIndex);
    const width=Math.max(650,START_X*2+laneCount*(W+GAP_X)-GAP_X);
    const laneStart=Math.max(START_X,(width-(laneCount*W+Math.max(0,laneCount-1)*GAP_X))/2);
    const laneX=index=>laneStart+index*(W+GAP_X);
    const rowPitch=H+GAP_Y;
    for(const node of visible){
      let x=(width-W)/2,y=START_Y;
      if(node.type==='root'||node.level===4||node.level===3)x=(width-W)/2;
      if(node.level===3)y=START_Y+rowPitch;
      if(node.level===2){
        y=START_Y+rowPitch*2;
        const laneRange=supervisorLanes.get(node.key);
        if(laneRange)x=(laneX(laneRange.first)+laneX(laneRange.last))/2;
      }
      if(node.level===1){x=laneX(branchLanes.get(node.key)??0);y=START_Y+rowPitch*3;}
      if(node.type==='employee'){
        const team=node.parent?.employees||[];
        const index=team.findIndex(employee=>employee._index===node.employee._index);
        x=laneX(branchLanes.get(node.parent?.key)??0);
        y=START_Y+rowPitch*4+Math.max(0,index)*(EMP_H+9);
      }
      map.set(node.key,{x,y,node});
    }
    const maxBottom=visible.reduce((bottom,node)=>{const point=map.get(node.key);return Math.max(bottom,point.y+(node.type==='employee'?EMP_H:H));},0);
    return{visible,map,width,height:maxBottom+START_Y};
  }
  function isSearchMatch(node){if(!searchText)return false;const q=searchText.toLowerCase(),employee=node.type==='employee'?node.employee:node.leadEmployee;return Boolean(employee&&[node.name,employee.JobTitle,employee._supervisor,employee.FusionId,employee.GlobalId].some(v=>String(v||'').toLowerCase().includes(q)));}
  function render(nextRecords){
    if(Array.isArray(nextRecords))records=nextRecords;
    const svg=document.getElementById('orgSvg'),viewport=document.getElementById('orgViewport'),empty=document.querySelector('.chart-empty');
    buildTree();if(!tree){viewport.innerHTML='';empty.classList.add('show');document.getElementById('chartVisibleCount').textContent='0';return;}
    empty.classList.remove('show');const layout=positions(),{map,visible}=layout;document.getElementById('chartVisibleCount').textContent=records.length.toLocaleString();
    svg.setAttribute('viewBox',`0 0 ${layout.width} ${layout.height}`);svg.setAttribute('width',layout.width);svg.setAttribute('height',layout.height);applyView(layout);
    const links=[];for(const item of visible){if(item.parent&&map.has(item.parent.key)){if(item.type==='employee'&&item.parent.children[0]!==item)continue;const a=map.get(item.parent.key),b=map.get(item.key);links.push(`<path class="org-link ${isHighlighted(item)?'highlight':''}" d="M ${a.x+W/2} ${a.y+H} C ${a.x+W/2} ${a.y+GAP_Y+H}, ${b.x+W/2} ${b.y-GAP_Y}, ${b.x+W/2} ${b.y}"/>`);}}
    for(const teamNode of visible.filter(node=>node.level===1&&expanded.has(node.key))){const agents=teamNode.children.filter(child=>child.type==='employee');for(let i=1;i<agents.length;i++){const previous=map.get(agents[i-1].key),next=map.get(agents[i].key);links.push(`<path class="org-link" d="M ${previous.x+W/2} ${previous.y+EMP_H} L ${next.x+W/2} ${next.y}"/>`);}}
    const nodes=visible.map(node=>drawNode(node,map.get(node.key))).join('');viewport.innerHTML=`<g class="org-links">${links.join('')}</g><g class="org-nodes">${nodes}</g>`;
    viewport.querySelectorAll('.org-node').forEach(group=>group.addEventListener('click',event=>{if(event.target.closest('.node-toggle'))return;event.stopPropagation();selectedKey=group.dataset.key;renderSelection();showDetails(layout.map.get(selectedKey)?.node);}));
    viewport.querySelectorAll('.node-toggle').forEach(toggle=>toggle.addEventListener('click',event=>{event.stopPropagation();const key=toggle.dataset.key;if(expanded.has(key))expanded.delete(key);else expanded.add(key);render();}));
    viewport.querySelectorAll('.org-node[data-employee-index]').forEach(group=>group.addEventListener('dblclick',event=>{event.stopPropagation();const employee=records.find(e=>e._index===Number(group.dataset.employeeIndex));if(employee)CV3App.showEmployee(employee);}));
    if(!svg.dataset.positioned){fit();svg.dataset.positioned='true';}
  }
  function isHighlighted(node){if(!searchText)return false;let current=node;while(current){if(isSearchMatch(current))return true;current=current.parent;}return false;}
  function drawNode(node,point){
    const {x,y}=point,isEmployee=node.type==='employee',level=node.level,accent=isEmployee?'#8c8c8c':node.leadEmployee?'#006443':level===3&&normalizeLeadName(node.name)==='derrick holland'?'#D40511':level===4?'#333333':level===3?'#8c8c8c':level===2?'#ffcc00':'#b8b8b8',selected=selectedKey===node.key,match=isSearchMatch(node),nodeHeight=isEmployee?EMP_H:H;
    const subtitle=isEmployee?(node.employee.JobTitle||'Job title not specified'):(node.leadEmployee?'TEAM LEAD':node.name.toLowerCase()==='open position'?'LEAD VACANCY':node.name.toLowerCase()==='termed employees'?'TERMINATED AGENTS':node.name.toLowerCase()==='active employees'?'NO LEAD ASSIGNED':level?'AGENT TEAM':'WORKFORCE');
    const leadCount=node.children.filter(child=>child.leadEmployee).length,branchEmployeeCount=node.children.reduce((sum,child)=>sum+child.employees.length,0),activeCount=node.employees.filter(CV3Data.isActive).length,termedCount=node.employees.filter(employee=>CV3Data.statusLabel(employee._status).toLowerCase()==='terminated').length;
    const count=node.type==='employee'?'':node.leadEmployee?`${node.employees.length} agent${node.employees.length===1?'':'s'}`:level===2&&leadCount?`${leadCount} lead${leadCount===1?'':'s'} · ${branchEmployeeCount} agents`:level===2&&node.children.length?`${activeCount} active · ${termedCount} termed`:level===2?`${node.employees.length} reports · ${node.employees.length} total`:`${node.employees.length} employee${node.employees.length===1?'':'s'}`;
    const detail=isEmployee?`${node.employee._shift||'Shift not specified'} · ${CV3Data.statusLabel(node.employee._status)}`:`${CV3Data.unique(node.employees.map(e=>e._supervisor)).length} supervisor${CV3Data.unique(node.employees.map(e=>e._supervisor)).length===1?'':'s'} · ${CV3Data.unique(node.employees.map(e=>e._shift)).length} shifts`;
    const shownName=node.name.length>28?node.name.slice(0,26)+'…':node.name;
    const more=node.children.length>0,expandedNow=expanded.has(node.key),toggle=more?`<circle class="node-toggle" data-key="${esc(node.key)}" cx="${W-14}" cy="13" r="9"/><text class="node-toggle-text" x="${W-14}" y="17" text-anchor="middle">${expandedNow?'−':'+'}</text>`:'';
    const base=match?'#fff5ed':'#fff';
    const displayCount=isEmployee?'':count;
    return `<g class="org-node ${selected?'selected':''} ${isEmployee?'agent-node':''}" data-key="${esc(node.key)}" ${isEmployee?`data-employee-index="${node.employee._index}"`:''} transform="translate(${x} ${y})" role="button" tabindex="0" aria-label="${esc(node.name)}, ${esc(displayCount||subtitle)}"><rect width="${W}" height="${nodeHeight}" rx="9" fill="${base}"/><rect class="node-accent" x="0" y="0" width="5" height="${nodeHeight}" rx="3" style="fill:${accent};stroke:none"/><text class="node-name" x="15" y="24">${esc(shownName)}</text>${toggle}<text class="node-meta" x="15" y="43">${esc(subtitle.length>32?subtitle.slice(0,30)+'…':subtitle)}</text><text class="node-count" x="15" y="${isEmployee?62:62}">${esc(isEmployee?detail:displayCount)}</text></g>`;
  }
  function renderSelection(){document.querySelectorAll('.org-node').forEach(node=>node.classList.toggle('selected',node.dataset.key===selectedKey));}
  function distribution(items,key){const groups=CV3Data.groupBy(items,e=>key(e)||'Not specified');return [...groups].sort((a,b)=>b[1].length-a[1].length).slice(0,6).map(([name,group])=>`${name} · ${group.length}`).join(' / ')||'—';}
  function showDetails(node){
    const panel=document.getElementById('employeeDetail');if(!node){panel.innerHTML='<div class="detail-empty"><span class="detail-icon">♧</span><b>Employee details</b><p>Select an employee or reporting group on the chart.</p></div>';return;}
    if(node.type==='employee'){
      const e=node.employee,details=[['Employee ID',e.FusionId],['Global ID',e.GlobalId],['Email',e.Email],['Supervisor',e._supervisor],['Contact Number',e._contactNumber],['Lead / Agent',e.Lead_Agent],['CV3 Shift',e._shift],['CV3 Employment Status',CV3Data.statusLabel(e._status)],['CV3 Employment Type',e._employmentType],['Job Title',e.JobTitle]];
      panel.innerHTML=`<div class="detail-person-top"><span class="avatar">${esc(initials(e._name))}</span><h3>${esc(e._name||'Name missing')}</h3><p>${esc(e.JobTitle||'Job title not specified')}</p></div><div class="detail-fields">${details.map(([label,value])=>`<div class="detail-field"><small>${esc(label)}</small><b>${esc(value||'—')}</b></div>`).join('')}</div><button class="button button-secondary detail-action" id="chartEmployeeDirectory">Open directory record</button>`;
      document.getElementById('chartEmployeeDirectory').addEventListener('click',()=>CV3App.showEmployee(e));return;
    }
    if(node.leadEmployee){const lead=node.leadEmployee;panel.innerHTML=`<div class="detail-person-top"><span class="avatar">${esc(initials(lead._name))}</span><h3>${esc(lead._name||'Lead name missing')}</h3><p>${esc(lead.JobTitle||'Team Lead')}</p></div><div class="detail-fields"><div class="detail-field"><small>Role</small><b>Lead</b></div><div class="detail-field"><small>Employee ID</small><b>${esc(lead.FusionId||'—')}</b></div><div class="detail-field"><small>Supervisor</small><b>${esc(lead._supervisor||'—')}</b></div><div class="detail-field"><small>Agents reporting</small><b>${node.employees.length}</b></div><div class="detail-field"><small>Shift distribution</small><b>${esc(distribution(node.employees,e=>e._shift))}</b></div></div><button class="button button-secondary detail-action" id="chartLeadDirectory">Open lead directory record</button>`;document.getElementById('chartLeadDirectory').addEventListener('click',()=>CV3App.showEmployee(lead));return;}
    const employees=node.employees,reporters=CV3Data.unique(employees.map(e=>e._supervisor)),newHierarchy=records.some(e=>String(e.Lead_Agent||'').trim()!==''),directReports=node.level===2?(newHierarchy?node.children.filter(child=>child.leadEmployee).length:employees.length):'—',leaders=node.level===2?`<div class="detail-field"><small>Supervisor IDs</small><b>${esc(CV3Data.unique(employees.map(e=>e.SupervisorFusionId)).join(', ')||'—')}</b></div>`:'';
    panel.innerHTML=`<div class="detail-person-top"><span class="avatar">${esc(node.level?CV3Data.levelLabel(node.level).slice(0,2).toUpperCase():'CV')}</span><h3>${esc(node.name)}</h3><p>${esc(node.level?CV3Data.levelLabel(node.level):'CV3 workforce')}</p></div><div class="detail-fields"><div class="detail-field"><small>Employees in group</small><b>${employees.length}</b></div><div class="detail-field"><small>Direct reports represented</small><b>${directReports}</b></div><div class="detail-field"><small>Total downstream employees</small><b>${employees.length}</b></div><div class="detail-field"><small>Supervisor names</small><b>${esc(reporters.join(', ')||'—')}</b></div>${leaders}<div class="detail-field"><small>Shift distribution</small><b>${esc(distribution(employees,e=>e._shift))}</b></div><div class="detail-field"><small>Employment status</small><b>${esc(distribution(employees,e=>CV3Data.statusLabel(e._status)))}</b></div></div>${node.level===2?'<button class="button button-secondary detail-action" id="filterManager">Filter this supervisor</button>':''}`;
    const filter=document.getElementById('filterManager');if(filter)filter.addEventListener('click',()=>CV3App.setQuickFilter('supervisor',node.name));
  }
  function applyView(layout){const viewport=document.getElementById('orgViewport');viewport.setAttribute('transform',`translate(${transform.x} ${transform.y}) scale(${transform.scale})`);const svg=document.getElementById('orgSvg');svg.style.width=`${Math.max(layout.width*transform.scale,svg.parentElement.clientWidth)}px`;svg.style.height=`${Math.max(layout.height*transform.scale,svg.parentElement.clientHeight)}px`;}
  function fit(){if(!tree)return;const svg=document.getElementById('orgSvg'),layout=positions(),box=svg.parentElement.getBoundingClientRect();transform.scale=Math.min(1,(box.width-48)/layout.width);transform.x=Math.max(20,(box.width-layout.width*transform.scale)/2);transform.y=20;applyView(layout);}
  function setZoom(multiplier){if(!tree)return;const old=transform.scale;transform.scale=Math.max(.2,Math.min(1.6,old*multiplier));applyView(positions());}
  function reveal(query){searchText=String(query||'').trim();if(!searchText){render();return;}const q=searchText.toLowerCase();const found=records.find(e=>[e._name,e.JobTitle,e._supervisor,e.FusionId,e.GlobalId].some(v=>String(v||'').toLowerCase().includes(q)));let target=null;if(found){const locate=node=>{if(!node)return null;if((node.type==='employee'&&node.employee._index===found._index)||node.leadEmployee?._index===found._index)return node;for(const child of node.children){const result=locate(child);if(result)return result;}return null;};target=locate(tree);let current=target;while(current){expanded.add(current.key);current=current.parent;}if(target)selectedKey=target.key;}
    render();if(found){fit();const selected=positions().map.get(selectedKey)?.node;showDetails(selected);}
  }
  function exportEasyView(){
    if(!records.length){CV3App.toast('Load a CSV before downloading the chart.');return;}
    const groups=CV3Data.groupBy(records,e=>e._supervisor||'Supervisor not specified');
    const supervisors=[...groups].sort((a,b)=>a[0].localeCompare(b[0],undefined,{sensitivity:'base'}));
    const level4=CV3Data.displayName(records[0]['Level 4'])||'CV3 workforce',level3=CV3Data.displayName(records[0]['Level 3'])||'Operations';
    const shifts=CV3Data.unique(records.map(e=>e._shift));
    const cards=supervisors.map(([supervisor,team])=>{
      const shiftMix=[...CV3Data.groupBy(team,e=>e._shift||'Not specified')].map(([shift,people])=>`${shift}: ${people.length}`).join(' · ');
      const people=team.slice().sort((a,b)=>a._name.localeCompare(b._name,undefined,{sensitivity:'base'})).map(e=>`<article class="person"><div class="person-name">${esc(e._name||'Name missing')}</div><div class="person-role">${esc(e.JobTitle||'Job title not specified')}</div><div class="person-tags"><span>${esc(e._shift||'Shift not specified')}</span><span>${esc(CV3Data.statusLabel(e._status))}</span><span>${esc(e._employmentType||'Type not specified')}</span></div></article>`).join('');
      return `<section class="team"><header class="team-head"><div><div class="team-kicker">SUPERVISOR</div><h2>${esc(supervisor)}</h2><p>${esc(shiftMix||'No shift assignment')}</p></div><strong>${team.length}<small> employees</small></strong></header><div class="people">${people}</div></section>`;
    }).join('');
    const generated=new Date().toLocaleString();
    const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CV3 Organization Chart · Easy View</title><style>*{box-sizing:border-box}body{margin:0;background:#f4f5f6;color:#333;font:15px/1.45 "Segoe UI",Arial,sans-serif}.header{position:sticky;top:0;z-index:2;padding:20px max(22px,calc((100vw - 1300px)/2));background:#fff;border-bottom:4px solid #ffcc00;box-shadow:0 2px 9px #0000000c}.eyebrow{color:#777;font-size:12px;font-weight:700;letter-spacing:1px}.eyebrow b{color:#d40511}.header h1{margin:5px 0;font-size:25px}.header p,.meta{margin:3px 0;color:#777;font-size:13px}.teams{max-width:1300px;margin:22px auto;padding:0 22px 34px}.leadership{margin:0 0 18px;padding:15px 18px;border-left:5px solid #d40511;border-radius:8px;background:#fff;box-shadow:0 2px 8px #0000000a}.leadership span{display:block;color:#888;font-size:10px;font-weight:700;letter-spacing:1px}.leadership strong{font-size:17px}.leadership i{padding:0 9px;color:#d40511;font-style:normal}.team{margin:0 0 18px;overflow:hidden;border:1px solid #e3e5e8;border-radius:9px;background:#fff;box-shadow:0 2px 8px #0000000a;break-inside:avoid}.team-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid #ececee;background:#fffdf6}.team-kicker{color:#8e7a36;font-size:10px;font-weight:800;letter-spacing:1px}.team h2{margin:2px 0;font-size:18px}.team-head p{margin:0;color:#777;font-size:12px}.team-head>strong{flex:none;color:#333;font-size:23px}.team-head small{font-size:11px;font-weight:500}.people{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:9px;padding:13px}.person{min-width:0;padding:11px;border:1px solid #ececee;border-radius:7px;background:#fff}.person-name{overflow:hidden;color:#333;font-size:14px;font-weight:700;text-overflow:ellipsis;white-space:nowrap}.person-role{margin-top:3px;color:#666;font-size:12px}.person-tags{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}.person-tags span{padding:3px 7px;border-radius:12px;background:#fff4c2;color:#655315;font-size:10px}.person-area{margin-top:7px;color:#777;font-size:11px}.footer{max-width:1300px;margin:0 auto;padding:0 22px 22px;color:#888;font-size:11px}@media(max-width:600px){.header{padding:15px}.teams{padding:0 12px 22px}.people{grid-template-columns:1fr}.team-head h2{font-size:16px}}@media print{body{background:#fff}.header{position:static;box-shadow:none}.teams{max-width:none;margin:12px 0}.team{box-shadow:none;break-inside:avoid}.people{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;padding:8px}.person{padding:7px}.person-name{font-size:11px}.person-role,.person-area{font-size:9px}.person-tags span{font-size:8px}.footer{padding-bottom:0}}</style></head><body><header class="header"><div class="eyebrow">DHL EXPRESS <b>•</b> CVG HUB</div><h1>CV3 Organization Chart</h1><p>${records.length} employee records · ${supervisors.length} supervisor teams · CV3 shift distribution: ${esc(shifts.join(', ')||'Not specified')}</p><div class="meta">Easy-view download · Generated ${esc(generated)} · Use your browser’s find to locate an employee.</div></header><main class="teams"><div class="leadership"><span>LEVEL 4</span><strong>${esc(level4)}</strong><i>›</i><span>LEVEL 3</span><strong>${esc(level3)}</strong></div>${cards}</main><footer class="footer">Employee fields are included from the selected roster view. CV3 Employment Status and CV3 Shifts are displayed using their descriptive CSV values.</footer></body></html>`;
    const brandedHtml=html.replace('<h1>CV3 Organization Chart</h1>','<h1>CV3 Workforce Manager — Organization Chart</h1>').replace('<span>LEVEL 4</span>','<span>SR. MANAGER</span>').replace('<span>LEVEL 3</span>','<span>MANAGER</span>');
    const printWindow=window.open('', '_blank');
    if(!printWindow){CV3App.toast('Pop-up blocked. Allow pop-ups to open the PDF print view.');return;}
    printWindow.document.open();printWindow.document.write(brandedHtml);printWindow.document.close();printWindow.onload=()=>{printWindow.focus();printWindow.print();};
  }
  const svg=document.getElementById('orgSvg');svg.addEventListener('pointerdown',event=>{if(event.target.closest('.org-node'))return;drag={startX:event.clientX,startY:event.clientY,x:transform.x,y:transform.y,id:event.pointerId};svg.setPointerCapture(event.pointerId);});svg.addEventListener('pointermove',event=>{if(!drag)return;transform.x=drag.x+(event.clientX-drag.startX);transform.y=drag.y+(event.clientY-drag.startY);document.getElementById('orgViewport').setAttribute('transform',`translate(${transform.x} ${transform.y}) scale(${transform.scale})`);});svg.addEventListener('pointerup',()=>{drag=null;});svg.addEventListener('pointercancel',()=>{drag=null;});
  document.getElementById('zoomIn').addEventListener('click',()=>setZoom(1.2));document.getElementById('zoomOut').addEventListener('click',()=>setZoom(.83));document.getElementById('fitChart').addEventListener('click',fit);document.getElementById('resetChart').addEventListener('click',()=>{expanded.clear();initialized=false;selectedKey='';searchText='';buildTree();render();fit();showDetails(null);});document.getElementById('exportChart').addEventListener('click',exportEasyView);const fullScreenButton=document.getElementById('fullScreenChart');fullScreenButton.addEventListener('click',async()=>{const target=document.querySelector('.org-layout');try{if(!document.fullscreenElement)await target.requestFullscreen();else await document.exitFullscreen();setTimeout(fit,150);}catch{CV3App.toast('Fullscreen is not available in this browser context.');}});document.addEventListener('fullscreenchange',()=>{const label=fullScreenButton.querySelector('.fullscreen-label');const active=Boolean(document.fullscreenElement);label.textContent=active?'Exit full screen':'Full screen';fullScreenButton.title=active?'Exit full screen':'Enter full screen';fullScreenButton.setAttribute('aria-label',active?'Exit full screen':'Enter full screen');fullScreenButton.classList.toggle('is-fullscreen',active);setTimeout(fit,150);});window.addEventListener('resize',()=>{if(tree)fit();});
  document.getElementById('chartSearch').addEventListener('input',event=>reveal(event.target.value));
  function initials(name){return String(name||'?').trim().split(/\s+/).slice(0,2).map(p=>p[0]||'').join('').toUpperCase()||'?';}
  window.CV3OrgChart={render,reveal,focusEmployee(employee){if(!employee)return;CV3App.navigate('orgchart');reveal(employee._name||employee.FusionId);},fit};
})();
