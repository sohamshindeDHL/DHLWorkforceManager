/* Native SVG workforce charts and dashboard KPI cards. */
(function(){
  'use strict';
  const palette=['#8c8c8c','#ffcc00','#333333','#b8b8b8','#d9d9d9','#595959','#e7c84a','#a6a6a6','#707070'];
  const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  function requestFilter(field,value){if(window.CV3App)window.CV3App.setQuickFilter(field,value);}
  function barChart(records,key,label){
    const counts=new Map();for(const e of records){const value=key(e)||'Not specified';counts.set(value,(counts.get(value)||0)+1);}
    const series=[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],undefined,{sensitivity:'base'}));
    const width=540,rowHeight=25,top=6,left=150,right=40,height=Math.max(60,series.length*rowHeight+top+4),max=Math.max(1,...series.map(item=>item[1])),barWidth=width-left-right;
    const rows=series.map(([name,count],index)=>{const y=top+index*rowHeight,fill=palette[index%palette.length],bar=Math.max(count?3:0,(count/max)*barWidth);return `<g class="bar-hit" tabindex="0" role="button" aria-label="Filter by ${esc(name)}: ${count} employees" data-label="${esc(name)}"><title>${esc(name)} · ${count} employees · click to filter</title><text x="${left-9}" y="${y+13}" text-anchor="end" font-size="9" fill="#777c84">${esc(name.length>25?name.slice(0,23)+'…':name)}</text><rect x="${left}" y="${y+3}" width="${barWidth}" height="11" rx="4" fill="#f2f3f4"/><rect class="bar-fill" x="${left}" y="${y+3}" width="${bar}" height="11" rx="4" fill="${fill}"/><text x="${Math.min(width-3,left+bar+7)}" y="${y+13}" font-size="9" font-weight="700" fill="#666b73">${count}</text><rect x="0" y="${y}" width="${width}" height="${rowHeight}" fill="transparent"/></g>`;}).join('');
    return `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMinYMin meet" aria-label="${esc(label)} bar chart">${rows}</svg>`;
  }
  function donutChart(records){
    const counts=new Map();for(const e of records){const key=e._shift||'Not specified';counts.set(key,(counts.get(key)||0)+1);}
    const series=[...counts].sort((a,b)=>b[1]-a[1]);const total=records.length||1,circ=2*Math.PI*48;let offset=0;
    const arcs=series.map(([name,count],i)=>{const dash=circ*count/total,color=palette[i%palette.length],start=offset;offset+=dash;return `<circle cx="70" cy="70" r="48" fill="none" stroke="${color}" stroke-width="15" stroke-dasharray="${dash} ${circ-dash}" stroke-dashoffset="-${start}" transform="rotate(-90 70 70)" class="donut-segment" data-label="${esc(name)}" tabindex="0" role="button"><title>${esc(name)} · ${count} employees</title></circle>`;}).join('');
    const legend=series.map(([name,count],i)=>`<div class="legend-row" role="button" tabindex="0" data-label="${esc(name)}"><span class="legend-dot" style="background:${palette[i%palette.length]}"></span><span>${esc(name)}</span><b class="legend-value">${count}</b></div>`).join('');
    return `<div class="donut-layout"><svg class="donut-svg" viewBox="0 0 140 140" aria-label="Employees by shift">${arcs}<text x="70" y="68" text-anchor="middle" class="donut-center-main">${records.length}</text><text x="70" y="82" text-anchor="middle" class="donut-center-sub">EMPLOYEES</text></svg><div class="chart-legend">${legend||'<span class="legend-row">No roster data</span>'}</div></div>`;
  }
  function card(title,subtitle,records,html,classes=''){
    return `<article class="chart-card ${classes}"><div class="chart-card-head"><div><h3>${title}</h3><p>${subtitle}</p></div><span class="chart-total">${records.length} people</span></div><div class="${html.startsWith('<div class="donut-layout"')?'':'chart-svg-wrap'}">${html}</div></article>`;
  }
  function bindChartClicks(root,field){
    root.querySelectorAll('[data-label]').forEach(node=>{const run=()=>requestFilter(field,node.getAttribute('data-label'));node.addEventListener('click',run);node.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();run();}});});
  }
  function render(records){
    const kpis=[
      ['Total employees',records.length,'Total Employees include Terms and On leave employees.','♧'],
      ['Active employees',records.filter(CV3Data.isActive).length,'Employment status','✓'],
      ['Employees Termed (T)',records.filter(e=>/^t(?:erminated)?$/i.test(String(e._status||e['CV3 Employment Status']||e.EmploymentStatus||'').trim())).length,'Employment status','×'],
      ['On Leave Employees',records.filter(e=>/^(?:l|leave|on\s*leave)$/i.test(String(e._status||e['CV3 Employment Status']||e.EmploymentStatus||'').trim())).length,'Employment status','◷']
    ];
    document.getElementById('kpiGrid').innerHTML=kpis.map(([name,value,meta,symbol])=>`<article class="kpi-card"><div class="kpi-label">${name}<span class="kpi-symbol">${symbol}</span></div><div class="kpi-number">${value.toLocaleString()}</div><div class="kpi-meta">${meta}</div></article>`).join('');
    const root=document.getElementById('dashboardCharts');
    root.innerHTML=card('Employees by supervisor','Select a team to filter the roster.',records,barChart(records,e=>e._supervisor||'Not specified','Employees by supervisor'),'wide')+
      card('Employees by shift','Select a shift code to filter the roster.',records,donutChart(records))+
      card('Employee Status Overview','Active, Terminated, and On Leave employee counts.',records,statusChart(records),'wide')+
      card('Employees by job title','Role mix in the current roster.',records,barChart(records,e=>e.JobTitle||'Not specified','Employees by job title'));
    root.querySelectorAll('.chart-card').forEach((chart,index)=>{const field=['supervisor','shift','status','job'][index];bindChartClicks(chart,field);});
  }
  function statusChart(records){
    const normalizedStatus=e=>{
      const status=String(e._status||e['CV3 Employment Status']||e.EmploymentStatus||'').trim();
      if(/^a(?:ctive)?$/i.test(status))return 'Active';
      if(/^t(?:erminated)?$/i.test(status))return 'Terminated';
      if(/^(?:l|leave|on\s*leave)$/i.test(status))return 'On Leave';
      return '';
    };
    const categories=['Active','Terminated','On Leave'];
    const series=categories.map((name,index)=>({name,count:records.filter(e=>normalizedStatus(e)===name).length,fill:['#ffcc00','#333333','#b8b8b8'][index]}));
    const width=540,rowHeight=31,top=8,left=150,right=40,height=series.length*rowHeight+top+8,max=Math.max(1,...series.map(item=>item.count)),barWidth=width-left-right;
    const rows=series.map(({name,count,fill},index)=>{const y=top+index*rowHeight,bar=Math.max(count?3:0,(count/max)*barWidth);return `<g class="bar-hit" tabindex="0" role="button" aria-label="Filter by ${esc(name)}: ${count} employees" data-label="${esc(name)}"><title>${esc(name)} · ${count} employees · click to filter</title><text x="${left-9}" y="${y+15}" text-anchor="end" font-size="10" fill="#777c84">${esc(name)}</text><rect x="${left}" y="${y+4}" width="${barWidth}" height="12" rx="4" fill="#f2f3f4"/><rect class="bar-fill" x="${left}" y="${y+4}" width="${bar}" height="12" rx="4" fill="${fill}"/><text x="${Math.min(width-3,left+bar+7)}" y="${y+15}" font-size="10" font-weight="700" fill="#666b73">${count}</text><rect x="0" y="${y}" width="${width}" height="${rowHeight}" fill="transparent"/></g>`;}).join('');
    return `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMinYMin meet" aria-label="Employees by employment status">${rows}</svg>`;
  }
  window.CV3Dashboard={render};
})();
