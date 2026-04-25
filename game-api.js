var _uid = 0;
function uid() { return ++_uid; }
function randFrom(arr) { return arr[Math.floor(Math.random()*arr.length)]; }
function shuffle(arr) {
  for(var i=arr.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=arr[i];arr[i]=arr[j];arr[j]=t;}
  return arr;
}

var _pni = 0;
function nextPlanetName() { return PLANET_NAMES[_pni++ % PLANET_NAMES.length]+"-"+(Math.floor(Math.random()*90)+10); }

var _eni = 0;
function makeEntity(typeKey) {
  var def = ENTITY_TYPES[typeKey];
  return { id:uid(), name:def.label+"-"+ENT_NAMES[_eni++%ENT_NAMES.length],
    typeKey:typeKey, modules:[], durability:def.maxDur, maxDurability:def.maxDur };
}

function entHas(ent, modId) { return ent.modules.indexOf(modId)>=0; }

function scanCost(ent, type) {
  var base = type==="surface"?2 : type==="deep"?5 : 20;
  if(entHas(ent,"fuel-cell")) base = Math.max(1, base-2);
  return base;
}

function deepScanBlocked(ent, planet) {
  var missing = [];
  Object.keys(ENV_GATES).forEach(function(k){
    var gate = ENV_GATES[k];
    var val = planet.props[k];
    if(gate[val] && !entHas(ent, gate[val])) missing.push(MODULE_DEFS[gate[val]].label);
  });
  return missing;
}

function generatePlanet(nameOverride, idOverride) {
  var props = {};
  PROP_KEYS.forEach(function(k){ props[k] = randFrom(PROP_DEFS[k].values); });
  var travelTime = TRAVEL_TIME_MIN + Math.floor(Math.random()*(TRAVEL_TIME_MAX - TRAVEL_TIME_MIN + 1));
  return { id:idOverride||uid(), name:nameOverride||nextPlanetName(),
    props:props, resource:randFrom(RESOURCE_POOL),
    scanTier:-1, visibleProps:{},
    travelTime:travelTime,
    // arrivesOnTurn: set when scan initiated, planet locked until then
    arrivesOnTurn:0
  };
}

function planetInTransit(planet) {
  return planet.arrivesOnTurn > state.turn;
}

function planetValidForMission(planet, mission) {
  if(state.destroyed.indexOf(planet.id)>=0) return false;
  if(planet.scanTier<0) return false;
  if(planetInTransit(planet)) return false;
  if(state.usedPlanets[planet.id] && state.usedPlanets[planet.id]>state.turn) return false;
  if(mission.needDeep && planet.scanTier<1) return false;
  if(mission.needCore && planet.scanTier<2) return false;
  return mission.reqs.every(function(r){
    if(r.k==="resource") return planet.scanTier>=2 && planet.resource===r.v;
    return planet.visibleProps[r.k]===r.v;
  });
}

function missionPlanetCheck(planet, mission) {
  var details = [];
  if(mission.needDeep && planet.scanTier<1) details.push({label:"Needs deep scan", ok:false});
  if(mission.needCore && planet.scanTier<2) details.push({label:"Needs core scan", ok:false});
  mission.reqs.forEach(function(r){
    var actual = r.k==="resource" ? (planet.scanTier>=2?planet.resource:"?") : (planet.visibleProps[r.k]||"?");
    details.push({label:r.k+"="+r.v, actual:actual, ok:actual===r.v});
  });
  return { met:details.every(function(d){return d.ok;}), details:details };
}

function crewSatisfied(crewIds, mission) {
  var needed = mission.crew.slice();
  var have = crewIds.map(function(id){ var e=getEnt(id); return e?e.typeKey:null; }).filter(Boolean);
  for(var i=0;i<needed.length;i++){
    var idx = have.indexOf(needed[i]);
    if(idx<0) return false;
    have.splice(idx,1);
  }
  return true;
}

