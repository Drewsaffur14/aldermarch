/* Aldermarch rules engine.
   Deterministic: same seed + same commands = same match on every device.
   Nothing in here may use Math.random, Date, or Math.sin/cos/pow, or touch the page.
   All state is plain JSON in world.s, so a match can be saved, sent or replayed. */
(function (root) {
'use strict';
const TPS = 20, MAXN = 320, SIZES = {tiny:96, small:144, medium:208, large:320};
let N = 64;                                              // width of the current map; set by the match being run
const FOOD = 0, WOOD = 1, STONE = 2, GOLD = 3;
const RES_OF = [-1, WOOD, FOOD, GOLD, STONE, FOOD, FOOD];            // map resource kind -> stockpile
const AGES = ['Village', 'Feudal', 'Castle', 'Kingdom'];
// cost order: food, wood, stone, gold. time in seconds, speed in tiles/second
// what heroes can do, once a minute
const POWER = {cry:{name:'War cry', desc:'Nearby troops hit 30% harder for 10 seconds'}, shield:{name:'Shield wall', desc:'Nearby troops take 40% less damage for 10 seconds'}, charge:{name:'Charge', desc:'Nearby troops move 50% faster for 8 seconds'}, storm:{name:'Arrow storm', desc:'A volley at every enemy in reach'}, heal:{name:'Inspire', desc:'Heals nearby troops by 35% and restores their courage'}};
const HERO = {harrow:'jarl', stoneward:'maren', eastmark:'temur', longmere:'isolde', england:'richard', france:'joan', byzantium:'basil', mongols:'subutai', japan:'tomoe', mali:'sundiata', ayyubid:'saladin', norway:'harald'};
const RANK = [0,2,5,9], RANKS = ['Recruit','Veteran','Elite','Champion'];      // kills needed
// survival: seconds to the first wave, seconds between waves, size
const SURV = {peaceful:[420,130,.45], beginner:[360,120,.6], easy:[310,110,.8], medium:[280,100,1], normal:[250,95,1.35], hard:[220,85,1.75], brutal:[190,75,2.3]};
const HORDE = [['spearman',1,1],['archer',2,1.2],['swordsman',3,1.3],['rider',4,1.4],['ram',5,2.2],['maceman',6,1.7],['pikeman',7,1.5],['crossbow',7,1.6],['knight',9,2.8],['catapult',10,3],['greatsword',13,2.6],['longbow',14,2],['lancer',16,3.6],['trebuchet',17,4]];
const U = {
  villager:  {name:'Villager',  at:'town',    age:0, cost:[50,0,0,0],    time:8,  hp:35,  atk:3,  arm:0, range:0, cd:1.3, speed:1.9, sight:6, cls:'inf', desc:'Gathers, builds and repairs'},
  spearman:  {name:'Spearman',  at:'barracks',age:0, cost:[40,20,0,0],   time:9,  hp:55,  atk:6,  arm:0, range:0, cd:1.2, speed:1.8, sight:6, cls:'inf', bonus:{cav:14}, desc:'Strong against cavalry'},
  swordsman: {name:'Swordsman', at:'barracks',age:1, cost:[55,0,0,20],   time:10, hp:80,  atk:10, arm:2, range:0, cd:1.2, speed:1.75,sight:6, cls:'inf', bonus:{bld:3}, desc:'Tough all-round infantry'},
  pikeman:   {name:'Pikeman',   at:'barracks',age:2, cost:[60,35,0,0],   time:10, hp:85,  atk:9,  arm:1, range:0, cd:1.3, speed:1.65,sight:6, cls:'inf', bonus:{cav:24}, desc:'Long pikes stop any cavalry charge'},
  maceman:   {name:'Maceman',   at:'barracks',age:2, cost:[65,0,0,28],   time:11, hp:98,  atk:12, arm:2, range:0, cd:1.35,speed:1.7, sight:6, cls:'inf', desc:'Heavy maces that crush plate armour'},
  greatsword:{name:'Greatsword',at:'barracks',age:3, cost:[80,0,0,45],   time:13, hp:125, atk:18, arm:3, range:0, cd:1.4, speed:1.7, sight:6, cls:'inf', bonus:{inf:4,bld:5}, desc:'Elite infantry that cuts through a front line'},
  skirmisher:{name:'Skirmisher',at:'range',   age:1, cost:[25,35,0,0],   time:8,  hp:36,  atk:4,  arm:0, range:4.5,cd:1.6, speed:1.95,sight:7, cls:'arc', bonus:{arc:7}, pierce:3, desc:'Cheap javelins, made to beat archers'},
  archer:    {name:'Archer',    at:'range',   age:1, cost:[0,35,0,25],   time:10, hp:42,  atk:7,  arm:0, range:5.5, cd:1.4, speed:1.85, sight:8, cls:'arc', bonus:{inf:4}, desc:'Picks off infantry from range'},
  crossbow:  {name:'Crossbowman',at:'range',  age:2, cost:[0,45,0,40],   time:12, hp:52,  atk:13, arm:1, range:5.5,cd:1.9,speed:1.7, sight:7, cls:'arc', bonus:{inf:7}, desc:'Heavy bolts pierce armour'},
  longbow:   {name:'Longbowman',at:'range',   age:3, cost:[0,60,0,48],   time:13, hp:60,  atk:15, arm:0, range:6.8,cd:1.6, speed:1.75,sight:9, cls:'arc', bonus:{inf:7}, desc:'Outranges towers and other archers'},
  rider:     {name:'Light rider',at:'stable', age:1, cost:[80,0,0,0],    time:10, hp:75,  atk:7,  arm:0, range:0, cd:1.2, speed:3.5, sight:9, cls:'cav', bonus:{arc:5}, desc:'Fast scout, hunts archers'},
  knight:    {name:'Knight',    at:'stable',  age:2, cost:[70,0,0,75],   time:14, hp:140, atk:13, arm:3, range:0, cd:1.3, speed:3.0, sight:7, cls:'cav', bonus:{arc:4}, desc:'Heavy cavalry, beware spears'},
  horsearcher:{name:'Horse archer',at:'stable',age:2, cost:[55,30,0,40], time:12, hp:88,  atk:10, arm:0, range:4.8,cd:1.5, speed:3.2, sight:8, cls:'cav', bonus:{inf:5}, desc:'Fast, strikes from range and rides off'},
  lancer:    {name:'Royal lancer',at:'stable',age:3, cost:[100,0,0,100],time:16, hp:180, atk:20, arm:4, range:0, cd:1.4, speed:2.95,sight:7, cls:'cav', bonus:{inf:5,arc:6}, desc:'The heaviest cavalry in the land'},
  monk:      {name:'Monk',      at:'chapel',  age:1, cost:[40,0,0,50],   time:13, hp:40,  atk:0,  arm:0, range:4, cd:1,   speed:1.7, sight:7, cls:'inf', heal:6, desc:'Heals wounded troops nearby'},
  huscarl:   {name:'Harrow reaver', at:'castle',kd:'harrow',   age:2, cost:[85,0,0,55], time:13, hp:130, atk:16, arm:2, range:0, cd:1.2, speed:2.0, sight:6, cls:'inf', bonus:{bld:14}, pierce:3, desc:'Harrow only. Axes that wreck buildings'},
  warden:    {name:'Stone warden',  at:'castle',kd:'stoneward',age:2, cost:[90,0,30,45],time:14, hp:190, atk:9, arm:5, range:0, cd:1.4, speed:1.55,sight:6, cls:'inf', bonus:{cav:8}, pierce:5, desc:'Stoneward only. A walking wall of shields'},
  cataphract:{name:'Cataphract',    at:'castle',kd:'eastmark', age:2, cost:[90,0,0,85], time:15, hp:175, atk:13, arm:4, range:0, cd:1.3, speed:3.0, sight:7, cls:'cav', bonus:{inf:6}, pierce:2, desc:'Eastmark only. Armoured riders that crush infantry'},
  ranger:    {name:'Mere ranger',   at:'castle',kd:'longmere', age:2, cost:[0,60,0,65], time:12, hp:75,  atk:15, arm:1, range:6,cd:1.3, speed:2.2, sight:9, cls:'arc', bonus:{inf:6,cav:4}, desc:'Longmere only. Swift, deadly bowmen'},
  jarl:      {name:'Jarl Hrafn',    at:'town',kd:'harrow',   hero:'cry',   age:1, cost:[250,0,0,140],time:35, hp:430, atk:25, arm:4, range:0, cd:1.2, speed:2.1, sight:9, cls:'inf', bonus:{bld:12}, pierce:3, desc:'Hero of Harrow. War cry: nearby troops hit 30% harder'},
  maren:     {name:'Lady Maren',    at:'town',kd:'stoneward',hero:'shield',age:1, cost:[250,0,0,140],time:35, hp:540, atk:19, arm:6, range:0, cd:1.3, speed:1.8, sight:9, cls:'inf', bonus:{cav:8}, pierce:5, desc:'Hero of Stoneward. Shield wall: nearby troops take 40% less damage'},
  temur:     {name:'Khan Temur',    at:'town',kd:'eastmark', hero:'charge',age:1, cost:[250,0,0,140],time:35, hp:440, atk:23, arm:4, range:0, cd:1.2, speed:3.2, sight:10,cls:'cav', bonus:{arc:8}, pierce:3, desc:'Hero of Eastmark. Charge: nearby troops move 50% faster'},
  isolde:    {name:'Captain Isolde',at:'town',kd:'longmere', hero:'storm', age:1, cost:[250,0,0,140],time:35, hp:330, atk:21, arm:2, range:6.5,cd:1.1,speed:2.2, sight:11,cls:'arc', bonus:{inf:4}, pierce:2, desc:'Hero of Longmere. Arrow storm: a volley at every enemy in reach'},
  yeoman:{name:'Yeoman',at:'castle',kd:'england',age:2,cost:[0,65,0,55],time:12,hp:72,atk:15,arm:0,range:7.2,cd:1.5,speed:1.85,sight:10,cls:'arc',bonus:{inf:6},desc:'England only. Longbowmen who outrange almost everything'},
  chevalier:{name:'Chevalier',at:'castle',kd:'france',age:2,cost:[95,0,0,85],time:15,hp:195,atk:15,arm:4,range:0,cd:1.3,speed:2.95,sight:7,cls:'cav',bonus:{arc:6,inf:3},pierce:2,desc:'France only. The finest heavy knights in Europe'},
  varangian:{name:'Varangian Guard',at:'castle',kd:'byzantium',age:2,cost:[90,0,0,55],time:13,hp:155,atk:18,arm:3,range:0,cd:1.25,speed:1.85,sight:6,cls:'inf',bonus:{bld:8,inf:3},pierce:3,desc:'Byzantium only. Axemen of the emperor'},
  mangudai:{name:'Mangudai',at:'castle',kd:'mongols',age:2,cost:[60,45,0,50],time:12,hp:95,atk:12,arm:1,range:5.2,cd:1.2,speed:3.4,sight:9,cls:'cav',bonus:{inf:4,siege:14},desc:'Mongol Empire only. Swift horse archers who wreck war machines'},
  samurai:{name:'Samurai',at:'castle',kd:'japan',age:2,cost:[85,0,0,60],time:13,hp:145,atk:18,arm:3,range:0,cd:1.05,speed:1.9,sight:7,cls:'inf',bonus:{inf:6},pierce:2,desc:'Japan only. Quick, deadly swordsmen'},
  sofa:{name:'Sofa warrior',at:'castle',kd:'mali',age:2,cost:[80,30,0,30],time:11,hp:130,atk:14,arm:2,range:0,cd:1.15,speed:2.0,sight:7,cls:'inf',bonus:{cav:16},pierce:3,desc:'Mali Empire only. Fast spearmen, cheap in gold'},
  mamluk:{name:'Mamluk',at:'castle',kd:'ayyubid',age:2,cost:[85,0,0,80],time:14,hp:165,atk:17,arm:3,range:0,cd:1.2,speed:3.1,sight:8,cls:'cav',bonus:{cav:10},pierce:2,desc:'Ayyubid Sultanate only. Riders trained to beat other cavalry'},
  berserker:{name:'Berserker',at:'castle',kd:'norway',age:2,cost:[95,0,0,45],time:12,hp:125,atk:22,arm:1,range:0,cd:1.15,speed:2.15,sight:6,cls:'inf',bonus:{bld:6},desc:'Norway only. Fierce and fast, but lightly armoured'},
  richard:{name:'Richard the Lionheart',at:'town',kd:'england',hero:'cry',age:1,cost:[250,0,0,140],time:35,hp:470,atk:25,arm:5,range:0,cd:1.25,speed:2.0,sight:9,cls:'inf',bonus:{cav:6},pierce:3,desc:'Hero of England. War cry: nearby troops hit 30% harder'},
  joan:{name:'Joan of Arc',at:'town',kd:'france',hero:'heal',age:1,cost:[250,0,0,140],time:35,hp:420,atk:20,arm:4,range:0,cd:1.25,speed:3.1,sight:10,cls:'cav',pierce:3,desc:'Hero of France. Inspire: heals nearby troops and restores their courage'},
  basil:{name:'Basil II',at:'town',kd:'byzantium',hero:'shield',age:1,cost:[250,0,0,140],time:35,hp:530,atk:20,arm:6,range:0,cd:1.3,speed:1.85,sight:9,cls:'inf',pierce:5,desc:'Hero of Byzantium. Shield wall: nearby troops take 40% less damage'},
  subutai:{name:'Subutai',at:'town',kd:'mongols',hero:'charge',age:1,cost:[250,0,0,140],time:35,hp:420,atk:22,arm:3,range:0,cd:1.15,speed:3.4,sight:11,cls:'cav',bonus:{arc:8},pierce:3,desc:'Hero of the Mongol Empire. Charge: nearby troops move 50% faster'},
  tomoe:{name:'Tomoe Gozen',at:'town',kd:'japan',hero:'storm',age:1,cost:[250,0,0,140],time:35,hp:380,atk:20,arm:3,range:5.8,cd:1.15,speed:3.0,sight:11,cls:'cav',bonus:{inf:4},pierce:2,desc:'Hero of Japan. Arrow storm: a volley at every enemy in reach'},
  sundiata:{name:'Sundiata Keita',at:'town',kd:'mali',hero:'cry',age:1,cost:[250,0,0,120],time:35,hp:480,atk:24,arm:4,range:0,cd:1.2,speed:2.1,sight:9,cls:'inf',bonus:{cav:10},pierce:3,desc:'Hero of the Mali Empire. War cry: nearby troops hit 30% harder'},
  saladin:{name:'Saladin',at:'town',kd:'ayyubid',hero:'heal',age:1,cost:[250,0,0,140],time:35,hp:440,atk:23,arm:4,range:0,cd:1.2,speed:3.1,sight:10,cls:'cav',bonus:{cav:6},pierce:3,desc:'Hero of the Ayyubids. Inspire: heals nearby troops and restores their courage'},
  harald:{name:'Harald Hardrada',at:'town',kd:'norway',hero:'cry',age:1,cost:[250,0,0,140],time:35,hp:500,atk:27,arm:3,range:0,cd:1.25,speed:2.1,sight:9,cls:'inf',bonus:{bld:10},pierce:3,desc:'Hero of Norway. War cry: nearby troops hit 30% harder'},
  deer:      {name:'Deer', at:'none', age:0, cost:[0,0,0,0], time:1, hp:30, atk:0, arm:0, range:0, cd:2, speed:2.5, sight:5, cls:'beast', shy:1, meat:150, desc:'Send villagers to hunt it for food'},
  boar:      {name:'Wild boar', at:'none', age:0, cost:[0,0,0,0], time:1, hp:95, atk:9, arm:0, range:0, cd:1.4, speed:2.2, sight:5, cls:'beast', meat:280, desc:'Plenty of food, but it fights back. Hunt it with several villagers'},
  hare:      {name:'Hare', at:'none', age:0, cost:[0,0,0,0], time:1, hp:8, atk:0, arm:0, range:0, cd:2, speed:3.0, sight:5, cls:'beast', shy:1, meat:45, desc:'Quick and small. A little food for one hunter'},
  goat:      {name:'Wild goat', at:'none', age:0, cost:[0,0,0,0], time:1, hp:36, atk:0, arm:0, range:0, cd:2, speed:2.4, sight:5, cls:'beast', shy:1, meat:130, desc:'Lives near the mountains. Easy food'},
  elk:       {name:'Elk', at:'none', age:0, cost:[0,0,0,0], time:1, hp:75, atk:0, arm:0, range:0, cd:2, speed:2.6, sight:5, cls:'beast', shy:1, meat:320, desc:'A big animal with a lot of food'},
  aurochs:   {name:'Aurochs', at:'none', age:0, cost:[0,0,0,0], time:1, hp:190, atk:14, arm:1, range:0, cd:1.6, speed:2.1, sight:5, cls:'beast', meat:520, desc:'A huge wild ox. The most food of all, but it charges when hurt'},
  bear:      {name:'Bear', at:'none', age:0, cost:[0,0,0,0], time:1, hp:230, atk:19, arm:1, range:0, cd:1.5, speed:2.3, sight:6, cls:'beast', fierce:1, near:4.6, meat:340, desc:'Guards its ground. Come too close and it attacks'},
  lynx:      {name:'Lynx', at:'none', age:0, cost:[0,0,0,0], time:1, hp:60, atk:12, arm:0, range:0, cd:1, speed:3.1, sight:7, cls:'beast', fierce:1, near:3.8, meat:60, desc:'Waits in the woods and pounces on people who walk past'},
  cart:      {name:'Supply cart', at:'market', age:1, cost:[0,80,0,20], time:12, hp:130, atk:0, arm:0, range:0, cd:2, speed:2.0, sight:6, cls:'siege', supply:12, desc:'Keeps troops within 12 tiles supplied, wherever they march'},
  wolf:      {name:'Wolf', at:'none', age:0, cost:[0,0,0,0], time:1, hp:48, atk:7, arm:0, range:0, cd:1.2, speed:2.6, sight:7, cls:'beast', fierce:1, meat:50, desc:'Hunts in packs and grows bolder at night'},
  warlord:   {name:'Warlord',       at:'none',hero:'cry',    age:3, cost:[0,0,0,0],    time:35, hp:900, atk:30, arm:5, range:0, cd:1.4, speed:1.6, sight:9, cls:'inf', bonus:{bld:25}, pierce:4, desc:'Leader of the horde'},
  ballista:  {name:'Ballista',  at:'workshop',age:2, cost:[0,140,0,80],  time:17, hp:110, atk:30, arm:0, range:7.5,cd:3.2, speed:1.25,sight:9, cls:'siege', bonus:{cav:14,ship:22}, pierce:6, shot:'bolt', desc:'Giant bolts that punch through armour'},
  catapult:  {name:'Catapult',  at:'workshop',age:2, cost:[0,170,0,100], time:20, hp:130, atk:16, arm:0, range:7, cd:4.2, speed:1.1, sight:9, cls:'siege', bonus:{bld:34}, pierce:6, shot:'rock', splash:[1.5,17], desc:'Scatters crowds of enemies'},
  fisher:    {name:'Fishing boat', at:'dock', age:0, cost:[0,55,0,0],    time:10, hp:60,  atk:0,  arm:0, range:0, cd:2,   speed:2.3, sight:6, cls:'ship', desc:'Catches fish and brings them to the dock'},
  transport: {name:'Transport ship', at:'dock', age:0, cost:[0,80,0,0],   time:14, hp:200, atk:0,  arm:1, range:0, cd:2,   speed:2.3, sight:7, cls:'ship', hold:14, desc:'Carries people across water. Select troops and tap the ship to board, then send the ship to a shore'},
  galley:    {name:'War galley',   at:'dock', age:1, cost:[0,90,0,40],   time:14, hp:150, atk:9,  arm:0, range:6, cd:1.5, speed:2.6, sight:9, cls:'ship', bonus:{ship:4}, pierce:4, desc:'Archers at sea. Harries ships and shores'},
  fireship:  {name:'Fire ship',    at:'dock', age:2, cost:[0,85,0,60],   time:13, hp:140, atk:8,  arm:1, range:1.4,cd:.9, speed:3.0, sight:7, cls:'ship', bonus:{ship:15}, pierce:5, desc:'Rushes in and burns enemy ships'},
  siegeship: {name:'Siege ship',   at:'dock', age:3, cost:[0,210,0,140], time:24, hp:210, atk:18, arm:1, range:8.5,cd:4.6,speed:1.8, sight:10,cls:'ship', bonus:{bld:85}, pierce:6, shot:'rock', splash:[1.3,16], desc:'Pounds coastal towns from the water'},
  ram:       {name:'Battering ram',at:'workshop',age:2,cost:[0,160,0,40],time:18, hp:240, atk:4,  arm:0, range:0, cd:2.2, speed:1.2, sight:5, cls:'siege', bonus:{bld:60}, pierce:9, only:'bld', desc:'Smashes buildings, shrugs off arrows'},
  siegetower:{name:'Siege tower', at:'workshop',age:2,cost:[0,180,0,50],time:20, hp:340, atk:0, arm:1, range:0, cd:2, speed:1.15,sight:8, cls:'siege', pierce:9, only:'bld', desc:'Rolls up to an enemy wall so your foot soldiers can climb over it'},
  trebuchet: {name:'Trebuchet', at:'workshop',age:3, cost:[0,200,0,150], time:24, hp:130, atk:20, arm:0, range:9.5,cd:5,  speed:0.95,sight:10,cls:'siege', bonus:{bld:130}, pierce:6, only:'bld', shot:'rock', splash:[1.3,20], desc:'Outranges every defence'}
};
const B = {
  town:     {name:'Town center',  age:2, cost:[0,300,200,0], time:60, w:3, hp:1700, sight:9, cap:12, drop:1, hold:12, atk:6, range:6, cd:1.4, arrows:2, desc:'Trains villagers, stores goods'},
  house:    {name:'House',        age:0, cost:[0,35,0,0],    time:12, w:2, hp:350,  sight:4, cap:8,  desc:'+8 population'},
  store:    {name:'Storehouse',   age:0, cost:[0,60,0,0],    time:12, w:2, hp:400,  sight:5, drop:1, desc:'Drop-off point, better tools'},
  farm:     {name:'Farm',         age:0, cost:[0,50,0,0],    time:8,  w:2, hp:150,  sight:2, flat:1, desc:'Endless food for one villager'},
  dock:     {name:'Dock',         age:0, cost:[0,110,0,0],   time:20, w:3, hp:800,  sight:7, drop:1, desc:'Build on a shore. Makes fishing boats, transports and warships'},
  barracks: {name:'Barracks',     age:0, cost:[0,120,0,0],   time:24, w:3, hp:900,  sight:5, desc:'Trains infantry'},
  range:    {name:'Archery range',age:1, cost:[0,140,0,0],   time:24, w:3, hp:800,  sight:5, desc:'Trains archers'},
  stable:   {name:'Stable',       age:1, cost:[0,150,0,0],   time:24, w:3, hp:850,  sight:5, desc:'Trains cavalry'},
  smith:    {name:'Blacksmith',   age:1, cost:[0,120,0,0],   time:20, w:2, hp:650,  sight:4, desc:'Weapon, armour, horse and siege upgrades'},
  path:     {name:'Dirt path', age:0, cost:[0,2,0,0],        time:.9,  w:1, hp:40,  sight:1, flat:1, line:1, road:1, desc:'Drag it between buildings and gates. Troops on it march 30% faster and mud cannot slow them. Everyone can use it, enemies too'},
  road:     {name:'Paved road', age:1, cost:[0,0,3,0],       time:1.6, w:1, hp:80,  sight:1, flat:1, line:1, road:2, desc:'Troops on it march 55% faster. You can also draw it over a dirt path'},
  bridge:   {name:'Wooden bridge',age:0, cost:[0,8,0,0],     time:3,  w:1, hp:320,  sight:2, flat:1, line:1, span:1, desc:'Drag it across a river. Anyone can cross, ships pass under it, and enemies can burn it'},
  stonebridge:{name:'Stone bridge',age:2, cost:[0,0,8,0],    time:6,  w:1, hp:1600, sight:2, flat:1, line:1, span:1, desc:'A strong bridge that will not burn'},
  depot:    {name:'Supply depot', age:1, cost:[0,90,0,0],    time:12, w:2, hp:420,  sight:6, drop:1, camp:1, desc:'A forward base. Keeps troops within 22 tiles supplied and takes in goods. Soldiers can build it too'},
  goldmine: {name:'Deep gold mine',age:3, cost:[0,160,120,0], time:30, w:2, hp:700,  sight:4, mine:3, desc:'Endless gold for up to 6 villagers, for when the surface gold is gone'},
  quarry:   {name:'Quarry',       age:3, cost:[0,200,0,60],  time:30, w:2, hp:800,  sight:4, mine:2, desc:'Endless stone for up to 6 villagers'},
  grove:    {name:'Tree nursery', age:3, cost:[80,0,40,40],  time:26, w:2, hp:400,  sight:4, mine:1, desc:'Endless wood for up to 6 villagers'},
  campfire: {name:'Campfire',     age:0, cost:[0,20,0,0],    time:4,  w:1, hp:120,  sight:7, camp:1, desc:'Only for winter: keeps people nearby warm in snow and on freezing nights, and heals them slowly. It does nothing against rain'},
  canopy:   {name:'Camp canopy',  age:0, cost:[0,45,0,0],    time:8,  w:2, hp:240,  sight:4, flat:1, camp:1, desc:'Keeps people nearby out of rain, storms and fierce sun, and keeps a campfire burning'},
  stakes:   {name:'Sharp stakes', age:1, cost:[0,4,0,0],     time:2,  w:1, hp:90,   sight:1, flat:1, line:1, desc:'Super cheap. Hurts and slows enemies who cross, cavalry most of all'},
  lookout:  {name:'Lookout post', age:1, cost:[0,40,0,0],    time:10, w:1, hp:240,  sight:9, atk:5, range:5, cd:1.6, arrows:1, desc:'Cheap wooden post that shoots arrows. Fits into a palisade'},
  tower:    {name:'Watchtower',   age:2, cost:[0,30,90,0],   time:24, w:1, hp:700,  sight:8, atk:8, range:6.5, cd:1.5, arrows:1, desc:'Shoots nearby enemies'},
  palisade: {name:'Palisade',     age:0, cost:[0,5,0,0],     time:3,  w:1, hp:260,  sight:2, wall:1, desc:'Cheap wooden wall. Fire, axes and rams go straight through it. Add a gate'},
  bolttower:{name:'Ballista tower',age:3, cost:[0,80,150,60], time:32, w:1, hp:1150, sight:10, atk:30, range:8.5, cd:2.6, arrows:1, shot:'bolt', bonus:{cav:14,siege:16,ship:16}, desc:'Heavy bolts that stop cavalry and war machines'},
  engine:   {name:'Trebuchet platform',age:3, cost:[0,240,260,160], time:48, w:2, hp:1500, sight:13, atk:46, range:13, min:4, cd:5.2, arrows:1, shot:'rock', splash:[1.9,34], bonus:{siege:45,ship:40}, desc:'Hurls rocks further than anything else. Cannot hit enemies right beside it'},
  wall:     {name:'Stone wall',   age:1, cost:[0,0,6,0],     time:5,  w:1, hp:800,  sight:2, wall:1, desc:'Swords and arrows barely scratch it, rams and catapults break it. Archers can stand on it. Can replace a palisade'},
  bulwark:  {name:'Fortress wall',age:2, cost:[0,0,14,2],    time:8,  w:1, hp:2000, sight:2, wall:1, desc:'Only catapults and trebuchets do real harm to it, even rams struggle. Draw it over a stone wall to upgrade'},
  gate:     {name:'Gate',         age:0, cost:[0,20,5,0],    time:8,  w:1, hp:650,  sight:4, wall:1, desc:'Opens for you and your allies, stays shut to enemies'},
  market:   {name:'Market',       age:1, cost:[0,130,0,0],   time:20, w:3, hp:700,  sight:4, desc:'Trade goods for gold'},
  chapel:   {name:'Chapel',       age:1, cost:[0,130,40,0],  time:22, w:2, hp:700,  sight:5, desc:'Trains monks who heal your troops'},
  guild:    {name:'Guildhall',    age:1, cost:[0,140,30,0],  time:22, w:2, hp:700,  sight:4, desc:'Upgrades for workers, buildings and training'},
  workshop: {name:'Machinery shop',age:2,cost:[0,190,0,40],  time:28, w:3, hp:850,  sight:5, desc:'Builds rams, ballistas, catapults and trebuchets'},
  castle:   {name:'Castle',       age:2, cost:[0,0,420,0],   time:70, w:4, hp:3200, sight:12, cap:12, atk:11, range:7.5, cd:1.2, arrows:4, hold:20, desc:'The heart of your kingdom. Trains special troops, shelters and heals 20 people, collects taxes and gives troops nearby courage'}
};
// what a weapon does, and what a target is made of. MULT: how well one works against the other
const DT = {slash:'Slash', pierce:'Pierce', crush:'Crush', fire:'Fire'};
const AT = {light:'Light armour', mail:'Mail', plate:'Plate', wood:'Wood', stone:'Stone'};
const MULT = {
  slash:  {light:1.25, mail:1,    plate:0.75, wood:1,    stone:0.8},
  pierce: {light:1.1,  mail:1.05, plate:0.85, wood:0.85, stone:0.65},
  crush:  {light:0.9,  mail:1.1,  plate:1.35, wood:1.1,  stone:1.1},
  fire:   {light:1.25, mail:1,    plate:0.85, wood:1.6,  stone:0.5}
};
{ const dt={slash:'deer boar wolf hare goat elk aurochs bear lynx varangian samurai berserker mamluk joan saladin harald richard villager swordsman greatsword huscarl jarl',pierce:'yeoman chevalier mangudai sofa subutai tomoe sundiata temur isolde rider knight spearman pikeman skirmisher archer crossbow longbow horsearcher lancer ranger ballista galley',crush:'basil maren warlord maceman warden cataphract catapult ram trebuchet siegeship',fire:'fireship'}, at={mail:'varangian samurai sofa subutai tomoe harald sundiata isolde swordsman pikeman crossbow huscarl maceman',plate:'chevalier mamluk richard joan basil saladin jarl maren temur warlord greatsword knight lancer warden cataphract'};
  for (const k in U) { U[k].at2=U[k].cls==='siege'||U[k].cls==='ship'?'wood':'light'; } for (const t in dt) for (const k of dt[t].split(' ')) U[k].dt=t; for (const t in at) for (const k of at[t].split(' ')) U[k].at2=t; }
const STONY = ['stonebridge','bulwark','town','smith','tower','bolttower','engine','wall','gate','chapel','guild','castle'];
const matOf = t => t.b||B[t.type]&&!U[t.type] ? STONY.includes(t.type)?'stone':'wood' : U[t.type].at2;
// tech: timed research. need[level] = age required
const X = {
  age:    {name:'Advance', at:'town',  costs:[[350,0,0,0],[550,0,0,200],[800,0,0,450]], times:[35,45,55]},
  ladders:{name:'Scaling ladders', at:'barracks', need:[1], costs:[[60,120,0,0]], times:[28], desc:'Foot soldiers can fight archers who stand on walls'},
  tools:  {name:'Better tools', at:'store', need:[1,2], costs:[[80,120,0,0],[150,200,0,60]], times:[25,35], desc:'+20% gathering'},
  blades: {name:'Sharper blades', at:'smith', need:[1,2,3], costs:[[90,0,0,45],[150,0,0,100],[230,0,0,180]], times:[22,30,40], desc:'Swords and axes: +2 slash damage. From level 2, cuts bleed'},
  points: {name:'Tempered points', at:'smith', need:[1,2,3], costs:[[80,40,0,30],[130,70,0,80],[200,100,0,150]], times:[22,30,40], desc:'Spears, pikes and lances: +2 pierce damage. From level 2, they ignore 2 armour'},
  hammers:{name:'Weighted maces', at:'smith', need:[2,2,3], costs:[[90,0,30,40],[150,0,50,90],[220,0,80,160]], times:[22,30,40], desc:'Maces: +2 crush damage. From level 2, blows stagger and slow the enemy'},
  arrows: {name:'Bodkin arrows', at:'smith', need:[1,2,3], costs:[[80,100,0,40],[120,180,0,120],[160,250,0,220]], times:[25,35,45], desc:'Arrows and javelins: +1 pierce damage. From level 2, they ignore 1 armour'},
  fire:   {name:'Fire arrows', at:'smith', need:[2], costs:[[120,160,0,140]], times:[40], desc:'Arrows also do fire damage and set targets alight, wood above all'},
  armour: {name:'Forged armour', at:'smith', need:[1,2,3], costs:[[140,0,0,60],[220,0,0,140],[320,0,0,250]], times:[25,35,45], desc:'+1 armour for troops'},
  shoes:  {name:'Horseshoes', at:'smith', need:[1,2], costs:[[120,40,0,60],[200,60,0,140]], times:[25,35], desc:'+10% cavalry speed and +1 cavalry armour'},
  gears:  {name:'Siege engineering', at:'smith', need:[2,3], costs:[[0,220,0,120],[0,320,0,240]], times:[35,45], desc:'+20% war machine damage'},
  pitch:  {name:'Burning pitch', at:'smith', need:[3], costs:[[0,260,0,220]], times:[45], desc:'Catapults, trebuchets and siege ships hurl burning shot'},
  nets:   {name:'Fishing nets', at:'dock', need:[0,1], costs:[[60,80,0,0],[120,140,0,40]], times:[20,30], desc:'Boats catch fish 25% faster'},
  hulls:  {name:'Oak hulls', at:'dock', need:[1,2,3], costs:[[0,140,0,60],[0,220,0,120],[0,300,0,220]], times:[25,35,45], desc:'Ships take 2 less damage'},
  carts:  {name:'Handcarts', at:'guild', need:[1,2], costs:[[120,80,0,0],[200,140,0,60]], times:[25,35], desc:'Villagers walk 8% faster and carry 3 more'},
  masonry:{name:'Masonry', at:'guild', need:[1,2,3], costs:[[0,100,80,0],[0,160,160,40],[0,220,260,100]], times:[25,35,45], desc:'Buildings take 12% less damage'},
  oil:    {name:'Boiling oil', at:'castle', need:[2], costs:[[0,120,0,120]], times:[35], desc:'Enemies who come right up to your castle, towers and gates are burned'},
  hall:   {name:'Great hall', at:'castle', need:[2,3], costs:[[250,200,0,60],[350,300,0,150]], times:[35,45], desc:'Room for 10 more people'},
  standard:{name:'Royal standard', at:'castle', need:[3], costs:[[300,0,0,250]], times:[45], desc:'All your troops hit 6% harder and their courage returns faster'},
  drill:  {name:'Drill yards', at:'guild', need:[2,3], costs:[[220,80,0,80],[320,120,0,180]], times:[35,45], desc:'All troops train 15% faster'}
};
const KD = {
  harrow:    {name:'Harrow',    desc:'Villagers gather 6% faster'},
  stoneward: {name:'Stoneward', desc:'Foot soldiers wear +1 armour, buildings take 20% less damage'},
  eastmark:  {name:'Eastmark',  desc:'Troops hit harder, cavalry trains 35% faster'},
  longmere:  {name:'Longmere',  desc:'Archers shoot one tile further'},
  england:   {name:'England',   desc:'Archers deal 1 more damage and farms work 12% faster. Yeomen, led by Richard the Lionheart', bow:1, farm:1.12},
  france:    {name:'France',    desc:'Cavalry deals 2 more damage. Chevaliers, led by Joan of Arc', horse:2},
  byzantium: {name:'Byzantium', desc:'Buildings take 15% less damage and fire does 25% more. Varangian Guard, led by Basil II', bdef:.85, fire:1.25},
  mongols:   {name:'Mongol Empire', desc:'Cavalry rides 10% faster. Mangudai, led by Subutai', ride:1.1},
  japan:     {name:'Japan',     desc:'Foot soldiers strike 10% faster. Samurai, led by Tomoe Gozen', quick:.9},
  mali:      {name:'Mali Empire', desc:'Gold is mined 18% faster. Sofa warriors, led by Sundiata Keita', gold:1.18},
  ayyubid:   {name:'Ayyubid Sultanate', desc:'Better market prices, and monks heal 30% more. Mamluks, led by Saladin', trade:.1, care:1.3},
  norway:    {name:'Norway',    desc:'Foot soldiers move 6% faster and ships take 2 less damage. Berserkers, led by Harald Hardrada', march:1.06, sail:2}
};
// edicts: every time a new age begins the ruler picks one of three. m: what it changes
const ED = {
  thrift:{name:'Thrifty stores',desc:'Wood is cut 12% faster',m:{wood:.12}}, harvest:{name:'Long harvest',desc:'Food comes in 12% faster',m:{food:.12}}, prospect:{name:'Prospectors',desc:'Gold is mined 15% faster',m:{gold:.15}}, masonslaw:{name:"Masons' law",desc:'Stone is cut 15% faster',m:{stone:.15}},
  winter:{name:'Winter farming',desc:'Farms work as well in winter as in spring',m:{winter:1}}, wool:{name:'Woollen cloaks',desc:'Weather wears your people down half as fast',m:{weather:.5}}, hunt:{name:'Royal hunt',desc:'Game gives food 40% faster, and villagers hit animals harder',m:{hunt:.4}},
  homes:{name:'Open villages',desc:'Room for 10 more people',m:{pop:10}}, builders:{name:"Builders' guilds",desc:'Buildings go up 25% faster',m:{build:.25}}, scouts:{name:'Beacon chain',desc:'Everyone sees 1.5 tiles further',m:{sight:1.5}}, trade:{name:'Market charter',desc:'Better market prices',m:{trade:.1}},
  levy:{name:'Village levy',desc:'Troops train 12% faster',m:{train:.12}}, cheap:{name:'Royal armouries',desc:'Troops cost 8% less',m:{cheap:.08}}, march:{name:'Forced march',desc:'Foot soldiers move 8% faster',m:{march:.08}}, spurs:{name:'Swift horses',desc:'Cavalry rides 8% faster',m:{ride:.08}},
  steel:{name:'Tempered steel',desc:'Foot soldiers hit 9% harder',m:{melee:.09}}, volley:{name:'Volley fire',desc:'Archers hit 9% harder',m:{bow:.09}}, lance:{name:'Couched lances',desc:'Cavalry hits 9% harder',m:{cav:.09}}, mail:{name:'Mail for all',desc:'All troops get +1 armour',m:{arm:1}},
  tall:{name:'Tall towers',desc:'Towers and castles shoot 1 tile further',m:{tower:1}}, thick:{name:'Thick walls',desc:'Walls and gates take 20% less damage',m:{wall:.2}}, stonework:{name:'Stoneworks',desc:'Buildings take 12% less damage',m:{bdef:.12}}, rams:{name:'Iron rams',desc:'War machines do 25% more damage to buildings',m:{ram:.25}}, wheels:{name:'Greased axles',desc:'War machines and carts move 15% faster',m:{wheel:.15}},
  sails:{name:'Sea power',desc:'Ships hit 15% harder and take 1 less damage',m:{ship:.15}}, plunder:{name:'Right of plunder',desc:'Every enemy your troops kill brings 5 gold',m:{loot:5}}, courage:{name:'Songs of courage',desc:'Troops lose courage half as fast',m:{nerve:.5}}, physic:{name:'Field physicians',desc:'Troops slowly heal when they have not fought for a while',m:{mend:1}}, packs:{name:'Deep packs',desc:'Troops last twice as long without supplies',m:{supply:.5}}
};
// each kingdom has its own list: three choices for the Feudal, Castle and Kingdom ages
const EDK = {
  harrow:[['harvest','steel','hunt'],['plunder','rams','march'],['mail','courage','cheap']], stoneward:[['masonslaw','builders','thick'],['stonework','tall','mail'],['homes','physic','rams']],
  eastmark:[['spurs','scouts','hunt'],['lance','plunder','cheap'],['packs','mail','courage']], longmere:[['volley','thrift','sails'],['scouts','tall','wool'],['cheap','physic','volley']],
  england:[['winter','volley','thrift'],['tall','levy','sails'],['cheap','stonework','physic']], france:[['harvest','homes','courage'],['lance','mail','stonework'],['levy','plunder','cheap']],
  byzantium:[['trade','builders','masonslaw'],['thick','stonework','steel'],['rams','physic','mail']], mongols:[['hunt','spurs','packs'],['volley','plunder','levy'],['lance','wheels','cheap']],
  japan:[['harvest','levy','masonslaw'],['steel','courage','tall'],['mail','homes','physic']], mali:[['prospect','trade','homes'],['cheap','march','steel'],['plunder','builders','mail']],
  ayyubid:[['trade','harvest','physic'],['lance','thick','courage'],['rams','packs','mail']], norway:[['wool','sails','thrift'],['winter','plunder','steel'],['march','courage','rams']]
};
// another way to rule: unlocked with crowns, takes the place of the kingdom's usual bonus
const ALT = {harrow:['Raiders','plunder'], stoneward:['Quarrymen','masonslaw'], eastmark:['Outriders','spurs'], longmere:['Foresters','thrift'], england:['Sea dogs','sails'], france:['Vineyards','harvest'], byzantium:['Engineers','rams'], mongols:['Horde camp','packs'], japan:['Garrison towns','tall'], mali:['Great market','trade'], ayyubid:['Physicians','physic'], norway:['Skalds','courage']};
// survival: what the supply crowns buy between waves
const SHOP = {food:{name:'200 food',cost:15}, wood:{name:'200 wood',cost:15}, stone:{name:'150 stone',cost:18}, gold:{name:'130 gold',cost:20}, mend:{name:'Repair everything',cost:18,desc:'All your buildings and walls back to full health'}, heal:{name:'Heal everyone',cost:12},
  swords:{name:'5 swordsmen',cost:40,desc:'Mercenaries arrive at your town center'}, bows:{name:'5 archers',cost:40,desc:'Mercenaries arrive at your town center'}, knights:{name:'4 knights',cost:65,desc:'Mercenaries arrive at your town center'}, tower:{name:'Free watchtower',cost:40,desc:'Goes up at once beside your town center'},
  arms:{name:'Better arms',cost:45,max:5,desc:'All your troops hit 8% harder, up to 5 times'}, masons:{name:'Master masons',cost:35,max:5,desc:'Buildings and walls take 8% less damage, up to 5 times'}};
// how well each kind of attack works on each kind of wall
const WALLM = {palisade:{melee:1.5,cav:1.1,ranged:.35,fire:2.4,siege:2.4,ram:2.6}, wall:{melee:.7,cav:.5,ranged:.12,fire:.5,siege:2.6,ram:2.8}, bulwark:{melee:.3,cav:.2,ranged:.05,fire:.2,siege:2.1,ram:1.1}, gate:{melee:1,cav:.7,ranged:.2,fire:1.4,siege:2.2,ram:3.2}};
const STANCE = ['Aggressive','Defend','Hold ground','Raid'], STANCED = ['Chase any enemy they see','Fight nearby, then return to their post','Never leave their spot, only strike what is in reach','Attack, but ride home once 4 in 10 have fallen'];
const MAPS = {mixed:'Mixed realm', meadow:'Open plains', forest:'Deep forest', rivers:'River valley', lakes:'Lakeland', mountains:'Highlands', frost:'Frostfell', islands:'Archipelago'};
// terrain: 0 open ground, 1 deep water, 2 mountain, 3 shallows (old matches only), 4 bridge, 5 ice
// share of the map, in percent: mountain, lake, forest; then rivers, and richness of mines
const LAND = {mixed:[7,1.5,16,0,1], meadow:[0,1.5,8,0,1], forest:[1.5,1.5,32,0,1], rivers:[2,1,13,0,1], lakes:[0,3,12,0,1], mountains:[19,2,11,0,1.5], frost:[8,2,15,0,1.2], islands:[2,0,17,0,1.3]};
// marching orders: how a group lines up
const FORMS = {
  line:   {name:'Line',   desc:'Infantry in front, archers behind, cavalry on the flanks'},
  column: {name:'Column', desc:'Narrow, for gates, trails and river crossings'},
  box:    {name:'Box',    desc:'Infantry on the outside, archers and war machines in the middle'},
  wedge:  {name:'Wedge',  desc:'A spearhead with cavalry at the point'},
  loose:  {name:'Loose',  desc:'Spread out, so catapults hit fewer troops'}
};
// half the width of the great waterway, in tiles
const GREAT = {mixed:2.5, meadow:2.2, forest:2.1, rivers:3.1, lakes:3.3, mountains:2.1, frost:2.5, islands:3};
// how much of each land is under deep water, in percent: the least and the most
const BIG = {mixed:[25,35], meadow:[21,31], forest:[21,30], rivers:[27,36], lakes:[36,46], mountains:[18,26], frost:[25,35]};
// time: a day, a season and one stretch of weather, in ticks
const DAY = 8400, SEASON = 12600, SPELL = 4200;
// shelter: how near someone has to be. HARM: seconds until it bites, health lost each second after that, and where it stops
const CAMP = {fire:6, canopy:4.5, town:7, castle:7, store:5, house:2.5, farm:.6, dock:4};
const HARM = [null, {t:70,d:.0008,low:.55}, {t:50,d:.0012,low:.5}, {t:60,d:.0012,low:.4}, {t:100,d:.0006,low:.65}, {t:120,d:.0006,low:.55}];
const CREEK = {mixed:.8, meadow:.8, forest:.6, rivers:1.1, lakes:.6, mountains:.5, frost:.6};
const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const UPS = Object.keys(X).filter(k => k !== 'age'), noUps = () => { const o = {}; for (const k of UPS) o[k] = 0; return o; };
const isBow = D => D.range >= 2 && D.cls !== 'siege' && !D.heal && !D.splash;
const melee = (u, t) => { const D=U[u.type]; return D.range<2&&D.dt===t&&D.cls!=='siege'&&D.cls!=='ship'&&mil(u); };
const ARMS = {blades:u=>melee(u,'slash'), points:u=>melee(u,'pierce'), hammers:u=>melee(u,'crush'), arrows:u=>isBow(U[u.type]), fire:u=>isBow(U[u.type])};
/* soldiers are slower across open ground than on a path */
const PACE = {off:.85, troops:[1,1.3,1.55], folk:[1,1.15,1.28]};
const POPMAX = 200, CARRY = 10;
const RATE = [0, 0.85, 0.95, 0.8, 0.8, 1.15, 1.25];                  // per second by resource kind
const FARMRATE = 0.7, MINERATE = 0.62;
// eco: how fast it gathers. every: ticks between decisions. first: seconds before it may attack
const DIFF = {
  peaceful: {old:1, name:'Peaceful', desc:'Rivals build and defend but never attack.', vills:16, every:70, eco:0.75, first:1e9, wave:9, grow:0, army:14, soft:1},
  beginner: {old:1, name:'Beginner', desc:'Very slow rivals. First small attack after about 17 minutes.', vills:12, every:110, eco:0.6, first:900, wave:4, grow:2, army:12, soft:1},
  easy:     {name:'Easy', desc:'Slow rivals. Small attacks after about 12 minutes.', vills:16, every:70, eco:0.75, first:600, wave:6, grow:3, army:20, soft:1},
  medium:   {name:'Normal', desc:'A fair fight. Attacks from about 10 minutes.', vills:21, every:44, eco:0.85, first:520, wave:8, grow:4, army:42},
  normal:   {name:'Hard', desc:'Skilled rivals with steady attacks and walls.', vills:32, every:24, eco:1, first:390, wave:10, grow:7, army:75, walls:1, form:'line'},
  hard: {old:1, name:'Very hard', desc:'Quick, relentless and gathers 20% faster than you.', vills:40, every:12, eco:1.2, first:330, wave:14, grow:8, army:60, walls:1, form:'line'},
  brutal:   {name:'Brutal', desc:'Attacks early with huge armies and gathers 50% faster than you.', vills:56, every:10, eco:1.5, first:270, wave:14, grow:14, army:130, walls:1, form:'line'}
};
const DX = [1,-1,0,0,1,1,-1,-1], DY = [0,0,1,-1,1,-1,1,-1];
const hypot = (a, b) => Math.sqrt(a * a + b * b);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const mil = u => u.type !== 'villager' && u.type !== 'fisher' && u.type !== 'transport' && u.type !== 'cart' && U[u.type]?.cls !== 'beast', ship = u => U[u.type].cls === 'ship';

/* scratch buffers for path search */
const G = new Int32Array(MAXN*MAXN), FR = new Int32Array(MAXN*MAXN), ST = new Int32Array(MAXN*MAXN), CL = new Int32Array(MAXN*MAXN);
let stamp = 0; const heapI = [], heapF = [];
function hpush(i, f) { let c = heapI.length; heapI.push(i); heapF.push(f);
  while (c > 0) { const p = (c-1)>>1; if (heapF[p] <= f) break; heapI[c]=heapI[p]; heapF[c]=heapF[p]; c=p; } heapI[c]=i; heapF[c]=f; }
function hpop() { const r = heapI[0], i = heapI.pop(), f = heapF.pop(), n = heapI.length; if (!n) return r;
  let c = 0; for (;;) { let k = 2*c+1; if (k >= n) break; if (k+1 < n && heapF[k+1] < heapF[k]) k++; if (heapF[k] >= f) break; heapI[c]=heapI[k]; heapF[c]=heapF[k]; c=k; }
  heapI[c]=i; heapF[c]=f; return r; }

/* every person is stored with the same fields in the same order, which the browser reads several times faster */
const UK='id p type x y px py hp o tx ty tg tr path need cd cr cn lk stuck sx sy hx hy act f fg fk fl fx fy qx qy ph try sp bl gx gy via ok dr xk ex ht ble brn slw vx vy wx wy run rest rk rn au mo su st bf sh hs cl ux uy on dk kl cg bd nx lx ly la miss dby dbu pc'.split(' ');
function shape(o) { const u={}; for (const k of UK) u[k]=o[k]; for (const k in o) if (!UK.includes(k)) u[k]=o[k]; if (u.cg) u.cg=u.cg.map(shape); return u; }
class World {
  constructor(s) { this.s = s; s.forms = s.forms || []; N = s.N = s.N || 64; this.ev = []; this.pend = []; this.index(); }
  use() { N = this.s.N; }                                // make this match's map size the current one
  index() { this.m = new Map(); for (const u of this.s.units) this.m.set(u.id, u); for (const b of this.s.blds) this.m.set(b.id, b); }
  static load(json) { const s = unpack(typeof json === 'string' ? JSON.parse(json) : json); s.map = s.map || 'meadow'; if (!s.road) s.road=new Array(s.terr.length).fill(0); s.units=s.units.map(shape); for (const b of s.blds) if (b.cg) b.cg=b.cg.map(shape); s.price = s.price || [100,100,100];
    s.players.forEach((P, p) => { if (P.team === undefined) P.team = p; if (!P.kd) P.kd = 'harrow'; P.up = Object.assign(noUps(), P.up); P.got = P.got || [0,0,0,0]; if (!P.nm) P.nm = P.ai ? 'Rival' : 'You'; }); return new World(s); }
  /* the sum of everything edicts change for this player */
  md(p,k) { const m=this.s.players[p].mod; return m&&m[k]||0; }
  grant(p,e) { const P=this.s.players[p], m=P.mod=P.mod||{}; for (const k in ED[e].m) m[k]=(m[k]||0)+ED[e].m[k]; }
  offer(p,a) { const P=this.s.players[p], own=P.eds||[]; let L=EDK[P.kd][a].filter(e=>!own.includes(e)); (P.pq=P.pq||[]).push(L); if (!P.pick) P.pick=P.pq.shift(); }
  foe(a, b) { return a !== b && this.s.players[a].team !== this.s.players[b].team; }
  save() { return JSON.stringify(this.s); }

  /* cfg: {map, players:[{ai:null|'easy'|'normal'|'hard', nm, kd, team}]}, two to four players */
  static create(seed, cfg) {
    if (Array.isArray(cfg)) cfg = {map:'meadow', players:cfg.map(ai => ({ai}))};
    if (cfg.surv) cfg={...cfg, players:[...cfg.players.map(q=>({...q,team:0})),{nm:'The Horde',kd:'harrow',ai:null,horde:1,team:1}]};
    if (cfg.wild) { const q=cfg.players.filter(x=>!x.horde), h=cfg.players.find(x=>x.horde); while (q.length<4) q.push({nm:'-',empty:1,team:90+q.length}); cfg={...cfg,players:[...q,h||{nm:'-',empty:1,team:95},{nm:'Wildlife',kd:'harrow',ai:null,wild:1,team:99}]}; }
    for (let t = 0; ; t++) { const g = gen((seed + t*7919) >>> 0, cfg, t); if (g.bad) continue; const w = new World(g); w.setup(); let ok = true; const Z=w.zones(), at=b=>Z.land[(b.y+(b.y>N/2?-2:4))*N+b.x+1];
      for (const b of w.s.blds) if (b.p && !w.astar(0, w.s.units[0].x, w.s.units[0].y, b.x, b.y, b.x+2, b.y+2, 1, w.s.map==='islands'||at(b)!==at(w.s.blds[0])?1:0).ok) ok = false; if (ok) { if (cfg.wild) w.stock(); return w; } if (t>200) return w; }
  }
  setup() {
    this.s.players.forEach((P, p) => { if (P.horde) { P.age=3; return; } if (P.empty||P.wild) return; const [x,y] = this.s.homes[p]; const b = this.addB(p, 'town', x, y, true); const d = y > N/2 ? -1 : 1;
      b.rx = x+1.5; b.ry = y+1.5+d*2.6;
      for (let i = 0; i < 5; i++) this.addU(p, 'villager', x-0.2+i*0.8, y+1.5+d*2.4);
      this.addU(p, 'spearman', x+1.5, y+1.5+d*3.4); if (this.s.vip) this.addU(p,HERO[P.kd],x-1.2,y+1.5+d*3.2); if (P.alt) this.grant(p,ALT[P.kd][1]); });
    this.count();
  }
  rnd() { let t = this.s.rng = (this.s.rng + 0x6D2B79F5) | 0; t = Math.imul(t ^ t>>>15, 1|t); t = t + Math.imul(t ^ t>>>7, 61|t) ^ t; return ((t ^ t>>>14)>>>0) / 4294967296; }

  /* ---------- entities ---------- */
  addU(p, type, x, y) { const u = shape({id:this.s.next++, p, type, x, y, px:x, py:y, hp:U[type].hp, o:'idle', tx:x, ty:y, tg:0, tr:-1, path:null, need:null, cd:0, cr:0, cn:0, lk:0, stuck:0, sx:x, sy:y, hx:x, hy:y, act:0, f:1});
    this.s.units.push(u); this.m.set(u.id, u); return u; }
  /* paths: 0 none, 1 dirt, 2 paved. Bridges and gates carry a path across */
  way(i) { const s=this.s, w=s.road[i]; if (w) return w; if (!s.paths) return 0; if (s.terr[i]===4) return 1; const o=s.occ[i], b=o&&this.m.get(o); return b&&b.type==='gate'&&b.done?1:0; }
  lay(b) { const s=this.s; s.road[b.y*N+b.x]=B[b.type].road; s.paths=(s.paths||0)+1; s.blds.splice(s.blds.indexOf(b),1); this.m.delete(b.id); s.occ[b.y*N+b.x]=0; }
  /* feet anywhere on the path or right beside it count, so a column two abreast fits on one tile */
  onway(u) { if (!this.s.paths) return 0; const x=u.x|0, y=u.y|0; let w=this.way(y*N+x); if (w) return w; const fx=u.x-x, fy=u.y-y; if (fx<.4&&x>0) w=this.way(y*N+x-1); if (!w&&fx>.6&&x<N-1) w=this.way(y*N+x+1); if (!w&&fy<.4&&y>0) w=this.way((y-1)*N+x); if (!w&&fy>.6&&y<N-1) w=this.way((y+1)*N+x); return w; }
  stride(u) { if (!this.s.paths||U[u.type].cls==='ship'||U[u.type].cls==='beast') return 1; let w=this.onway(u); if (u.fg&&w<2) { const f=this.s.forms.find(f=>f.id===u.fg); if (f&&f.rd>w) w=f.rd; } return w?(u.type==='villager'?PACE.folk:PACE.troops)[w]:1; }
  /* cut corners off a route, but stay on a path once it leads along one */
  ease(p,x,y,pts,D) { const s=this.s, R=s.paths, lv=q=>this.way((q[1]|0)*N+(q[0]|0))?1:0, along=(ax,ay,b)=>{ const n=Math.ceil(hypot(b[0]-ax,b[1]-ay)*3)||1; for (let i=0;i<=n;i++) if (!this.way(((ay+(b[1]-ay)*i/n)|0)*N+((ax+(b[0]-ax)*i/n)|0))) return false; return true; }, out=[]; let i=0;
    while (i<pts.length) { let j=i; const L=R?lv(pts[i]):0; while (j+1<pts.length&&j-i<14&&(!R||(lv(pts[j+1])===L&&(!L||along(x,y,pts[j+1]))))&&this.lineOk(p,x,y,pts[j+1][0],pts[j+1][1],D)) j++; out.push(pts[j]); [x,y]=pts[j]; i=j+1; } return out; }
  addB(p, type, x, y, done) { const d = B[type]; if (!d.road&&!d.wall&&this.s.paths) for (let j=0;j<d.w;j++) for (let i=0;i<d.w;i++) this.s.road[(y+j)*N+x+i]=0; const b = {id:this.s.next++, b:1, p, type, x, y, w:d.w, hp:done ? d.hp : Math.ceil(d.hp*0.1), done:!!done, pr:done ? 1 : 0, q:[], qt:0, cd:0, rx:0, ry:0, rt:-1, wk:0};
    if (d.span&&this.s.res[y*N+x]===5) { this.s.res[y*N+x]=0; this.s.amt[y*N+x]=0; }
    b.rx = x+d.w/2; b.ry = y+d.w+0.6; if (type === 'dock') { let bd=1e9; for (let j=-2;j<=d.w+1;j++) for (let i=-2;i<=d.w+1;i++) { if (i>=0&&j>=0&&i<d.w&&j<d.w) continue; const X=x+i,Y=y+j; if (X<0||Y<0||X>=N||Y>=N||this.s.terr[Y*N+X]!==1) continue; const q=Math.abs(hypot(i-1,j-1)-2.6); if (q<bd) { bd=q; b.rx=X+.5; b.ry=Y+.5; } } }
    this.s.blds.push(b); this.m.set(b.id, b);
    for (let j=0;j<d.w;j++) for (let i=0;i<d.w;i++) this.s.occ[(y+j)*N+x+i] = b.id;
    return b; }
  /* which side the front door faces: 0 south, 1 east, 2 north, 3 west. New troops gather there unless a rally point was set */
  turn(b,q) { const f=k=>{ const h=b.w/2, d=h+.6; return [b.x+h+(k===1?d:k===3?-d:0),b.y+h+(k===0?d:k===2?-d:0)]; }, o=f(b.rot||0), n=f(q); if (hypot(b.rx-o[0],b.ry-o[1])<.01) { b.rx=clamp(n[0],.5,N-.5); b.ry=clamp(n[1],.5,N-.5); } b.rot=q; }
  count() { for (const P of this.s.players) { P.pop = 0; P.cap = 0; }
    for (const u of this.s.units) { this.s.players[u.p].pop++; if (u.cg) this.s.players[u.p].pop+=u.cg.length; }
    for (const P of this.s.players) P.dock = 0; for (const b of this.s.blds) if (b.done) { this.s.players[b.p].cap += B[b.type].cap || 0; if (b.type === 'dock') this.s.players[b.p].dock = 1; if (b.cg) this.s.players[b.p].pop += b.cg.length; }
    for (const P of this.s.players) { P.cap = Math.min(POPMAX, P.cap+10*(P.up.hall||0)+(P.mod&&P.mod.pop||0)); if (P.horde) P.dock = 1; } }
  tall(b) { return !!b&&b.hp>0&&b.done&&(b.type==='wall'||b.type==='bulwark'||b.type==='gate'); }
  heavy(u) { const c=U[u.type].cls; return c==='cav'||c==='siege'||c==='ship'; }
  /* who is on a wall piece, or climbing up to it */
  guard(b) { const u=b.man&&this.m.get(b.man); return u&&u.hp>0&&(u.on===b.id||(u.o==='man'&&u.tg===b.id))?u:null; }
  /* climb down, on the side they came up from if there is room */
  down(u) { const b=this.m.get(u.on); u.on=0; if (b) { b.man=0; let best=null,bd=1e9; for (let k=0;k<8;k++) { const x=b.x+DX[k], y=b.y+DY[k]; if (x<0||y<0||x>=N||y>=N) continue; this.hv=false; const i=y*N+x; if (!this.pass(u.p,i,0)) continue; const o=this.s.occ[i]&&this.m.get(this.s.occ[i]), d=hypot(x+.5-u.ux,y+.5-u.uy)+(o&&B[o.type].wall?2:0); if (d<bd) { bd=d; best=[x+.5,y+.5]; } } if (best) { u.x=best[0]+((u.id%3)-1)*.15; u.y=best[1]+((u.id%5)-2)*.08; } } u.px=u.x; u.py=u.y; this.clear(u); }
  /* can this soldier get at someone standing on a wall? */
  climb(u,t) { if (!t.on||U[u.type].range>=2) return true; if (this.heavy(u)) return false; const b=this.m.get(t.on); return !!this.s.players[u.p].up.ladders||(b&&b.br>this.s.tick&&b.bt===this.s.players[u.p].team); }
  dom(u) { return ship(u) ? 2 : this.s.players[u.p].horde || this.s.terr[(u.y|0)*N+(u.x|0)] === 1 ? 1 : 0; }
  wet(u) { return this.s.terr[(u.y|0)*N+(u.x|0)] === 1 && !ship(u); }                    // a land unit riding in a boat
  /* separate lands and separate waters, numbered; worked out once per match */
  zones() { if (this.zn) return this.zn; const s=this.s, land=new Int32Array(N*N), sea=new Int32Array(N*N), size=[0]; let id=0; for (const [Z,ok] of [[land,t=>t===0||t===3||t===4||t===5],[sea,t=>t===1||t===3||t===4]]) for (let i=0;i<N*N;i++) { if (Z[i]||!ok(s.terr[i])||(Z===sea&&s.terr[i]!==1)) continue; size[++id]=0; const q=[i]; Z[i]=id; while (q.length) { const c=q.pop(), cx=c%N, cy=c/N|0; size[id]++; for (let k=0;k<4;k++) { const x=cx+DX[k],y=cy+DY[k],j=y*N+x; if (x>=0&&y>=0&&x<N&&y<N&&!Z[j]&&ok(s.terr[j])) { Z[j]=id; q.push(j); } } } } return this.zn={land,sea,size}; }
  pass(p, i, dom) { const s = this.s, t = s.terr[i]; if (t === 2 || s.res[i] || (dom === 2 ? t === 0 || t === 5 : t === 1 && dom !== 1)) return false; const o = s.occ[i]; if (!o) return true;
    const b = this.m.get(o); if (b && b.br > s.tick && !this.hv && s.players[p].team === b.bt) return true;   // a siege tower stands against it
    return !b || !!B[b.type].flat || (b.type === 'gate' && b.done && !b.lock && !this.foe(b.p, p)); }
  canPlace(type, x, y) { const w = B[type].w, s = this.s; if (x<1||y<1||x+w>N-1||y+w>N-1) return false; if (B[type].road) { const k=y*N+x; return s.terr[k]===0&&!s.res[k]&&!s.occ[k]&&s.road[k]<B[type].road; } if (B[type].span) { const k=y*N+x; return s.terr[k]===1&&(!s.res[k]||s.res[k]===5)&&!s.occ[k]; }
    if (type === 'dock') { let wat=0, lnd=0, out=0, inl=0; const Z=this.zones(); for (let j=-1;j<=w;j++) for (let i=-1;i<=w;i++) { const k=(y+j)*N+x+i, t=s.terr[k], inn=i>=0&&j>=0&&i<w&&j<w; if (inn) { if (t>1||s.res[k]||s.occ[k]) return false; t?wat++:lnd++; } else if (!s.occ[k]&&!s.res[k]) { if (t===1&&Z.size[Z.sea[k]]>=22) out++; else if (t===0) inl++; } } return wat>=3&&lnd>=1&&out>=2&&inl>=1; }
    for (let j=0;j<w;j++) for (let i=0;i<w;i++) { const k=(y+j)*N+x+i; if (s.terr[k]||s.res[k]||s.occ[k]) return false; } return true; }
  /* bridge pieces in building order, starting from the bank; loose ones in mid-river are left out */
  reachOut(k,T) { const s=this.s, ok=new Set(T.slice(0,80).filter(i=>this.canPlace(k,i%N,i/N|0))), q=[], out=[], solid=i=>s.terr[i]===0||s.terr[i]===3||s.terr[i]===4; for (const i of ok) if ([1,-1,N,-N].some(d=>solid(i+d)&&!s.res[i+d])) q.push(i); const seen=new Set(q); while (q.length&&out.length<40) { const i=q.shift(); out.push(i); for (const d of [1,-1,N,-N]) if (ok.has(i+d)&&!seen.has(i+d)) { seen.add(i+d); q.push(i+d); } } return out; }
  span(b,up) { this.s.terr[b.y*N+b.x]=up?4:1; this.zn=null; if (!up) for (const u of this.s.units) if ((u.x|0)===b.x&&(u.y|0)===b.y&&!ship(u)) this.wash(u,25); }
  /* someone who ends up in the water scrambles to the nearest shore */
  wash(u,harm) { u.hp-=harm; if (u.hp<=0) return; let best=null,bd=1e9; const cx=u.x|0,cy=u.y|0; for (let r=1;r<=14&&bd>r-1;r++) for (let j=-r;j<=r;j++) for (let i=-r;i<=r;i++) { if (Math.max(Math.abs(i),Math.abs(j))!==r) continue; const x=cx+i,y=cy+j; if (x<0||y<0||x>=N||y>=N||!this.pass(u.p,y*N+x,0)) continue; const d=hypot(i,j); if (d<bd) { bd=d; best=[x+.5,y+.5]; } } if (!best) { u.hp=0; return; } u.x=u.px=best[0]; u.y=u.py=best[1]; u.path=null; u.need=null; if (u.o==='move'||u.o==='amove') this.go(u,u.tx|0,u.ty|0,u.tx|0,u.ty|0,0); }
  /* shallow places freeze over in winter, and can be walked on until the thaw */
  ice() { const s=this.s; if (!s.ice||!s.sky) return; const k=this.sky(), f=s.fz?1:0, into=s.tick%SEASON, want=s.map==='frost'?(k.weather==='snow'&&k.force>.6?1:0):k.season===3&&into>40*TPS&&into<SEASON-20*TPS?1:0; if (want===f) return; s.fz=want; for (const i of s.ice) { if (want) { if (s.terr[i]===1&&!s.occ[i]) s.terr[i]=5; } else if (s.terr[i]===5) s.terr[i]=1; } this.zn=null; if (!want) for (const u of s.units) if (!ship(u)&&s.terr[(u.y|0)*N+(u.x|0)]===1) { this.wash(u,10); this.ev.push({k:'splash',x:u.x,y:u.y,p:u.p}); } this.ev.push({k:want?'freeze':'thaw'}); }
  /* ---------- transport ships ---------- */
  room(t) { let n=0; for (const u of t.cg||[]) n+=this.bulk(u); return ((t.b?B:U)[t.type].hold||0)-n; }
  bulk(u) { const c=U[u.type].cls; return c==='cav'?2:c==='siege'?3:1; }
  /* the water tile closest to a place on land that this ship can reach; prefers the shore of that same land */
  shore(t,x,y) { const Z=this.zones(), sea=Z.sea[(t.y|0)*N+(t.x|0)]; x=clamp(x|0,0,N-1); y=clamp(y|0,0,N-1); const land=Z.land[y*N+x]; let any=null; this.hv=false;
    if (land) { let from=-1; for (let r=0;r<8&&from<0;r++) for (let j=-r;j<=r&&from<0;j++) for (let i=-r;i<=r;i++) { const a=x+i,b=y+j; if (a>0&&b>0&&a<N-1&&b<N-1&&Z.land[b*N+a]===land&&this.pass(t.p,b*N+a,0)) { from=b*N+a; break; } }
      if (from>=0) { stamp++; const q=[from]; ST[from]=stamp; for (let h=0;h<q.length;h++) { const c=q[h], cx=c%N, cy=c/N|0; for (let k=0;k<8;k++) { const a=cx+DX[k],b=cy+DY[k]; if (a<1||b<1||a>=N-1||b>=N-1) continue; const e=b*N+a; if (this.s.terr[e]===1&&(!sea||Z.sea[e]===sea)&&Z.size[Z.sea[e]]>30) return [a,b]; if (k<4&&ST[e]!==stamp&&this.pass(t.p,e,0)) { ST[e]=stamp; q.push(e); } } } } } for (let r=0;r<150;r++) for (let j=-r;j<=r;j++) for (let i=-r;i<=r;i+=(Math.abs(j)===r?1:2*r||1)) { const a=x+i,b=y+j; if (a<1||b<1||a>=N-1||b>=N-1) continue; const k=b*N+a; if (this.s.terr[k]!==1||(sea&&Z.sea[k]!==sea)) continue; any=any||[a,b]; if (!land) return any; for (let q=0;q<8;q++) { const e=k+DY[q]*N+DX[q]; if (Z.land[e]===land&&this.pass(t.p,e,0)) return [a,b]; } } return any; }
  aboard(t,u) { if (this.room(t)<this.bulk(u)) return false; const a=u.nx; this.clear(u); u.fk=0; u.fg=0; u.nx=a; u.bd=1; (t.cg=t.cg||[]).push(u); this.m.delete(u.id); this.left=1; return true; }
  /* everyone goes ashore where there is room */
  ashore(t,half) { const s=this.s, L=t.cg||[]; if (!L.length) return true; const P=[], cx=t.x|0,cy=t.y|0; for (let j=-4;j<=4;j++) for (let i=-4;i<=4;i++) { const x=cx+i,y=cy+j, d=hypot(x+.5-t.x,y+.5-t.y); if (d>4.2||x<0||y<0||x>=N||y>=N||s.terr[y*N+x]===1||!this.pass(t.p,y*N+x,0)) continue; P.push([d,x+.5,y+.5]); } if (!P.length) return false; P.sort((a,b)=>a[0]-b[0]||a[2]-b[2]||a[1]-b[1]); t.cg=[]; const go=[]; L.forEach((u,n)=>{ const q=P[n%P.length], k=n/P.length|0; u.bd=0; u.x=u.px=q[1]+(k?((n*7)%5-2)*.12:0); u.y=u.py=q[2]+(k?((n*3)%5-2)*.12:0); u.hx=u.x; u.hy=u.y; if (half) { u.hp*=.5; } s.units.push(u); this.m.set(u.id,u); go.push(u); }); if (t.lx!==undefined&&t.lx>=0&&!half) { const ids=go.map(u=>u.id); this.apply({t:'move',p:t.p,ids,x:t.lx,y:t.ly,a:t.la}); } t.lx=-1; this.ev.push({k:'land',x:t.x,y:t.y,p:t.p,n:L.length}); return true; }
  /* walls: 1 = open ground, 2 = replaces a piece of the player's own wall, 0 = not here */
  canWall(p, type, x, y, back) { if (this.canPlace(type,x,y)) return 1; if (x<1||y<1||x>N-2||y>N-2) return 0; const b=this.m.get(this.s.occ[y*N+x]); return b&&b.p===p&&b.type!==type&&(type==='gate'?b.type!=='gate'&&!!B[b.type].wall:back?b.type==='gate':(type==='wall'&&b.type==='palisade')||(type==='bulwark'&&(b.type==='wall'||b.type==='palisade')))?2:0; }
  fee(p,d) { const k=pk(this.s.players[p]).trade||0; const e=k+this.md(p,'trade'); return d==='sell'?.7+e:1.3-e; }
  afford(p, c) { const r = this.s.players[p].res; return r[0]>=c[0]&&r[1]>=c[1]&&r[2]>=c[2]&&r[3]>=c[3]; }
  pay(p, c, k) { const r = this.s.players[p].res; for (let i=0;i<4;i++) r[i] -= c[i]*(k||1); }
  /* what a queue item costs, and why it may be unavailable */
  item(p, key) { const P = this.s.players[p], s1=this.s;
    if (U[key]) { const D = U[key], mine = !D.kd || D.kd === P.kd; const out=D.hero&&(s1.vip||this.s.units.some(u=>u.p===p&&u.type===key&&u.hp>0)||this.s.blds.some(b=>b.p===p&&b.q.includes(key))); const cut=mil({type:key})?1-this.md(p,'cheap'):1; return {cost:cut<1?D.cost.map(v=>Math.round(v*cut)):D.cost, time:D.time, ok:mine && P.age >= D.age && !out, hide:!mine, why:out?(s1.vip?'Your hero is all you have. Keep them alive':'Your hero is already with you'):mine ? 'Needs the '+AGES[D.age]+' age' : 'Only '+KD[D.kd].name+' can train these'}; }
    const x = X[key]; if (!x) return null; const l = key === 'age' ? P.age : P.up[key]||0;
    if (l >= x.costs.length) return {max:1, ok:false, why:'Fully upgraded', cost:[0,0,0,0], time:1};
    const n = key === 'age' ? 0 : x.need[l]; return {cost:x.costs[l], time:x.times[l], ok:P.age >= n && !P.busy[key], why:P.busy[key] ? 'Already in progress' : 'Needs the '+AGES[n]+' age'}; }

  /* ---------- commands: the only way players and the AI change the match ---------- */
  apply(c) {
    const s = this.s, p = c.p, P = s.players[p]; if (!P || P.dead || s.over) return false;
    if (c.t === 'sys') { P.ai = has(DIFF, c.ai) ? {d:c.ai, att:0, wave:DIFF[c.ai].wave, start:0} : null; return true; }
    const mine = (c.ids || []).map(i => this.m.get(i)).filter(u => u && !u.b && u.p === p && u.hp > 0 && u.o !== 'flee');
    if (c.t==='move'||c.t==='down') for (const u of mine) if (u.on) this.down(u);
    if (c.t !== 'form') for (const u of mine) { u.fg = 0; u.qx = -1; }
    switch (c.t) {
    case 'move': { const x = clamp(+c.x||0,.5,N-.5), y = clamp(+c.y||0,.5,N-.5); for (const fleet of [false,true]) { const g=mine.filter(u=>ship(u)===fleet); if (!g.length) continue; if (!fleet) { const f=has(FORMS,c.f)&&g.every(mil)?c.f:0; for (const u of g) u.fk=f; if (f&&g.length>2&&this.formUp(p,g,x,y,f,c.a?1:0,...(c.fx||c.fy?[c.fx/hypot(c.fx,c.fy),c.fy/hypot(c.fx,c.fy)]:[]))) continue; } const slots = this.slots(p, x, y, g.length, this.dom(g[0]));
      if (fleet) { const k=(y|0)*N+(x|0); for (let i=g.length-1;i>=0;i--) { const t=g[i]; if (!(t.cg&&t.cg.length)||s.terr[k]===1) continue; const q=this.shore(t,x,y); g.splice(i,1); if (!q) continue; this.clear(t); t.o='ferry'; t.lx=x; t.ly=y; t.la=c.a?1:0; t.tx=q[0]+.5; t.ty=q[1]+.5; this.go(t,q[0],q[1],q[0],q[1],0); } if (!g.length) continue; }
      g.sort((a,b)=>U[b.type].speed-U[a.type].speed||a.id-b.id);
      g.forEach((u,k) => { this.clear(u); u.o = c.a&&mil(u) ? 'amove' : 'move'; [u.tx,u.ty] = slots[k]; u.hx=u.tx; u.hy=u.ty; this.go(u, u.tx|0, u.ty|0, u.tx|0, u.ty|0, 0); }); } return true; }
    case 'down': return true;
    case 'board': { const g=mine.filter(u=>!ship(u)&&!u.on); let L=c.id?[this.m.get(c.id)]:s.units.filter(u=>u.p===p&&u.type==='transport'&&this.room(u)>0); L=L.filter(t=>t&&!t.b&&U[t.type].hold&&!this.foe(t.p,p)&&t.hp>0); if (!g.length||!L.length) return false; let cx=0,cy=0; for (const u of g) { cx+=u.x/g.length; cy+=u.y/g.length; } L.sort((a,b)=>hypot(a.x-cx,a.y-cy)-hypot(b.x-cx,b.y-cy)||a.id-b.id); let k=0, room=this.room(L[0]); const used=new Set(); for (const u of g) { const z=this.bulk(u); while (k<L.length&&room<z) { k++; if (k<L.length) room=this.room(L[k]); } if (k>=L.length) break; room-=z; this.clear(u); u.fk=0; u.o='board'; u.tg=L[k].id; u.cl=0; used.add(L[k]); } for (const t of used) if (t.p===p) { const w=g.find(u=>u.tg===t.id), q=this.shore(t,w.x,w.y); if (q&&hypot(q[0]+.5-t.x,q[1]+.5-t.y)>1.2) { this.clear(t); t.o='move'; t.tx=t.hx=q[0]+.5; t.ty=t.hy=q[1]+.5; this.go(t,q[0],q[1],q[0],q[1],0); } } for (const u of g) if (u.o==='board') { const t=this.m.get(u.tg), q=t.o==='move'?[t.tx,t.ty]:[t.x,t.y]; this.go(u,q[0]|0,q[1]|0,q[0]|0,q[1]|0,1); } return used.size>0; }
    case 'enter': { const t=this.m.get(c.id); if (!t||!t.b||!t.done||this.foe(t.p,p)||!B[t.type].hold) return false; let n=this.room(t), any=false; for (const u of mine) { if (ship(u)||U[u.type].cls==='siege'||this.bulk(u)>n) continue; n-=this.bulk(u); if (u.on) this.down(u); this.clear(u); u.fk=0; u.o='enter'; u.tg=t.id; this.goB(u,t); any=true; } return any; }
    case 'leave': { const t=this.m.get(c.id); return !!(t&&t.b&&t.p===p&&t.cg&&t.cg.length)&&this.eject(t); }
    case 'edict': { if (!P.pick||!P.pick.includes(c.e)) return false; this.grant(p,c.e); (P.eds=P.eds||[]).push(c.e); P.pick=P.pq&&P.pq.length?P.pq.shift():null; this.ev.push({k:'edict',p,e:c.e}); return true; }
    case 'decree': { if (P.dec||P.pick||P.res[GOLD]<300||!s.blds.some(b=>b.p===p&&b.type==='castle'&&b.done)) return false; const L=EDK[P.kd].flat().filter(e=>!(P.eds||[]).includes(e)); if (!L.length) return false; P.res[GOLD]-=300; P.dec=1; P.pick=[0,1,2].map(i=>L[(i*2+(s.seed&3))%L.length]).filter((e,i,a)=>a.indexOf(e)===i); return true; }
    case 'auto': { const b=this.m.get(c.id); if (!b||!b.b||b.p!==p||!U[c.u]||U[c.u].at!==b.type||U[c.u].hero) return false; b.au=b.au===c.u?0:c.u; return true; }
    case 'stance': { const g=mine.filter(mil); if (!g.length) return false; const v=clamp(c.q|0,0,3), id=s.next++; for (const u of g) { u.st=v; u.rk=v===3?id:0; u.rn=g.length; } return true; }
    case 'shop': { const V=s.surv, it=has(SHOP,c.e)&&SHOP[c.e]; if (!V||!it||P.horde||(P.sup||0)<it.cost) return false; const town=s.blds.find(b=>b.p===p&&b.type==='town'&&b.done); if (!town) return false; const k=c.e, R=P.res; if (it.max&&(P[k]||0)>=it.max) return false;
      if (k==='food') R[FOOD]+=200; else if (k==='wood') R[WOOD]+=200; else if (k==='stone') R[STONE]+=150; else if (k==='gold') R[GOLD]+=130; else if (k==='mend') { for (const b of s.blds) if (b.p===p&&b.done) { b.hp=B[b.type].hp; b.brn=0; } } else if (k==='heal') { for (const u of s.units) if (u.p===p) { u.hp=U[u.type].hp; u.ble=0; u.brn=0; u.ex=0; u.mo=100; } }
      else if (k==='tower') { let at=null; for (let q=4;q<14&&!at;q++) for (let i=0;i<q*8&&!at;i++) { const e=i/(2*q)|0, w=i%(2*q)-q, x=town.x+1+(e===0?w:e===1?q:e===2?-w:-q), y=town.y+1+(e===0?-q:e===1?w:e===2?q:-w); if (this.canPlace('tower',x,y)) at=[x,y]; } if (!at) return false; const b=this.addB(p,'tower',at[0],at[1],true); this.ev.push({k:'done',id:b.id,p,type:'tower'}); }
      else if (k==='arms'||k==='masons') P[k]=(P[k]||0)+1; else { const [ty,n]={swords:['swordsman',5],bows:['archer',5],knights:['knight',4]}[k]; for (let i=0;i<n;i++) { const o=this.exit(town,0); const u=this.addU(p,ty,o[0]+(i%3-1)*.4,o[1]+(i/3|0)*.4); this.ev.push({k:'born',id:u.id,p}); } }
      P.sup-=it.cost; this.ev.push({k:'bought',p,e:k}); return true; }
    case 'unload': { let any=false; for (const t of mine) if (t.cg&&t.cg.length) { t.lx=-1; if (this.ashore(t)) any=true; else { const q=this.shore(t,t.x,t.y); if (q) { let bd=1e9,to=null; const Z=this.zones(); for (let j=-40;j<=40;j++) for (let i=-40;i<=40;i++) { const x=(t.x|0)+i,y=(t.y|0)+j; if (x<1||y<1||x>N-2||y>N-2||!Z.land[y*N+x]||!this.pass(p,y*N+x,0)) continue; const d=hypot(i,j); if (d<bd) { bd=d; to=[x,y]; } } if (to) { this.apply({t:'move',p,ids:[t.id],x:to[0]+.5,y:to[1]+.5}); any=true; } } } } return any; }
    case 'man': { const t=this.m.get(c.id), g=mine.filter(u=>U[u.type].cls==='arc'); if (!g.length) return false; let T=[]; const free=b=>this.tall(b)&&!this.foe(b.p,p)&&(!this.guard(b)||g.includes(this.guard(b)));
      if (t) { if (!t.b||this.foe(t.p,p)) return false; const q=[t], seen=new Set([t.id]); while (q.length&&T.length<g.length) { const b=q.shift(); if (free(b)) T.push(b); for (let k=0;k<8;k++) { const e=this.m.get(s.occ[(b.y+DY[k])*N+b.x+DX[k]]); if (e&&!seen.has(e.id)&&(this.tall(e)||((e.type==='tower'||e.type==='bolttower')&&e.p===p))) { seen.add(e.id); q.push(e); } } } }
      else { let cx=0,cy=0; for (const u of g) { cx+=u.x/g.length; cy+=u.y/g.length; } T=s.blds.filter(b=>free(b)&&this.dB(cx,cy,b)<45).sort((a,b)=>this.dB(cx,cy,a)-this.dB(cx,cy,b)||a.id-b.id).slice(0,g.length); }
      if (!T.length) return false; const E=[]; for (const u of g) for (const b of T) E.push([hypot(u.x-b.x-.5,u.y-b.y-.5),u,b]); E.sort((a,b)=>a[0]-b[0]||a[1].id-b[1].id||a[2].id-b[2].id); const used=new Set();
      for (const [,u,b] of E) { if (used.has(u.id)||used.has(b.id)) continue; used.add(u.id); used.add(b.id); if (u.on===b.id) continue; if (u.on) this.down(u); this.clear(u); u.fk=0; u.o='man'; u.tg=b.id; u.cl=0; b.man=u.id; this.goB(u,b); } return true; }
    case 'form': { const g=mine.filter(u=>mil(u)&&!ship(u)&&!u.on), f=has(FORMS,c.f)?c.f:0; if (!g.length) return false; for (const u of g) { u.fk=f; u.fg=0; u.sp=0; if (!f) u.qx=-1; } if (!f||g.length<3||g.some(u=>u.tg)) return true;
      const go=g.filter(u=>u.o==='move'||u.o==='amove'), on=go.length*2>g.length; let x=0,y=0; for (const u of on?go:g) { x+=on?u.tx:u.x; y+=on?u.ty:u.y; } const k=on?go.length:g.length; this.formUp(p,g,x/k,y/k,f,on&&go[0].o==='amove'?1:0); return true; }
    case 'lock': { const b=this.m.get(c.id); if (!b||b.type!=='gate'||b.p!==p) return false; const v=c.v?1:0, q=[b], seen=new Set([b.id]); while (q.length) { const g=q.pop(); g.lock=v; for (let k=0;k<8;k++) { const e=this.m.get(s.occ[(g.y+DY[k])*N+g.x+DX[k]]); if (e&&e.type==='gate'&&e.p===p&&!seen.has(e.id)) { seen.add(e.id); q.push(e); } } } return true; }
    case 'target': { const t = this.m.get(c.id); if (!t) return false;
      for (const u of mine) {
        if (this.foe(p,t.p)) { if (u.on) { if (this.dist(u,t)<=this.reach(u)) { u.tg=t.id; continue; } this.down(u); } this.clear(u); if (u.type==='fisher'||u.type==='cart'||u.type==='transport') continue; if (U[u.type].heal) { u.o = 'move'; u.tx = clamp(t.x,.5,N-.5); u.ty = clamp(t.y,.5,N-.5); this.go(u,u.tx|0,u.ty|0,u.tx|0,u.ty|0,3); } else { u.o = 'atk'; u.tg = t.id; } }
        else if (t.b && t.p === p && u.type === 'fisher') { if (t.type==='dock'&&t.done&&u.cn) { u.ph = 1; u.dr = t.id; if (u.o !== 'gather') { u.o = 'gather'; u.tr = -1; u.tg = 0; } this.goB(u, t); } }
        else if (t.b && t.p === p && u.type === 'villager') {
          if (t.type === 'farm' && t.done) { this.clear(u); this.toFarm(u, t); }
          else if (B[t.type].mine && t.done && t.hp >= B[t.type].hp) { this.clear(u); this.toMine(u, t); }
          else if (!t.done || t.hp < B[t.type].hp) { this.clear(u); u.o = 'build'; u.tg = t.id; this.goB(u, t); }
          else if (B[t.type].drop && u.cn) { u.ph = 1; u.dr = t.id; if (u.o !== 'gather') { u.o = 'gather'; u.tr = -1; u.tg = 0; } this.goB(u, t); }
        } }
      return true; }
    case 'gather': { const i = c.i|0; if (!s.res[i]) return false; for (const u of mine) if (u.type === 'villager' || (u.type === 'fisher' && s.res[i] === 5)) { this.clear(u); this.toRes(u, i); } return true; }
    case 'build': { const d = B[c.b], w = mine.filter(u=>u.type==='villager'||(d&&d.camp&&!u.on&&['inf','arc','cav'].includes(U[u.type].cls))); if (!d || !w.length || P.age < d.age || !this.afford(p,d.cost) || !this.canPlace(c.b,c.x|0,c.y|0)) return false;
      this.pay(p,d.cost); const b = this.addB(p,c.b,c.x|0,c.y|0); if (c.q) this.turn(b,c.q|0); for (const u of w) { this.clear(u); u.o='build'; u.tg=b.id; this.goB(u,b); } return true; }
    case 'wall': { const k = has(B,c.b)&&(B[c.b].wall||B[c.b].line) ? c.b : 'wall', d = B[k], w = mine.filter(u=>u.type==='villager'); if (!w.length || P.age < d.age) return false; let first = null; if (d.span) c.tiles=this.reachOut(k,c.tiles||[]);
      for (const i of (c.tiles||[]).slice(0,40)) { const x=i%N, y=i/N|0, ok=this.canWall(p,k,x,y,k!=='gate'&&c.v); if (!ok||!this.afford(p,d.cost)) continue; if (ok===1&&s.units.some(e=>this.foe(e.p,p)&&(e.x|0)===x&&(e.y|0)===y)) continue;
        if (ok===2) { const o=this.m.get(s.occ[i]), up=this.guard(o); if (up) { if (up.on) this.down(up); else this.clear(up); } this.m.delete(o.id); s.blds.splice(s.blds.indexOf(o),1); s.occ[i]=0; } this.pay(p,d.cost); const b=this.addB(p,k,x,y); if (k==='gate') b.ns=c.q|0; first = first||b; }
      if (first) for (const u of w) { this.clear(u); u.o='build'; u.tg=first.id; this.goB(u,first); } return !!first; }
    case 'turn': { const b = this.m.get(c.id); if (!b||!b.b||b.p!==p||b.type==='dock'||(B[b.type].wall&&b.type!=='gate')) return false; if (b.type==='gate') b.ns=c.q&3; else this.turn(b,c.q&3); return true; }
    case 'train': { const b = this.m.get(c.id), it = this.item(p,c.u); if (!b||!b.b||b.p!==p||!b.done||!it||!it.ok||b.q.length>=8||!this.afford(p,it.cost)) return false;
      if ((U[c.u]||X[c.u]).at !== b.type) return false;
      this.pay(p,it.cost); b.q.push(c.u); if (X[c.u]) P.busy[c.u]=1; return true; }
    case 'cancel': { const b = this.m.get(c.id); if (!b||!b.b||b.p!==p||!b.q.length) return false; const k = b.q.pop(); if (X[k]) P.busy[k]=0;
      this.pay(p,this.item(p,k).cost,-1); if (!b.q.length) b.qt=0; return true; }
    case 'rally': { const b = this.m.get(c.id); if (!b||!b.b||b.p!==p) return false; b.rx=clamp(+c.x||0,.5,N-.5); b.ry=clamp(+c.y||0,.5,N-.5); const i=(b.ry|0)*N+(b.rx|0); b.rt = s.res[i] ? i : -1; return true; }
    case 'power': { let any=false; for (const u of mine) { const w=U[u.type].hero; if (!w||(u.pc||0)>s.tick||u.on&&w!=='storm') continue; if (w==='storm') { const E=[]; for (const e of s.units) if (this.foe(e.p,p)&&e.hp>0&&(mil(e)||e.type==='villager'||U[e.type].fierce)) { const d=hypot(e.x-u.x,e.y-u.y); if (d<=this.reach(u)+2) E.push([d,e]); } if (!E.length) continue; E.sort((a,b)=>a[0]-b[0]||a[1].id-b[1].id); for (const [,e] of E.slice(0,16)) this.shoot(u,u.x,u.y-.5,e,30,'arrow'); } else for (const a of s.units) if (!this.foe(a.p,p)&&a.hp>0&&mil(a)&&hypot(a.x-u.x,a.y-u.y)<=8) { if (w==='heal') { a.hp=Math.min(U[a.type].hp,a.hp+U[a.type].hp*.35); a.ble=0; a.brn=0; } else a[w==='cry'?'bf':w==='shield'?'sh':'hs']=w==='charge'?160:200; a.mo=100; } u.pc=s.tick+1200; any=true; this.ev.push({k:'power',x:u.x,y:u.y,w,p}); } return any; }
    case 'stop': for (const u of mine) { this.clear(u); u.hx=u.x; u.hy=u.y; } return true;
    case 'raze': { const b = this.m.get(c.id); if (!b||b.p!==p) return false; if (b.b && !b.done) this.pay(p,B[b.type].cost,-1); b.hp = 0; return true; }
    case 'trade': { const k = c.r|0; if (k<0||k>2||!s.blds.some(b=>b.p===p&&b.type==='market'&&b.done)) return false; const pr = s.price[k];
      if (c.d === 'sell') { if (P.res[k] < 100) return false; P.res[k] -= 100; P.res[GOLD] += Math.round(pr*this.fee(p,'sell')); s.price[k] = Math.max(20, pr-3); }
      else { const g = Math.round(pr*this.fee(p,'buy')); if (P.res[GOLD] < g) return false; P.res[GOLD] -= g; P.res[k] += 100; s.price[k] = Math.min(300, pr+3); } return true; }
    case 'quit': this.fallen(p); return true;
    } return false; }
  fallen(p) { this.s.players[p].dead = 1; for (const u of this.s.units) if (u.p === p) { u.hp = 0; u.cg=[]; } for (const b of this.s.blds) if (b.p === p) b.hp = 0; this.ev.push({k:'out', p}); }
  slots(p, x, y, n, dom) { const out = [[x,y]]; if (n < 2) return out; const seen = new Set();
    for (let r=1; out.length<n && r<14; r++) for (let j=-r;j<=r&&out.length<n;j++) for (let i=-r;i<=r&&out.length<n;i++) { if (Math.max(Math.abs(i),Math.abs(j))!==r) continue;
      const a=x+i*.8,b=y+j*.8; if (a<.5||b<.5||a>N-.5||b>N-.5) continue; if (this.pass(p,(b|0)*N+(a|0),dom)) out.push([a,b]); }
    while (out.length<n) out.push([x,y]); return out; }
  /* ---------- formations ---------- */
  order(u,wedge) { const D=U[u.type]; return D.cls==='siege'?4:D.heal?3:D.range>=2?2:(D.cls==='cav')!==!!wedge?1:0; }
  /* offsets for each unit: c to the right of the middle, r back from the front */
  layout(us,kind,dx,dy) {
    const n=us.length, wide=u=>U[u.type].cls==='cav'?1.05:U[u.type].cls==='siege'?1.45:.8, L=us.slice().sort((a,b)=>this.rank(a,kind==='wedge')-this.rank(b,kind==='wedge')||a.id-b.id), out=[];
    if (kind==='box') { const w=Math.ceil(Math.sqrt(n)), h=Math.ceil(n/w), g=Math.max(...us.map(wide)), cells=[]; for (let r=0;r<h;r++) { const k=r<h-1?w:n-(h-1)*w; for (let i=0;i<k;i++) cells.push([Math.min(r,h-1-r,i,k-1-i),(i-(k-1)/2)*g,(r-(h-1)/2)*g]); }
      cells.sort((a,b)=>a[0]-b[0]||a[2]-b[2]||a[1]-b[1]); cells.forEach((c,i)=>out.push([L[i],c[1],c[2]])); return this.swap(us,out,dx,dy); }
    const k=kind==='loose'?2.1:1; let i=0, back=0, row=0; const w=kind==='line'?Math.max(3,Math.ceil(Math.sqrt(n*3))):kind==='loose'?Math.max(3,Math.ceil(Math.sqrt(n*2))):n>30?3:2;
    while (i<n) { const m=kind==='wedge'?row*2+1:w, R=L.slice(i,i+m), cav=R.filter(u=>U[u.type].cls==='cav'), foot=R.filter(u=>U[u.type].cls!=='cav'), hf=cav.length>>1, A=kind==='wedge'?R:[...cav.slice(0,hf),...foot,...cav.slice(hf)];
      let tot=0; for (const u of A) tot+=wide(u)*k; let x=-tot/2+(kind==='loose'&&row&1?.8:0); const deep=Math.max(...A.map(wide))*k; back+=row?deep/2:0; for (const u of A) { const q=wide(u)*k; out.push([u,x+q/2,back]); x+=q; } back+=deep/2; i+=m; row++; }
    const mid=out[out.length-1][2]/2; for (const o of out) o[2]-=mid; return this.swap(us,out,dx,dy); }
  /* the shape is set; let everyone take the nearest place meant for their kind, so nobody has to cross the ranks */
  swap(us,out,dx,dy) { let cx=0,cy=0; for (const u of us) { cx+=u.x; cy+=u.y; } cx/=us.length; cy/=us.length; for (const o of out) { cx-=(-dy*o[1]-dx*o[2])/out.length; cy-=(dx*o[1]-dy*o[2])/out.length; } const G=new Map(); out.forEach((o,i)=>{ const D=U[o[0].type], k=this.rank(o[0])+D.cls; let g=G.get(k); if (!g) G.set(k,g=[]); g.push(i); });
    const res=[]; for (const g of G.values()) { const E=[]; for (const i of g) for (const j of g) { const u=out[i][0], o=out[j], ax=-dy*o[1]-dx*o[2], ay=dx*o[1]-dy*o[2]; E.push([(u.x-cx-ax)*(u.x-cx-ax)+(u.y-cy-ay)*(u.y-cy-ay),i,j]); } E.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]); const A=new Set(), B2=new Set(); for (const [,i,j] of E) if (!A.has(i)&&!B2.has(j)) { A.add(i); B2.add(j); res.push([out[i][0],out[j][1],out[j][2]]); } } return res; }
  /* turn offsets into map positions. Only places somebody can walk to from the middle count; one that is blocked moves to the nearest free ground */
  fit(p,x,y,L,dx,dy,dom) { const te=this.s.terr, x0=x|0, y0=y|0, R=17, ok=new Set([y0*N+x0]), q=[y0*N+x0], res=[], used=[], bad=[]; for (let h=0;h<q.length;h++) { const c=q[h], cx=c%N, cy=c/N|0; for (let k=0;k<4;k++) { const a=cx+DX[k], b=cy+DY[k], i=b*N+a; if (a<0||b<0||a>=N||b>=N||Math.abs(a-x0)>R||Math.abs(b-y0)>R||ok.has(i)||te[i]===1||!this.pass(p,i,dom)) continue; ok.add(i); q.push(i); } }
    const free=(a,b,g)=>a>.5&&b>.5&&a<N-.5&&b<N-.5&&ok.has((b|0)*N+(a|0))&&!used.some(v=>hypot(v[0]-a,v[1]-b)<g);
    for (const [u,c,r] of L) { const a=x-dy*c-dx*r, b=y+dx*c-dy*r; if (free(a,b,0)) { used.push([a,b]); res.push([u,a,b]); } else bad.push([u,a,b]); }
    for (const [u,a,b] of bad) { let best=null,bd=1e9; const g=U[u.type].cls==='siege'?1.2:U[u.type].cls==='cav'?.8:.62; for (let r=1;r<13&&(!best||r*.7<bd+1);r++) for (let j=-r;j<=r;j++) for (let i=-r;i<=r;i++) { if (Math.max(Math.abs(i),Math.abs(j))!==r) continue; const e=a+i*.7, f=b+j*.7, d=hypot(e-a,f-b)+hypot(e-x,f-y)*.15; if (d<bd&&free(e,f,g)) { bd=d; best=[e,f]; } } const v=best||[x,y]; used.push(v); res.push([u,v[0],v[1]]); } return res; }
  /* send a group off as one body. The formation itself travels the route (ax, ay) and everyone keeps his place in it (off) */
  formUp(p,us,x,y,kind,atk,fx,fy) { const te=this.s.terr, dom=this.dom(us[0]); if (!this.pass(p,(y|0)*N+(x|0),dom)||te[(y|0)*N+(x|0)]===1) return false; let cx=0,cy=0; for (const u of us) { cx+=u.x; cy+=u.y; } cx/=us.length; cy/=us.length; let lead=us[0],bd=1e9; for (const u of us) { const e=hypot(u.x-cx,u.y-cy); if (e<bd) { bd=e; lead=u; } }
    if (hypot(x-cx,y-cy)>5&&!us.some(u=>this.wet(u))) { const A=this.astar(p,lead.x,lead.y,x|0,y|0,x|0,y|0,0,dom); if (A.ok&&!A.t.some(i=>te[i]===1)) { const pts=A.t.slice(1).map(i=>[i%N+.5,(i/N|0)+.5]); if (pts.length) pts[pts.length-1]=[x,y]; const way=this.ease(p,lead.x,lead.y,pts,dom);
        let sp=9; for (const u of us) { u.slw=0; sp=Math.min(sp,this.pace(u)); } const id=this.s.next++, f={id,p,k:kind,a:atk,x,y,fx,fy,ax:lead.x,ay:lead.y,way,sp,dx:0,dy:1,off:{},w:0,t:0}; const [dx,dy]=this.ahead(f,3); f.dx=dx; f.dy=dy; for (const [u,c,r] of this.layout(us,kind,dx,dy)) { f.off[u.id]=[c,r]; this.clear(u); u.o=atk?'amove':'move'; u.tx=u.hx=x; u.ty=u.hy=y; u.vx=u.x; u.vy=u.y; u.fg=id; } this.s.forms.push(f); this.dress(f,us,0); return true; } }
    this.march(p,us,x,y,kind,atk,fx,fy); return true; }
  /* which way the route leads, a few tiles on */
  ahead(f,n) { let x=f.ax,y=f.ay,left=n; for (const [a,b] of f.way) { const d=hypot(a-x,b-y); if (d>=left) { x+=(a-x)/d*left; y+=(b-y)/d*left; left=0; break; } left-=d; x=a; y=b; } const dx=x-f.ax, dy=y-f.ay, l=hypot(dx,dy); return l>.2?[dx/l,dy/l]:[f.dx,f.dy]; }
  /* tell everyone where his place is now, a moment ahead of the march; the ranks close in where the ground is tight */
  dress(f,us,on) { const dom=this.dom(us[0]), x=f.ax+f.dx*on, y=f.ay+f.dy*on; for (const u of us) { const o=f.off[u.id]; if (!o) continue; let a=f.ax,b=f.ay; for (const k of [1,.75,.5,.25]) { const c=o[0]*k, e=x-f.dy*c-f.dx*o[1], g=y+f.dx*c-f.dy*o[1]; if (e>.5&&g>.5&&e<N-.5&&g<N-.5&&this.pass(f.p,(g|0)*N+(e|0),dom)&&this.s.terr[(g|0)*N+(e|0)]!==1&&this.lineOk(f.p,f.ax,f.ay,e,g,dom)) { a=e; b=g; break; } } u.vx=a; u.vy=b; u.fx=f.dx; u.fy=f.dy; } }
  /* the last stretch: turn to the chosen side and take final places */
  march(p,us,x,y,kind,atk,fx,fy) { let cx=0,cy=0,sp=9; for (const u of us) { cx+=u.x; cy+=u.y; u.sp=0; sp=Math.min(sp,this.pace(u)); } cx/=us.length; cy/=us.length; const d=hypot(x-cx,y-cy); let dx=us[0].fx||0, dy=us[0].fx===undefined?1:us[0].fy; if (fx!==undefined&&fx!==null) { dx=fx; dy=fy; } else if (d>3.5) { dx=(x-cx)/d; dy=(y-cy)/d; }
    for (const [u,a,b] of this.fit(p,x,y,this.layout(us,kind,dx,dy),dx,dy,this.dom(us[0]))) { this.clear(u); u.o=atk?'amove':'move'; u.tx=u.hx=a; u.ty=u.hy=b; u.fx=dx; u.fy=dy; u.qx=a; u.qy=b; u.fg=0; if (d>4) u.sp=sp*clamp(hypot(u.x-a,u.y-b)/d,.8,1.6); this.go(u,a|0,b|0,a|0,b|0,0); } }
  forming() { const s=this.s; s.forms=s.forms.filter(f=>{ if (!f.off) return false; const us=[]; for (const k in f.off) { const u=this.m.get(+k); if (u&&u.fg===f.id&&u.hp>0) us.push(u); } f.t+=2;
      if (us.length<3) { for (const u of us) { u.fg=0; this.go(u,u.tx|0,u.ty|0,u.tx|0,u.ty|0,0); } return false; }
      if (us.some(u=>u.tg)) { f.b=30; return true; }                     // in a fight: the march waits
      if (f.b>0) { f.b-=2; if (f.b<=0) { for (const [u,c,r] of this.layout(us,f.k,f.dx,f.dy)) f.off[u.id]=[c,r]; let cx=0,cy=0; for (const u of us) { cx+=u.x; cy+=u.y; } cx/=us.length; cy/=us.length; let q=us[0],bd=1e9; for (const u of us) { const e=hypot(u.x-cx,u.y-cy); if (e<bd) { bd=e; q=u; } } const A=this.astar(f.p,q.x,q.y,f.x|0,f.y|0,f.x|0,f.y|0,0,this.dom(us[0])); if (!A.ok) { this.march(f.p,us,f.x,f.y,f.k,f.a,f.fx,f.fy); return false; } f.ax=q.x; f.ay=q.y; f.way=A.t.slice(1).filter((v,i,l)=>i%3===2||i===l.length-1).map(i=>[i%N+.5,(i/N|0)+.5]); f.w=0; } }
      // how far is everyone from his place? wait for them, but not for ever
      let lag=0, far=0; for (const u of us) { const e=hypot(u.x-u.vx,u.y-u.vy); lag+=e; if (e>1.7) far++; } lag/=us.length; const ready=lag<1.05&&far<=us.length*.15; if (ready) f.w=0; else f.w+=2; const go=ready||f.w>70?1:f.w<16&&f.go?.45:0; f.go=go>0?1:0;
      f.rd=s.paths?this.way((f.ay|0)*N+(f.ax|0)):0; let left=f.sp*(f.rd?PACE.troops[f.rd]:1)*go*2/TPS; while (left>0&&f.way.length) { const [a,b]=f.way[0], d=hypot(a-f.ax,b-f.ay); if (d<=left) { f.ax=a; f.ay=b; left-=d; f.way.shift(); } else { f.ax+=(a-f.ax)/d*left; f.ay+=(b-f.ay)/d*left; left=0; } }
      if (go) { const [a,b]=this.ahead(f,2.5); if (a*f.dx+b*f.dy<-.9) { const t=f.dx; f.dx=-f.dy; f.dy=t; } f.dx+=(a-f.dx)*.13; f.dy+=(b-f.dy)*.13; const l=hypot(f.dx,f.dy)||1; f.dx/=l; f.dy/=l; }
      let rest=0,x=f.ax,y=f.ay; for (const [a,b] of f.way) { rest+=hypot(a-x,b-y); x=a; y=b; if (rest>3) break; } if (rest<1.2) { this.march(f.p,us,f.x,f.y,f.k,f.a,f.fx===undefined||f.fx===null?f.dx:f.fx,f.fx===undefined||f.fx===null?f.dy:f.fy); return false; }
      if (f.t%4===0||!go) this.dress(f,us,go?f.sp*.3:0); return true; }); }
  /* one soldier keeping his place in the marching formation */
  keep(u,f) { const dx=u.vx-u.x, dy=u.vy-u.y, d=hypot(dx,dy), D=this.dom(u); if (u.path||u.need) { if ((this.s.tick+u.id)%8===0&&(d<.6||this.lineOk(u.p,u.x,u.y,u.vx,u.vy,D))) { u.path=null; u.need=null; } else { if (this.walk(u)&&!u.need) u.path=null; return; } }
    if (d<.05) return; if (d>.7&&(this.s.tick+u.id)%6===0&&!this.lineOk(u.p,u.x,u.y,u.vx,u.vy,D)) { this.go(u,u.vx|0,u.vy|0,u.vx|0,u.vy|0,0); return; }
    const v=Math.min(d,Math.min(this.speed(u),f.sp*(f.rd?PACE.troops[f.rd]:1)*clamp(.55+d*1.1,.4,2.2))/TPS); if (this.tryMove(u,u.x+dx/d*v,u.y+dy/d*v)) { if (d>.12) u.act=1; if (Math.abs(dx)>.02) u.f=dx>0?1:-1; } else if (d>.4) this.go(u,u.vx|0,u.vy|0,u.vx|0,u.vy|0,0); }
  clear(u) { if (u.o==='gather' && u.tg) { const f=this.m.get(u.tg); if (f && f.wk===u.id) f.wk=0; }
    u.o='idle'; u.tg=0; u.tr=-1; u.path=null; u.need=null; u.ph=0; u.act=0; u.stuck=0; u.try=0; u.sp=0; u.bl=0; u.hx=u.x; u.hy=u.y; }
  go(u,x0,y0,x1,y1,r) { u.need=[x0,y0,x1,y1,r]; u.path=null; }
  goB(u,b) { this.go(u,b.x,b.y,b.x+b.w-1,b.y+b.w-1,1); }
  toRes(u,i) { u.o='gather'; u.tg=0; u.tr=i; u.lk=this.s.res[i]; u.ph=0; if (u.cn && u.cr!==RES_OF[u.lk]) u.cn=0; u.cr=RES_OF[u.lk]; const x=i%N,y=i/N|0; this.go(u,x,y,x,y,1); }
  toMine(u,f) { let n=0; for (const v of this.s.units) if (v!==u&&v.tg===f.id&&v.o==='gather') n++; if (n>=6) { const g=this.near(u.p,u.x,u.y,b=>b.type===f.type&&b.done&&b!==f&&this.s.units.filter(v=>v.tg===b.id&&v.o==='gather').length<6,30); if (!g) return false; f=g; } const c=[0,WOOD,STONE,GOLD][B[f.type].mine]; u.o='gather'; u.tg=f.id; u.tr=-1; u.ph=0; u.lk=[0,1,4,3][B[f.type].mine]; if (u.cr!==c) u.cn=0; u.cr=c; this.goB(u,f); return true; }
  toFarm(u,f) { if (f.wk && f.wk!==u.id && this.m.get(f.wk)) { const g=this.near(u.p,u.x,u.y,b=>b.type==='farm'&&b.done&&!(b.wk&&this.m.get(b.wk)),12); if (!g) return; f=g; }
    u.o='gather'; u.tg=f.id; u.tr=-1; u.ph=0; u.lk=9; if (u.cr!==FOOD) u.cn=0; u.cr=FOOD; f.wk=u.id; this.go(u,f.x,f.y,f.x+f.w-1,f.y+f.w-1,0); }
  near(p,x,y,fn,max) { let best=null,bd=max||1e9; for (const b of this.s.blds) if (b.p===p&&b.hp>0&&fn(b)) { const d=this.dB(x,y,b); if (d<bd) { bd=d; best=b; } } return best; }
  dB(x,y,b) { const dx=x<b.x?b.x-x:x>b.x+b.w?x-b.x-b.w:0, dy=y<b.y?b.y-y:y>b.y+b.w?y-b.y-b.w:0; return hypot(dx,dy); }
  dist(u,t) { return t.b ? this.dB(u.x,u.y,t) : hypot(u.x-t.x,u.y-t.y)-.35; }
  findRes(kind,x,y,max,p,dom) { let best=-1,bd=max; const s=this.s; if (dom===undefined) dom=0; const Z=this.zones(), F=dom===2?Z.sea:Z.land, here=dom===1?0:F[(y|0)*N+(x|0)], r=Math.ceil(max), cx=x|0, cy=y|0;
    for (let j=Math.max(0,cy-r);j<=Math.min(N-1,cy+r);j++) for (let i=Math.max(0,cx-r);i<=Math.min(N-1,cx+r);i++) { const k=j*N+i; if (s.res[k]!==kind) continue;
      const d=hypot(i+.5-x,j+.5-y); if (d>=bd) continue; let open=false; for (let q=0;q<8&&!open;q++) { const a=i+DX[q],b=j+DY[q]; if (a>=0&&b>=0&&a<N&&b<N&&this.pass(p,b*N+a,dom)&&(!here||F[b*N+a]===here)) open=true; }
      if (open) { bd=d; best=k; } } return best; }

  /* ---------- pathfinding ---------- */
  astar(p,sx,sy,x0,y0,x1,y1,r,dom=0,dry=false) { const te=this.s.terr; let cut=0; if (dom!==1) { const Z=this.zones(), F=dom===2?Z.sea:Z.land, z=F[(sy|0)*N+(sx|0)]; if (z) { let hit=false; const a=Math.max(0,x0-r), b=Math.max(0,y0-r), c=Math.min(N-1,x1+r), d=Math.min(N-1,y1+r); for (let y=b;y<=d&&!hit;y++) for (let x=a;x<=c;x++) if (F[y*N+x]===z) { hit=true; break; } if (!hit) { cut=1; const mx=(x0+x1)>>1, my=(y0+y1)>>1; let to=null; for (let q=1;q<N&&!to;q++) { let bd=1e9; for (let j=-q;j<=q;j++) for (let i=-q;i<=q;i+=(Math.abs(j)===q?1:2*q)) { const x=mx+i,y=my+j; if (x<0||y<0||x>=N||y>=N||F[y*N+x]!==z||!this.pass(p,y*N+x,dom)) continue; const e=i*i+j*j; if (e<bd) { bd=e; to=[x,y]; } } } if (!to) return {ok:false,t:[(sy|0)*N+(sx|0)],it:50}; x0=x1=to[0]; y0=y1=to[1]; r=0; } } }
    const s0=(sy|0)*N+(sx|0); let lim=70000;
    /* is the goal shut in, say by walls? a small flood from there tells at once, instead of a long search from here */
    if (dom!==1&&hypot(sx-(x0+x1)/2,sy-(y0+y1)/2)>9) { stamp++; const q=[]; let hit=false; for (let y=Math.max(0,y0-r);y<=Math.min(N-1,y1+r);y++) for (let x=Math.max(0,x0-r);x<=Math.min(N-1,x1+r);x++) { const i=y*N+x; if (this.pass(p,i,dom)) { ST[i]=stamp; q.push(i); } } for (let h=0;h<q.length&&!hit&&q.length<3500;h++) { const c=q[h], cx=c%N, cy=c/N|0; for (let k=0;k<4;k++) { const x=cx+DX[k], y=cy+DY[k]; if (x<0||y<0||x>=N||y>=N) continue; const i=y*N+x; if (ST[i]===stamp||!this.pass(p,i,dom)) continue; if (i===s0) { hit=true; break; } ST[i]=stamp; q.push(i); } } if (!hit&&q.length<3500) lim=2600; }
    stamp++; heapI.length=heapF.length=0;
    const rd=dom!==2&&this.s.paths?1:0, hs=rd?.74:1; const H=(x,y)=>{ const dx=x<x0?x0-x:x>x1?x-x1:0, dy=y<y0?y0-y:y>y1?y-y1:0; const a=Math.max(0,dx-r), b=Math.max(0,dy-r), h=a>b?a*10+b*4:b*10+a*4; return (h>300?h*1.3-90:h)*hs; };   // far off, a good route quickly beats the perfect one slowly
    ST[s0]=stamp; G[s0]=0; FR[s0]=-1; let best=s0,bh=H(sx|0,sy|0); hpush(s0,bh); let ok=bh===0&&!(dry&&te[s0]===1), it=0;
    while (heapI.length && !ok && it++<lim) { const c=hpop(); if (CL[c]===stamp) continue; CL[c]=stamp; const cx=c%N, cy=c/N|0, h=H(cx,cy);
      if (h<bh||(h===0&&dry)) { if (h<bh||te[c]!==1) { bh=h; best=c; } if (h===0&&!(dry&&te[c]===1)) { ok=true; best=c; break; } }
      for (let k=0;k<8;k++) { const x=cx+DX[k], y=cy+DY[k]; if (x<0||y<0||x>=N||y>=N) continue; const i=y*N+x; if (CL[i]===stamp||!this.pass(p,i,dom)) continue;
        if (k>3 && (!this.pass(p,cy*N+x,dom)||!this.pass(p,y*N+cx,dom))) continue; let g=k>3?14:10; if (rd) { const w=this.way(i); if (w) g*=w>1?.68:.78; } g+=G[c]; if (dom===1) { const w=te[i]===1; if (w) g+=6; if (w!==(te[c]===1)) g+=45; }
        if (ST[i]!==stamp||g<G[i]) { ST[i]=stamp; G[i]=g; FR[i]=c; hpush(i,g+H(x,y)); } } }
    const t=[]; for (let c=best;c!==-1;c=FR[c]) t.push(c); t.reverse(); return {ok:ok&&!cut,t,it}; }
  lineOk(p,ax,ay,bx,by,dom) { const te=this.s.terr, w0=te[(ay|0)*N+(ax|0)]===1; const d=hypot(bx-ax,by-ay), n=Math.ceil(d*4)||1; for (let i=0;i<=n;i++) { const x=ax+(bx-ax)*i/n, y=ay+(by-ay)*i/n;
      for (const e of [-.28,.28]) for (const g of [-.28,.28]) { const k=((y+e)|0)*N+((x+g)|0); if (!this.pass(p,k,dom)||(dom===1&&(te[k]===1)!==w0)) return false; } } return true; }
  plan(u) { this.hv=this.heavy(u); const [x0,y0,x1,y1,r]=u.need; u.need=null; const D=this.dom(u), a=this.astar(u.p,u.x,u.y,x0,y0,x1,y1,r,D,D===1&&!(u.o==='move'&&this.s.terr[y0*N+x0]===1)); this.cost=a.it; u.ok=a.ok?1:0;
    const pts=a.t.slice(1).map(i=>[i%N+.5,(i/N|0)+.5]); if (a.ok&&(u.o==='move'||u.o==='amove')&&!u.tg) { if (pts.length) pts[pts.length-1]=[u.tx,u.ty]; else pts.push([u.tx,u.ty]); } else if (a.ok&&!pts.length&&r===1&&u.o!=='gather') pts.push([(u.x|0)+.5,(u.y|0)+.5]);
    u.path=this.ease(u.p,u.x,u.y,pts,D); u.stuck=0; }
  speed(u) { return this.pace(u)*this.stride(u)*(u.slw>0?.65:1)*(u.hs>0?1.5:1)*(u.o==='flee'?1.15:1)*(u.ex>=100?.88:1)*(u.su>=100?.88:1)*(U[u.type].cls==='siege'?1+this.md(u.p,'wheel'):U[u.type].cls==='cav'?1+this.md(u.p,'ride'):mil(u)&&U[u.type].cls!=='ship'?1+this.md(u.p,'march'):1); }
  pace(u) { const w=this.s.occ[(u.y|0)*N+(u.x|0)], b=w&&!u.on&&this.m.get(w); return this.pace0(u)*(b&&b.br>this.s.tick&&!B[b.type].flat?.5:1)*(ship(u)?this.sky().sail:this.sky().move*this.mire(u,b)); }
  /* rain turns open ground to mud, and deep snow drags at hooves and wheels */
  mire(u,b) { const k=this.sky(), c=U[u.type].cls; if (k.on!==1||(c!=='cav'&&c!=='siege')||k.force<.3||b||this.onway(u)||this.s.terr[(u.y|0)*N+(u.x|0)]!==0) return 1; const w=k.weather; return w==='rain'||w==='storm'?(c==='cav'?.75:.8):w==='snow'?.88:1; }
  pace0(u) { const D=U[u.type], up=this.s.players[u.p].up; if (this.wet(u)) return 1.9; const v=D.speed*(mil(u)&&D.cls!=='beast'&&D.cls!=='ship'||D.cls==='siege'?PACE.off:1)*(D.cls==='cav'?(1+.1*up.shoes)*(pk(this.s.players[u.p]).ride||1):D.cls==='inf'&&mil(u)?pk(this.s.players[u.p]).march||1:u.type==='villager'?1+.08*up.carts:1); return u.sp&&u.sp<v&&!u.tg?u.sp:v; }
  bag(u) { return CARRY+3*this.s.players[u.p].up.carts; }
  /* move along path; true when finished */
  walk(u) { if (u.need) return false; if (!u.path||!u.path.length) return true; let left=this.speed(u)/TPS; u.act=1;
    while (left>0&&u.path.length) { const [x,y]=u.path[0], dx=x-u.x, dy=y-u.y, d=hypot(dx,dy); if (d<=left||d<.05) { u.bl=0; this.tryMove(u,x,y); left-=d; u.path.shift(); }
      else { if (Math.abs(dx)>.02) u.f=dx>0?1:-1; if (!this.tryMove(u,u.x+dx/d*left,u.y+dy/d*left)) { u.bl=(u.bl||0)+1;   // something was built or shut in the way: look for another route
          if (u.bl>5) { u.bl=0; u.path=null; if (u.o==='move'||u.o==='amove') { u.try=(u.try||0)+1; if (u.try<5) { this.go(u,u.tx|0,u.ty|0,u.tx|0,u.ty|0,0); return false; } } return true; } } left=0; } }
    return !u.path.length; }
  tryMove(u,x,y) { this.hv=this.heavy(u); x=clamp(x,.3,N-.3); y=clamp(y,.3,N-.3); const a=(u.y|0)*N+(u.x|0), b=(y|0)*N+(x|0); const D=this.dom(u); if (a===b||this.pass(u.p,b,D)||!this.pass(u.p,a,D)) { u.x=x; u.y=y; return true; } return false; }

  /* ---------- combat ---------- */
  hurt(t,atk,by,kind) { const P=this.s.players[by.p], T=this.s.players[t.p]; if (t.hp<=0) return; const src=!by.b&&U[by.type], ty=kind==='arrow'||kind==='bolt'?'pierce':kind==='rock'?'crush':src?src.dt||'crush':'pierce', at=matOf(t), M=MULT[ty], up=P.up, hot=(kind==='arrow'&&up.fire)||(kind==='rock'&&up.pitch); let d=atk*(hot?M[at]*.65+MULT.fire[at]*.5*(pk(P).fire||1)*this.sky().fire:M[at]*(ty==='fire'?(pk(P).fire||1)*this.sky().fire:1))*(kind==='arrow'?this.sky().bow:1);
    if (t.b) { d-=kind==='arrow'?4:2; if ((T.kd==='stoneward'&&!T.alt)) d*=.8; d*=pk(T).bdef||1; d*=(1-.12*T.up.masonry)*(1-this.md(t.p,'bdef'))*(1-.08*(T.masons||0)); if (B[t.type].wall) { const w=WALLM[t.type]; if (w) { const c=src?U[by.type].cls:0; d*=(by.type==='ram'?w.ram:kind==='rock'||c==='siege'?w.siege:hot||ty==='fire'?w.fire:kind==='arrow'||kind==='bolt'?w.ranged:c==='cav'?w.cav:w.melee)*(1-this.md(t.p,'wall')); } } } else { const D=U[t.type]; d-=Math.max(0,this.armour(t)-(ty!=='pierce'?0:kind==='melee'?(up.points>1?2:0):kind==='arrow'&&up.arrows>1?1:0)); if (kind==='arrow'&&D.pierce) d-=D.pierce; if (kind==='bolt') d+=Math.min(6,D.arm+(T.up.armour||0)); }
    if (!t.b) { if (ship(t)) d-=2*T.up.hulls+(pk(T).sail||0); else if (this.wet(t)) d*=1.5; if (t.on&&(kind==='arrow'||kind==='bolt')) d*=.55; d*=(1-.07*this.grade(t))*(t.sh>0?.6:1); if (kind==='melee'&&src&&t.tg&&t.tg!==by.id&&!t.on) { const o=this.m.get(t.tg); if (o&&!o.b&&(o.x-t.x)*(by.x-t.x)+(o.y-t.y)*(by.y-t.y)<-.2) { d*=1.25; if (t.mo>0&&!this.firm(t)) t.mo=Math.max(0,t.mo-5); } } } /* struck from behind */ t.hp-=Math.max(1,d); t.ht=this.s.tick;
    // what is left behind: fire burns, deep cuts bleed, heavy blows stagger
    if (hot||ty==='fire') { if (at!=='stone') { t.brn=80; t.dby=by.p; t.dbu=by.id; } } else if (kind==='melee'&&src&&!t.b&&at!=='wood') { if (ty==='slash'&&mil(by)&&up.blades>1) { t.ble=70; t.dby=by.p; t.dbu=by.id; } else if (ty==='crush'&&up.hammers>1) t.slw=40; }
    T.hitT=this.s.tick; T.hitX=t.x; T.hitY=t.y; this.ev.push({k:'hit',x:t.b?t.x+t.w/2:t.x,y:t.b?t.y+t.w/2:t.y,b:!!t.b,p:t.p,ty:hot?'fire':ty});
    if (t.hp<=0) { this.credit(by,t); if (t.b) P.st.razed++; else { P.st.kills++; T.st.lost++; if (src) { const k=P.st.by=P.st.by||{}; k[by.type]=(k[by.type]||0)+1; } const g=this.md(by.p,'loot'); if (g&&U[t.type].cls!=='beast') { P.res[GOLD]+=g; P.got[GOLD]+=g; } } }
    else if (!t.b&&t.o==='idle'&&mil(t)&&!U[t.type].heal&&!by.b) { t.o='auto'; t.tg=by.id; } }
  rank(u,wedge) { return this.order(u,wedge); }
  grade(u) { const k=u.kl||0; return k>=RANK[3]?3:k>=RANK[2]?2:k>=RANK[1]?1:0; }
  /* credit for a kill; ranks heal a little and last for life */
  credit(u,t) { if (!u||u.b||!mil(u)||u.hp<=0) return; const g=this.grade(u); u.kl=(u.kl||0)+(t.b?B[t.type].wall?0:1:U[t.type].hero?3:mil(t)?1:U[t.type].cls==='beast'?0:.5); if (this.grade(u)>g) { u.hp=Math.min(U[u.type].hp,u.hp+U[u.type].hp*.3); u.mo=100; this.ev.push({k:'rank',x:u.x,y:u.y,p:u.p,g:this.grade(u)}); } }
  /* courage: outnumbered troops who watch their friends fall may run for home. Heroes, crews, ships and the horde never do */
  firm(u) { const D=U[u.type]; return !mil(u)||D.hero||D.cls==='siege'||D.cls==='ship'||!!u.on||!!this.s.players[u.p].horde; }
  /* raiders break off once four in ten have fallen */
  raids() { const s=this.s, G=new Map(); for (const u of s.units) if (u.rk&&u.st===3) { if (!G.has(u.rk)) G.set(u.rk,[]); G.get(u.rk).push(u); } for (const [k,g] of G) if (g.length<=g[0].rn*.6&&g[0].rn>2) { const p=g[0].p, t=this.near(p,g[0].x,g[0].y,b=>b.type==='town'&&b.done); for (const u of g) u.rk=0; if (t) { this.apply({t:'move',p,ids:g.map(u=>u.id),x:t.x+1.5,y:t.y+4}); this.ev.push({k:'raidback',x:g[0].x,y:g[0].y,p}); } } }
  /* supplies: troops far from any storehouse, depot, town or cart slowly tire */
  feed() { const s=this.s, H=s.players.map(()=>[]); for (const b of s.blds) if (b.done&&(B[b.type].drop||b.type==='castle')&&b.type!=='dock') H[b.p].push([b.x+b.w/2,b.y+b.w/2,22]); for (const u of s.units) if (U[u.type].supply&&u.hp>0) H[u.p].push([u.x,u.y,U[u.type].supply]); const T=s.players.map((P,p)=>s.players.flatMap((Q,q)=>this.foe(p,q)?[]:H[q]));
    for (const u of s.units) { if (!mil(u)||ship(u)||s.players[u.p].horde||s.players[u.p].wild) continue; const ok=u.on||T[u.p].some(([x,y,r])=>{ const a=x-u.x,b=y-u.y; return a*a+b*b<=r*r; }); u.su=ok?Math.max(0,(u.su||0)-8):Math.min(100,(u.su||0)+.9*(1-this.md(u.p,'supply'))); if (u.su>=100&&(u.mo===undefined||u.mo>60)) u.mo=Math.max(60,(u.mo===undefined?100:u.mo)-3); if (this.md(u.p,'mend')&&u.hp<U[u.type].hp&&s.tick-(u.ht||-999)>300) u.hp=Math.min(U[u.type].hp,u.hp+U[u.type].hp*.004); } }
  nerve() { const s=this.s, L=s.units, C=s.blds.filter(b=>b.type==='castle'&&b.done); for (const u of L) { if ((s.tick+u.id)%20||!mil(u)||u.hp<=0) continue; let a=1,e=0,h=0; for (const v of L) { if (v===u||v.hp<=0) continue; const dx=v.x-u.x, dy=v.y-u.y; if (dx>7||dx<-7||dy>7||dy<-7||!mil(v)) continue; if (this.foe(v.p,u.p)) e++; else { if (v.o!=='flee') a++; if (U[v.type].hero) h=1; } } if (!h) for (const b of C) if (!this.foe(b.p,u.p)&&this.dB(u.x,u.y,b)<=12) { h=1; break; } u.au=h; if (this.firm(u)||u.o==='flee') continue; let d=6; if (e) { d=e>a*1.7+1?-(12+Math.min(22,(e/a-1.7)*9)):e>a*1.25+2?-5:0; if (u.hp<U[u.type].hp*.3) d-=3; if (h) d+=5; if (d<0) d*=(1-.22*this.grade(u))*(1-this.md(u.p,'nerve')); } if (d>0&&s.players[u.p].up.standard) d*=1.6; u.mo=clamp((u.mo===undefined?100:u.mo)+d,0,u.su>=100&&d>0?Math.max(60,u.mo||0):100); if (u.mo<=0&&e) { this.clear(u); u.fg=0; u.qx=-1; u.o='flee'; u.fl=150; this.ev.push({k:'flee',x:u.x,y:u.y,p:u.p}); } } }
  shock(t) { const big=U[t.type].hero, R=big?11:5; for (const u of this.s.units) { if (u.hp<=0||!mil(u)) continue; const dx=u.x-t.x, dy=u.y-t.y; if (dx*dx+dy*dy>R*R) continue; if (u.p===t.p) { if (!this.firm(u)) u.mo=Math.max(0,(u.mo===undefined?100:u.mo)-(big?45:13)*(1-.22*this.grade(u))); } else if (this.foe(u.p,t.p)&&u.mo<100) u.mo=Math.min(100,u.mo+4); } }
  flee(u) { if (--u.fl<=0) { u.mo=50; this.clear(u); return; } const t=this.near(u.p,u.x,u.y,b=>b.type==='town'&&b.done); if (!t||this.dB(u.x,u.y,t)<4) { if (u.fl>40) u.fl=40; return; } if (!u.path&&!u.need) this.go(u,t.x,t.y,t.x+2,t.y+2,3); if (this.walk(u)&&!u.need) u.path=null; }
  armour(t) { const D=U[t.type], T=this.s.players[t.p]; return D.arm+(mil(t)&&D.cls!=='siege'?T.up.armour:0)+((T.kd==='stoneward'&&!T.alt)&&mil(t)&&D.cls==='inf'?1:0)+(D.cls==='cav'?T.up.shoes:0)+(mil(t)&&D.cls!=='siege'&&D.cls!=='ship'?this.md(t.p,'arm'):0)+(D.cls==='ship'&&this.md(t.p,'ship')?1:0); }
  /* burning, bleeding and staggered, twice a second */
  afflict() { const s=this.s, end=(t)=>{ if (t.hp>0) return; this.credit(this.m.get(t.dbu),t); const P=s.players[t.dby], T=s.players[t.p]; if (t.b) P.st.razed++; else { P.st.kills++; T.st.lost++; } };
    for (const u of s.units) { if (u.slw>0) u.slw-=10; if (u.bf>0) u.bf-=10; if (u.sh>0) u.sh-=10; if (u.hs>0) u.hs-=10; if (U[u.type].hero&&u.hp>0&&s.tick-(u.ht||-999)>160) u.hp=Math.min(U[u.type].hp,u.hp+1.5); if (u.hp<=0||!(u.brn>0||u.ble>0)) continue; if (u.brn>0) { u.brn=this.wet(u)?0:u.brn-(this.sky().fire<1?30:10); u.hp-=U[u.type].at2==='wood'?2:1; } if (u.ble>0) { u.ble-=10; u.hp-=.8; } end(u); }
    for (const u of s.units) if (u.hp>0&&!u.on) { const i=s.occ[(u.y|0)*N+(u.x|0)], b=i&&this.m.get(i), c=U[u.type].cls; if (b&&b.type==='stakes'&&b.done&&b.hp>0&&this.foe(b.p,u.p)&&c!=='siege'&&c!=='ship') { u.hp-=c==='cav'?9:4.5; u.slw=Math.max(u.slw||0,20); u.dby=b.p; u.dbu=0; b.hp-=c==='cav'?14:8; this.ev.push({k:'hit',x:u.x,y:u.y,p:u.p,ty:'pierce'}); end(u); } }
    for (const b of s.blds) if (b.brn>0&&b.hp>0) { b.brn-=this.sky().fire<1?40:10; b.hp-=2.5; end(b); } }
  power(u,t) { const D=U[u.type], up=this.s.players[u.p].up; let a=D.atk+(isBow(D)?up.arrows:D.cls==='siege'||D.cls==='ship'||!mil(u)||D.heal?0:2*(D.dt==='slash'?up.blades:D.dt==='pierce'?up.points:up.hammers)); if ((this.s.players[u.p].kd==='eastmark'&&!this.s.players[u.p].alt)&&mil(u)&&D.cls!=='siege') a+=D.cls==='cav'?2:1; { const K=pk(this.s.players[u.p]); if (K.bow&&isBow(D)) a+=K.bow; if (K.horse&&D.cls==='cav') a+=K.horse; if (u.type==='villager'&&t&&!t.b&&U[t.type]&&U[t.type].cls==='beast') a+=11; } if (D.bonus) a+=(t.b?D.bonus.bld:D.bonus[U[t.type].cls])||0; if (D.cls==='siege') a*=(1+.2*up.gears)*(t&&t.b?1+this.md(u.p,'ram'):1); const S2=this.s.players[u.p]; if (mil(u)) a*=1+this.md(u.p,D.cls==='inf'?'melee':D.cls==='arc'?'bow':D.cls==='cav'?'cav':D.cls==='ship'?'ship':'none')+.06*(up.standard||0)+.08*(S2.arms||0); return a*(1+.1*this.grade(u)+(u.bf>0?.3:0)+(u.au&&!D.hero?.1:0))*(u.ex>=100?.9:1); }
  reach(u,b) { const D=U[u.type]; return D.range?(u.on?2:0)+D.range+(isBow(D)&&D.cls==='arc'&&(this.s.players[u.p].kd==='longmere'&&!this.s.players[u.p].alt)?1:0):(b?.85:.6); }
  acquire(u,r) { if (this.wet(u)) return 0; const sea=ship(u), far=this.reach(u); r=Math.max(Math.min(r,far+.6),r*this.sky().sight); if (sea) r=Math.min(r,far+2.2); const siege=U[u.type].only==='bld'; let best=0,bd=r; if (!siege) for (const e of this.s.units) if (this.foe(e.p,u.p)&&e.hp>0) { if (U[e.type].cls==='beast'&&!U[e.type].fierce&&!e.tg) continue; const d=hypot(e.x-u.x,e.y-u.y)+(mil(e)?0:1); if (e.on&&!this.climb(u,e)) continue; if (!sea&&ship(e)&&(far<2||d>far+.4)) continue; if (d<bd) { bd=d; best=e.id; } }
    if (!best&&(siege||u.o==='amove'||U[u.type].cls==='siege')) { bd=siege?r+2:r; for (const b of this.s.blds) if (this.foe(b.p,u.p)&&b.hp>0&&!B[b.type].flat) { const d=this.dB(u.x,u.y,b)+(B[b.type].wall?3:0); if (d<bd) { bd=d; best=b.id; } } } return best; }
  fight(u,t) { if (t.on&&!this.climb(u,t)) { const w=this.m.get(t.on); if (w) { u.tg=w.id; t=w; } }   // out of reach up there: bring the wall down
    const D=U[u.type], reach=this.reach(u,t.b)+(t.on&&U[u.type].range<2?.35:0)+(u.type==='villager'&&!t.b&&U[t.type].cls==='beast'?2.8:0), d=this.dist(u,t), afloat=ship(u)||(!t.b&&ship(t));
    if (d<=reach&&!this.wet(u)) { u.path=null; u.need=null; u.act=2; const cx=t.b?t.x+t.w/2:t.x; if (Math.abs(cx-u.x)>.05) u.f=cx>u.x?1:-1;
      if (u.cd<=0) { u.cd=Math.round(D.cd*TPS*(D.cls==='inf'&&mil(u)&&pk(this.s.players[u.p]).quick||1)); const a=this.power(u,t); this.ev.push({k:'swing',id:u.id});
        if (D.range>=2||(u.type==='villager'&&!t.b&&U[t.type].cls==='beast')) this.shoot(u,u.x,u.y-.5,t,a,D.shot||'arrow',D.splash); else this.hurt(t,a,u,'melee'); } return; }
    const gx=t.b?t.x:t.x|0, gy=t.b?t.y:t.y|0;
    if (!u.need&&(!u.path||(!t.b&&(u.gx!==gx||u.gy!==gy)&&(this.s.tick+u.id)%12===0))) {
      if (!u.path&&u.ok===0&&u.gx===gx&&u.gy===gy) {             // cannot get there: break through what is in the way
        const w=ship(u)?null:this.block(u); if (w&&w.id!==t.id) { u.via=w.id; } else { u.miss=(u.miss||0)+1; if (u.miss>2) { u.miss=0; this.clear(u); return; } } u.ok=1; }
      u.gx=gx; u.gy=gy; const w=u.via&&this.m.get(u.via); if (w&&w.hp>0&&!(w.br>this.s.tick&&w.bt===this.s.players[u.p].team)) { if (this.dB(u.x,u.y,w)<=reach&&!this.wet(u)&&w!==t) { this.fight(u,w); return; } this.goB(u,w); } else { u.via=0; if (afloat) { const q=Math.max(ship(u)&&reach<2?1:0,Math.floor(reach-.8)); this.go(u,gx,gy,t.b?t.x+t.w-1:gx,t.b?t.y+t.w-1:gy,q); } else if (t.b) this.goB(u,t); else this.go(u,gx,gy,gx,gy,t.on?1:0); } }
    if (this.walk(u)&&!u.need) u.path=null; }
  block(u) { let best=null,bd=4; for (const b of this.s.blds) if (this.foe(b.p,u.p)&&b.hp>0&&!B[b.type].flat) { const d=this.dB(u.x,u.y,b); if (d<bd) { bd=d; best=b; } } return best; }
  shoot(by,x,y,t,a,k,sp) { const tx=t.b?t.x+t.w/2:t.x, ty=t.b?t.y+t.w/2:t.y, d=hypot(tx-x,ty-y), n=Math.max(3,Math.round(d/(k==='rock'?7:11)*TPS)); this.s.shots.push({x,y,tx,ty,tg:t.id,a,p:by.p,by:by.id,k,t:0,n,sp:sp?[sp[0],sp[1]*(1+.2*this.s.players[by.p].up.gears)]:0}); }

  /* ---------- one tick ---------- */
  push(c) { this.pend.push(c); }
  step(cmds) { N=this.s.N;
    const s=this.s; this.ev.length=0; const list=this.pend; this.pend=[]; if (cmds) list.push(...cmds);
    for (const c of list) { try { this.apply(c); } catch (e) { /* a malformed order is ignored */ } } if (s.over) return; s.tick++;
    for (let p=0;p<s.players.length;p++) { const P=s.players[p]; if (P.ai&&!P.dead&&(s.tick+p*5)%DIFF[P.ai.d].every===0) this.think(p); }
    if (s.forms.length&&s.tick%2===0) this.forming();
    let budget=14; const n=s.units.length, off=n?(s.tick*11)%n:0; for (let k=0;k<n&&budget>0;k++) { const u=s.units[(k+off)%n]; if (u.need) { this.plan(u); budget-=1+this.cost/900; } }
    for (const u of s.units) { u.px=u.x; u.py=u.y; }
    if (s.tick&1) for (let i=0;i<n;i++) { const u=s.units[i]; if (u.hp>0) this.unit(u); } else for (let i=n-1;i>=0;i--) { const u=s.units[i]; if (u.hp>0) this.unit(u); }
    if (this.left) { this.left=0; s.units=s.units.filter(u=>!u.bd); }
    this.spread();
    for (const b of s.blds) if (b.hp>0) this.bld(b);
    for (const h of s.shots) if (++h.t>=h.n) { const t=this.m.get(h.tg), by=this.m.get(h.by)||{p:h.p,b:1};
      if (t&&t.hp>0) this.hurt(t,h.a,by,h.k); if (h.k==='rock') { this.ev.push({k:'boom',x:h.tx,y:h.ty}); for (const u of s.units) if (this.foe(u.p,h.p)&&u.id!==h.tg&&u.hp>0&&hypot(u.x-h.tx,u.y-h.ty)<(h.sp?h.sp[0]:1.3)) this.hurt(u,h.sp?h.sp[1]:20,by,h.k); } }
    s.shots=s.shots.filter(h=>h.t<h.n);
    if (s.tick%20===0) this.ice();
    if (s.tick%10===0) this.afflict(); if (s.sky===1&&s.tick%20===10) this.exposed();
    if (s.tick%40===0) this.raids(); if (s.tick%20===5) this.feed();
    let gone=false; this.nerve(); for (const u of s.units) if (u.hp<=0) { gone=true; if (mil(u)) this.shock(u); if (U[u.type].meat) { const q=(u.y|0)*N+(u.x|0); for (const [i,j] of [[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1]]) { const x=(u.x|0)+i,y=(u.y|0)+j,k=y*N+x; if (x>0&&y>0&&x<N-1&&y<N-1&&s.terr[k]===0&&!s.res[k]&&!s.occ[k]) { s.res[k]=6; s.amt[k]=U[u.type].meat; break; } } } if (u.cg&&u.cg.length) { s.players[u.p].st.lost+=u.cg.length; const n=u.cg.length; if (!this.ashore(u,1)) this.ev.push({k:'drown',x:u.x,y:u.y,p:u.p,n}); u.cg=[]; gone=true; } this.clear(u); this.m.delete(u.id); this.ev.push({k:'die',x:u.x,y:u.y,type:u.type,p:u.p,f:u.f}); }
    if (gone) s.units=s.units.filter(u=>u.hp>0); gone=false;
    for (const b of s.blds) if (b.hp<=0) { gone=true; if (b.cg&&b.cg.length) this.eject(b,1); if (B[b.type].span&&b.done) this.span(b,0); this.m.delete(b.id); for (const k of b.q) if (X[k]) s.players[b.p].busy[k]=0; for (let j=0;j<b.w;j++) for (let i=0;i<b.w;i++) s.occ[(b.y+j)*N+b.x+i]=0; this.ev.push({k:'fall',x:b.x,y:b.y,w:b.w,p:b.p,type:b.type}); }
    if (gone) s.blds=s.blds.filter(b=>b.hp>0);
    if (s.herd&&s.tick%1500===0) { let n=0; for (const u of s.units) if (U[u.type].shy) n++; if (n<s.herd*.75) this.wild(['deer','deer','elk','goat','hare'][this.rnd()*5|0],3,null,22); }
    if (s.tick%20===0) this.regrow(); if (s.surv&&s.tick%20===0&&!s.over) this.siege();
    this.count();
    if (s.tick%10===0) { const alive=new Set(); s.players.forEach((P,p)=>{ if (P.wild) return; if (!P.dead&&!P.horde&&(!s.blds.some(b=>b.p===p&&b.type==='town'&&b.done)||(s.vip&&!this.king(p)))) this.fallen(p); if (!P.dead) alive.add(P.team); }); if (alive.size<2) { s.over=1; s.winner=alive.size?[...alive][0]:-1; } }
  }
  king(p) { const s=this.s, h=u=>u.p===p&&U[u.type].hero; return s.units.some(h)||s.units.some(t=>t.cg&&t.cg.some(h))||s.blds.some(t=>t.cg&&t.cg.some(h)); }
  /* the sky: days, seasons and weather all follow from the clock and the map's seed, so every player sees the same */
  /* what falls from the sky in one stretch of weather; the first is always clear */
  spell(n) { const s=this.s; if (n<1||!s.sky) return 'clear'; let h=Math.imul(s.seed^Math.imul(n+1,0x9E3779B1),0x85EBCA6B); h=((h^h>>>15)>>>0)%1000/1000; return [[['rain',.42],['fog',.55]],[['storm',.16],['rain',.26],['heat',.62]],[['rain',.34],['storm',.44],['fog',.62]],[['snow',.64],['fog',.72]]][this.season(n*SPELL)].reduce((w,[k,v])=>w!=='clear'?w:h<v?k:w,'clear'); }
  season(t) { const s=this.s; return s.map==='frost'?3:((t/SEASON|0)+(s.seed>>>4))%4; }
  sky() { const s=this.s; if (this.sk&&this.sk.at===s.tick) return this.sk; const o={at:s.tick,on:s.sky,season:s.map==='frost'?3:0,night:0,day:0,weather:'clear',force:0,sight:1,farm:1,move:1,sail:1,fire:1,bow:1}; this.sk=o; if (!s.sky) return o;
    const p=s.tick%DAY/DAY; o.day=p; o.night=p<.62?0:p<.7?(p-.62)/.08:p<.92?1:(1-p)/.08; o.season=this.season(s.tick); const n=s.tick/SPELL|0, q=s.tick%SPELL; o.weather=this.spell(n); o.force=o.weather==='clear'?0:Math.min(1,q/400,(SPELL-q)/400); const w=o.weather;
    o.next=this.spell(n+1); o.left=SPELL-q; o.harm=s.sky!==1?0:w==='rain'?1:w==='storm'?2:w==='snow'?3:w==='heat'?4:o.season===3&&o.night>.6?5:0;
    o.sight=(1-.34*o.night)*({fog:.62,rain:.9,snow:.85,storm:.8}[w]||1); o.farm=[1.05,1.1,1.25,.65][o.season]*(w==='rain'?1.1:1); o.move=w==='snow'?.92:1; o.sail=w==='storm'?.8:1; o.fire=w==='rain'||w==='storm'?.6:w==='heat'?1.35:1; o.bow=w==='rain'||w==='storm'?.88:1; return o; }
  /* a campfire goes out in the rain unless a canopy keeps it dry */
  lit(b) { if (!b.done||b.hp<=0) return false; const k=this.sky(); if (!((k.weather==='rain'||k.weather==='storm')&&k.force>.3)) return true; return this.s.blds.some(c=>c.type==='canopy'&&c.done&&!this.foe(c.p,b.p)&&this.dB(b.x+.5,b.y+.5,c)<=CAMP.canopy); }
  /* once a second: people out in rain, snow or fierce heat get worn down until they find shelter, and rest beside a fire */
  exposed() { const s=this.s, k=this.sky(), H=HARM[k.harm||0], fires=[], roofs=[], docks=[]; for (const b of s.blds) if (b.done&&b.hp>0) { if (b.type==='campfire') { if (this.lit(b)) fires.push(b); } else { const r=CAMP[b.type]??(B[b.type].wall||B[b.type].line?0:3); if (r) roofs.push([b,r]); if (b.type==='dock') docks.push(b); } }
    if (!H&&!fires.length&&!s.units.some(u=>u.ex>0)) return; this.anyEx=0; const wet=k.harm===1||k.harm===2, hot=k.harm===4, cold=k.harm===3||k.harm===5; if (!cold&&(H||k.season!==3)) fires.length=0;   // a fire is for snow and winter; rain and sun are the canopy's job
    const by=(u,L)=>L.some(([b,r])=>!this.foe(b.p,u.p)&&this.dB(u.x,u.y,b)<=r);
    for (const u of s.units) { const D=U[u.type], P=s.players[u.p]; if (u.hp<=0||D.cls==='beast'||P.horde||P.wild) continue; const sea=D.cls==='ship'; if (D.cls==='siege') continue;
      const warm=fires.length>0&&!sea&&fires.some(b=>!this.foe(b.p,u.p)&&this.dB(u.x,u.y,b)<=CAMP.fire); if (warm&&u.hp<D.hp&&s.tick-(u.ht||-999)>200) u.hp=Math.min(D.hp,u.hp+D.hp*.006);
      let ex=u.ex||0, safe=!H||!!u.on; if (!safe) { if (sea) { safe=k.harm!==2||docks.some(b=>!this.foe(b.p,u.p)&&this.dB(u.x,u.y,b)<=6); if (!safe) for (let j=-3;j<=3&&!safe;j++) for (let i=-3;i<=3;i++) { const x=(u.x|0)+i,y=(u.y|0)+j; if (x>=0&&y>=0&&x<N&&y<N&&s.terr[y*N+x]!==1) { safe=true; break; } } }
        else { safe=(cold&&warm)||by(u,roofs); if (!safe&&hot) for (let j=-2;j<=2&&!safe;j++) for (let i=-2;i<=2;i++) { const x=(u.x|0)+i,y=(u.y|0)+j; if (x>=0&&y>=0&&x<N&&y<N) { const q=y*N+x; if (s.terr[q]===1||s.terr[q]===3||s.res[q]===1) { safe=true; break; } } } } }
      if (safe) ex=Math.max(0,ex-(H?12:6)); else { ex=Math.min(100,ex+100/H.t*k.force*(1-this.md(u.p,'weather'))); u.xk=wet?1:cold?2:3; if (ex>=100&&u.hp>D.hp*H.low) u.hp=Math.max(D.hp*H.low,u.hp-D.hp*H.d*k.force*(1-this.md(u.p,'weather'))); } if (ex>0) { u.ex=ex; this.anyEx=1; } else if (u.ex) u.ex=0; } }
  /* ---------- wildlife ---------- */
  pack(kind,x,y,n) { const p=this.s.players.findIndex(P=>P.wild), S=this.slots(p,x,y,n,0); for (let i=0;i<n;i++) { const u=this.addU(p,kind,S[i][0],S[i][1]); u.vx=u.x; u.vy=u.y; u.wx=x; u.wy=y; } }
  wild(kind,n,h,a,b) { const s=this.s; for (let t=0;t<80;t++) { let x,y; if (h) { const [i,j]=ring(()=>this.rnd()), d=a+this.rnd()*(b-a); x=h[0]+1+i*d; y=h[1]+1+j*d; } else { x=3+this.rnd()*(N-6); y=3+this.rnd()*(N-6); } if (x<3||y<3||x>N-4||y>N-4) continue; const i=(y|0)*N+(x|0); if (s.terr[i]!==0||s.res[i]||s.occ[i]||s.homes.some(q=>hypot(x-q[0]-1,y-q[1]-1)<a)||s.blds.some(q=>this.dB(x,y,q)<11)) continue; this.pack(kind,x,y,n); return true; } return false; }
  stock() { const s=this.s, area=N*N/4096, Q=(k,m)=>Math.min(m||26,Math.round(area*k)), herd=(k,n,a,b,c)=>{ for (let i=0;i<n;i++) this.wild(k,a+(this.rnd()*b|0),null,c); }; s.players.forEach((P,p)=>{ if (P.empty||P.horde||P.wild) return; this.wild('deer',4,s.homes[p],14,21); this.wild('hare',3,s.homes[p],13,19); });
    herd('deer',Q(.55),3,3,20); herd('hare',Q(.4),2,3,18); herd('goat',Q(.35),3,2,22); herd('elk',Q(.3),2,2,26); herd('boar',Q(.35),1,2,22); herd('aurochs',Q(.2,16),1,2,30); herd('wolf',Q(.35,22),2,2,34); herd('bear',Q(.22,16),1,1,34); herd('lynx',Q(.2,14),1,1,30); s.herd=s.units.filter(u=>U[u.type].shy).length; this.count(); }
  beast(u) { const s=this.s, D=U[u.type]; if (u.tg) { const t=this.m.get(u.tg); if (!t||t.hp<=0||t.on||u.ok===0||hypot(u.x-u.wx,u.y-u.wy)>20||hypot(u.x-t.x,u.y-t.y)>13) { u.tg=0; u.o='idle'; u.path=null; u.need=null; u.ok=1; u.rest=80; u.vx=u.wx; u.vy=u.wy; } else { u.o='atk'; this.fight(u,t); return; } } u.path=null; u.need=null; u.o='idle'; if (u.rest>0) u.rest--; if (u.run>0) u.run--;
    if ((s.tick+u.id)%8===0) { const hit=s.tick-(u.ht||-999)<60, R=u.type==='wolf'?5.5+this.sky().night*4.5:D.near?D.near+(hit?5:0):!D.shy?(hit?7:0):hit?9:3; let near=null,bd=R,m=0; if (R) for (const e of s.units) { if (s.players[e.p].wild||e.hp<=0||ship(e)||e.on) continue; const d=hypot(e.x-u.x,e.y-u.y); if (d<7&&mil(e)) m++; if (d<bd) { bd=d; near=e; } }
      if (near) { if (D.shy) { const l=bd||1, a=(u.x-near.x)/l, b=(u.y-near.y)/l, k=this.rnd()-.5; u.vx=clamp(u.x+(a-b*k)*7,2,N-2); u.vy=clamp(u.y+(b+a*k)*7,2,N-2); u.run=45; u.wx=u.wx*.7+u.vx*.3; u.wy=u.wy*.7+u.vy*.3; } else if (!(u.rest>0)&&(hit||m<4)) { u.tg=near.id; u.ok=1; return; } }
      else if (!(u.run>0)&&this.rnd()<.05) { const [a,b]=ring(()=>this.rnd()), k=1+this.rnd()*4; u.vx=clamp(u.wx+a*k,2,N-2); u.vy=clamp(u.wy+b*k,2,N-2); } }
    const dx=u.vx-u.x, dy=u.vy-u.y, d=hypot(dx,dy); if (d<.15) return; const v=Math.min(d,D.speed*(u.run>0||u.rest>0?1:.3)/TPS); u.act=1; if (Math.abs(dx)>.05) u.f=dx>0?1:-1; if (!this.tryMove(u,u.x+dx/d*v,u.y+dy/d*v)) { const k=(u.id&1)?1:-1; if (!this.tryMove(u,u.x-dy/d*v*k,u.y+dx/d*v*k)) { u.vx=u.x; u.vy=u.y; u.run=0; } } }
  /* survival: the horde comes in growing waves from beyond the fields */
  siege() { const s=this.s, V=s.surv, h=s.players.findIndex(P=>P.horde), H=[]; for (const u of s.units) if (u.p===h) H.push(u); const [,gap,k]=SURV[V.d], live=s.players.map((P,p)=>p).filter(p=>p!==h&&!s.players[p].dead&&!s.players[p].wild); if (!live.length) return;
    if (!H.length&&V.n>V.paid) { V.paid=V.n; for (const p of live) { s.players[p].sup=(s.players[p].sup||0)+22+V.n*5; } this.ev.push({k:'clear',n:V.n}); if (V.max&&V.n>=V.max) { s.over=1; s.winner=0; return; } V.next=Math.min(V.next,s.tick+55*TPS); }
    if (s.tick>=V.next&&!(V.max&&V.n>=V.max)&&H.length<80) { V.n++; V.next=s.tick+gap*TPS; this.wave(V.n,h,live,k); }
    /* anyone lost in the wild, with no way to the town, gives up after a while, so that a wave always ends */
    if (s.tick%1200===0) for (const u of H) { if (u.lx!==undefined&&hypot(u.lx-u.x,u.ly-u.y)<2&&!s.blds.some(b=>this.foe(b.p,h)&&this.dB(u.x,u.y,b)<9)) u.hp=0; u.lx=u.x; u.ly=u.y; }
    if (s.tick%60===0) { const I=H.filter(u=>u.o==='idle'&&u.type!=='siegetower'); if (I.length) { let t=null,bd=1e9; const u=I[0]; for (const b of s.blds) if (this.foe(b.p,h)&&!B[b.type].wall&&!B[b.type].flat&&!B[b.type].camp) { const d=hypot(b.x-u.x,b.y-u.y); if (d<bd) { bd=d; t=b; } } if (t) this.apply({p:h,t:'move',ids:I.map(u=>u.id),x:t.x+t.w/2,y:t.y+t.w+.6,a:1}); } for (const u of H) if (U[u.type].hero&&(u.pc||0)<=s.tick&&s.units.some(e=>this.foe(e.p,h)&&mil(e)&&hypot(e.x-u.x,e.y-u.y)<6)) this.apply({p:h,t:'power',ids:[u.id]}); } }
  wave(n,h,live,k) { const s=this.s, P=s.players[h], lv=Math.min(3,n/5|0); for (const q of ['blades','points','hammers','arrows','armour']) P.up[q]=lv; P.up.ladders=n>=5?1:0; P.up.fire=n>=12?1:0; P.up.pitch=n>=16?1:0;
    let pts=(3+n*1.9+n*n*.07)*k*(1+.6*(live.length-1)); const L=[], can=HORDE.filter(q=>q[1]<=n); let crew=0; while (pts>0&&L.length<70) { const w=can.map(q=>1+(q[1]>n-6?1.2:0)); let v=this.rnd()*w.reduce((a,b)=>a+b,0), i=0; while (i<can.length-1&&(v-=w[i])>0) i++; const q=can[i], eng=U[q[0]].cls==='siege'; if (eng&&++crew>1+n/6) { pts-=.1; continue; } L.push(q[0]); pts-=q[2]; }
    let walls=0; for (const b of s.blds) if ((b.type==='wall'||b.type==='bulwark')&&b.done) walls++; if (walls>9&&n>=6) L.push('siegetower'); for (let i=0;i<(n%5?0:Math.ceil(n/10));i++) L.push('warlord');
    const G=Math.min(1+(n>6?1:0)+(n>13?1:0),Math.max(1,L.length>>2)), Z=this.zones(), from=[]; for (let g=0;g<G;g++) { const p=live[this.rnd()*live.length|0], t=s.blds.find(b=>b.p===p&&b.type==='town'); if (!t) continue; const tx=t.x+1.5, ty=t.y+1.5, home=Z.land[(t.y+1)*N+t.x+1]; let at=null; for (let q=0;q<220&&!at;q++) { const [a,b]=ring(()=>this.rnd()), D=(q<150?44+this.rnd()*14:30+this.rnd()*30), x=tx+a*D, y=ty+b*D; if (x<2||y<2||x>N-3||y>N-3) continue; const i=(y|0)*N+(x|0); if (s.terr[i]!==0||s.res[i]||s.occ[i]||(q<180&&s.map!=='islands'&&Z.land[i]!==home)) continue; if (s.blds.some(b=>b.p!==h&&this.dB(x,y,b)<22)) continue; if (q<200&&!this.astar(h,x,y,tx|0,t.y+3,tx|0,t.y+3,3,1).ok&&!s.blds.some(b=>B[b.type].wall)) continue; at=[x,y]; }
      if (!at) at=[clamp(tx+(tx<N/2?40:-40),3,N-3),clamp(ty+(ty<N/2?40:-40),3,N-3)]; const mine=L.filter((_,i)=>i%G===g), S=this.slots(h,at[0],at[1],mine.length,1), ids=[], eng=[]; mine.forEach((ty2,i)=>{ const u=this.addU(h,ty2,S[i][0],S[i][1]); (U[ty2].cls==='siege'?eng:ids).push(u.id); }); const goal={x:tx,y:t.y+3.6,a:1,p:h,t:'move'}; if (ids.length) this.apply({...goal,ids,f:n>2?['line','wedge','loose'][this.rnd()*3|0]:undefined}); if (eng.length) this.apply({...goal,ids:eng});
      const dx=at[0]-tx, dy=at[1]-ty; from.push([at[0],at[1],(dy<-Math.abs(dx)*.45?'north':dy>Math.abs(dx)*.45?'south':'')+(Math.abs(dy)>.45*Math.abs(dx)&&Math.abs(dx)>.45*Math.abs(dy)?' ':'')+(dx<-Math.abs(dy)*.45?'west':dx>Math.abs(dy)*.45?'east':'')]); }
    this.ev.push({k:'wave',n,from,size:L.length}); }
  /* felled trees (marked -1) slowly grow back where nobody has built */
  regrow() { const s=this.s, n=Math.round(N*N/420); for (let k=0;k<n;k++) { const i=this.rnd()*N*N|0; if (s.amt[i]===-5&&!s.res[i]&&!s.occ[i]) { s.res[i]=5; s.amt[i]=160; continue; } if (s.amt[i]!==-1||s.res[i]||s.occ[i]) continue; const x=i%N+.5, y=(i/N|0)+.5; if (s.units.some(u=>Math.abs(u.x-x)<1&&Math.abs(u.y-y)<1)||s.blds.some(b=>this.dB(x,y,b)<3)) continue; s.res[i]=1; s.amt[i]=90; } }
  /* monks: tend the most badly hurt friend in reach, walking to them when idle */
  tend(u) { const s=this.s, D=U[u.type]; let best=null, bd=1; for (const a of s.units) if (a!==u&&a.hp>0&&!this.foe(a.p,u.p)&&U[a.type].cls!=='siege') { const h=a.hp/U[a.type].hp; if (h>=1) continue; const d=hypot(a.x-u.x,a.y-u.y); if (d>D.sight+(u.o==='idle'?2:0)) continue; const v=h+d*.03; if (v<bd+.3&&(!best||v<bd)) { bd=v; best=a; } }
    if (!best) return false; const d=hypot(best.x-u.x,best.y-u.y); if (d<=D.range) { if (u.cd<=0) { u.cd=Math.round(D.cd*TPS); best.hp=Math.min(U[best.type].hp,best.hp+D.heal*(pk(s.players[u.p]).care||1)); best.ble=0; best.brn=0; this.ev.push({k:'heal',x:best.x,y:best.y,id:u.id}); } u.act=2; u.f=best.x>u.x?1:-1; u.path=null; u.need=null; return true; }
    if (u.o==='idle') { if (!u.need&&(!u.path||!u.path.length||(s.tick+u.id)%20===0)) this.go(u,best.x|0,best.y|0,best.x|0,best.y|0,2); this.walk(u); return true; } return false; }
  /* archers on a wall hold their post and shoot at whatever comes near */
  post(u) { const b=this.m.get(u.on), s=this.s; if (!this.tall(b)) { u.on=0; u.hp-=18; this.clear(u); this.ev.push({k:'hit',x:u.x,y:u.y,p:u.p,ty:'crush'}); return; } u.x=b.x+.5; u.y=b.y+.5; u.path=null; u.need=null; if (u.o!=='idle') u.o='idle'; const far=this.reach(u); let t=u.tg&&this.m.get(u.tg); if (!t||t.hp<=0||this.dist(u,t)>far) { t=null; if ((s.tick+u.id)%5===0) { const i=this.acquire(u,far+.3); t=i?this.m.get(i):null; } u.tg=t?t.id:0; }
    if (t&&this.dist(u,t)<=far) { u.act=2; const cx=t.b?t.x+t.w/2:t.x; if (Math.abs(cx-u.x)>.05) u.f=cx>u.x?1:-1; if (u.cd<=0) { const D=U[u.type]; u.cd=Math.round(D.cd*TPS); this.ev.push({k:'swing',id:u.id}); this.shoot(u,u.x,u.y-.5,t,this.power(u,t),D.shot||'arrow',D.splash); } } }
  /* a siege tower against a wall lets its side climb over the pieces around it */
  ramp(u) { const s=this.s, tm=s.players[u.p].team; let near=null,bd=.95; for (const b of s.blds) if (B[b.type].wall&&b.hp>0&&this.foe(b.p,u.p)) { const d=this.dB(u.x,u.y,b); if (d<bd) { bd=d; near=b; } } u.dk=near?near.id:0; if (near) for (const b of s.blds) if (B[b.type].wall&&this.foe(b.p,u.p)&&Math.abs(b.x-near.x)<=1&&Math.abs(b.y-near.y)<=1) { b.br=s.tick+9; b.bt=tm; } return near; }
  tower(u) { const s=this.s; if ((s.tick+u.id)%4===0&&(u.o!=='move')) { if (this.ramp(u)) { if (u.o!=='idle') this.clear(u); u.hx=u.x; u.hy=u.y; return; } } if (u.o==='move') u.dk=0; if (u.dk&&u.o==='idle') return;
    if (u.o==='idle'||u.o==='amove'||u.o==='atk'||u.o==='auto') { let t=u.tg&&this.m.get(u.tg); if (!t||t.hp<=0||!t.b||!B[t.type].wall) { if ((s.tick+u.id)%10===0) { t=null; let bd=u.o==='idle'?3.5:9; const c=u.o==='atk'&&u.tg&&this.m.get(u.tg), qx=c?c.x:u.x, qy=c?c.y:u.y; for (const b of s.blds) if (B[b.type].wall&&b.hp>0&&this.foe(b.p,u.p)) { const d=this.dB(qx,qy,b)+this.dB(u.x,u.y,b)*.3; if (d<bd) { bd=d; t=b; } } if (t) { if (u.o==='idle') { u.tx=u.x; u.ty=u.y; } u.o='amove'; u.tg=t.id; u.path=null; this.goB(u,t); return; } if (u.o==='atk'||u.o==='auto') { this.clear(u); return; } } else t=null; }
      if (t) { if (this.walk(u)&&!u.need) { u.try=(u.try||0)+1; if (u.try>3) this.clear(u); else this.goB(u,t); } return; } if (u.o==='idle') return; }
    if (u.o==='amove'&&!u.path&&!u.need) { this.go(u,u.tx|0,u.ty|0,u.tx|0,u.ty|0,0); return; } if (this.walk(u)) this.clear(u); else this.jam(u); }
  unit(u) { const s=this.s; if (u.cd>0) u.cd--; u.act=0; this.hv=this.heavy(u); if (U[u.type].cls==='beast') { this.beast(u); return; } if (u.o==='flee') { this.flee(u); return; } if (u.on) { this.post(u); return; }
    if (u.fg&&!u.tg&&(u.o==='move'||u.o==='amove')) { const f=s.forms.find(f=>f.id===u.fg); if (!f||!f.off) { u.fg=0; this.go(u,u.tx|0,u.ty|0,u.tx|0,u.ty|0,0); } else { if (U[u.type].heal) { if (f.b>0&&this.tend(u)) return; } else if (u.o==='amove'&&(s.tick+u.id)%8===0) { const t=this.acquire(u,U[u.type].sight+(f.b>0?3:0)); if (t) { u.tg=t; u.path=null; u.need=null; return; } } this.keep(u,f); if (u.type==='siegetower'&&u.o==='amove'&&(s.tick+u.id)%4===0&&this.ramp(u)) { this.clear(u); u.fg=0; } return; } }
    if (u.type==='siegetower') { this.tower(u); return; }
    if (U[u.type].heal&&!this.wet(u)) { if (u.o==='idle') { this.tend(u); return; } if (u.o==='amove'||u.o==='move') { if (this.tend(u)&&u.o==='amove') { u.path=null; return; } if (!u.path&&!u.need) { if (hypot(u.x-u.tx,u.y-u.ty)<1.5) { this.clear(u); return; } this.go(u,u.tx|0,u.ty|0,u.tx|0,u.ty|0,0); } if (this.walk(u)) this.clear(u); else this.jam(u); return; } if (u.o!=='idle') this.clear(u); return; } const D=U[u.type], look=(s.tick+u.id)%8===0;
    switch (u.o) {
    case 'enter': { const t=this.m.get(u.tg); if (!t||t.hp<=0||this.room(t)<this.bulk(u)) { this.clear(u); return; } if (this.dB(u.x,u.y,t)<=.9) { this.aboard(t,u); return; } if (this.walk(u)&&!u.need) { u.try=(u.try||0)+1; if (u.try>4) this.clear(u); else this.goB(u,t); } return; }
    case 'board': { const t=this.m.get(u.tg); if (!t||t.hp<=0||this.room(t)<this.bulk(u)) { this.clear(u); return; } if (hypot(t.x-u.x,t.y-u.y)<=2.7) { if (this.aboard(t,u)) return; } if (this.walk(u)&&!u.need&&(s.tick+u.id)%20===0) { if (++u.cl>45) { this.clear(u); return; } const q=t.o==='move'||t.o==='ferry'?[t.tx,t.ty]:[t.x,t.y]; if (t.o!=='ferry') this.go(u,q[0]|0,q[1]|0,q[0]|0,q[1]|0,1); } return; }
    case 'ferry': if (hypot(u.x-u.tx,u.y-u.ty)<1.1&&this.ashore(u)) { this.clear(u); return; } if (this.walk(u)&&!u.need) { if (hypot(u.x-u.tx,u.y-u.ty)>2.6&&(u.try=(u.try||0)+1)<7) { this.go(u,u.tx|0,u.ty|0,u.tx|0,u.ty|0,0); return; } if (hypot(u.x-u.tx,u.y-u.ty)<=2.6) this.ashore(u); this.clear(u); } return;
    case 'idle': if (mil(u)&&look) { const t=this.acquire(u,u.st===2?this.reach(u)+.25:u.st===1?Math.min(D.sight,6):D.sight); if (t) { u.o='auto'; u.tg=t; return; } }
      if (u.fk&&u.qx>0) { const dx=u.qx-u.x, dy=u.qy-u.y, d=hypot(dx,dy); if (d>.12&&d<4) { const v=Math.min(d,D.speed*.6/TPS); if (this.tryMove(u,u.x+dx/d*v,u.y+dy/d*v)&&d>.45) u.act=1; } else if (d>=4) u.qx=-1; } return;   // jostled out of the ranks: step back in
    case 'auto': { const t=this.m.get(u.tg); if (!t||t.hp<=0||hypot(u.x-u.hx,u.y-u.hy)>(u.st===1?5:u.st===2?.8:10)) { const n=t&&t.hp>0?0:this.acquire(u,D.sight); if (n) { u.tg=n; u.path=null; return; } const hx=u.hx,hy=u.hy; this.clear(u); if (hypot(u.x-hx,u.y-hy)>1.5) { u.o='move'; u.tx=u.hx=hx; u.ty=u.hy=hy; this.go(u,hx|0,hy|0,hx|0,hy|0,0); } return; } this.fight(u,t); return; }
    case 'atk': { const t=this.m.get(u.tg); if (!t||t.hp<=0) { const x=u.x,y=u.y; this.clear(u); if (mil(u)) { u.o='amove'; u.tx=x; u.ty=y; } else if (u.type==='villager') { const i=this.findRes(6,x,y,8,u.p); if (i>=0) this.toRes(u,i); } return; } this.fight(u,t); return; }
    case 'amove': { if (u.tg) { const t=this.m.get(u.tg); if (t&&t.hp>0&&this.dist(u,t)<D.sight+4) { if (t.b&&look&&D.only!=='bld') { const n=this.acquire(u,D.sight-1); if (n&&n!==u.tg) { const e=this.m.get(n); if (!e.b) { u.tg=n; u.path=null; } } } this.fight(u,t); return; } u.tg=0; u.path=null; u.via=0; }
      if (look) { const t=this.acquire(u,D.sight); if (t) { u.tg=t; u.path=null; u.need=null; return; } }
      if (!u.path&&!u.need) { if (hypot(u.x-u.tx,u.y-u.ty)<1.5) { this.clear(u); return; } this.go(u,u.tx|0,u.ty|0,u.tx|0,u.ty|0,0); return; }
      if (this.walk(u)) { if (u.ok===0&&!ship(u)) { const w=this.block(u); if (w) { u.tg=w.id; u.path=null; return; } } this.clear(u); } else this.jam(u); return; }
    case 'move': if (this.walk(u)) this.clear(u); else this.jam(u); return;
    case 'gather': this.gather(u); return;
    case 'man': { const b=this.m.get(u.tg); if (!this.tall(b)||b.man!==u.id) { this.clear(u); return; } if (this.dB(u.x,u.y,b)<=.85) { u.path=null; u.need=null; u.act=1; u.f=b.x+.5>u.x?1:-1; if (++u.cl>=18) { const x=u.x, y=u.y; this.clear(u); u.ux=x; u.uy=y; u.on=b.id; u.x=b.x+.5; u.y=b.y+.5; } return; } if (this.walk(u)&&!u.need) { u.try=(u.try||0)+1; if (u.try>4) this.clear(u); else this.goB(u,b); } return; }
    case 'build': { const b=this.m.get(u.tg), d=b&&B[b.type]; if (!b||b.hp<=0||(b.done&&b.hp>=d.hp)) { this.after(u,b); return; }
      if (this.dB(u.x,u.y,b)<=.85) { u.path=null; u.need=null; u.act=3; u.f=b.x+b.w/2>u.x?1:-1; const inc=(1+this.md(u.p,'build'))/(d.time*TPS);
        if (!b.done) { b.pr+=inc; b.hp=Math.min(d.hp,b.hp+d.hp*.9*inc); if (b.pr>=1) { b.pr=1; b.done=true; if (B[b.type].span) this.span(b,1); if (B[b.type].road) this.lay(b); this.ev.push({k:'done',id:b.id,p:b.p,type:b.type}); this.after(u,b); } } else b.hp=Math.min(d.hp,b.hp+d.hp*inc*.6); return; }
      if (this.walk(u)&&!u.need) { u.try=(u.try||0)+1; if (u.try>4) { const lk=u.lk, f=this.near(u.p,u.x,u.y,q=>!q.done&&q.id>b.id,9); this.clear(u); u.lk=lk; if (f) { u.o='build'; u.tg=f.id; this.goB(u,f); } } else this.goB(u,b); } return; } } }
  after(u,b) { const lk=u.lk, ty=b&&b.type; this.clear(u); if (u.type!=='villager') return;
    const f=this.near(u.p,u.x,u.y,q=>!q.done,9); if (f) { u.o='build'; u.tg=f.id; this.goB(u,f); return; }
    if (ty==='farm'&&!b.wk) { this.toFarm(u,b); return; } if (B[ty]&&B[ty].mine&&b.done) { this.toMine(u,b); return; }
    let i=-1; if (ty==='store') { let bd=8; for (const k of [1,3,4,2]) { const r=this.findRes(k,b.x+1,b.y+1,bd,u.p); if (r>=0) { const d=hypot(r%N+.5-b.x-1,(r/N|0)+.5-b.y-1); if (d<bd) { bd=d; i=r; } } } }
    if (i<0&&lk>0&&lk<9) i=this.findRes(lk,u.x,u.y,14,u.p); if (i>=0) { this.toRes(u,i); return; }
    if (lk===9) { const g=this.near(u.p,u.x,u.y,q=>q.type==='farm'&&q.done&&!(q.wk&&this.m.get(q.wk)),14); if (g) this.toFarm(u,g); } }
  jam(u) { if ((this.s.tick+u.id)%20) return; const d=hypot(u.x-u.sx,u.y-u.sy); u.sx=u.x; u.sy=u.y; if (d>.35||!u.path) { u.stuck=0; return; } u.stuck+=1;
    if (hypot(u.x-u.tx,u.y-u.ty)<3||u.stuck>3) { if (u.stuck>1) this.clear(u); } else this.go(u,u.tx|0,u.ty|0,u.tx|0,u.ty|0,0); }
  gather(u) { const s=this.s, P=s.players[u.p];
    if (u.ph===1) { let b=this.m.get(u.dr); if (!b||b.hp<=0) { b=this.near(u.p,u.x,u.y,this.drops(u)); if (!b) { this.clear(u); return; } u.dr=b.id; this.goB(u,b); return; }
      if (this.dB(u.x,u.y,b)<=.85) { P.res[u.cr]+=u.cn; P.st.got+=u.cn; P.got[u.cr]+=u.cn; u.cn=0; u.ph=0; u.try=0;
        if (u.tg) { const f=this.m.get(u.tg); if (f) { this.go(u,f.x,f.y,f.x+f.w-1,f.y+f.w-1,0); return; } }
        if (u.tr>=0&&s.res[u.tr]) { this.toRes(u,u.tr); return; } this.more(u); return; }
      if (this.walk(u)&&!u.need) { u.try=(u.try||0)+1; if (u.try>5) this.clear(u); else this.goB(u,b); } return; }
    const eco=(u.type==='fisher'?1+.25*P.up.nets:1+.2*P.up.tools)*((P.kd==='harrow'&&!P.alt)?1.06:1)*(u.cr===GOLD&&!u.tg&&pk(P).gold||1)*(P.ai?DIFF[P.ai.d].eco:1)*(1+this.md(u.p,['food','wood','stone','gold'][u.cr])+(u.lk===6?this.md(u.p,'hunt'):0))/TPS;
    if (u.tg&&B[(this.m.get(u.tg)||{}).type]?.mine) { const f=this.m.get(u.tg); if (this.dB(u.x,u.y,f)<=.85) { u.path=null; u.need=null; u.act=3; u.f=f.x+1>u.x?1:-1; const a=MINERATE*eco; u.cn+=a; if (u.cn>=this.bag(u)-.001) { P.res[u.cr]+=u.cn; P.st.got+=u.cn; P.got[u.cr]+=u.cn; u.cn=0; } return; } if (this.walk(u)&&!u.need) { u.try=(u.try||0)+1; if (u.try>5) this.clear(u); else this.goB(u,f); } return; }
    if (u.tg) { const f=this.m.get(u.tg); if (!f||f.hp<=0) { this.more(u); return; } if (u.x>f.x&&u.x<f.x+f.w&&u.y>f.y&&u.y<f.y+f.w&&!(u.path&&u.path.length)) { u.act=3; u.cn+=FARMRATE*eco*(pk(P).farm||1)*(this.md(u.p,'winter')?Math.max(1.05,this.sky().farm):this.sky().farm); if (u.cn>=this.bag(u)) this.home(u); return; }
      if (this.walk(u)&&!u.need) { u.try=(u.try||0)+1; if (u.try>5) this.clear(u); else this.go(u,f.x,f.y,f.x+f.w-1,f.y+f.w-1,0); } return; }
    if (u.tr<0||!s.res[u.tr]) { if (u.cn>=this.bag(u)*.6) this.home(u); else this.more(u); return; }
    const x=u.tr%N, y=u.tr/N|0, q={x,y,w:1}; if (this.dB(u.x,u.y,q)<=.85) { u.path=null; u.need=null; u.act=3; u.f=x+.5>u.x?1:-1; const a=Math.min(RATE[s.res[u.tr]]*eco,s.amt[u.tr]); u.cn+=a; s.amt[u.tr]-=a;
      if (s.amt[u.tr]<=.001) { this.ev.push({k:'gone',i:u.tr,r:s.res[u.tr]}); s.amt[u.tr]=s.res[u.tr]===1?-1:s.res[u.tr]===5?-5:0; s.res[u.tr]=0; } if (u.cn>=this.bag(u)-.001) this.home(u); return; }
    if (this.walk(u)&&!u.need) { u.try=(u.try||0)+1; if (u.try>4) { this.clear(u); return; } const i=this.findRes(u.lk,u.x,u.y,u.type==='fisher'?26:12,u.p,this.dom(u)); if (i>=0) { const t=u.try; this.toRes(u,i); u.try=t; } else this.clear(u); } }
  drops(u) { return u.type==='fisher'?q=>q.done&&q.type==='dock':q=>q.done&&B[q.type].drop; }
  home(u) { u.cn=Math.min(this.bag(u),u.cn); const b=this.near(u.p,u.x,u.y,this.drops(u)); if (!b) { this.clear(u); return; } u.ph=1; u.dr=b.id; this.goB(u,b); }
  more(u) { if (u.lk===6) { const i=this.findRes(6,u.x,u.y,9,u.p); if (i<0) { let t=null,bd=20; for (const e of this.s.units) if (U[e.type].shy&&e.hp>0) { const d=hypot(e.x-u.x,e.y-u.y); if (d<bd) { bd=d; t=e; } } if (t&&u.cn<1) { this.clear(u); u.lk=6; u.o='atk'; u.tg=t.id; return; } } } if (u.lk>0&&u.lk<9) { const x=u.tr>=0?u.tr%N+.5:u.x, y=u.tr>=0?(u.tr/N|0)+.5:u.y; const i=this.findRes(u.lk,x,y,u.type==='fisher'?26:12,u.p,this.dom(u)); if (i>=0) { this.toRes(u,i); return; } }
    if (u.lk===9||u.lk===2) { const g=this.near(u.p,u.x,u.y,q=>q.type==='farm'&&q.done&&!(q.wk&&this.m.get(q.wk)),14); if (g) { const c=u.cn; this.clear(u); u.cn=c; this.toFarm(u,g); return; } }
    if (u.cn>0) { this.home(u); return; } this.clear(u); }
  spread() { const s=this.s, cell=new Map(); for (const u of s.units) { if (u.act===3||u.on) continue; const k=(u.y|0)*N+(u.x|0); let a=cell.get(k); if (!a) cell.set(k,a=[]); a.push(u); }
    for (const u of s.units) { if (u.act===3||u.on||(u.o==='gather')) continue; this.hv=this.heavy(u); let ax=0,ay=0; const cx=u.x|0,cy=u.y|0, ru=U[u.type].cls==='cav'?.38:U[u.type].cls==='siege'?.6:U[u.type].cls==='ship'?.75:.3;
      for (let j=-1;j<=1;j++) for (let i=-1;i<=1;i++) { const a=cell.get((cy+j)*N+cx+i); if (a) for (const v of a) { if (v===u||v.o==='gather') continue; const R=ru+(U[v.type].cls==='cav'?.38:U[v.type].cls==='siege'?.6:U[v.type].cls==='ship'?.75:.3); let dx=u.x-v.x,dy=u.y-v.y,d=hypot(dx,dy); if (d>=R) continue; if (d<.01) { dx=u.id>v.id?.1:-.1; dy=((u.id*7+v.id)%5-2)*.05*(u.id>v.id?1:-1); d=hypot(dx,dy)||1; } const f=(R-d)*.22; ax+=dx/d*f; ay+=dy/d*f; } }
      if (u.act===2) { ax*=.4; ay*=.4; } if (ax||ay) { ax=clamp(ax,-.12,.12); ay=clamp(ay,-.12,.12); const x=clamp(u.x+ax,.3,N-.3), y=clamp(u.y+ay,.3,N-.3), D=this.dom(u), j=(y|0)*N+(x|0); const mx=x|0,my=y|0,ox=u.x|0,oy=u.y|0; if (this.pass(u.p,j,D)&&(mx===ox||my===oy||(this.pass(u.p,oy*N+mx,D)&&this.pass(u.p,my*N+ox,D)))&&(D!==1||(s.terr[j]===1)===(s.terr[(u.y|0)*N+(u.x|0)]===1))) { u.x=x; u.y=y; } } } }
  /* everyone inside a building steps out */
  eject(b,half) { const L=b.cg||[]; b.cg=[]; const s=this.s, go=[]; L.forEach((u,i)=>{ const q=this.exit(b,0); u.bd=0; u.x=u.px=q[0]+((i*7)%5-2)*.14; u.y=u.py=q[1]+((i*3)%5-2)*.14; u.hx=u.x; u.hy=u.y; if (half) u.hp*=.5; s.units.push(u); this.m.set(u.id,u); go.push(u.id); }); if (go.length&&!half) this.apply({t:'move',p:b.p,ids:go,x:b.rx,y:b.ry}); return go.length>0; }
  bld(b) { if (!b.done) return; const s=this.s, P=s.players[b.p], D=B[b.type];
    if (b.cg&&b.cg.length&&s.tick%20===0) for (const u of b.cg) { u.hp=Math.min(U[u.type].hp,u.hp+U[u.type].hp*.02); u.ex=0; u.su=0; u.mo=100; }
    if (b.type==='castle'&&s.tick%100===0) { const g=P.pop*.05; P.res[GOLD]+=g; P.got[GOLD]+=g; P.tax=(P.tax||0)+g; }
    if (P.up.oil&&s.tick%20===0&&(b.type==='castle'||b.type==='gate'||b.type==='tower'||b.type==='bolttower')) for (const e of s.units) if (e.hp>0&&this.foe(e.p,b.p)&&!ship(e)&&this.dB(e.x,e.y,b)<=1.2) { e.brn=60; e.dby=b.p; e.dbu=0; this.ev.push({k:'hit',x:e.x,y:e.y,p:e.p,ty:'fire'}); }
    if (b.au&&!b.q.length&&(s.tick+b.id)%20===0) { const it=this.item(b.p,b.au); if (!it||it.hide) b.au=0; else if (it.ok&&P.pop<P.cap&&this.afford(b.p,it.cost)) { this.pay(b.p,it.cost); b.q.push(b.au); } }
    if (D.atk) { if (b.cd>0) b.cd--; else if ((s.tick+b.id)%5===0) { const c=[]; for (const e of s.units) if (this.foe(e.p,b.p)&&e.hp>0&&(U[e.type].cls!=='beast'||U[e.type].fierce)) { const d=this.dB(e.x,e.y,b); if (d<=D.range+this.md(b.p,'tower')&&d>=(D.min||0)) c.push([d-(D.shot&&D.bonus[U[e.type].cls]?50:0),e]); } if (c.length) { c.sort((x,y)=>x[0]-y[0]||x[1].id-y[1].id); b.cd=Math.round(D.cd*TPS); for (let i=0,n=D.arrows+(b.cg?Math.min(8,Math.ceil(b.cg.reduce((q,v)=>q+(U[v.type].cls==='arc'?.6:mil(v)?.25:.15),0))):0);i<n;i++) { const e=c[i%c.length][1]; this.shoot(b,b.x+b.w/2,b.y,e,D.shot?(D.atk+(D.bonus[U[e.type].cls]||0))*(1+.2*P.up.gears):D.atk+P.up.arrows,D.shot||'arrow',D.splash); } } } }
    if (!b.q.length) return; const k=b.q[0], it=this.item(b.p,k); if (U[k]&&P.pop>=P.cap&&b.qt===0) { b.wait=1; return; } b.wait=0; b.qt+=((P.kd==='eastmark'&&!P.alt)&&U[k]&&U[k].cls==='cav'?1.35:1)*(U[k]&&k!=='villager'?(1+.15*P.up.drill)*(1+this.md(b.p,'train')):1)/(it.time*TPS); if (b.qt<1) return;
    if (U[k]) { if (P.pop>=P.cap) { b.qt=.999; b.wait=1; return; } b.q.shift(); b.qt=0; P.pop++; const o=this.exit(b,U[k].cls==='ship'?2:0); const u=this.addU(b.p,k,o[0],o[1]); this.ev.push({k:'born',id:u.id,p:b.p}); P.st.made++;
      if (k==='fisher') { const r=b.rt>=0&&s.res[b.rt]===5?b.rt:this.findRes(5,u.x,u.y,30,b.p,2); if (r>=0) { this.toRes(u,r); return; } }
      if (k==='villager'&&b.rt>=0) { let r=s.res[b.rt]?b.rt:-1; if (r<0) { for (const kk of [2,1]) if (r<0) r=this.findRes(kk,b.rx,b.ry,8,b.p); } if (r>=0) { this.toRes(u,r); return; } }
      u.o='move'; u.tx=u.hx=b.rx; u.ty=u.hy=b.ry; this.go(u,b.rx|0,b.ry|0,b.rx|0,b.ry|0,0); return; }
    b.q.shift(); b.qt=0; P.busy[k]=0; if (k==='age') { P.age++; this.offer(b.p,P.age-1); } else P.up[k]=(P.up[k]||0)+1; this.ev.push({k:'tech',p:b.p,key:k}); }
  exit(b,dom) { let best=[b.x+b.w/2,b.y+b.w+.5],bd=1e9; for (let j=-1;j<=b.w;j++) for (let i=-1;i<=b.w;i++) { if (i>=0&&j>=0&&i<b.w&&j<b.w) continue; const x=b.x+i,y=b.y+j; if (x<0||y<0||x>=N||y>=N||!this.pass(b.p,y*N+x,dom)) continue; const d=hypot(x+.5-b.rx,y+.5-b.ry); if (d<bd) { bd=d; best=[x+.5,y+.5]; } } return best; }

  /* ---------- computer player: plays through the same commands as a person ---------- */
  think(p) {
    const s=this.s, P=s.players[p], A=P.ai, D=DIFF[A.d], sec=s.tick/TPS; const mine=s.blds.filter(b=>b.p===p), town=mine.find(b=>b.type==='town'&&b.done); if (!town) return;
    const tx=town.x+1.5, ty=town.y+1.5, ix=tx<N/2?1:-1, iy=ty<N/2?1:-1, V=[], M=[], S=[], F=[], TR=[], KING=[], Z=this.zones(), hz=Z.land[(town.y+1)*N+town.x+1]; const Q=[]; this.hv=false; for (const u of s.units) if (u.p===p) (s.vip&&U[u.type].hero?KING:u.type==='cart'?[]:u.type==='fisher'?F:u.type==='transport'?TR:!mil(u)?V:ship(u)?S:u.on||u.o==='man'?Q:M).push(u);
    const cnt={}, open=mine.filter(b=>!b.done&&!B[b.type].wall&&!B[b.type].road); for (const b of mine) cnt[b.type]=(cnt[b.type]||0)+1; const av=P.res.slice();
    const want=c=>{ const ok=c.every((v,i)=>!v||av[i]>=v); for (let i=0;i<4;i++) av[i]-=c[i]; return ok; };
    const cmd=c=>{ c.p=p; return this.apply(c); }; const lost=A.hd&&!mine.some(b=>b.type==='dock')&&A.d!=='peaceful'; { const d=mine.find(b=>b.type==='dock'); if (d) A.at=[d.x,d.y]; else if (A.at) { (A.sunk=A.sunk||[]).push(A.at); if (A.sunk.length>4) A.sunk.shift(); A.at=0; A.noDock=s.tick+500; } } if (lost) want(B.dock.cost);   // a sunk harbour comes before anything else
    const train=(b,k)=>{ const it=this.item(p,k); if (!it||!it.ok) return false; if (want(it.cost)) return cmd({t:'train',id:b.id,u:k}); return false; };
    // wall guards come first, before the wood is spent on anything else
    if (D.walls&&A.ring) { const most=5+P.age*2; if ((cnt.wall||0)+(cnt.bulwark||0)>9&&Q.length<most) { const G=M.filter(u=>U[u.type].cls==='arc'&&!U[u.type].hero&&u.o!=='flee'&&hypot(u.x-tx,u.y-ty)<34).slice(0,most-Q.length); for (const u of G) M.splice(M.indexOf(u),1); if (G.length&&cmd({t:'man',ids:G.map(u=>u.id)})) Q.push(...G); } const g=mine.filter(b=>b.type==='range'&&b.done).sort((a,b)=>a.q.length-b.q.length)[0]; if (g&&P.pop<P.cap&&g.q.length<2&&Q.length+mine.reduce((n,b)=>n+(b.type==='range'?b.q.length:0),0)<most) { const k=P.age>1&&P.res[GOLD]>120&&this.afford(p,U.crossbow.cost)?'crossbow':'archer'; if (this.afford(p,U[k].cost)) { cmd({t:'train',id:g.id,u:k}); for (let i=0;i<4;i++) av[i]-=U[k].cost[i]; } } }
    if (P.pick) cmd({t:'edict',e:P.pick[this.rnd()*P.pick.length|0]});
    if (s.surv&&(P.sup||0)>45&&s.tick%60<D.every) { const o=['swords','bows','arms','masons','mend','stone','tower'][this.rnd()*7|0]; if (P.sup>=SHOP[o].cost) cmd({t:'shop',e:o}); }
    if (P.age>=3) for (const [k,lk] of [['goldmine',3],['quarry',4],['grove',1]]) { if (!cnt[k]&&P.res[[0,1,2,3][{goldmine:3,quarry:2,grove:1}[k]]]<400&&this.findRes(lk,tx,ty,26,p)<0) { A.mines=1; this.later=(this.later||{}); this.later[p]=k; } }
    // builders
    const builder=(x,y)=>{ let r=null,bd=1e9; for (const u of V) if (u.o!=='build') { const d=hypot(u.x-x,u.y-y)+(u.o==='idle'?-6:0)+(u.cn>5?2:0); if (d<bd) { bd=d; r=u; } } return r; };
    const raid=A.hd?s.units.filter(e=>ship(e)&&mil(e)&&this.foe(e.p,p)):[]; const place=(type,cx,cy,r0,r1,gap)=>{ if (P.age<B[type].age||open.length>2||!want(B[type].cost)) return false; const w=B[type].w, st=this.rnd()*8|0; for (let r=r0;r<=r1;r++) for (let q=0;q<r*8;q++) { const t=(q+st*r)%(r*8), side=t/(2*r)|0, k=t%(2*r)-r; const x=Math.round(cx-w/2)+(side===0?k:side===1?r:side===2?-k:-r), y=Math.round(cy-w/2)+(side===0?-r:side===1?k:side===2?r:-k);
        if (!this.canPlace(type,x,y)) continue; if (type!=='dock'&&!B[type].camp&&Z.land[y*N+x]!==hz) continue; if (type==='dock') { if (A.hd&&(raid.some(e=>hypot(e.x-x,e.y-y)<13)||(A.sunk||[]).some(q=>hypot(q[0]-x,q[1]-y)<9))) continue; let home=false; for (let j=-1;j<=w&&!home;j++) for (let i=-1;i<=w;i++) if (Z.land[(y+j)*N+x+i]===hz) { home=true; break; } if (!home) continue; } let ok=true; if (gap) for (let j=-1;j<=w&&ok;j++) for (let i=-1;i<=w;i++) { const a=(y+j)*N+x+i; if (s.occ[a]||s.res[a]) { ok=false; break; } } if (!ok) continue;
        const u=builder(x,y); if (!u) return false; const ids=[u.id]; if (w>=3) { const v=V.find(e=>e!==u&&e.o!=='build'&&hypot(e.x-x,e.y-y)<12); if (v) ids.push(v.id); if (type==='castle') for (const e of V) if (ids.length<5&&!ids.includes(e.id)&&e.o!=='build') ids.push(e.id); } return cmd({t:'build',ids,b:type,x,y}); } return false; };
    for (const b of open) if (!V.some(u=>u.o==='build'&&u.tg===b.id)&&!V.some(u=>u.o==='build'&&hypot(u.x-b.x,u.y-b.y)<6)) { const u=builder(b.x,b.y); if (u) cmd({t:'target',ids:[u.id],id:b.id}); }
    // workers
    const share=[[.56,.44,0,0],[.44,.32,.06,.18],[.4,.24,.12,.24],[.4,.22,.1,.28]][P.age], has=[0,0,0,0], work=V.filter(u=>u.o!=='build'); if (D.walls&&!A.ring&&P.age>=1&&V.length>14) { share[STONE]+=.11; share[FOOD]-=.05; share[WOOD]-=.06; } for (const u of work) if (u.o==='gather') has[u.cr]++;
    const send=(u,r)=>{ if (r===FOOD) { const i=this.findRes(2,tx,ty,13,p); if (s.herd&&V.filter(v=>v.lk===6||(v.o==='atk'&&v.tg)).length<4) { const j=this.findRes(6,tx,ty,26,p); if (j>=0) return cmd({t:'gather',ids:[u.id],i:j}); let t=null,bd=22; for (const e of s.units) if (U[e.type].shy) { const d=hypot(e.x-tx,e.y-ty); if (d<bd&&(Z.land[(e.y|0)*N+(e.x|0)]===hz)) { bd=d; t=e; } } if (t) return cmd({t:'target',ids:[u.id],id:t.id}); } if (i>=0&&V.filter(v=>v.o==='gather'&&v.lk===2).length<6) return cmd({t:'gather',ids:[u.id],i}); const f=mine.find(b=>b.type==='farm'&&b.done&&!(b.wk&&this.m.get(b.wk))); if (f) return cmd({t:'target',ids:[u.id],id:f.id});
        if (open.filter(b=>b.type==='farm').length<2) return place('farm',tx,ty,3,8,0); return false; }
      const k=r===WOOD?1:r===GOLD?3:4; let i=this.findRes(k,tx,ty,44,p); const st=mine.filter(b=>B[b.type].drop&&b.done); let bd=1e9; for (const b of st) { const j=this.findRes(k,b.x+1,b.y+1,6,p); if (j>=0) { const d=this.dB(j%N,j/N|0,b)+hypot(b.x-tx,b.y-ty)*.1; if (d<bd) { bd=d; i=j; } } } return i>=0&&cmd({t:'gather',ids:[u.id],i}); };
    const lack=()=>{ let b=0,bv=-1e9; for (let r=0;r<4;r++) { const v=share[r]*work.length-has[r]; if (v>bv) { bv=v; b=r; } } return b; };
    for (const u of work) if (u.o==='idle') { const r=lack(); if (send(u,r)) has[r]++; else if (r!==WOOD&&send(u,WOOD)) has[WOOD]++; }
    let over=-1; for (let r=0;r<4;r++) if (has[r]-share[r]*work.length>=2) over=r; if (over>=0) { const r=lack(); const u=work.find(v=>v.o==='gather'&&v.cr===over&&v.cn<1); if (u&&r!==over) send(u,r); }
    // threats
    const under=P.hitT&&s.tick-P.hitT<160; let foe=null; if (under) { let bd=13; for (const e of s.units) if (this.foe(e.p,p)&&mil(e)) { const d=hypot(e.x-P.hitX,e.y-P.hitY); if (d<bd&&hypot(e.x-tx,e.y-ty)<26) { bd=d; foe=e; } } }
    // economy
    if (V.length+town.q.filter(k=>k==='villager').length<D.vills&&town.q.length<2) train(town,'villager');
    if (P.cap<POPMAX&&P.cap-P.pop<4+P.age*3&&!open.some(b=>b.type==='house')) place('house',tx,ty,4,14,1);
    if (!open.some(b=>b.type==='store')) for (const [r,k] of [[WOOD,1],[GOLD,3],[STONE,4]]) if (has[r]>=2) { const u=V.find(v=>v.o==='gather'&&v.cr===r&&v.tr>=0); if (u) { const x=u.tr%N+.5,y=(u.tr/N|0)+.5; if (!this.near(p,x,y,b=>B[b.type].drop,5.5)) { place('store',x,y,1,4,0); break; } } }
    const bar=mine.filter(b=>b.done&&!b.q.length); if (!cnt.barracks&&V.length>=9) place('barracks',tx,ty,5,15,1);
    if (P.age<3&&!P.busy.age&&!foe&&V.length>=[13,20,26][P.age]*Math.min(1,D.vills/28)&&(P.age<1||M.length>=(D.soft?[0,4,7]:[0,8,16])[P.age])) train(town,'age');
    // sea
    const enemyT=s.blds.filter(b=>b.type==='town'&&this.foe(b.p,p)), sameL=enemyT.filter(b=>Z.land[(b.y+1)*N+b.x+1]===hz);
    if (sameL.length&&s.tick>(A.ck||0)) { A.ck=s.tick+900; const g=ty+(ty<N/2?3:-3)|0; A.blk=sameL.every(b=>!this.astar(p,tx,g,b.x,b.y,b.x+2,b.y+2,1,0).ok)?1:0; }   // the same land, but is there a way through?
    const apart=!sameL.length||!!A.blk;
    if (P.age>=1&&!foe&&P.res[WOOD]>(D.soft?320:240)&&V.length>9&&s.tick>(A.rt||0)) this.link(p,A,V,mine,town,cmd);
    if (apart&&!D.soft0) this.span2(p,A,D,Z,hz,tx,ty,V,cmd,sec);
    { const far=s.map==='islands'?24:Math.round(24+N*.17), isle=apart, docks=mine.filter(b=>b.type==='dock'), dk=docks.find(b=>b.done); if (dk) A.hd=1; if (lost) av[WOOD]+=B.dock.cost[1]; if (!docks.length&&!(A.noDock>s.tick)&&(V.length>=(isle?8:13)&&(isle||cnt.barracks)&&A.d!=='beginner'||isle&&V.length>=7)) { if (P.res[WOOD]>=B.dock.cost[1]) { const had=av[WOOD]>=B.dock.cost[1]&&open.length<=2; if (!place('dock',tx,ty,4,far,0)&&had) A.noDock=s.tick+(isle?400:6000); } else want(B.dock.cost); }
      if (dk&&dk.q.length<2) { const wantT=apart&&sec>D.first*.6&&M.length>=Math.min(5,A.wave)?Math.min(4,Math.ceil(Math.min(M.length,46)/12)):0; const fish=this.findRes(5,dk.rx,dk.ry,16,p,2)>=0, most=Math.min(isle?7:5,Math.round(D.vills/5)); if (TR.length+dk.q.filter(k=>k==='transport').length<wantT&&F.length>1) train(dk,'transport'); else if (fish&&F.length+dk.q.length<most) train(dk,'fisher'); else { let foeShips=0; for (const e of s.units) if (this.foe(e.p,p)&&ship(e)&&mil(e)) foeShips++; const cap=(D.soft?1:2)+P.age*(isle?2:1)+Math.min(5,foeShips); if (P.age>=1&&M.length>(isle?3:8)&&S.length<cap) { const o=['galley','fireship','siegeship'].filter(k=>this.item(p,k).ok&&(k!=='fireship'||foeShips)); if (o.length) train(dk,o[this.rnd()*o.length|0]); } else if (F.length>2&&this.item(p,'nets').ok) train(dk,'nets'); else if (S.length>2&&this.item(p,'hulls').ok) train(dk,'hulls'); } }
      for (const u of F) if (u.o==='idle') { const i=this.findRes(5,u.x,u.y,30,p,2); if (i>=0) cmd({t:'gather',ids:[u.id],i}); } }
    if (this.later&&this.later[p]) { place(this.later[p],tx,ty,5,18,1); this.later[p]=0; }
    if (A.mines) for (const b of mine) if (B[b.type].mine&&b.done) { const n=V.filter(u=>u.tg===b.id).length, I=V.filter(u=>u.o==='idle'); if (n<4&&(I.length||V.length>12)) { const u=I[0]||V.find(u=>u.o==='gather'&&u.lk!==9&&u.cn<1&&!u.tg); if (u) cmd({t:'target',ids:[u.id],id:b.id}); } }
    // army
    const threat={inf:0,arc:0,cav:0}; { let n=0; for (const e of s.units) if (mil(e)&&this.foe(e.p,p)) { const c=U[e.type].cls; if (c in threat) { threat[c]++; n++; } } if (n) for (const c in threat) threat[c]*=3/n; }
    const wear={light:0,mail:0,plate:0,wood:0}; { let n=0; for (const e of s.units) if (mil(e)&&this.foe(e.p,p)) { wear[U[e.type].at2]++; n++; } if (n) for (const k in wear) wear[k]/=n; }
    this.wallsUp=0; for (const b of s.blds) if ((b.type==='wall'||b.type==='bulwark')&&this.foe(b.p,p)) this.wallsUp++;
    const muster=()=>{ if (M.length<D.army-(A.ring&&D.walls?9:0)&&(!A.ring||!D.walls||Q.length>=5||P.pop<POPMAX-10)) for (const b of bar) { const opts=[]; let sum=0; for (const k in U) { const D=U[k]; if (D.at!==b.type||b.type==='dock'||k==='villager'||k==='cart'||D.hero||!this.item(p,k).ok) continue; const have=M.filter(u=>D.heal?U[u.type].heal:D.cls==='siege'?U[u.type].cls==='siege':false).length; if (D.heal&&have>=Math.min(4,M.length/8)) continue; if (D.cls==='siege'&&have>=2+P.age) continue; if (k==='siegetower'&&(D.soft||this.wallsUp<10||M.some(u=>u.type===k))) continue; let v=1+(D.age===P.age?1.6:D.age===P.age-1?.7:0); if (D.bonus) for (const c in D.bonus) if (c!=='bld') v+=D.bonus[c]*.05*threat[c]; if (D.dt&&!A.dull) { let f=0,g=0; for (const c in wear) { f+=wear[c]*MULT[D.dt][c]; g+=wear[c]; } if (g) v*=f*f; } opts.push([k,v]); sum+=v; } let r=this.rnd()*sum, k=null; for (const [q,v] of opts) { r-=v; if (r<=0) { k=q; break; } } if (k) train(b,k); } };
    const thin=M.length<[2,10,18,26][P.age]*(D.soft?.4:1); if (thin) muster();
    if (P.age>=1) { if (!cnt.range) place('range',tx,ty,5,16,1); if (!cnt.stable&&cnt.range) place('stable',tx,ty,5,16,1); if (cnt.stable&&!cnt.smith) place('smith',tx,ty,5,14,1); if (cnt.smith&&!cnt.guild&&V.length>14&&!D.soft) place('guild',tx,ty,5,15,1); if (cnt.smith&&!cnt.chapel&&M.length>7&&!D.soft) place('chapel',tx,ty,5,15,1); if (cnt.smith&&(cnt.tower||0)<(D.soft?0:1+P.age)&&!(D.walls&&!A.ring&&sec<900)) place('tower',tx+ix*5,ty+iy*5,1,8,0); }
    if (P.age>=1&&cnt.smith&&!cnt.market&&(P.res[GOLD]<80||sec>780)) place('market',tx,ty,5,17,1);
    if (cnt.market) { if (P.res[GOLD]<220) { let k=0; for (let i=1;i<3;i++) if (P.res[i]>P.res[k]) k=i; if (P.res[k]>500) cmd({t:'trade',r:k,d:'sell'}); } if (P.res[WOOD]<(P.res[GOLD]>1200?300:80)&&P.res[GOLD]>500) cmd({t:'trade',r:WOOD,d:'buy'}); }
    if (P.age>=2) { if (!cnt.workshop) place('workshop',tx,ty,5,17,1); if (cnt.workshop&&!cnt.castle&&!D.soft&&V.length>16) place('castle',tx+ix*6,ty+iy*6,1,10,1); if ((cnt.barracks||0)<2&&(A.d==='hard'||A.d==='brutal')) place('barracks',tx,ty,5,17,1); }
    for (const b of bar) { if (b.type==='store'&&V.length>14) { train(b,'tools'); break; } } for (const b of bar) if ((b.type==='smith'&&M.length>5)||(b.type==='guild'&&M.length>3)) { const k=UPS.filter(k=>X[k].at===b.type&&this.item(p,k).ok&&(k!=='gears'||M.some(u=>U[u.type].cls==='siege'))&&(k!=='shoes'||M.some(u=>U[u.type].cls==='cav'))&&(!ARMS[k]||M.filter(ARMS[k]).length>=3)); if (k.length) train(b,k[this.rnd()*k.length|0]); }
    if (!thin) muster();
    if (P.age>=1&&av[WOOD]>450&&cnt.range&&cnt.stable&&!D.soft) { const k=['barracks','range','stable'].sort((x,y)=>(cnt[x]||0)-(cnt[y]||0))[0]; if (cnt[k]<3) place(k,tx,ty,5,18,1); }
    // skilled rivals ring the town with a wall once a watchtower or castle stands, leaving two gates on every side
    if (D.walls&&!foe&&V.length>13&&P.age>=1) { const todo=mine.filter(b=>!b.done&&B[b.type].wall), at=V.filter(u=>u.o==='build'&&todo.some(b=>b.id===u.tg)).length;
      if (todo.length) { if (at<3) { const b=todo[at%todo.length], u=builder(b.x,b.y); if (u) cmd({t:'target',ids:[u.id],id:b.id}); } }
      else if (P.res[STONE]>(P.age>1&&!mine.some(b=>b.type==='castle')?500:95)&&sec>(A.wt||0)) { const R=12, n=R*8, x0=town.x+1, y0=town.y+1, T=[], ph=A.wp||0; let k=A.wk||0;   // every gate goes up before any wall, so nobody is shut in
        for (;k<n&&T.length<10;k++) { const e=k/(2*R)|0, q=k%(2*R)-R, x=x0+(e===0?q:e===1?R:e===2?-q:-R), y=y0+(e===0?-R:e===1?q:e===2?R:-q), gate=(q>=-7&&q<=-6)||(q>=6&&q<=7); if (gate===!ph&&x>1&&y>1&&x<N-2&&y<N-2&&this.canPlace('wall',x,y)) T.push(y*N+x); }
        A.wk=k; if (k>=n) { A.wk=0; A.wp=ph?0:mine.filter(b=>b.type==='gate').length>=5?1:0; if (!A.wp) { A.wt=sec+110; A.ring=1; } } const u=T.length&&builder(T[0]%N,T[0]/N|0); if (u) cmd({t:'wall',b:ph?'wall':'gate',ids:[u.id],tiles:T}); } }
    if (cnt.wall&&s.tick%200<D.every) { const I=V.filter(u=>u.o==='idle'); if (I.length>4) { const w=this.near(p,I[0].x,I[0].y,b=>b.type==='wall',30); if (w) w.hp=0; A.wt=sec+400; } }
    if (A.ring&&D.walls&&P.age>=3&&!foe&&P.res[STONE]>700&&cnt.wall>0&&s.tick%400<D.every) { const T=mine.filter(b=>b.type==='wall'&&b.done&&!this.guard(b)).slice(0,8).map(b=>b.y*N+b.x), u=T.length&&builder(T[0]%N,T[0]/N|0); if (u) cmd({t:'wall',b:'bulwark',ids:[u.id],tiles:T}); }
    if (!D.soft&&P.age<2&&cnt.barracks&&!cnt.lookout&&sec>200) place('lookout',tx+ix*6,ty+iy*6,1,6,0);
    if (!D.soft&&P.age>=2&&cnt.castle&&(cnt.bolttower||0)<P.age-(D.walls?0:1)&&P.res[STONE]>260) place('bolttower',tx+ix*8,ty+iy*8,1,7,0);
    if (D.walls&&P.age>=3&&!cnt.engine&&P.res[STONE]>420) place('engine',tx,ty,4,9,0);
    if (A.ring&&D.walls&&cnt.wall>20&&(cnt.tower||0)<4+P.age&&P.res[STONE]>260) { const k=(cnt.tower||0)&3; place('tower',tx+(k&1?1:-1)*10.5,ty+(k&2?1:-1)*10.5,1,3,0); }
    // archers take their posts on the wall, and come after yours with ladders and towers
    if (D.walls&&(cnt.wall||0)+(cnt.bulwark||0)>9&&M.length>4&&s.tick<0) { const most=Math.min(6+P.age*3,Math.floor((M.length+Q.length)/3.2)); if (Q.length<most) { const a=M.filter(u=>(u.o==='idle'||u.o==='move'||!A.att)&&!u.tg&&U[u.type].cls==='arc'&&!U[u.type].hero).slice(0,most-Q.length); if (a.length) cmd({t:'man',ids:a.map(u=>u.id)}); } }
    const theirs=s.blds.reduce((n,b)=>n+((b.type==='wall'||b.type==='bulwark')&&this.foe(b.p,p)?1:0),0); if (theirs>9&&P.age>=1&&!D.soft&&M.length>7) { const b=mine.find(b=>b.type==='barracks'&&b.done&&!b.q.length); if (b&&this.item(p,'ladders').ok) train(b,'ladders'); }
    // heroes
    if (P.age>=1&&A.d!=='beginner'&&A.d!=='peaceful'&&M.length>5&&town.q.length<2) { const k=HERO[P.kd]; if (this.item(p,k).ok) train(town,k); }
    for (const u of M) if (U[u.type].hero&&(u.pc||0)<=s.tick) { let n=0; for (const e of s.units) if (this.foe(e.p,p)&&mil(e)&&hypot(e.x-u.x,e.y-u.y)<7) n++; if (n>3) cmd({t:'power',ids:[u.id]}); }
    // foul weather: workers and marching armies pitch a camp of their own
    { const k=this.sky(), kind=k.harm&&k.force>.2?(k.harm===3||k.harm===5?'campfire':'canopy'):'', bad=u=>(u.ex||0)>=75; if (kind) { const c=V.filter(bad); if (c.length>2) { const q=c[0]; if (!mine.some(b=>b.type===kind&&hypot(b.x-q.x,b.y-q.y)<6)&&(cnt[kind]||0)<7) place(kind,q.x,q.y,1,4,0); } }
      if (A.rest) { const n=M.filter(u=>(u.ex||0)>12).length; if (!A.att||!kind||n<M.length*.2||s.tick-A.rest>1500||M.some(u=>u.act===2)) A.rest=0; }
      else if (A.att&&kind&&M.length>4&&M.filter(bad).length>M.length*.4&&!M.some(u=>u.tg&&!this.wet(u))&&s.tick-(A.rs||-9999)>2400) { const L=M.filter(u=>{ const c=U[u.type].cls; return (c==='inf'||c==='arc')&&!this.wet(u); }), q=L[0], w=B[kind].w; if (q&&this.afford(p,B[kind].cost)) { let at=null; for (let r=1;r<=6&&!at;r++) for (let j=-r;j<=r&&!at;j++) for (let i=-r;i<=r;i++) { const x=(q.x|0)+i,y=(q.y|0)+j; if (this.canPlace(kind,x,y)) { at=[x,y]; break; } } if (at) { A.rest=A.rs=s.tick; const ids=L.slice(0,3).map(u=>u.id); cmd({t:'build',ids,b:kind,x:at[0],y:at[1]}); cmd({t:'move',ids:M.filter(u=>!ids.includes(u.id)).map(u=>u.id),x:at[0]+w/2,y:at[1]+w+1}); } } } }
    // a long way from home, the army sets up a depot of its own
    if (A.att&&P.age>=1&&s.tick>(A.dp||0)&&M.length>4) { const L=M.filter(u=>u.su>=95); if (L.length>M.length*.4&&!L.some(u=>u.tg)&&P.res[WOOD]>=B.depot.cost[1]) { const W=L.filter(u=>U[u.type].cls==='inf'||U[u.type].cls==='arc'), q=W[0]; if (q) { A.dp=s.tick+2400; let at=null; for (let r=1;r<=6&&!at;r++) for (let j=-r;j<=r&&!at;j++) for (let i=-r;i<=r;i++) if (this.canPlace('depot',(q.x|0)+i,(q.y|0)+j)) { at=[(q.x|0)+i,(q.y|0)+j]; break; } if (at) cmd({t:'build',ids:W.slice(0,3).map(u=>u.id),b:'depot',x:at[0],y:at[1]}); } } }
    // war
    if (foe) { const ids=M.concat(S).filter(u=>(u.o==='idle'||u.o==='move')||(A.att&&hypot(u.x-tx,u.y-ty)<20&&u.o!=='amove')).map(u=>u.id); if (ids.length) cmd({t:'move',ids,x:foe.x,y:foe.y,a:1}); }
    if (!foe&&!A.att&&M.length>7&&s.tick%100<D.every) for (let q=0;q<s.players.length;q++) { const F=s.players[q]; if (q===p||F.dead||F.wild||F.team!==P.team||!F.hitT||s.tick-F.hitT>200) continue; const e=s.units.find(e=>this.foe(e.p,p)&&mil(e)&&hypot(e.x-F.hitX,e.y-F.hitY)<10); if (e) { const ids=M.filter(u=>u.o==='idle').map(u=>u.id); if (ids.length>4) cmd({t:'move',ids,x:e.x,y:e.y,a:1}); break; } }
    if (A.att) A.last=sec; if (s.vip&&KING.length) { const c=mine.find(b=>b.type==='castle'&&b.done&&this.room(b)>0)||town; if (this.room(c)>1) cmd({t:'enter',ids:KING.map(u=>u.id),id:c.id}); }
    if (!s.surv&&!A.att&&!foe&&sec>D.first*(.68+Math.min(N,300)/330)&&(M.length>=A.wave||(M.filter(u=>!U[u.type].heal).length>=6&&sec-(A.last||D.first*(.68+Math.min(N,300)/330))>240))) { A.att=1; A.start=M.length; A.go=1; }
    if (A.att&&!A.rest) { const zone=u=>Z.land[(u.y|0)*N+(u.x|0)], G=new Map(), foes=s.blds.filter(b=>this.foe(b.p,p)&&!B[b.type].wall&&!B[b.type].camp&&!B[b.type].line&&b.type!=='farm'); for (const u of M) { const z=zone(u); if (!G.has(z)) G.set(z,[]); G.get(z).push(u); }
      const zb=b=>{ const c=Z.land[(b.y+(b.w>>1))*N+b.x+(b.w>>1)]; if (c) return c; for (let j=-1;j<=b.w;j++) for (let i=-1;i<=b.w;i++) { const k=(b.y+j)*N+b.x+i; if (Z.land[k]) return Z.land[k]; } return 0; }; const pick=(x,y,ok)=>{ let t=null,bd=1e9; for (const b of foes) if (!ok||ok(b)) { const d=hypot(b.x-x,b.y-y)-(b.type==='town'?6:0); if (d<bd) { bd=d; t=b; } } return t; }, mid=L=>{ let x=0,y=0; for (const u of L) { x+=u.x/L.length; y+=u.y/L.length; } return [x,y]; }, aboard=TR.reduce((n,t)=>n+(t.cg?t.cg.length:0),0);
      if (M.length+aboard<A.start*.3||!foes.length) { A.att=0; A.wave=Math.min(D.army-5,A.wave+D.grow); cmd({t:'move',ids:M.map(u=>u.id),x:tx+ix*4,y:ty+iy*4}); }
      else { for (const [z,L] of G) { const [cx,cy]=mid(L), t=A.blk&&z===hz&&hypot(cx-tx,cy-ty)<45?null:pick(cx,cy,b=>zb(b)===z), I=L.filter(u=>u.o==='idle'&&!u.fg); if (t) { if (!I.length) continue; const c={t:'move',ids:I.map(u=>u.id),x:t.x+t.w/2,y:t.y+t.w+.6,a:1}; if (D.form&&A.go) c.f=D.form; A.go=0; cmd(c); } else if (I.length>2||z===hz) { const free=TR.filter(q=>q.o==='idle'&&this.room(q)>1); if (free.length&&I.length) cmd({t:'board',ids:I.map(u=>u.id),id:free.length===1?free[0].id:undefined}); } }
        const full=TR.filter(q=>q.cg&&q.cg.length&&q.o!=='ferry'); if (full.length) { const coming=M.some(u=>u.o==='board'); if (!A.sail) A.sail=s.tick; if ((!coming||s.tick-A.sail>900)&&s.tick-A.sail>160) { const [cx,cy]=mid(full), t=pick(cx,cy,b=>A.blk||zb(b)!==hz); if (t) { cmd({t:'move',ids:full.map(q=>q.id),x:t.x+t.w/2,y:t.y+t.w+.6,a:1}); if (S.length) cmd({t:'move',ids:S.map(u=>u.id),x:t.x+t.w/2,y:t.y+t.w+.6,a:1}); } A.sail=0; } } else A.sail=0;
        const I=S.filter(u=>u.o==='idle'); if (I.length&&!full.length) { const [cx,cy]=mid(I), t=pick(cx,cy); if (t) cmd({t:'move',ids:I.map(u=>u.id),x:t.x+t.w/2,y:t.y+t.w+.6,a:1}); } } }
    else if (!foe&&!A.rest) { const gx=tx+ix*5, gy=ty+iy*5, ids=M.filter(u=>u.o==='idle'&&hypot(u.x-gx,u.y-gy)>7).map(u=>u.id); if (ids.length) cmd({t:'move',ids,x:gx,y:gy}); }
  }
  /* a computer player joins its town center to its other buildings and gates, one path at a time */
  link(p,A,V,mine,town,cmd) { const s=this.s, P=s.players[p]; A.rt=s.tick+900; if (mine.some(b=>B[b.type].road)) return; A.rd=A.rd||[]; const T=mine.filter(b=>b.done&&['barracks','range','stable','castle','workshop','market','gate','store'].includes(b.type)&&!A.rd.includes(b.id)&&hypot(b.x-town.x,b.y-town.y)<26).sort((a,b)=>(a.type==='store')-(b.type==='store')||a.id-b.id); if (!T.length) return; const b=T[0]; A.rd.push(b.id); this.hv=false;
    const r=this.astar(p,clamp(town.rx,1,N-2),clamp(town.ry,1,N-2),b.x,b.y,b.x+b.w-1,b.y+b.w-1,1,0); if (!r.ok) return; const k=P.age>=2&&P.res[STONE]>650?'road':'path', L=r.t.filter(i=>this.canPlace(k,i%N,i/N|0)).slice(0,40); if (L.length<3) return; const x=L[0]%N, y=L[0]/N|0, W=V.filter(u=>u.o!=='build').sort((a,c)=>hypot(a.x-x,a.y-y)-hypot(c.x-x,c.y-y)||a.id-c.id).slice(0,2).map(u=>u.id); if (W.length) cmd({t:'wall',b:k,ids:W,tiles:L}); }
  /* a computer player looks for the narrowest water between its land and the rest, and bridges it */
  span2(p,A,D,Z,hz,tx,ty,V,cmd,sec) { const s=this.s, P=s.players[p]; if (A.d==='peaceful'||sec<D.first*.45||s.tick<(A.br||0)||P.res[WOOD]<170||V.length<8) return; A.br=s.tick+700; if (s.blds.some(b=>b.p===p&&B[b.type].span&&!b.done)) return; let best=null,bv=1e9; const C=[], foes=s.blds.filter(b=>b.type==='town'&&this.foe(b.p,p)), R=Math.min(110,N*.34), most=Math.min(20,Math.floor(P.res[WOOD]/16)-1);
    for (let y=Math.max(3,ty-R|0);y<Math.min(N-4,ty+R);y++) for (let x=Math.max(3,tx-R|0);x<Math.min(N-4,tx+R);x++) { const i=y*N+x; if (Z.land[i]!==hz||s.terr[i]!==0||s.occ[i]||s.res[i]) continue; for (let k=0;k<4;k++) { const dx=DX[k],dy=DY[k], sx=dy?1:0, sy=dx?1:0; if (s.terr[(y+dy)*N+x+dx]!==1) continue; let n=0,a=x+dx,b=y+dy,ok=true; while (n<=most&&a>2&&b>2&&a<N-3&&b<N-3&&s.terr[b*N+a]===1) { if (s.terr[(b+sy)*N+a+sx]!==1&&n>0&&s.terr[(b+sy)*N+a+sx]!==0) ok=false; n++; a+=dx; b+=dy; } if (!ok||n>most||n<2) continue; const e=b*N+a, z=Z.land[e]; if (!z||(z===hz&&!A.blk)||s.terr[e]!==0||s.res[e]||s.occ[e]||Z.size[z]<200) continue; let fd=1e9, same=false; for (const f of foes) { fd=Math.min(fd,hypot(f.x-a,f.y-b)); if (Z.land[(f.y+1)*N+f.x+1]===z) same=true; } const v=n*4+hypot(x-tx,y-ty)*.3+fd*.35-(same?45:0); if (v<bv+25) { C.push([v,x,y,dx,dy,sx,sy,n,a,b,z]); if (v<bv) bv=v; } } }
    C.sort((q,w)=>q[0]-w[0]||q[1]-w[1]||q[2]-w[2]); this.hv=false; const g0=ty+(ty<N/2?3:-3)|0; for (let q=0,t=0;q<C.length&&t<7&&!best;q+=q<8?2:Math.ceil(C.length/8),t++) { const [,x,y,,,,,n,a,b,z]=C[q]; if (!this.astar(p,tx,g0,x,y,x,y,0,0).ok) continue; const f=foes.find(f=>Z.land[(f.y+1)*N+f.x+1]===z); if (f&&!this.astar(p,a,b,f.x,f.y,f.x+2,f.y+2,1,0).ok) continue; best=C[q].slice(1); }
    if (!best) { A.br=s.tick+3000; return; } const [x,y,dx,dy,sx,sy,n]=best, T=[]; for (let q=1;q<=n;q++) for (const w of [0,1]) { const k=(y+dy*q+sy*w)*N+x+dx*q+sx*w; if (s.terr[k]===1) T.push(k); } const W=V.filter(u=>u.o!=='build').sort((a,b)=>hypot(a.x-x,a.y-y)-hypot(b.x-x,b.y-y)||a.id-b.id).slice(0,3).map(u=>u.id); if (W.length&&cmd({t:'wall',b:'bridge',ids:W,tiles:T.slice(0,40)})) A.br=s.tick+2400; }
  /* fingerprint for spotting devices that have drifted apart */
  hash() { let h=2166136261; const f=v=>{ h=Math.imul(h^(v*4096|0),16777619); }; f(this.s.tick); for (const P of this.s.players) P.res.forEach(f); for (const u of this.s.units) { f(u.id); f(u.x); f(u.y); f(u.hp); } for (const b of this.s.blds) { f(b.id); f(b.hp); f(b.qt); } return h>>>0; }
}

