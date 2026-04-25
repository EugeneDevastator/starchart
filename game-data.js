var PROP_DEFS = {
  atmosphere:  { values: ["none","thin","dense","toxic","oxygen-mix","methane"] },
  gravity:     { values: ["micro","low","standard","high","crushing"] },
  temperature: { values: ["frozen","cold","temperate","hot","inferno"] },
  water:       { values: ["none","ice","liquid","vapor","subsurface"] },
  radiation:   { values: ["none","low","moderate","high","extreme"] },
  magnetic:    { values: ["none","weak","moderate","strong"] },
  mass_class:  { values: ["dwarf","terrestrial","super-earth","giant","gas-giant"] },
  moons:       { values: ["0","1","2","3","many"] }
};
var PROP_KEYS = Object.keys(PROP_DEFS);

var ENV_GATES = {
  atmosphere: { "dense":"atmo-piercer", "toxic":"atmo-piercer" },
  temperature: { "frozen":"cryo-shell", "hot":"heat-shield", "inferno":"heat-shield" },
  radiation: { "high":"rad-filter", "extreme":"rad-filter" }
};

var RESOURCE_POOL = [
  "iridium","frozen-helium3","dark-silicate","bio-polymer","magnetite-core",
  "exotic-ice","sulfur-crystal","rare-earth-oxide","plasma-vent","deep-carbon"
];

var ENTITY_TYPES = {
  "probe":        { label:"Probe",        desc:"Robotic scanner. Needed for deep/core/scan missions.", cost:8,  maxDur:5, scanCaps:["surface","deep","core"] },
  "atmo-skimmer": { label:"Atmo Skimmer", desc:"Atmospheric craft. Needed for atmosphere missions.",  cost:6,  maxDur:4, scanCaps:["surface"] },
  "cargo-ship":   { label:"Cargo Ship",   desc:"Heavy transport. Needed for extraction/colony.",      cost:7,  maxDur:6, scanCaps:[] },
  "survey-drone": { label:"Survey Drone", desc:"Fast surface mapper. Needed for survey missions.",    cost:5,  maxDur:3, scanCaps:["surface"] }
};

var SCAN_MODULE_IDS = ["heat-shield","cryo-shell","rad-filter","atmo-piercer","deep-drill","seismic-core","fuel-cell","wide-array"];

var MODULE_DEFS = {
  "heat-shield":  { label:"Heat Shield",     desc:"Allows deep scan of hot/inferno planets",    cost:3, type:"env" },
  "cryo-shell":   { label:"Cryo Shell",      desc:"Allows deep scan of frozen planets",         cost:3, type:"env" },
  "rad-filter":   { label:"Rad Filter",      desc:"Allows deep scan of high/extreme rad",       cost:3, type:"env" },
  "atmo-piercer": { label:"Atmo Piercer",    desc:"Allows deep scan of dense/toxic atmo",       cost:3, type:"env" },
  "deep-drill":   { label:"Deep Drill",      desc:"Enables deep scan action",                   cost:4, type:"scan" },
  "seismic-core": { label:"Seismic Core",    desc:"Enables core scan (requires deep-drill)",    cost:6, type:"scan", requires:"deep-drill" },
  "fuel-cell":    { label:"Fuel Cell",       desc:"-2 fuel cost per scan action",               cost:4, type:"util" },
  "wide-array":   { label:"Wide Array",      desc:"Surface scan reveals all 8 props",           cost:3, type:"util" },
  "reinforced":   { label:"Reinforced Hull", desc:"+3 max durability",                          cost:3, type:"util" }
};
var ALL_MODULE_IDS = Object.keys(MODULE_DEFS);