// missions carry expiresOnTurn set when added to pool
function buildMissionPool(turn) {
  var easy = MISSION_TEMPLATES.filter(function(m){
    return m.tier===0 && state.completedMissions.indexOf(m.id)<0;
  });
  shuffle(easy);
  var pool = easy.slice(0,2);
  var normal = MISSION_TEMPLATES.filter(function(m){
    if(m.destructive||m.tier===0) return false;
    if(state.completedMissions.indexOf(m.id)>=0) return false;
    if(m.chain && state.completedMissions.indexOf(m.chain)<0) return false;
    if(m.tier===4 && turn<4) return false;
    if(m.tier===3 && turn<3) return false;
    if(m.tier===2 && turn<2) return false;
    return true;
  });
  shuffle(normal);
  normal.forEach(function(m){ if(pool.length<5) pool.push(m); });
  var dest = MISSION_TEMPLATES.filter(function(m){
    if(!m.destructive) return false;
    if(state.completedMissions.indexOf(m.id)<0) return false;
    if(m.tier===3 && turn<3) return false;
    return true;
  });
  if(dest.length && Math.random()<0.4) pool.push(randFrom(dest));

  // stamp expiry on each mission instance
  return pool.map(function(m){
    return { id:m.id, expiresOnTurn: turn + m.duration };
  });
}

function buildShopStock() {
  var ids = ALL_MODULE_IDS.slice();
  shuffle(ids);
  state.shopStock = ids.slice(0,5);
}

// state
var state = {
  fuel:20, rp:4, score:0, turn:1,
  unknowns:[], charted:[], destroyed:[], usedPlanets:{},
  // missions now stored as {id, expiresOnTurn}
  missions:[], completedMissions:[],
  selectedMission:null, selectedEntity:null, selectedPlanet:null,
  entities:[], crew:[], shopStock:[],
  log:[], screen:1,
  lastOutcome:null
};

function getEnt(id) { return state.entities.find(function(e){return e.id===id;}); }
function getSelEnt() { return state.selectedEntity ? getEnt(state.selectedEntity) : null; }
function getMissionTemplate(id) { return MISSION_TEMPLATES.find(function(m){return m.id===id;}); }
function getSelMission() {
  if(!state.selectedMission) return null;
  return getMissionTemplate(state.selectedMission);
}

function addLog(msg) { state.log.unshift(msg); if(state.log.length>30) state.log.pop(); }

function damageEnt(ent, n) {
  ent.durability = Math.max(0, ent.durability-n);
  if(ent.durability===0) addLog("!! "+ent.name+" destroyed.");
}

function init() {
  state.entities.push(makeEntity("probe"));
  state.entities.push(makeEntity("probe"));
  state.entities.push(makeEntity("atmo-skimmer"));
  state.entities.push(makeEntity("cargo-ship"));
  state.selectedEntity = state.entities[0].id;
  for(var i=0;i<5;i++) state.unknowns.push({id:uid(), name:nextPlanetName()});
  state.missions = buildMissionPool(1);
  buildShopStock();
  render();
}

// ---- ACTIONS ----

function showScreen(n) {
  state.screen = n;
  document.getElementById("screen1").className = "screen"+(n===1?" active":"");
  document.getElementById("screen2").className = "screen"+(n===2?" active":"");
  document.getElementById("btn-s1").className = (n===1?"active-screen":"");
  document.getElementById("btn-s2").className = (n===2?"active-screen":"");
  render();
}

function doSelectEntity(id) { state.selectedEntity = id; render(); }

