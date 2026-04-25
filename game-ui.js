function durBar(ent) {
  var s = "";
  for(var i=0;i<ent.maxDurability;i++) s += i<ent.durability?"█":"░";
  return s+" "+ent.durability+"/"+ent.maxDurability;
}

function render() {
  var mission = getSelMission();
  var planet = state.selectedPlanet ? state.charted.find(function(p){return p.id===state.selectedPlanet;}) : null;
  var crewOk = mission && crewSatisfied(state.crew, mission);
  var planetOk = mission && planet && planetValidForMission(planet, mission);
  document.getElementById("btn-start").disabled = !(mission && crewOk && planetOk);
  document.getElementById("status-bar").textContent =
    "Turn:"+state.turn+"  Fuel:"+state.fuel+"  RP:"+state.rp+"  Score:"+state.score+
    (mission ? "  Mission: "+mission.label : "");

  if(state.screen===1) {
    renderS1Unknown();
    renderS1Charted();
    renderS1Fleet();
    renderS1Missions();
  } else {
    renderS2Planet();
    renderS2Crew();
    renderS2Inv();
    renderS2Outcome();
  }
  document.getElementById("log").innerHTML = state.log.join("<br>");
}

function renderS1Unknown() {
  var ent = getSelEnt();
  var canScan = ent && ENTITY_TYPES[ent.typeKey].scanCaps.indexOf("surface")>=0;
  var cost = ent ? scanCost(ent,"surface") : 2;
  var scanOk = canScan && ent.durability>0 && state.fuel>=cost;
  document.getElementById("s1-unknown").innerHTML = state.unknowns.map(function(u){
    return '<div class="planet-card"><b>'+u.name+'</b> <span style="color:#888">[unscanned]</span><br>'+
      '<button onclick="doSurfaceScan('+u.id+')" '+(scanOk?"":"disabled")+'>Scan ('+cost+' fuel)</button></div>';
  }).join("") || "<i>none</i>";
}

function renderS1Charted() {
  var ent = getSelEnt();
  var entOk = ent && ent.durability>0;
  var selMission = getSelMission();
  document.getElementById("s1-charted").innerHTML = state.charted.map(function(p){
    var isDestroyed = state.destroyed.indexOf(p.id)>=0;
    var inTransit = !isDestroyed && planetInTransit(p);
    var locked = !isDestroyed && !inTransit && state.usedPlanets[p.id] && state.usedPlanets[p.id]>state.turn;
    var isMatch = !isDestroyed && !locked && !inTransit && selMission && planetValidForMission(p, selMission);
    var tierLabel = p.scanTier<0?"NONE":["SURFACE","DEEP","CORE"][p.scanTier];
    var cls = "planet-card"+(isMatch?" match":"")+(isDestroyed?" destroyed":"")+(inTransit?" transit":"");

    var propsHtml = PROP_KEYS.map(function(k){
      if(p.visibleProps[k]) return '<span class="prop"><b>'+k+':</b> '+p.visibleProps[k]+'</span>';
      return '<span class="prop-hidden">'+k+':?</span>';
    }).join("");
    if(p.visibleProps["resource"]) propsHtml += '<span class="prop"><b>resource:</b> '+p.visibleProps["resource"]+'</span>';

    var transitNote = inTransit ? '<span style="color:#a80"> [in transit — arrives T'+p.arrivesOnTurn+']</span>' : '';

    var scanBtns = "";
    if(!isDestroyed && !inTransit && entOk) {
      var canSurf = ENTITY_TYPES[ent.typeKey].scanCaps.indexOf("surface")>=0;
      var surfCost = scanCost(ent,"surface");
      if(canSurf) {
        scanBtns += '<button onclick="doSurfaceScan('+p.id+')" '+(state.fuel<surfCost?"disabled":"")+'>Re-Scan ('+surfCost+'f)</button> ';
      }
      if(p.scanTier>=0 && entHas(ent,"deep-drill")) {
        var blocked = deepScanBlocked(ent, p);
        var dc = scanCost(ent,"deep");
        if(blocked.length) {
          scanBtns += '<button disabled>Deep (blocked: '+blocked.join(", ")+')</button> ';
        } else {
          scanBtns += '<button onclick="doDeepScan('+p.id+')" '+(state.fuel<dc?"disabled":"")+'>Deep ('+dc+'f)</button> ';
        }
      } else if(p.scanTier>=0 && !entHas(ent,"deep-drill")) {
        scanBtns += '<span style="color:#aaa">deep: needs Deep Drill</span> ';
      }
      if(p.scanTier>=1 && entHas(ent,"seismic-core")) {
        var cc = scanCost(ent,"core");
        scanBtns += '<button onclick="doCoreScan('+p.id+')" '+(state.fuel<cc?"disabled":"")+'>Core ('+cc+'f)</button>';
      } else if(p.scanTier>=1 && !entHas(ent,"seismic-core")) {
        scanBtns += '<span style="color:#aaa">core: needs Seismic Core</span>';
      }
    }

    return '<div class="'+cls+'">'+
      '<b>'+p.name+'</b> <span class="tier-badge">'+tierLabel+'</span>'+
      (isDestroyed?' <span class="warn">DESTROYED</span>':'')+
      transitNote+
      (locked?' <span style="color:#a60">[in use until T'+state.usedPlanets[p.id]+']</span>':'')+
      (isMatch?' <span style="color:#282">✓ mission match</span>':'')+
      '<br>'+propsHtml+
      (scanBtns?'<br>'+scanBtns:'')+
    '</div>';
  }).join("") || "<i>none</i>";
}