// duration = turns contract stays available before expiring
// travelTime added to planets at generation time (turns to reach)
var MISSION_TEMPLATES = [
  { id:"e1", tier:0, label:"Orbital Survey",    reqs:[{k:"mass_class",v:"dwarf"}],              crew:["survey-drone"], reward:3, rp:1, duration:4 },
  { id:"e2", tier:0, label:"Cargo Drop",        reqs:[{k:"gravity",v:"standard"}],              crew:["cargo-ship"],   reward:3, rp:1, duration:4 },
  { id:"e3", tier:0, label:"Atmo Sample",       reqs:[{k:"atmosphere",v:"thin"}],               crew:["atmo-skimmer"], reward:3, rp:1, duration:4 },
  { id:"e4", tier:0, label:"Surface Probe",     reqs:[{k:"temperature",v:"cold"}],              crew:["probe"],        reward:3, rp:1, duration:4 },
  { id:"e5", tier:0, label:"Ice Mapping",       reqs:[{k:"water",v:"ice"}],                     crew:["survey-drone"], reward:3, rp:1, duration:4 },
  { id:"e6", tier:0, label:"Low-G Beacon",      reqs:[{k:"gravity",v:"low"}],                   crew:["cargo-ship"],   reward:3, rp:1, duration:4 },
  { id:"m1", tier:1, label:"Weather Station",   reqs:[{k:"atmosphere",v:"thin"}],               crew:["atmo-skimmer"],                     reward:5,  rp:1, duration:5 },
  { id:"m2", tier:1, label:"Ice Survey",        reqs:[{k:"water",v:"ice"}],                     crew:["survey-drone"],                     reward:5,  rp:1, duration:5 },
  { id:"m3", tier:1, label:"Low-G Outpost",     reqs:[{k:"gravity",v:"low"}],                   crew:["cargo-ship"],                       reward:5,  rp:1, duration:5 },
  { id:"m4", tier:1, label:"Radiation Monitor", reqs:[{k:"radiation",v:"high"}],                crew:["probe"],                            reward:5,  rp:1, duration:5 },
  { id:"m5", tier:1, label:"Gas Harvest",       reqs:[{k:"mass_class",v:"gas-giant"}],          crew:["atmo-skimmer","cargo-ship"],         reward:7,  rp:1, duration:5 },
  { id:"m6", tier:2, label:"Colony Site Alpha", reqs:[{k:"atmosphere",v:"oxygen-mix"},{k:"water",v:"liquid"}],
    crew:["atmo-skimmer","cargo-ship","survey-drone"],                                                                  reward:10, rp:2, duration:6 },
  { id:"m7", tier:2, label:"Thermal Drill",     reqs:[{k:"temperature",v:"hot"},{k:"mass_class",v:"terrestrial"}],
    crew:["probe","cargo-ship"],                                                                                        reward:9,  rp:2, duration:6 },
  { id:"m8", tier:2, label:"Magnetic Lab",      reqs:[{k:"magnetic",v:"strong"},{k:"radiation",v:"low"}],
    crew:["probe","survey-drone"],                                                                                      reward:9,  rp:2, duration:6 },
  { id:"m9", tier:2, label:"Moon Base",         reqs:[{k:"moons",v:"many"},{k:"gravity",v:"standard"}],
    crew:["cargo-ship","cargo-ship"],                                                                                   reward:10, rp:2, duration:6 },
  { id:"m10",tier:3, label:"Terraforming Prep", reqs:[{k:"atmosphere",v:"thin"},{k:"water",v:"ice"},{k:"gravity",v:"low"}],
    crew:["atmo-skimmer","probe","cargo-ship"], needDeep:true,                                                          reward:17, rp:3, duration:7 },
  { id:"m11",tier:3, label:"Biosphere Search",  reqs:[{k:"atmosphere",v:"oxygen-mix"},{k:"water",v:"liquid"},{k:"temperature",v:"temperate"}],
    crew:["atmo-skimmer","survey-drone","probe"], needDeep:true,                                                        reward:20, rp:3, duration:7 },
  { id:"m12",tier:3, label:"Relay Network",     reqs:[{k:"magnetic",v:"moderate"},{k:"radiation",v:"none"}],
    crew:["probe","cargo-ship"], needDeep:true, chain:"m8",                                                             reward:14, rp:3, duration:7 },
  { id:"m13",tier:3, label:"Deep Core Tap",     reqs:[{k:"mass_class",v:"super-earth"},{k:"temperature",v:"hot"}],
    crew:["probe","cargo-ship"], needDeep:true, needCore:true, chain:"m7",                                              reward:16, rp:3, duration:7 },
  { id:"m14",tier:4, label:"Exotic Extraction", reqs:[{k:"resource",v:"iridium"}],
    crew:["probe","cargo-ship","cargo-ship"], needCore:true,                                                            reward:23, rp:4, duration:8 },
  { id:"m15",tier:4, label:"Helium-3 Harvest",  reqs:[{k:"resource",v:"frozen-helium3"}],
    crew:["atmo-skimmer","cargo-ship","probe"], needCore:true,                                                          reward:23, rp:4, duration:8 },
  { id:"m16",tier:4, label:"Bio-Polymer Farm",  reqs:[{k:"resource",v:"bio-polymer"}],
    crew:["survey-drone","cargo-ship","probe"], needCore:true,                                                          reward:25, rp:4, duration:8 },
  { id:"d1", tier:2, label:"NOVA TRIGGER",      reqs:[{k:"mass_class",v:"gas-giant"}],
    crew:["probe"], destructive:true,                                                                                   reward:20, rp:4, duration:5 },
  { id:"d2", tier:2, label:"MASS DRIVER TEST",  reqs:[{k:"gravity",v:"high"}],
    crew:["cargo-ship"], destructive:true,                                                                              reward:17, rp:3, duration:5 },
  { id:"d3", tier:3, label:"SINGULARITY DRILL", reqs:[{k:"mass_class",v:"super-earth"},{k:"temperature",v:"inferno"}],
    crew:["probe","cargo-ship"], destructive:true, needDeep:true,                                                       reward:30, rp:5, duration:6 },
  { id:"d4", tier:3, label:"ANTIMATTER HARVEST",reqs:[{k:"radiation",v:"extreme"},{k:"magnetic",v:"strong"}],
    crew:["probe","atmo-skimmer"], destructive:true, needDeep:true,                                                     reward:27, rp:5, duration:6 }
];

var PLANET_NAMES = ["Aethon","Brix","Calyx","Dorn","Eryx","Feln","Grath","Hova","Ixon","Jura",
  "Keld","Lorn","Mave","Nox","Oryn","Peth","Quen","Rast","Sova","Teln","Uvex","Vorn","Weth","Xal","Yorn","Zeph",
  "Arkon","Bleth","Cryn","Davel","Estor","Frix","Graven","Heln","Ivar","Jorath","Kaven","Lorex","Miren","Navel"];

var ENT_NAMES = ["Alpha","Beta","Gamma","Delta","Epsilon","Zeta","Eta","Theta","Iota","Kappa",
  "Lambda","Mu","Sigma","Tau","Upsilon","Phi","Chi","Psi","Omega","Rho"];

// fuel station: passive refill per turn
var FUEL_STATION_RATE = 2;
// planet travel time range in turns
var TRAVEL_TIME_MIN = 1;
var TRAVEL_TIME_MAX = 4;
// mission use lockout in turns after completion
var MISSION_LOCKOUT_TURNS = 2;