function doSurfaceScan(unknownId) {
  var ent = getSelEnt();
  if(!ent) { addLog("Select a scanner."); render(); return; }
  var def = ENTITY_TYPES[ent.typeKey];
  if(!def.scanCaps || def.scanCaps.indexOf("surface")<0) { addLog(ent.name+" cannot scan."); render(); return; }
  var cost = scanCost(ent,"surface");
  if(state.fuel<cost) { addLog("Need "+cost+" fuel."); render(); return; }

  var unknownIdx = state.unknowns.findIndex(function(u){return u.id===unknownId;});
  var planet;
  if(unknownIdx>=0) {
    var u = state.unknowns[unknownIdx];
    planet = generatePlanet(u.name, u.id);
    // planet arrives after travelTime turns
    planet.arrivesOnTurn = state.turn + planet.travelTime;
    state.unknowns.splice(unknownIdx,1);
    state.charted.push(planet);
  } else {
    planet = state.charted.find(function(p){return p.id===unknownId;});
    if(!planet) return;
  }

  var revealCount = entHas(ent,"wide-array") ? PROP_KEYS.length : 3;
  var keys = shuffle(PROP_KEYS.slice()).slice(0, revealCount);
  keys.forEach(function(k){ planet.visibleProps[k] = planet.props[k]; });
  if(planet.scanTier < 0) planet.scanTier = 0;

  state.fuel -= cost;
  damageEnt(ent,1);
  addLog(ent.name+" surface scan: "+planet.name+" (arrives T"+planet.arrivesOnTurn+"). -"+cost+" fuel.");
  render();
}

function doDeepScan(planetId) {
  var ent = getSelEnt();
  if(!ent) { addLog("Select a scanner."); render(); return; }
  if(!entHas(ent,"deep-drill")) { addLog(ent.name+" needs Deep Drill."); render(); return; }
  var planet = state.charted.find(function(p){return p.id===planetId;});
  if(!planet || planet.scanTier<0) { addLog("Surface scan first."); render(); return; }
  if(planetInTransit(planet)) { addLog(planet.name+" still in transit."); render(); return; }
  var blocked = deepScanBlocked(ent, planet);
  if(blocked.length) { addLog("Deep scan blocked — needs: "+blocked.join(", ")); render(); return; }
  var cost = scanCost(ent,"deep");
  if(state.fuel<cost) { addLog("Need "+cost+" fuel."); render(); return; }
  state.fuel -= cost;
  PROP_KEYS.forEach(function(k){ planet.visibleProps[k] = planet.props[k]; });
  if(planet.scanTier < 1) planet.scanTier = 1;
  damageEnt(ent,1);
  addLog(ent.name+" deep scan: "+planet.name+". -"+cost+" fuel.");
  render();
}

function doCoreScan(planetId) {
  var ent = getSelEnt();
  if(!ent) { addLog("Select a scanner."); render(); return; }
  if(!entHas(ent,"seismic-core")) { addLog(ent.name+" needs Seismic Core."); render(); return; }
  var planet = state.charted.find(function(p){return p.id===planetId;});
  if(!planet || planet.scanTier<1) { addLog("Need deep scan first."); render(); return; }
  if(planetInTransit(planet)) { addLog(planet.name+" still in transit."); render(); return; }
  var cost = scanCost(ent,"core");
  if(state.fuel<cost) { addLog("Need "+cost+" fuel."); render(); return; }
  state.fuel -= cost;
  PROP_KEYS.forEach(function(k){ planet.visibleProps[k] = planet.props[k]; });
  planet.visibleProps["resource"] = planet.resource;
  if(planet.scanTier < 2) planet.scanTier = 2;
  damageEnt(ent,2);
  addLog(ent.name+" core scan: "+planet.name+" resource="+planet.resource+". -"+cost+" fuel.");
  render();
}

function doRepair(entId) {
  var ent = getEnt(entId);
  if(!ent) return;
  var missing = ent.maxDurability - ent.durability;
  if(missing<=0) { addLog(ent.name+" already full."); render(); return; }
  if(state.fuel<missing) { addLog("Need "+missing+" fuel to repair."); render(); return; }
  state.fuel -= missing;
  ent.durability = ent.maxDurability;
  addLog("Repaired "+ent.name+". -"+missing+" fuel.");
  render();
}

function doBuyEntity(typeKey) {
  var def = ENTITY_TYPES[typeKey];
  if(state.fuel<def.cost) { addLog("Need "+def.cost+" fuel."); render(); return; }
  state.fuel -= def.cost;
  var e = makeEntity(typeKey);
  state.entities.push(e);
  addLog("Acquired "+e.name+". -"+def.cost+" fuel.");
  render();
}