/* ---------- land generator ---------- */
/* a random direction, without sines so that every device agrees */
const ring = R => { for (;;) { const x=R()*2-1, y=R()*2-1, l=hypot(x,y); if (l>.1&&l<=1) return [x/l,y/l]; } };
function gen(seed, cfg, tries=0) {
  N=SIZES[has(SIZES,cfg.size)?cfg.size:'small']; const map=has(MAPS,cfg.map)?cfg.map:'mixed', NN=N*N, zero=()=>new Array(NN).fill(0);
  const s={v:4,N,seed,vip:cfg.vip&&!cfg.surv?1:0,map,rng:seed|0,tick:0,next:1,over:0,winner:-1,price:[100,100,100],terr:zero(),road:zero(),res:zero(),amt:zero(),occ:zero(),units:[],blds:[],shots:[],sky:cfg.sky===2?2:cfg.sky?1:0,surv:cfg.surv?{n:0,max:[10,20].includes(cfg.surv.waves)?cfg.surv.waves:0,d:has(SURV,cfg.surv.diff)?cfg.surv.diff:'medium',next:SURV[has(SURV,cfg.surv.diff)?cfg.surv.diff:'medium'][0]*TPS,paid:0}:null,
    players:cfg.players.map((q,p)=>({nm:String(q.nm||(q.ai?'Rival':'Player')).slice(0,16),kd:has(KD,q.kd)?q.kd:'harrow',alt:q.alt?1:0,bn:q.bn|0,team:q.team===undefined?p:q.team|0,res:cfg.surv?[300,300,250,100]:[200,200,100,60],horde:q.horde?1:0,wild:q.wild?1:0,empty:q.empty?1:0,age:0,pop:0,cap:0,dead:q.empty?1:0,got:[0,0,0,0],up:noUps(),busy:{},hitT:0,hitX:0,hitY:0,st:{kills:0,lost:0,razed:0,got:0,made:0},ai:has(DIFF,q.ai)?{d:q.ai,att:0,wave:DIFF[q.ai].wave,start:0}:null}))};
  const R=World.prototype.rnd.bind({s}), AMT=[0,90,170,450,350,280], [pM,pL,pF,rivers,rich]=LAND[map], area=N*N/4096, count=Math.max(2,cfg.players.filter(q=>!q.horde&&!q.wild&&!q.empty).length), homes=[];
  // settlements go anywhere, as long as they keep their distance; the demand eases only if the map is too tight
  for (let gap=N*[0,0,.62,.54,.47][count],t=0;homes.length<count;t++) { if (t&&t%60===0) { homes.length=0; gap*=.97; } const x=11+R()*(N-24)|0, y=11+R()*(N-24)|0; if (homes.every(h=>hypot(h[0]-x,h[1]-y)>=gap)) homes.push([x,y]); }
  // teammates start near each other
  { const T=cfg.players.filter(q=>!q.horde&&!q.wild&&!q.empty).map((q,p)=>q.team===undefined?p:q.team), n=T.length; if (n>2&&new Set(T).size<n&&new Set(T).size>1) { let best=null,bv=1e9; const go=(a,rest)=>{ if (!rest.length) { let v=0; for (let i=0;i<n;i++) for (let j=0;j<i;j++) if (T[i]===T[j]) v+=hypot(homes[a[i]][0]-homes[a[j]][0],homes[a[i]][1]-homes[a[j]][1]); if (v<bv-.001) { bv=v; best=a; } return; } rest.forEach((q,i)=>go([...a,q],rest.filter((_,j)=>j!==i))); }; go([],homes.map((_,i)=>i).slice(0,n)); const H=best.map(i=>homes[i]); H.forEach((h,i)=>{ homes[i]=h; }); } }
  s.homes=homes;
  const home=(x,y)=>{ let d=1e9; for (const h of homes) d=Math.min(d,hypot(x-h[0]-1,y-h[1]-1)); return d; };
  const inside=(x,y,m)=>x>=m&&y>=m&&x<N-m&&y<N-m, set=(x,y,t)=>{ s.terr[y*N+x]=t; }, node=(x,y,k)=>{ s.res[y*N+x]=k; s.amt[y*N+x]=AMT[k]; };
  // smooth random hills and hollows ("value noise")
  const field=(size)=>{ const L=[]; for (const [z,w] of [[size,1],[size/2,.5],[size/4,.22]]) { const n=Math.ceil(N/z)+2, g=[]; for (let i=0;i<n*n;i++) g.push(R()); L.push([z,w,n,g]); }
    const at=(x,y)=>{ let v=0; for (const [z,w,n,g] of L) { const a=x/z,b=y/z,i=Math.floor(a),j=Math.floor(b),u=a-i,t=b-j,U1=u*u*(3-2*u),T1=t*t*(3-2*t); const p=g[j*n+i],q=g[j*n+i+1],c=g[(j+1)*n+i],d=g[(j+1)*n+i+1]; v+=w*((p+(q-p)*U1)*(1-T1)+(c+(d-c)*U1)*T1); } return v; };
    const out=new Float64Array(NN); for (let y=0;y<N;y++) for (let x=0;x<N;x++) out[y*N+x]=at(x,y); return out; };
  // turn the highest part of a field into terrain, taking exactly the share asked for
  const top=(F,pct,ok,fn)=>{ if (!pct) return; const c=[]; for (let i=0;i<NN;i++) if (ok(i%N,i/N|0,i)) c.push(i); c.sort((a,b)=>F[b]-F[a]||a-b); const n=Math.min(c.length*.7,NN*pct/100); for (let k=0;k<n;k++) fn(c[k]%N,c[k]/N|0); };
  const isles=map==='islands'; const high=field(N>100?17:13), low=field(N>100?15:12), wood=field(9);
  if (isles) { const rank=new Float64Array(NN), o=Array.from({length:NN},(_,i)=>i).sort((a,b)=>low[a]-low[b]||a-b); o.forEach((i,k)=>{ rank[i]=k&&low[i]===low[o[k-1]]?rank[o[k-1]]:k/NN; }); const R1=9+N*.098; for (let y=0;y<N;y++) for (let x=0;x<N;x++) { const d=home(x,y), v=rank[y*N+x], rr=R1*(.84+.34*v); let d2=1e9, seen1=false; for (const h of homes) { const q=hypot(x-h[0]-1,y-h[1]-1); if (q===d&&!seen1) seen1=true; else d2=Math.min(d2,q); } const edge=Math.min(x,y,N-1-x,N-1-y); if (d<rr&&d2-d>4) continue; if (d2-d<=4||d<rr+4.2||v<.66||edge<2) s.terr[y*N+x]=1; } }
  top(high,pM,(x,y,i)=>home(x,y)>13&&!s.terr[i],(x,y)=>set(x,y,2)); top(low,pL,(x,y,i)=>!s.terr[i]&&inside(x,y,2)&&home(x,y)>12,(x,y)=>set(x,y,1));
  const fords=[], treasure=[], ice=[];
  // the great waterway: one broad channel that passes near every town and joins the lakes, rivers and seas together
  const landing=[]; { const wide=(GREAT[map]||2)+Math.min(1,(N-64)/96)*.8, lie=field(N>100?22:15), quay=[];
    // cheapest winding course through the low ground, using water that is already there and keeping clear of towns
    const course=(a,b)=>{ const d=new Float64Array(NN).fill(1e9), pr=new Int32Array(NN).fill(-1), from=a[1]*N+a[0], to=b[1]*N+b[0]; heapI.length=heapF.length=0; d[from]=0; hpush(from,0); while (heapI.length) { const f=heapF[0], c=hpop(); if (c===to) break; if (f>d[c]) continue; const cx=c%N, cy=c/N|0; for (let q=0;q<8;q++) { const x=cx+DX[q],y=cy+DY[q]; if (!inside(x,y,3)) continue; const i=y*N+x, hm=home(x,y); let w=s.terr[i]===1?.35:.5+Math.max(0,lie[i])*Math.max(0,lie[i])*3.2; if (hm<12.6+wide) w+=(12.6+wide-hm)*14; const v=f+(q>3?14:10)*w; if (v<d[i]) { d[i]=v; pr[i]=c; hpush(i,v); } } } const out=[]; for (let c=to;c>=0;c=pr[c]) out.push(c); return out; };
    const dig=(x,y,rad)=>{ for (let j=Math.floor(y-rad);j<=y+rad;j++) for (let i=Math.floor(x-rad);i<=x+rad;i++) if (inside(i,j,0)&&hypot(i-x,j-y)<=rad+(rad<2?0:(lie[j*N+i]-.8)*.9)&&home(i,j)>11.6&&s.terr[j*N+i]!==3) set(i,j,1); };
    const bigWater=()=>{ const [lo,hi]=BIG[map]||BIG.mixed, goal=NN*(lo+R()*(hi-lo))/100*Math.max(.6,1-tries*.02), wet=()=>{ let n=0; for (let i=0;i<NN;i++) if (s.terr[i]===1) n++; return n; };
      /* a lake with bays and headlands, perhaps with an island in the middle */
      const lake=(cx,cy,r,isle,hc)=>{ const K=Math.ceil(r*1.45); for (let j=-K;j<=K;j++) for (let i=-K;i<=K;i++) { const x=Math.round(cx)+i,y=Math.round(cy)+j; if (!inside(x,y,0)) continue; const e=.6+lie[y*N+x]*.46, q=hypot(i,j)/r; if (q>=e||home(x,y)<=hc) continue; if (isle&&q<isle*e) { set(x,y,0); continue; } set(x,y,1); } };
      /* a broad river from one side of the land to the other, passing between two of the towns; one shallow crossing at most */
      const river=(shift,rad,ford)=>{ let a=R()*count|0,b=R()*count|0; if (a===b) b=(a+1)%count; const f=.5+(R()-.5)*shift, mx=homes[a][0]+1+(homes[b][0]-homes[a][0])*f, my=homes[a][1]+1+(homes[b][1]-homes[a][1])*f, tw=(R()-.5)*(.9+shift); let dx=-(homes[b][1]-homes[a][1]), dy=homes[b][0]-homes[a][0]; [dx,dy]=[dx-dy*tw,dy+dx*tw]; const l=hypot(dx,dy)||1; dx/=l; dy/=l; const M=[clamp(Math.round(mx),6,N-7),clamp(Math.round(my),6,N-7)], end=g=>{ let k=0; while (inside(M[0]+dx*g*(k+1),M[1]+dy*g*(k+1),4)&&k<N*2) k++; return [Math.round(M[0]+dx*g*k),Math.round(M[1]+dy*g*k)]; };
        const p=end(1), q=end(-1), way=[...course(p,M),...course(M,q)]; for (const c of way) dig(c%N,c/N|0,rad*(.72+.36*lie[c])); for (const [x,y] of [p,q]) for (let k=0,ex=x<N/2?0:N-1,ey=y<N/2?0:N-1,side=Math.min(Math.abs(x-ex),Math.abs(y-ey))===Math.abs(x-ex);k<=8;k++) dig(side?x+(ex?k:-k):x,side?y:y+(ey?k:-k),rad); for (let q=0;q<2;q++) { const c=way[Math.floor(way.length*(q?.12+R()*.2:.68+R()*.2))]; if (c!==undefined) fords.push([c%N,c/N|0,rad*1.15+2.2]); } };
      /* the sea along one side of the land */
      const coast=()=>{ const side=R()*4|0, D=N*(.13+R()*.1); for (let y=0;y<N;y++) for (let x=0;x<N;x++) { const e=side===0?x:side===1?y:side===2?N-1-x:N-1-y; if (e<D*(.45+lie[y*N+x]*.65)&&home(x,y)>14.5) set(x,y,1); } };
      const sea=(lo2,hi2)=>{ let best=null,bv=-1; for (let t=0;t<50;t++) { const x=N*(.12+R()*.76), y=N*(.12+R()*.76), d=home(x,y), v=Math.min(d,N*.3)+R()*N*.12; if (v>bv) { bv=v; best=[x,y,d]; } } const [x,y,d]=best, r=Math.min(N*(lo2+R()*(hi2-lo2)),Math.max(N*.13,d-9)), isle=r>17&&R()<.6?.3+R()*.12:0; lake(x,y,r,isle,14); if (isle) treasure.push([Math.round(x),Math.round(y)]); };
      const W0=2.6+N*.0125, one=(sh)=>river(sh,W0*(.85+R()*.4),1), kinds={river:()=>one(.3),fork:()=>{ one(.2); one(.9); },sea:()=>{ sea(.22,.32); if (R()<.6) one(.7); },coast:()=>{ coast(); if (R()<.7) one(.4); },twins:()=>{ sea(.15,.22); sea(.15,.22); if (R()<.6) one(.4); },valley:()=>{ one(.3); sea(.14,.2); }};
      const L={rivers:['fork','fork','valley','river'],lakes:['sea','twins','valley'],mountains:['river','valley','sea','fork']}[map]||['river','fork','sea','coast','twins','valley']; kinds[L[R()*L.length|0]]();
      for (let t=0,n=wet();n<goal&&t<60;t++) { const x=N*(.05+R()*.9), y=N*(.05+R()*.9), d=home(x,y), hc=13.5+R()*N*.05, r=Math.min(N*(.075+R()*.11),(d-hc)*1.05); if (r<Math.max(5.5,N*.04)) continue; lake(x,y,r,0,hc); n=wet(); } };
    if (!isles) bigWater();
    for (const h of homes) { let best=null,bv=1e9; for (let t=0;t<70;t++) { const [ax,ay]=ring(R), D=18.5+(isles?R()*2:R()*(2+R()*N*.15)), x=h[0]+1+ax*D, y=h[1]+1+ay*D; if (!inside(x,y,5)) continue; const other=homes.some(q=>q!==h&&hypot(x-q[0]-1,y-q[1]-1)<17); let wet=0; for (let k=0;k<8;k++) if (s.terr[Math.round(y+DY[k]*3)*N+Math.round(x+DX[k]*3)]===1) wet++; const v=lie[Math.round(y)*N+Math.round(x)]-wet*.12+(other?3:0); if (v<bv) { bv=v; best=[Math.round(x),Math.round(y)]; } } if (best) quay.push(best); }
    const fords2=[], done=quay.slice(0,1), rest=quay.slice(1); while (rest.length) { let k=0,m=0,bd=1e9; done.forEach((a,i)=>rest.forEach((b,j)=>{ const d=hypot(a[0]-b[0],a[1]-b[1]); if (d<bd) { bd=d; k=i; m=j; } })); const way=course(done[k],rest[m]); let run=0, next=N*.1+R()*N*.06; const old=way.map(c=>s.terr[c]===1); way.forEach((c,i)=>{ dig(c%N,c/N|0,wide); run++; if (run>=next&&!old[i]&&way.length-i>7&&i>7) { fords2.push([c%N,c/N|0]); next+=Math.min(N*.24,60); } }); done.push(rest.splice(m,1)[0]); }
    for (const q of quay) { dig(q[0],q[1],5.2+wide*.25); for (let j=-10;j<=10;j++) for (let i=-10;i<=10;i++) if (inside(q[0]+i,q[1]+j,1)&&hypot(i,j)<10&&s.terr[(q[1]+j)*N+q[0]+i]===2) set(q[0]+i,q[1]+j,0); } landing.push(...quay);
    // any large lake left on its own is joined to the rest, so that ships can sail everywhere
    if (!isles) for (let t=0;t<6;t++) { const Z=new Uint8Array(NN), q=[], from=quay[0][1]*N+quay[0][0], fill=a=>{ let n=0; Z[a]=1; q.push(a); while (q.length) { const c=q.pop(); n++; for (let k=0;k<4;k++) { const x=c%N+DX[k], y=(c/N|0)+DY[k], j=y*N+x; if (inside(x,y,0)&&!Z[j]&&s.terr[j]===1) { Z[j]=1; q.push(j); } } } return n; }; fill(from); let lone=-1, big=140; for (let i=0;i<NN;i++) if (s.terr[i]===1&&!Z[i]) { const n=fill(i); if (n>big) { big=n; lone=i; } } if (lone<0) break; const x0=clamp(lone%N,4,N-5), y0=clamp(lone/N|0,4,N-5), way=course([x0,y0],quay[t%quay.length]); let run=0; way.forEach((c,i)=>{ const dry=s.terr[c]!==1; dig(c%N,c/N|0,wide*.8); if (dry&&++run%26===12) fords2.push([c%N,c/N|0]); }); }
    if (!isles) fords.push(...fords2.map(f=>[f[0],f[1],wide+1.7])); else for (const q of quay) dig(q[0],q[1],6);
    // creeks: narrow streams that wander down to the big water, with a few shallow spots
    if (!isles) for (let k=0,n=Math.round(area*(CREEK[map]||.6)),t=0;k<n&&t<n*12;t++) { const x=6+R()*(N-12)|0,y=6+R()*(N-12)|0; if (home(x,y)<16||s.terr[y*N+x]) continue; let to=null,bd=48; for (let g=0;g<160;g++) { const a=R()*NN|0; if (s.terr[a]!==1) continue; const d=hypot(a%N-x,(a/N|0)-y); if (d<bd&&d>13) { bd=d; to=[a%N,a/N|0]; } } if (!to) continue; const way=course([x,y],to); let run=0; for (const c of way) { if (s.terr[c]===1&&run>3) break; run++; dig(c%N,c/N|0,run<4?.6:.95+Math.min(.5,run*.02)); if (run%2) fords.push([c%N,c/N|0,1.7]); } k++; } }
  for (const [x,y,big] of fords) { const e=big||3.1; const E=Math.ceil(e); for (let j=-E;j<=E;j++) for (let i=-E;i<=E;i++) { const a=Math.round(x)+i,b=Math.round(y)+j; if (inside(a,b,1)&&hypot(a-x,b-y)<=e) { const t=s.terr[b*N+a]; if (t===1) ice.push(b*N+a); else if (t===2) set(a,b,0); } } }
  // the separate lands, numbered: towns may lie on different shores, but each needs room to grow and a way down to the shared water
  const door=h=>(h[1]+(h[1]>N/2?-2:4))*N+h[0]+1, Lz=new Int32Array(NN), Ls=[0]; { const q=[]; for (let i=0;i<NN;i++) if (!Lz[i]&&(s.terr[i]===0||s.terr[i]===3)) { const id=Ls.length; Ls.push(0); Lz[i]=id; q.push(i); while (q.length) { const c=q.pop(); Ls[id]++; for (let k=0;k<4;k++) { const x=c%N+DX[k], y=(c/N|0)+DY[k], j=y*N+x; if (inside(x,y,0)&&!Lz[j]&&(s.terr[j]===0||s.terr[j]===3)) { Lz[j]=id; q.push(j); } } } }
    if (tries<60) { const Z=new Uint8Array(NN), from=landing[0]?landing[0][1]*N+landing[0][0]:0; Z[from]=1; q.push(from); while (q.length) { const c=q.pop(); for (let k=0;k<4;k++) { const x=c%N+DX[k], y=(c/N|0)+DY[k], j=y*N+x; if (inside(x,y,0)&&!Z[j]&&(s.terr[j]===1||s.terr[j]===3)) { Z[j]=1; q.push(j); } } }
      const far=isles?19:22+N*.16; for (const h of homes) { const z=Lz[door(h)]; if (!z||(!isles&&Ls[z]<Math.min(9000,NN*(count>3?.05:.075)))) { s.bad=1; break; } let n=0; for (let y=2;y<N-2;y++) for (let x=2;x<N-2;x++) { const i=y*N+x; if (s.terr[i]===1&&Z[i]&&hypot(x-h[0]-1,y-h[1]-1)<=far&&(isles||Lz[i-1]===z||Lz[i+1]===z||Lz[i-N]===z||Lz[i+N]===z)) n++; } if (n<(isles?22:9)) { s.bad=1; break; } } } if (s.bad) return s; }
  // forests
  let dry=0; for (let i=0;i<NN;i++) if (!s.terr[i]) dry++; top(wood,isles?pF:pF*Math.min(1,.15+dry/NN),(x,y,i)=>!s.terr[i]&&inside(x,y,1)&&home(x,y)>10.5&&!treasure.some(q=>hypot(q[0]-x,q[1]-y)<4.5),(x,y)=>node(x,y,1));
  const free=(x,y,m)=>inside(x,y,1)&&!s.terr[y*N+x]&&!s.res[y*N+x]&&home(x,y)>m;
  const blob=(cx,cy,n,k,m)=>{ const e=[[cx|0,cy|0]]; let g=0; while (n>0&&e.length&&g++<900) { const j=R()*e.length|0, [x,y]=e[j]; e.splice(j,1); if (!free(x,y,m)) continue; node(x,y,k); n--; for (let q=0;q<4;q++) e.push([x+DX[q],y+DY[q]]); } };
  const KIT=[[5,-5,5,2,4],[-6,-4,4,3,4],[5,7,6,4,4],[-8,3,20,1,5],[9,3,20,1,5],[-2,-10,22,1,5]];   // berries, gold, stone, three woods
  for (const [hx,hy] of homes) { const q=R()*4|0, m=R()<.5?-1:1; for (const [a,b,n,k,far] of KIT) { let x=a*m,y=b; for (let i=0;i<q;i++) [x,y]=[-y,x]; let left=n; const e=[[hx+1+x,hy+1+y]]; for (let g=0;left>0&&e.length&&g<900;g++) { const c=R()*e.length|0,[u,v]=e[c]; e.splice(c,1); if (!inside(u,v,1)||s.terr[v*N+u]||s.res[v*N+u]||home(u,v)<=far) continue; node(u,v,k); left--; for (let i=0;i<4;i++) e.push([u+DX[i],v+DY[i]]); } } }
  // trails: the easiest way between the players is opened through the trees
  const walk=from=>{ const d=new Float64Array(NN).fill(1e9), pr=new Int32Array(NN).fill(-1); heapI.length=heapF.length=0; d[from]=0; hpush(from,0); while (heapI.length) { const f=heapF[0], c=hpop(); if (f>d[c]) continue; const cx=c%N, cy=c/N|0; for (let q=0;q<8;q++) { const x=cx+DX[q],y=cy+DY[q]; if (!inside(x,y,0)) continue; const i=y*N+x,t=s.terr[i], no=j=>s.terr[j]===2||(s.terr[j]===1&&!isles); if (no(i)||(q>3&&(no(cy*N+x)||no(y*N+cx)))) continue; const v=f+(q>3?14:10)*(s.res[i]===1?3.2:s.res[i]?6:1); if (v<d[i]) { d[i]=v; pr[i]=c; hpush(i,v); } } } return {d,pr}; };
  const A=walk(door(homes[0])); for (const h of homes.slice(1)) { let c=door(h); if (A.d[c]>=1e9) { if (isles) { s.bad=1; break; } continue; } while (c>=0) { const x=c%N,y=c/N|0; for (let j=-1;j<=1;j++) for (let i=-1;i<=1;i++) if (inside(x+i,y+j,0)&&s.res[(y+j)*N+x+i]===1) { const o=(y+j)*N+x+i; s.res[o]=0; s.amt[o]=0; } c=A.pr[c]; } }
  // mines and berries across the land, always somewhere that can be walked to
  const lode=(k,n,h,far)=>{ for (let t=0;t<90;t++) { let x,y; if (h) { const [a,b]=ring(R), D=15+R()*(far-15); x=Math.round(h[0]+1+a*D); y=Math.round(h[1]+1+b*D); } else { x=3+R()*(N-6)|0; y=3+R()*(N-6)|0; } if (!inside(x,y,3)||home(x,y)<14||(h&&hypot(x-h[0]-1,y-h[1]-1)>home(x,y)+.01)||!free(x,y,14)||(isles?A.d[y*N+x]>=1e9:h?Lz[y*N+x]!==Lz[door(h)]:Ls[Lz[y*N+x]]<90)) continue; let near=false; for (let j=-6;j<=6&&!near;j++) for (let i=-6;i<=6;i++) if (inside(x+i,y+j,0)&&s.res[(y+j)*N+x+i]>1) { near=true; break; } if (near) continue; blob(x,y,n,k,12); return; } };
  // each settlement gets its own share close by, and the rest lies anywhere
  for (const [k,rate] of [[3,4.6*rich],[4,4.6*rich],[2,2.8]]) { const all=Math.max(count,Math.round(area*rate)), own=Math.max(1,Math.min(3,Math.round(all*.6/count))); for (let i=0;i<own;i++) for (const h of homes) lode(k,5,h,Math.min(32,18+N*.1+i*3)); for (let i=own*count;i<all;i++) lode(k,5,null,0); }
  // loose boulders and small outcrops, scattered everywhere
  for (let i=0,n=Math.round(area*6.5);i<n;i++) lode(4,1+(R()*3|0),null,0);
  // islands in the great lakes hide gold and stone
  for (const [x,y] of treasure) { blob(x,y,8,3,12); blob(x+3,y+2,7,4,12); }
  // landings: no trees along the shore beside each town, so there is always room for a dock
  for (const [a,b] of landing) for (let j=-11;j<=11;j++) for (let i=-11;i<=11;i++) { const x=a+i,y=b+j; if (!inside(x,y,3)||hypot(i,j)>11||s.res[y*N+x]!==1) continue; let wet=false; for (let v=-3;v<=3&&!wet;v++) for (let u=-3;u<=3;u++) if (s.terr[(y+v)*N+x+u]===1) { wet=true; break; } if (wet) { s.res[y*N+x]=0; s.amt[y*N+x]=0; } }
  s.ice=isles?[]:[...new Set(ice)].filter(i=>s.terr[i]===1).sort((a,b)=>a-b);
  // shoals of fish, some within reach of the shore
  const sea=[]; for (let y=1;y<N-1;y++) for (let x=1;x<N-1;x++) if (s.terr[y*N+x]===1) { let n=0; for (let q=0;q<8;q++) if (s.terr[(y+DY[q])*N+x+DX[q]]===1) n++; if (n>=5) sea.push([x,y]); }
  for (let c=0,want=Math.round(Math.min(sea.length/38,30+sea.length/85)),t=0;c<want&&t<want*14;t++) { const [x,y]=sea[R()*sea.length|0]; let near=0; for (let j=-3;j<=3;j++) for (let i=-3;i<=3;i++) if (inside(x+i,y+j,0)&&s.res[(y+j)*N+x+i]===5) near++; if (near||ice.includes(y*N+x)) continue; node(x,y,5); for (let q=0;q<2;q++) { const k=R()*8|0,a=x+DX[k],b=y+DY[k]; if (inside(a,b,1)&&s.terr[b*N+a]===1&&!s.res[b*N+a]&&!ice.includes(b*N+a)) node(a,b,5); } c++; }
  return s;
}
/* maps are mostly long stretches of the same thing: store them as runs to keep saves and network messages small */
const runs = a => { const o=[]; for (let i=0;i<a.length;) { let j=i+1; while (j<a.length&&a[j]===a[i]) j++; o.push(a[i],j-i); i=j; } return o; }, unrun = o => { const a=[]; for (let i=0;i<o.length;i+=2) for (let k=0;k<o[i+1];k++) a.push(o[i]); return a; };
const LONG = ['terr','res','amt','occ','road'];
const pack = s => { const o={...s,packed:1}; for (const k of LONG) if (s[k]) o[k]=runs(s[k]); return o; };
const unpack = s => { if (!s.packed) return s; const o={...s}; delete o.packed; for (const k of LONG) if (s[k]) o[k]=unrun(s[k]); return o; };
/* checks an order that came over the network; returns a safe copy or null */
function clean(c, p) {
  if (!c||typeof c!=='object') return null; const o={p}, num=v=>typeof v==='number'&&isFinite(v), int=v=>Number.isInteger(v)&&v>=0&&v<1e7;
  if (!['move','target','gather','board','unload','enter','leave','edict','decree','auto','stance','shop','build','wall','train','cancel','rally','stop','raze','trade','quit','form','lock','turn','man','down','power'].includes(c.t)) return null; o.t=c.t;
  if (c.ids!==undefined) { if (!Array.isArray(c.ids)||c.ids.length>POPMAX||!c.ids.every(int)) return null; o.ids=[...new Set(c.ids)]; }
  for (const k of ['x','y']) if (c[k]!==undefined) { if (!num(c[k])) return null; o[k]=clamp(c[k],0,N); }
  if (num(c.fx)&&num(c.fy)&&(c.fx||c.fy)) { o.fx=clamp(c.fx,-1,1); o.fy=clamp(c.fy,-1,1); }
  for (const k of ['id','i','r']) if (c[k]!==undefined) { if (!int(c[k])) return null; o[k]=c[k]; }
  if (o.i!==undefined&&o.i>=N*N) return null; if (c.a) o.a=1; if (c.v) o.v=1; if (c.q===1||c.q===2||c.q===3) o.q=c.q; if (has(FORMS,c.f)) o.f=c.f; if (c.d==='sell'||c.d==='buy') o.d=c.d;
  if (c.u!==undefined) { if (!has(U,c.u)&&!has(X,c.u)) return null; o.u=c.u; } if (c.b!==undefined) { if (!has(B,c.b)) return null; o.b=c.b; } if (c.e!==undefined) { if (!has(ED,c.e)&&!has(SHOP,c.e)) return null; o.e=c.e; }
  if (c.tiles!==undefined) { if (!Array.isArray(c.tiles)||c.tiles.length>40||!c.tiles.every(v=>int(v)&&v<N*N)) return null; o.tiles=c.tiles.slice(); }
  if (c.t==='train'&&!o.u||c.t==='build'&&!o.b) return null; return o;
}
const badge=(g,x,y,r,k,ex,clock)=>{ const c=['#4a9be8','#8fd8ff','#ff9a3c'][k-1], full=ex>=100; g.save(); g.lineWidth=2; g.fillStyle='#fbf6ea'; g.strokeStyle=full&&clock%1<.5?'#e0433c':'#2b2420'; g.beginPath(); g.arc(x,y,r,0,7); g.fill(); g.save(); g.clip(); g.fillStyle=full?'#ff8f84':c; const h=2*r*Math.min(1,ex/100); g.globalAlpha=.75; g.fillRect(x-r,y+r-h,2*r,h); g.restore(); g.stroke(); g.strokeStyle=g.fillStyle='#2b2420'; g.lineWidth=1.5; const q=r*.55; g.beginPath(); if (k===1) { g.moveTo(x,y-q*1.1); g.quadraticCurveTo(x+q*1.1,y+q*.3,x,y+q); g.quadraticCurveTo(x-q*1.1,y+q*.3,x,y-q*1.1); g.fill(); } else if (k===2) { for (const [a,b] of [[1,0],[.5,.87],[-.5,.87]]) { g.moveTo(x-a*q,y-b*q); g.lineTo(x+a*q,y+b*q); } g.stroke(); } else { g.arc(x,y,q*.5,0,7); g.fill(); for (let i=0;i<8;i++) { const a=i*.785; g.moveTo(x+Math.cos(a)*q*.75,y+Math.sin(a)*q*.75); g.lineTo(x+Math.cos(a)*q*1.15,y+Math.sin(a)*q*1.15); } g.stroke(); } g.restore(); };
const pk=P=>P.alt?{}:KD[P.kd];
const api={PACE,ED,EDK,ALT,SHOP,STANCE,STANCED,WALLM,badge,CAMP,HARM,DAY,SEASON,SPELL,POWER,HERO,RANKS,SURV,pack,unpack,DT,AT,MULT,matOf,FORMS,isBow,mil,ship,World,KD,MAPS,SIZES,MAXN,get N(){return N;},clean,U,B,X,AGES,DIFF,TPS,POPMAX,RES_OF};
if (typeof module!=='undefined'&&module.exports) module.exports=api; else root.Sim=api;
})(typeof self!=='undefined'?self:this);