function renderS1Fleet() {
  var selId = state.selectedEntity;
  var scanners = state.entities.filter(function(ent){
    return ENTITY_TYPES[ent.typeKey].scanCaps.length > 0;
  });
  document.getElementById("s1-fleet").innerHTML = scanners.map(function(ent){
    var isDead = ent.durability<=0;
    var isSel = ent.id===selId;
    var cls = "entity-card"+(isSel?" sel":"")+(isDead?" dead":ent.durability<ent.maxDurability?" worn":"");
    var modsHtml = ent.modules.length
      ? ent.modules.map(function(m){return '<span class="mod-tag">'+MODULE_DEFS[m].label+'</span>';}).join("")
      : '<span style="color:#bbb">no modules</span>';
    var repCost = ent.maxDurability - ent.durability;
    var repBtn = repCost>0
      ? '<button onclick="event.stopPropagation();doRepair('+ent.id+')" '+(state.fuel<repCost?"disabled":"")+'>Repair ('+repCost+'f)</button>'
      : '';
    return '<div class="'+cls+'" onclick="doSelectEntity('+ent.id+')">'+
      '<b>'+ent.name+'</b> <span style="color:#666">['+ENTITY_TYPES[ent.typeKey].label+']</span>'+
      (isSel?' <b style="color:#44a">[active]</b>':'')+
      (isDead?' <span class="warn">[DEAD]</span>':'')+
      '<br>Dur: '+durBar(ent)+
      '<br>'+modsHtml+
      (repBtn?'<br>'+repBtn:'')+
    '</div>';
  }).join("") || "<i>No scanners.</i>";

  var buyBtns = Object.keys(ENTITY_TYPES).filter(function(tk){
    return ENTITY_TYPES[tk].scanCaps.length>0;
  }).map(function(tk){
    var def = ENTITY_TYPES[tk];
    return '<button onclick="doBuyEntity(\''+tk+'\')" '+(state.fuel<def.cost?"disabled":"")+'>Buy '+def.label+' ('+def.cost+'f)</button>';
  }).join(" ");

  var ent = getSelEnt();
  var modHtml = state.shopStock.filter(function(modId){
    return SCAN_MODULE_IDS.indexOf(modId)>=0;
  }).map(function(modId){
    var mod = MODULE_DEFS[modId];
    var alreadyHas = ent && entHas(ent,modId);
    var reqMissing = mod.requires && ent && !entHas(ent,mod.requires);
    var canBuy = ent && !alreadyHas && !reqMissing && state.rp>=mod.cost;
    var note = reqMissing ? ' <span style="color:#a60">[needs '+MODULE_DEFS[mod.requires].label+']</span>' : '';
    var target = ent ? ent.name : "—";
    return '<div class="shop-item">'+
      '<b>'+mod.label+'</b> <span style="color:#55a">('+mod.cost+' RP)</span>'+note+
      '<br><span style="color:#555">'+mod.desc+'</span><br>'+
      (alreadyHas
        ? '<span style="color:#4a4">✓ on '+target+'</span>'
        : '<button onclick="doBuyModule(\''+modId+'\')" '+(canBuy?"":"disabled")+'>Install on '+target+'</button>')+
    '</div>';
  }).join("") || "<i>No scan equipment in stock.</i>";

  document.getElementById("s1-shop").innerHTML = buyBtns+"<br><br>"+modHtml;
}