function doBuyModule(modId) {
  var ent = getSelEnt();
  if(!ent) { addLog("Select an entity first."); render(); return; }
  var mod = MODULE_DEFS[modId];
  if(entHas(ent,modId)) { addLog(ent.name+" already has "+mod.label+"."); render(); return; }
  if(mod.requires && !entHas(ent,mod.requires)) {
    addLog(mod.label+" requires "+MODULE_DEFS[mod.requires].label+" first."); render(); return;
  }
  if(state.rp<mod.cost) { addLog("Need "+mod.cost+" RP."); render(); return; }
  state.rp -= mod.cost;
  ent.modules.push(modId);
  if(modId==="reinforced") { ent.maxDurability+=3; ent.durability+=3; }
  addLog("Installed "+mod.label+" on "+ent.name+". -"+mod.cost+" RP.");
  render();
}

function doSelectMission(missionId) {
  state.selectedMission = (state.selectedMission===missionId) ? null : missionId;
  if(state.selectedMission) { state.selectedPlanet=null; state.crew=[]; }
  render();
}

function doSelectPlanet(planetId) {
  state.selectedPlanet = (state.selectedPlanet===planetId) ? null : planetId;
  render();
}

function doToggleCrew(entId) {
  var idx = state.crew.indexOf(entId);
  if(idx>=0) state.crew.splice(idx,1);
  else state.crew.push(entId);
  render();
}

function doStartMission() {
  var mission = getSelMission();
  if(!mission) return;
  var planet = state.charted.find(function(p){return p.id===state.selectedPlanet;});
  if(!planet || !planetValidForMission(planet,mission)) { addLog("Invalid planet."); render(); return; }
  if(!crewSatisfied(state.crew,mission)) { addLog("Crew requirements not met."); render(); return; }

  var crewNames = state.crew.map(function(id){ var e=getEnt(id); return e?e.name:"?"; });

  if(mission.destructive) {
    state.destroyed.push(planet.id);
  } else {
    state.usedPlanets[planet.id] = state.turn + MISSION_LOCKOUT_TURNS;
  }
  state.crew.forEach(function(id){ var e=getEnt(id); if(e) damageEnt(e,1); });
  state.completedMissions.push(mission.id);
  state.score += mission.reward;
  state.fuel += mission.reward;
  state.rp += mission.rp;

  state.lastOutcome = {
    missionLabel: mission.label,
    tier: mission.tier,
    planetName: planet.name,
    reward: mission.reward,
    rp: mission.rp,
    destructive: !!mission.destructive,
    crewNames: crewNames
  };

  addLog("✓ Mission: "+mission.label+" | +"+mission.reward+"f +"+mission.rp+"RP");
  state.missions = state.missions.filter(function(m){return m.id!==mission.id;});
  state.selectedMission = null;
  state.selectedPlanet = null;
  state.crew = [];
  state.unknowns.push({id:uid(), name:nextPlanetName()});
  render();
}

function doAdvanceTurn() {
  state.turn++;
  // fuel station passive refill
  state.fuel += FUEL_STATION_RATE;
  addLog("--- Turn "+state.turn+" | +"+FUEL_STATION_RATE+" fuel (station) ---");

  // expire missions
  state.missions = state.missions.filter(function(m){
    if(m.expiresOnTurn <= state.turn) {
      addLog("Contract expired: "+getMissionTemplate(m.id).label);
      return false;
    }
    return true;
  });

  // add new missions to fill pool
  var newPool = buildMissionPool(state.turn);
  newPool.forEach(function(nm){
    var alreadyIn = state.missions.some(function(m){return m.id===nm.id;});
    var done = state.completedMissions.indexOf(nm.id)>=0;
    if(!alreadyIn && !done && state.missions.length<6) state.missions.push(nm);
  });

  state.selectedMission = null;
  state.selectedPlanet = null;
  state.crew = [];
  state.unknowns.push({id:uid(), name:nextPlanetName()});
  state.unknowns.push({id:uid(), name:nextPlanetName()});
  buildShopStock();
  render();
}
