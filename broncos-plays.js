/* OB Broncos — Plays tab. Additive module: replaces the Chat tab with a playbook.
   Coaches design, edit, mirror, publish and print plays. Approved families see
   published plays and can highlight one player's route. Data: football.plays. */
(() => {
  'use strict';
  const COL = {O:'#E8590C', Y:'#F2B705', B:'#1864AB', C:'#212529', Q:'#FFFFFF'};
  const NM = {Q:'QB', C:'Center', O:'Orange', Y:'Yellow', B:'Blue'};
  const ORDER = ['Q','C','O','Y','B'];
  const FORMS = {
    'Spread':      {C:[100,90],Q:[100,112],O:[14,90],Y:[150,96],B:[186,90]},
    'Pistol':      {C:[100,90],Q:[100,110],Y:[100,128],O:[14,90],B:[186,90]},
    'Trips right': {C:[100,90],Q:[100,112],O:[124,96],Y:[152,96],B:[186,90]},
    'Trips left':  {C:[100,90],Q:[100,112],O:[76,96],Y:[48,96],B:[14,90]}
  };
  const ROUTES = ['Go','Slant','Out','In','Hitch','Post','Corner','Flat','Wheel','Drag','Run left','Run middle','Run right','Jet motion','None'];
  const QB_ACTIONS = ['Hand off','Pitch','Fake','Roll out','None'];
  const DEPTH = ['Out','In','Hitch','Post','Corner'];
  const TYPES = {pass:'Pass', run:'Run', trick:'Trick'};
  const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
  const clone = x => JSON.parse(JSON.stringify(x));
  const P = s.pl = {list:[], loaded:false, loading:false, view:'list', id:null, focus:null, filter:'All', draft:null, sel:'Y', confirm:null, print:new Set(), error:''};

  /* ---------- route geometry ---------- */
  function runnerOf(rt){ return ORDER.find(k => rt[k] && /^(Run|Jet)/.test(rt[k].type||'')) || null; }
  function segsFor(k, r, pos, rt){
    if(!r || !r.type || r.type==='None') return [];
    const [x,y] = pos[k], q = pos.Q, sd = x<100?-1:1, D = 90-(r.d||5)*8, out=[];
    const L = (pts,kind='route') => out.push({kind, pts:pts.map(p=>[Math.round(p[0]),Math.round(p[1])])});
    switch(r.type){
      case 'Go': L([[x,y],[x,10]]); break;
      case 'Slant': L([[x,y],[x,y-14],[clamp(x-sd*45,6,194),y-46]]); break;
      case 'Out': L([[x,y],[x,D],[clamp(x+sd*36,6,194),D]]); break;
      case 'In': L([[x,y],[x,D],[clamp(x-sd*60,6,194),D]]); break;
      case 'Hitch': L([[x,y],[x,D],[x-sd*4,D+6]]); break;
      case 'Post': L([[x,y],[x,D],[clamp(x-sd*40,6,194),12]]); break;
      case 'Corner': L([[x,y],[x,D],[clamp(x+sd*36,6,194),12]]); break;
      case 'Flat': L([[x,y],[x,84],[clamp(x+sd*55,6,194),80]]); break;
      case 'Wheel': L([[x,y],[clamp(x+sd*28,8,192),y-4],[clamp(x+sd*36,8,192),14]]); break;
      case 'Drag': L([[x,y],[x,82],[clamp(x-sd*90,6,194),80]]); break;
      case 'Run left': L([[x,y],[q[0]-6,q[1]-6],[26,80],[26,20]],'run'); break;
      case 'Run right': L([[x,y],[q[0]+6,q[1]-6],[174,80],[174,20]],'run'); break;
      case 'Run middle': L([[x,y],[q[0]+6,q[1]-6],[118,90],[118,22]],'run'); break;
      case 'Jet motion': { const m=[q[0]+sd*10,q[1]-9]; L([[x,y],m],'motion'); L([[m[0]-sd*4,m[1]],[100-sd*60,m[1]-2],[100-sd*74,78],[100-sd*74,20]],'run'); break; }
      case 'Hand off': case 'Pitch': {
        const rn = runnerOf(rt); if(!rn) break;
        const rs = segsFor(rn, rt[rn], pos, rt); const tgt = rs.length ? rs[0].pts[1] : null;
        if(tgt) L([[x,y],tgt],'hand'); break; }
      case 'Fake': { const rn=runnerOf(rt); L([[x,y],[x+(rn&&pos[rn][0]<100?30:-30),y+8]],'fake'); break; }
      case 'Roll out': L([[x,y],[x+34,y+6]]); break;
    }
    return out;
  }
  function textFor(k, r){
    if(!r || !r.type) return '';
    const d = r.d||5;
    const T = {
      'Go':'Run straight deep (go).', 'Slant':'2 steps, then slant to the middle.',
      'Out':`Run ${d} steps, cut out to the sideline.`, 'In':`Run ${d} steps, cut in across the field.`,
      'Hitch':`Run ${d} steps, stop and face the QB.`, 'Post':`Run ${d} steps, then angle deep to the middle.`,
      'Corner':`Run ${d} steps, then angle to the back corner.`, 'Flat':'Run to the sideline just past the line.',
      'Wheel':'Run to the sideline, then turn straight up it.', 'Drag':'Run across the field just past the line.',
      'Run left':'Take the handoff and run to the left sideline.', 'Run right':'Take the handoff and run to the right sideline.',
      'Run middle':'Take the handoff and run up the middle.', 'Jet motion':'Jet motion across. Take the handoff at full speed and turn up.',
      'Hand off':'Snap, then hand the ball to the runner.', 'Pitch':'Snap, then pitch it to the runner.',
      'Fake':'Fake the handoff, then look to throw.', 'Roll out':'Roll out to the right and look to throw.',
      'None': k==='Q' ? 'Find the open receiver.' : (k==='C' ? 'Snap the ball.' : 'Stay put.')
    };
    return T[r.type] || '';
  }
  /* Recompute every designer-made route from its type; keep custom drawn routes. */
  function rebuild(d){
    for(const k of ORDER){
      const r = d.routes[k]; if(!r || !r.type) continue;
      if(r.type==='Custom') continue;
      r.segs = segsFor(k, r, d.positions, d.routes);
    }
    for(const k of ORDER){ const r=d.routes[k]; if(r && (r.type==='Hand off'||r.type==='Pitch'||r.type==='Fake')) r.segs=segsFor(k,r,d.positions,d.routes); }
  }

  /* ---------- drawing ---------- */
  const f = v => (Math.round(v*10)/10).toString();
  function arrow(a,b,c,z){
    const t=Math.atan2(b[1]-a[1],b[0]-a[0]);
    const l=[b[0]-z*Math.cos(t-.45),b[1]-z*Math.sin(t-.45)], r=[b[0]-z*Math.cos(t+.45),b[1]-z*Math.sin(t+.45)];
    return `<polygon points="${f(b[0])},${f(b[1])} ${f(l[0])},${f(l[1])} ${f(r[0])},${f(r[1])}" fill="${c}" stroke="#1B1F23" stroke-width="${c===COL.Y?0.8:0}"/>`;
  }
  function fieldSvg(play, opt={}){
    const pos = play.positions||{}, rt = play.routes||{}, focus = opt.focus||null, sel = opt.sel||null;
    let o = `<rect width="200" height="140" fill="#EEF5EC"/>`;
    for(const [y,t] of [[50,'+5'],[10,'+10']]) o += `<line x1="0" y1="${y}" x2="200" y2="${y}" stroke="#C9D8C6"/><text x="197" y="${y-2}" font-size="7" text-anchor="end" fill="#5E7A5A">${t}</text>`;
    o += `<line x1="0" y1="90" x2="200" y2="90" stroke="#7A8F77" stroke-width="1.2" stroke-dasharray="4 3"/>`;
    for(const k of ORDER){
      const r = rt[k]; if(!r || !r.segs) continue;
      const dim = focus && focus!==k ? ' opacity="0.18"' : '';
      o += `<g${dim}>`;
      for(const sg of r.segs){
        const pts = sg.pts; if(!pts || pts.length<2) continue;
        const d = pts.map(p=>p.join(',')).join(' '), c = k==='Q' ? '#1B1F23' : COL[k];
        if(sg.kind==='route' || sg.kind==='run'){
          const w = sg.kind==='run' ? 4.2 : 2.6;
          if(k==='Y' || k==='Q') o += `<polyline points="${d}" fill="none" stroke="#1B1F23" stroke-width="${w+1.6}" stroke-linejoin="round"/>`;
          o += `<polyline points="${d}" fill="none" stroke="${k==='Q'?'#FFFFFF':c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
          o += arrow(pts[pts.length-2], pts[pts.length-1], c, sg.kind==='run'?8:6.5);
        } else if(sg.kind==='motion'){
          o += `<polyline points="${d}" fill="none" stroke="#1B1F23" stroke-width="2.2" stroke-dasharray="3 2.5"/><circle cx="${pts[pts.length-1][0]}" cy="${pts[pts.length-1][1]}" r="2.2" fill="#1B1F23"/>`;
        } else if(sg.kind==='hand'){
          o += `<polyline points="${d}" fill="none" stroke="#1B1F23" stroke-width="1.8" stroke-dasharray="1.5 2"/>`;
        } else {
          o += `<polyline points="${d}" fill="none" stroke="#868E96" stroke-width="1.8" stroke-dasharray="4 3"/>` + arrow(pts[0], pts[1], '#868E96', 5);
        }
      }
      o += `</g>`;
    }
    for(const k of ORDER){
      if(!pos[k]) continue;
      const [x,y] = pos[k], tc = 'OBC'.includes(k) ? '#FFF' : '#1B1F23', dim = focus && focus!==k ? ' opacity="0.35"' : '';
      if(sel===k) o += `<circle cx="${x}" cy="${y}" r="12.5" fill="none" stroke="#1746a2" stroke-width="2"/>`;
      o += `<g${dim}>` + (k==='C'
        ? `<rect x="${x-7.5}" y="${y-7.5}" width="15" height="15" rx="2" fill="${COL.C}"/>`
        : `<circle cx="${x}" cy="${y}" r="7.8" fill="${COL[k]}" stroke="#1B1F23" stroke-width="1.4"/>`)
        + `<text x="${x}" y="${y+3.2}" font-size="9" font-weight="800" text-anchor="middle" fill="${tc}">${k}</text></g>`;
      if(opt.edit) o += `<circle data-pl-drag="${k}" cx="${x}" cy="${y}" r="15" fill="transparent"/>`;
    }
    return o;
  }
  const svg = (play,opt={},cls='pl-field',id='') => `<svg ${id?`id="${id}"`:''} class="${cls}" viewBox="0 0 200 140" role="img" aria-label="${esc(play.name||'Play')} diagram">${fieldSvg(play,opt)}</svg>`;
  const dot = k => `<span class="pl-dot pl-dot-${k}" aria-hidden="true"></span>`;
  const tag = t => `<span class="pl-tag pl-tag-${esc(t)}">${esc(TYPES[t]||t)}</span>`;

  /* ---------- data ---------- */
  async function loadPlays(){
    if(P.loading) return; P.loading = true; P.error = '';
    try{
      const q = await s.db.from('plays').select('*').eq('team_id', s.team.id).order('number',{nullsFirst:false}).order('created_at');
      if(q.error) throw q.error;
      P.list = q.data || []; P.loaded = true;
    }catch(e){ P.error = 'Couldn’t load plays. Pull to refresh or try again.'; console.error(e); }
    P.loading = false; if(s.page==='plays') render();
  }
  const byId = id => P.list.find(p => p.id===id);
  function nextNumber(){ return P.list.reduce((m,p)=>Math.max(m,p.number||0),0)+1; }
  async function savePlay(d){
    const row = {team_id:s.team.id, number:d.number?Number(d.number):null, name:d.name.trim(), play_type:d.play_type,
      formation:d.formation, package:d.package, positions:d.positions, routes:d.routes, key_note:(d.key_note||'').trim()||null, published:!!d.published};
    const q = d.id ? await s.db.from('plays').update(row).eq('id', d.id).select().single()
                   : await s.db.from('plays').insert(row).select().single();
    if(q.error) throw q.error;
    const i = P.list.findIndex(p=>p.id===q.data.id); if(i>=0) P.list[i]=q.data; else P.list.push(q.data);
    P.list.sort((a,b)=>(a.number??1e9)-(b.number??1e9));
    return q.data;
  }
  function mirrored(p){
    const m = clone(p); delete m.id;
    for(const k in m.positions) m.positions[k][0] = 200 - m.positions[k][0];
    for(const k in m.routes){
      const r = m.routes[k];
      if(r.type==='Run left') r.type='Run right'; else if(r.type==='Run right') r.type='Run left';
      (r.segs||[]).forEach(sg => sg.pts.forEach(pt => pt[0] = 200 - pt[0]));
      if(r.text) r.text = r.text.replace(/\b(left|right)\b/gi, w => ({left:'right',right:'left',Left:'Right',Right:'Left'})[w] || w);
    }
    m.formation = ({'Trips right':'Trips left','Trips left':'Trips right'})[m.formation] || m.formation;
    m.name = /\bRight\b/.test(p.name) ? p.name.replace(/\bRight\b/,'Left') : /\bLeft\b/.test(p.name) ? p.name.replace(/\bLeft\b/,'Right') : (p.name + ' Mirror').slice(0,60);
    m.number = nextNumber(); m.published = false;
    return m;
  }

  /* ---------- views ---------- */
  function listView(){
    const isC = coach();
    const pk = ['All','Core','Plus','Other'];
    const rows = P.list.filter(p => P.filter==='All' || p.package===P.filter);
    const cards = rows.map(p => `<button class="pl-card" data-pl-open="${esc(p.id)}">
        <div class="pl-card-top"><span class="pl-num">${p.number??'–'}</span><span class="pl-card-name">${esc(p.name)}</span>${tag(p.play_type)}</div>
        ${svg(p,{},'pl-field pl-mini')}
        <div class="pl-card-meta">${esc(p.formation)} · ${esc(p.package)}${isC && !p.published ? ' · <b class="pl-draft">Draft</b>' : ''}</div>
      </button>`).join('');
    return `${header('Playbook')}<main class="content">${msg()}
      ${P.error?`<div class="status error">${esc(P.error)}</div>`:''}
      ${isC?`<div class="pl-actions"><button class="btn" data-pl-new="1">＋ New play</button><button class="btn secondary" data-pl-printpick="1">Print wristbands</button></div>`:
        `<div class="callout">Tap a play, then tap your color to see just your route.</div>`}
      <div class="tabs pl-filter" role="group" aria-label="Filter plays">${pk.map(x=>`<button data-pl-filter="${x}" class="${P.filter===x?'active':''}">${x}</button>`).join('')}</div>
      ${!P.loaded && !P.error ? '<div class="panel">Loading plays…</div>' : (cards ? `<div class="pl-grid">${cards}</div>` : `<div class="panel empty">${isC?'No plays yet. Tap New play to draw your first one.':'Coach hasn’t shared any plays yet.'}</div>`)}
    </main>`;
  }
  function detailView(){
    const p = byId(P.id); if(!p){ P.view='list'; return listView(); }
    const isC = coach(), fc = P.focus;
    const assign = ORDER.filter(k => p.routes?.[k]?.text).map(k => `<div class="pl-assign ${fc===k?'on':''} ${fc&&fc!==k?'dim':''}">${dot(k)}<span><b>${NM[k]}:</b> ${esc(p.routes[k].text)}</span></div>`).join('');
    const c = P.confirm;
    return `${header(p.name)}<main class="content">${msg()}
      <button class="btn secondary tiny" data-pl-back="1">‹ All plays</button>
      <section class="panel pl-detail">
        <div class="pl-card-top"><span class="pl-num">${p.number??'–'}</span><span class="pl-card-name">${esc(p.name)}</span>${tag(p.play_type)}</div>
        <div class="muted" style="margin:2px 0 10px">${esc(p.formation)} formation · ${esc(p.package)}${isC&&!p.published?' · <b class="pl-draft">Draft (only coaches can see it)</b>':''}</div>
        ${svg(p,{focus:fc})}
        <div class="pl-focus" role="group" aria-label="Show one player's route"><span class="muted">Show my route:</span>
          <button data-pl-focus="" class="${!fc?'active':''}">Everyone</button>
          ${ORDER.map(k=>`<button data-pl-focus="${k}" class="${fc===k?'active':''}" aria-label="${NM[k]}">${dot(k)}${NM[k]}</button>`).join('')}
        </div>
        <div class="pl-assigns">${assign || '<p class="muted">No assignments written yet.</p>'}</div>
        ${p.key_note?`<p class="pl-key">${esc(p.key_note)}</p>`:''}
      </section>
      ${isC?`<div class="pl-actions wrap">
        <button class="btn" data-pl-edit="1">Edit</button>
        <button class="btn secondary" data-pl-mirror="1">Mirror</button>
        <button class="btn secondary" data-pl-dup="1">Duplicate</button>
        <button class="btn secondary" data-pl-pub="1">${p.published?'Unpublish':'Publish to team'}</button>
        <button class="btn secondary pl-danger" data-pl-del="1">${c==='del'?'Tap again to delete':'Delete'}</button>
      </div>`:''}
    </main>`;
  }
  function editView(){
    const d = P.draft, k = P.sel, r = d.routes[k] || {type:'None', d:5};
    const opts = k==='Q' ? QB_ACTIONS : ROUTES;
    const custom = r.type==='Custom';
    return `${header(d.id?'Edit play':'New play')}<main class="content">${msg()}
      ${P.error?`<div class="status error">${esc(P.error)}</div>`:''}
      <section class="panel">
        <label>1. Formation</label>
        <div class="pl-chips">${Object.keys(FORMS).map(x=>`<button data-pl-form="${x}" class="${d.formation===x?'active':''}">${x}</button>`).join('')}</div>
        <div class="pl-fieldwrap">${svg(d,{edit:true,sel:k},'pl-field','pl-edit-field')}</div>
        <p class="muted">Drag a player to move him. Tap a player to give him a route.</p>
        <label>2. Player</label>
        <div class="pl-chips">${ORDER.map(x=>`<button data-pl-sel="${x}" class="${k===x?'active':''}">${dot(x)}${NM[x]}</button>`).join('')}</div>
        <label>3. ${NM[k]} ${k==='Q'?'action':'route'}${custom?' <span class="muted">(drawn route, pick one to replace it)</span>':''}</label>
        <div class="pl-chips">${opts.map(x=>`<button data-pl-route="${x}" class="${r.type===x?'active':''}">${x}</button>`).join('')}</div>
        ${DEPTH.includes(r.type)?`<div class="pl-chips">${[3,5,8].map(n=>`<button data-pl-depth="${n}" class="${(r.d||5)===n?'active':''}">${n} yds</button>`).join('')}</div>`:''}
        <div class="field"><label for="pl-text">What ${NM[k]} does (kid words)</label><input id="pl-text" class="input" maxlength="140" value="${esc(r.text||'')}" placeholder="Run 5 steps, stop and face the QB."></div>
      </section>
      <section class="panel">
        <label>4. Name and save</label>
        <div class="pl-form">
          <div class="field"><label for="pl-name">Play name</label><input id="pl-name" class="input" maxlength="60" value="${esc(d.name)}" placeholder="Lightning"></div>
          <div class="field pl-small"><label for="pl-numin">#</label><input id="pl-numin" class="input" type="number" min="1" max="99" value="${d.number??''}"></div>
        </div>
        <div class="pl-form">
          <div class="field"><label for="pl-type">Type</label><select id="pl-type" class="input">${Object.entries(TYPES).map(([v,l])=>`<option value="${v}" ${d.play_type===v?'selected':''}>${l}</option>`).join('')}</select></div>
          <div class="field"><label for="pl-pack">Group</label><select id="pl-pack" class="input">${['Core','Plus','Other'].map(v=>`<option ${d.package===v?'selected':''}>${v}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label for="pl-key">Coach note (when to call it)</label><input id="pl-key" class="input" maxlength="300" value="${esc(d.key_note||'')}" placeholder="Call it after Jet Sweep works."></div>
        <label class="pl-check"><input type="checkbox" id="pl-pubin" ${d.published?'checked':''}> Publish to team (parents and kids can see it)</label>
        <div class="pl-actions"><button class="btn" data-pl-save="1">Save play</button><button class="btn secondary" data-pl-cancel="1">Cancel</button><button class="btn secondary" data-pl-clear="1">Clear routes</button></div>
      </section>
    </main>`;
  }
  function pickView(){
    const rows = P.list.map(p => `<label class="pl-pick"><input type="checkbox" data-pl-pick="${esc(p.id)}" ${P.print.has(p.id)?'checked':''}><span class="pl-num">${p.number??'–'}</span>${esc(p.name)} <span class="muted">${esc(p.package)}</span></label>`).join('');
    return `${header('Print wristbands')}<main class="content">${msg()}
      <button class="btn secondary tiny" data-pl-back="1">‹ All plays</button>
      <section class="panel"><h3>Pick plays</h3><p class="muted">4 plays per card. Cards print at 4.25″ × 2.3″ for 4.33″ × 2.36″ wristband windows. Print at 100% / actual size.</p>
      <div class="pl-chips"><button data-pl-pickset="Core">All Core</button><button data-pl-pickset="Plus">All Plus</button><button data-pl-pickset="all">Everything</button><button data-pl-pickset="none">Clear</button></div>
      <div class="pl-picklist">${rows}</div>
      <div class="field" style="margin-top:12px"><label for="pl-copies">Copies of each card</label><input id="pl-copies" class="input" type="number" min="1" max="12" value="${P.copies||1}"></div>
      <button class="btn" data-pl-doprint="1">Print ${P.print.size} play${P.print.size===1?'':'s'}</button></section>
    </main>`;
  }
  function plays(){
    if(!P.loaded && !P.loading && !P.error) loadPlays();
    if(P.view==='detail') return detailView();
    if(P.view==='edit' && coach() && P.draft) return editView();
    if(P.view==='print' && coach()) return pickView();
    return listView();
  }

  /* ---------- printing ---------- */
  function printCards(){
    const chosen = P.list.filter(p => P.print.has(p.id));
    if(!chosen.length){ s.message='Pick at least one play to print.'; s.err=true; render(); return; }
    const copies = clamp(parseInt(P.copies||1,10)||1,1,12), cards=[];
    for(let i=0;i<chosen.length;i+=4) cards.push(chosen.slice(i,i+4));
    const cardHtml = c => `<div class="plp-card">${c.map(p=>`<div class="plp-cell"><div class="plp-h"><b>${p.number??''}</b> ${esc(p.name)}</div><svg viewBox="0 0 200 140">${fieldSvg(p)}</svg></div>`).join('')}</div>`;
    let sheet = ''; for(let n=0;n<copies;n++) sheet += cards.map(cardHtml).join('');
    let el = document.getElementById('pl-printsheet');
    if(!el){ el = document.createElement('div'); el.id='pl-printsheet'; document.body.appendChild(el); }
    el.innerHTML = sheet;
    document.body.classList.add('pl-printing');
    const done = () => { document.body.classList.remove('pl-printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 50);
  }

  /* ---------- hooks into the app ---------- */
  const prevWrap = wrap;
  wrap = function(content, nav=true){
    let h = prevWrap(content, nav);
    return h.replace(/<button data-page="chat" class="[^"]*"><span class="ico">[^<]*<\/span>Chat<\/button>/,
      `<button data-page="plays" class="${s.page==='plays'?'active':''}"><span class="ico">✎</span>Plays</button>`);
  };
  const prevHome = home;
  home = function(){
    return prevHome().replace(/<button data-page="chat" class="panel"[^>]*>[\s\S]*?<\/button>/,
      `<button data-page="plays" class="panel" style="text-align:left"><h3>🏈 Playbook</h3><p class="muted">See every play and your route</p></button>`);
  };
  const prevRender = render;
  render = function(){
    if(s.page==='chat') s.page='plays';
    const ready = !s.busy && s.config && s.user && s.team && s.member && s.member.status==='approved';
    if(s.page==='plays' && ready){ $('#app').innerHTML = wrap(plays()); return; }
    prevRender();
  };
  window.broncosPlays = {fieldSvg, segsFor, textFor, mirrored, FORMS};

  /* ---------- events ---------- */
  const go = v => { P.view=v; P.confirm=null; s.message=''; render(); scrollTo(0,0); };
  function newDraft(base){
    const d = base ? clone(base) : {name:'', number:nextNumber(), play_type:'pass', formation:'Spread', package:'Other', positions:clone(FORMS.Spread), routes:{}, key_note:'', published:false};
    for(const k of ORDER) if(!d.routes[k]) d.routes[k] = {type:'None', d:5, text:'', segs:[]};
    return d;
  }
  function readForm(){
    const d = P.draft; if(!d) return;
    const v = id => document.getElementById(id);
    if(v('pl-name')) d.name = v('pl-name').value;
    if(v('pl-numin')) d.number = v('pl-numin').value ? parseInt(v('pl-numin').value,10) : null;
    if(v('pl-type')) d.play_type = v('pl-type').value;
    if(v('pl-pack')) d.package = v('pl-pack').value;
    if(v('pl-key')) d.key_note = v('pl-key').value;
    if(v('pl-pubin')) d.published = v('pl-pubin').checked;
    if(v('pl-text') && d.routes[P.sel]) d.routes[P.sel].text = v('pl-text').value;
  }
  document.addEventListener('click', async e => {
    if(s.page!=='plays') return;
    const t = e.target.closest('[data-pl-open],[data-pl-back],[data-pl-filter],[data-pl-focus],[data-pl-new],[data-pl-edit],[data-pl-mirror],[data-pl-dup],[data-pl-pub],[data-pl-del],[data-pl-form],[data-pl-sel],[data-pl-route],[data-pl-depth],[data-pl-save],[data-pl-cancel],[data-pl-clear],[data-pl-printpick],[data-pl-pickset],[data-pl-doprint]');
    if(!t) return;
    const ds = t.dataset;
    if(ds.plOpen){ P.id=ds.plOpen; P.focus=null; return go('detail'); }
    if(ds.plBack){ return go('list'); }
    if(ds.plFilter){ P.filter=ds.plFilter; return render(); }
    if(ds.plFocus!==undefined){ P.focus=ds.plFocus||null; return render(); }
    if(!coach()) return;
    const p = byId(P.id);
    try{
      if(ds.plNew){ P.draft=newDraft(); P.sel='Y'; return go('edit'); }
      if(ds.plEdit && p){ P.draft=newDraft(p); P.sel='Y'; return go('edit'); }
      if(ds.plDup && p){ const d=newDraft(p); delete d.id; d.name=(p.name+' 2').slice(0,60); d.number=nextNumber(); d.published=false; P.draft=d; P.sel='Y'; return go('edit'); }
      if(ds.plMirror && p){ const m=await savePlay(newDraft(mirrored(p))); P.id=m.id; P.focus=null; s.message=`Saved “${m.name}” as a draft.`; s.err=false; return go('detail'); }
      if(ds.plPub && p){ await savePlay({...p, published:!p.published}); s.message=p.published?'Hidden from families.':'Published to the team.'; s.err=false; P.confirm=null; return render(); }
      if(ds.plDel && p){
        if(P.confirm!=='del'){ P.confirm='del'; return render(); }
        const q = await s.db.from('plays').delete().eq('id', p.id); if(q.error) throw q.error;
        P.list = P.list.filter(x=>x.id!==p.id); s.message='Play deleted.'; s.err=false; return go('list');
      }
      if(P.view==='edit' && P.draft){
        const d = P.draft; readForm();
        if(ds.plForm){ d.formation=ds.plForm; d.positions=clone(FORMS[ds.plForm]); for(const k of ORDER){ if(d.routes[k].type==='Custom') d.routes[k]={type:'None',d:5,text:'',segs:[]}; } rebuild(d); return render(); }
        if(ds.plSel){ P.sel=ds.plSel; return render(); }
        if(ds.plRoute){ const r=d.routes[P.sel]; r.type=ds.plRoute; r.text=textFor(P.sel,r); rebuild(d); return render(); }
        if(ds.plDepth){ const r=d.routes[P.sel]; r.d=parseInt(ds.plDepth,10); r.text=textFor(P.sel,r); rebuild(d); return render(); }
        if(ds.plClear){ for(const k of ORDER) d.routes[k]={type:'None',d:5,text:'',segs:[]}; return render(); }
        if(ds.plCancel){ P.draft=null; return go(d.id?'detail':'list'); }
        if(ds.plSave){
          if(!d.name.trim()){ P.error='Enter a play name first.'; return render(); }
          if(!ORDER.some(k=>d.routes[k].segs&&d.routes[k].segs.length)){ P.error='Give at least one player a route first.'; return render(); }
          P.error=''; const saved = await savePlay(d); P.draft=null; P.id=saved.id; P.focus=null; s.message=`Saved “${saved.name}”.`; s.err=false; return go('detail');
        }
      }
      if(ds.plPrintpick){ return go('print'); }
      if(ds.plPickset){ const v=ds.plPickset; P.print=new Set(v==='none'?[]:P.list.filter(x=>v==='all'||x.package===v).map(x=>x.id)); return render(); }
      if(ds.plDoprint){ const c=document.getElementById('pl-copies'); P.copies=c?c.value:1; return printCards(); }
    }catch(err){ console.error(err); s.message='That didn’t save. Check your connection and try again.'; s.err=true; render(); }
  });
  document.addEventListener('change', e => {
    if(s.page!=='plays') return;
    const t = e.target;
    if(t.dataset && t.dataset.plPick){ if(t.checked) P.print.add(t.dataset.plPick); else P.print.delete(t.dataset.plPick); const b=document.querySelector('[data-pl-doprint]'); if(b) b.textContent=`Print ${P.print.size} play${P.print.size===1?'':'s'}`; }
  });
  document.addEventListener('input', e => {
    if(s.page!=='plays' || P.view!=='edit' || !P.draft) return;
    if(e.target.id==='pl-text' || e.target.id==='pl-name' || e.target.id==='pl-key') { readForm(); if(e.target.id==='pl-name' && P.error){ P.error=''; } }
  });

  /* Drag players without re-rendering the page: only the field redraws. */
  let drag=null;
  function fieldPoint(e, el){ const b=el.getBoundingClientRect(); return [(e.clientX-b.left)/b.width*200, (e.clientY-b.top)/b.height*140]; }
  document.addEventListener('pointerdown', e => {
    const h = e.target.closest && e.target.closest('[data-pl-drag]'); if(!h || !P.draft) return;
    readForm();
    const el = document.getElementById('pl-edit-field');
    drag = {k:h.dataset.plDrag, el, start:fieldPoint(e,el), moved:false, orig:clone(P.draft.positions[h.dataset.plDrag])};
    e.preventDefault();
  });
  document.addEventListener('pointermove', e => {
    if(!drag) return;
    const d = P.draft, [x0,y0] = fieldPoint(e, drag.el);
    if(!drag.moved && Math.hypot(x0-drag.start[0], y0-drag.start[1]) < 5) return;
    drag.moved = true; if(drag.k==='C') return;
    let x=x0, y=y0;
    const before = d.positions[drag.k].slice();
    if(drag.k==='Q') d.positions.Q=[100, Math.round(clamp(y,100,130))];
    else { y=clamp(y,90,134); if(y<93) y=90; d.positions[drag.k]=[Math.round(clamp(x,6,194)), Math.round(y)]; }
    const r = d.routes[drag.k], dx=d.positions[drag.k][0]-before[0], dy=d.positions[drag.k][1]-before[1];
    if(r && r.type==='Custom') r.segs.forEach(sg=>sg.pts.forEach(pt=>{pt[0]+=dx; pt[1]+=dy;}));
    rebuild(d);
    drag.el.innerHTML = fieldSvg(d,{edit:true,sel:P.sel});
  });
  document.addEventListener('pointerup', () => {
    if(!drag) return;
    const k = drag.k, moved = drag.moved; drag = null;
    if(!moved){ P.sel = k; }
    render();
  });
})();