function renderS1Missions() {
  document.getElementById("s1-missions").innerHTML = state.missions.map(function(mSlot){
    var m = getMissionTemplate(mSlot.id);
    if(!m) return "";
    var isSel = state.selectedMission===m.id;
    var turnsLeft = mSlot.expiresOnTurn - state.turn;
    var expiring = turnsLeft <= 2;
    var cls = "mission-card"+(isSel?" sel":"")+(m.destructive?" destructive":"")+(m.chain?" chained":"")+(expiring?" expiring":"");
    var flags = "";
    if(m.chain) flags += ' <span style="color:#a80">[chain]</span>';
    if(m.needDeep) flags += ' <span style="color:#55a">[deep]</span>';
    if(m.needCore) flags += ' <span style="color:#a55">[core]</span>';
    if(m.destructive) flags += ' <span class="warn">[DESTROYS]</span>';
    var reqsHtml = m.reqs.map(function(r){
      var propMatch = state.charted.some(function(p){
        if(r.k==="resource") return p.scanTier>=2 && p.resource===r.v;
        return p.visibleProps[r.k]===r.v;
      });
      return '<span class="'+(propMatch?"req-ok":"req-no")+'">'+r.k+'='+r.v+'</span>';
    }).join(" ");
    var tierLabel = m.tier===0?"EASY":"T"+m.tier;
    return '<div class="'+cls+'" onclick="doSelectMission(\''+m.id+'\')">'+
      '<b>'+tierLabel+' '+m.label+'</b>'+flags+
      ' <span style="color:#282">+'+m.reward+'f</span> <span style="color:#55a">+'+m.rp+'RP</span>'+
      ' <span style="color:'+(expiring?"#a00":"#888")+'">expires T'+mSlot.expiresOnTurn+' ('+turnsLeft+'t)</span><br>'+
      reqsHtml+'<br><span style="color:#666">crew: '+m.crew.join(", ")+'</span>'+
      (isSel?'<br><span style="color:#44a">→ Go to Screen 2 to assemble crew</span>':'')+
    '</div>';
  }).join("") || "<i>No missions available.</i>";
}

function renderS2Planet() {
  var mission = getSelMission();
  if(!mission) {
    document.getElementById("s2-planet").innerHTML = "<i>Select a mission on Screen 1 first.</i>";
    return;
  }
  var html = '<div style="margin-bottom:6px"><b>Mission:</b> '+(mission.tier===0?"EASY":"T"+mission.tier)+' '+mission.label+
    ' <span style="color:#282">+'+mission.reward+'f</span> <span style="color:#55a">+'+mission.rp+'RP</span></div>';
  if(mission.needDeep) html += '<div style="color:#55a">⚠ Requires deep scan</div>';
  if(mission.needCore) html += '<div style="color:#a55">⚠ Requires core scan</div>';
  if(mission.destructive) html += '<div class="warn">⚠ DESTROYS PLANET</div>';
  html += '<br>';

  var validPlanets = state.charted.filter(function(p){
    return state.destroyed.indexOf(p.id)<0 && p.scanTier>=0;
  });
  if(!validPlanets.length) { html += "<i>No charted planets.</i>"; document.getElementById("s2-planet").innerHTML=html; return; }

  html += validPlanets.map(function(p){
    var check = missionPlanetCheck(p, mission);
    var isSel = state.selectedPlanet===p.id;
    var locked = state.usedPlanets[p.id] && state.usedPlanets[p.id]>state.turn;
    var inTransit = planetInTransit(p);
    var tierLabel = ["SURFACE","DEEP","CORE"][p.scanTier];
    var cls = "planet-card"+(check.met&&!locked&&!inTransit?" match":"")+(isSel?" sel":"")+(inTransit?" transit":"");
    var clickable = check.met && !locked && !inTransit;
    var checkHtml = check.details.map(function(d){
      return '<span class="'+(d.ok?"req-ok":"req-no")+'">'+d.label+(d.actual&&!d.ok?' (got:'+d.actual+')':'')+'</span> ';
    }).join("");
    var propsHtml = PROP_KEYS.map(function(k){
      if(p.visibleProps[k]) return '<span class="prop"><b>'+k+':</b> '+p.visibleProps[k]+'</span>';
      return '<span class="prop-hidden">'+k+':?</span>';
    }).join("");
    if(p.visibleProps["resource"]) propsHtml += '<span class="prop"><b>resource:</b> '+p.visibleProps["resource"]+'</span>';
    return '<div class="'+cls+'" '+(clickable?'onclick="doSelectPlanet('+p.id+')" style="cursor:pointer"':'')+'>'+
      '<b>'+p.name+'</b> <span class="tier-badge">'+tierLabel+'</span>'+
      (inTransit?' <span style="color:#a80">[transit — T'+p.arrivesOnTurn+']</span>':'')+
      (locked?' <span style="color:#a60">[in use]</span>':'')+
      (isSel?' <b style="color:#44a">✓ selected</b>':'')+
      (check.met&&!isSel&&!locked&&!inTransit?' <span style="color:#4a4">← click to select</span>':'')+
      '<br>'+checkHtml+'<br>'+propsHtml+
    '</div>';
  }).join("");

  document.getElementById("s2-planet").innerHTML = html;
}

function renderS2Crew() {
  var mission = getSelMission();
  if(!mission) { document.getElementById("s2-crew").innerHTML = "<i>No mission selected.</i>"; return; }
  var assignedIds = state.crew.slice();
  var slotsHtml = mission.crew.map(function(typeKey){
    var idx = assignedIds.findIndex(function(id){ var e=getEnt(id); return e&&e.typeKey===typeKey; });
    var filled = idx>=0;
    var entId = filled ? assignedIds.splice(idx,1)[0] : null;
    var cls = "crew-slot"+(filled?" filled":" empty");
    var inner = "";
    if(filled) {
      var e = getEnt(entId);
      inner = '<b>'+e.name+'</b><br>Dur: '+durBar(e)+
        (e.modules.length?'<br>'+e.modules.map(function(m){return '<span class="mod-tag">'+MODULE_DEFS[m].label+'</span>';}).join(""):'') +
        '<br><button onclick="doToggleCrew('+entId+')">Remove</button>';
    } else {
      inner = '<span style="color:#a00">Empty — assign '+ENTITY_TYPES[typeKey].label+'</span>';
    }
    return '<div class="'+cls+'"><b>'+ENTITY_TYPES[typeKey].label+'</b><br>'+inner+'</div>';
  }).join("");
  var ok = crewSatisfied(state.crew, mission);
  document.getElementById("s2-crew").innerHTML = slotsHtml+
    '<br><b style="color:'+(ok?"#282":"#a22")+'">'+(ok?"✓ Crew ready":"✗ Crew incomplete")+'</b>';
}

function renderS2Inv() {
  var mission = getSelMission();
  var needed = mission ? mission.crew : [];
  document.getElementById("s2-inv").innerHTML = state.entities.map(function(ent){
    var isDead = ent.durability<=0;
    var inCrew = state.crew.indexOf(ent.id)>=0;
    var isNeeded = needed.indexOf(ent.typeKey)>=0;
    var cls = "entity-card"+(isDead?" dead":"")+(inCrew?" increw":"");
    var modsHtml = ent.modules.length
      ? ent.modules.map(function(m){return '<span class="mod-tag">'+MODULE_DEFS[m].label+'</span>';}).join("")
      : '<span style="color:#bbb">no modules</span>';
    return '<div class="'+cls+'">'+
      '<b>'+ent.name+'</b> <span style="color:#666">['+ENTITY_TYPES[ent.typeKey].label+']</span>'+
      (isNeeded&&!inCrew?' <span style="color:#4a4">← needed</span>':'')+
      (inCrew?' <span style="color:#4a4">[in crew]</span>':'')+
      (isDead?' <span class="warn">[DEAD]</span>':'')+
      '<br>Dur: '+durBar(ent)+
      '<br>'+modsHtml+
      '<br><button onclick="doToggleCrew('+ent.id+')" '+(isDead?"disabled":"")+'>'+
        (inCrew?"Remove from crew":"Add to crew")+'</button>'+
    '</div>';
  }).join("") || "<i>No entities.</i>";

  document.getElementById("s2-shop").innerHTML = Object.keys(ENTITY_TYPES).map(function(tk){
    var def = ENTITY_TYPES[tk];
    var isNeeded = needed.indexOf(tk)>=0;
    return '<div class="shop-item">'+
      '<b>'+def.label+'</b>'+(isNeeded?' <span style="color:#4a4">← needed</span>':'')+
      '<br><span style="color:#555">'+def.desc+'</span>'+
      '<br><button onclick="doBuyEntity(\''+tk+'\')" '+(state.fuel<def.cost?"disabled":"")+'>Buy ('+def.cost+'f)</button>'+
    '</div>';
  }).join("");
}

function renderS2Outcome() {
  var el = document.getElementById("s2-outcome");
  if(!state.lastOutcome) { el.innerHTML = "<i>No mission run yet.</i>"; return; }
  var o = state.lastOutcome;
  var tierLabel = o.tier===0?"EASY":"T"+o.tier;
  var cls = "outcome-box"+(o.destructive?" destructive":"");
  el.innerHTML = '<div class="'+cls+'">'+
    '<b>'+tierLabel+' '+o.missionLabel+'</b> — '+
    (o.destructive?'<span class="warn">PLANET DESTROYED: '+o.planetName+'</span>':'Planet: '+o.planetName)+
    '<br>Crew deployed: '+o.crewNames.join(", ")+
    '<br><span style="color:#282">+'+o.reward+' fuel</span>  <span style="color:#55a">+'+o.rp+' RP</span>'+
    '  <b>Score: '+state.score+'</b>'+
    (o.destructive?'<br><span class="warn">Planet gone. No further missions possible there.</span>':'')+
  '</div>';
}
