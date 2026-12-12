'use strict';
/* =========================================================================
   LLR — LOSTED LOVE REINCARNAGE
   Endless journey: rescue the kidnapped love from monsters.
   ========================================================================= */

// ---------------- Helpers ----------------
const $ = id => document.getElementById(id);
const clamp = (v,a,b)=>v<a?a:v>b?b:v;
const lerp = (a,b,t)=>a+(b-a)*t;
const rand = (a,b)=>a+Math.random()*(b-a);
const randInt = (a,b)=>Math.floor(rand(a,b+1));
const TAU = Math.PI*2;
const fmt = n=>Math.floor(n).toLocaleString('en-IN');
function heartPath(ctx,x,y,s){
  ctx.beginPath();
  ctx.moveTo(x,y+s*0.32);
  ctx.bezierCurveTo(x-s*0.62,y-s*0.32,x-s*1.05,y+s*0.1,x,y+s*0.95);
  ctx.bezierCurveTo(x+s*1.05,y+s*0.1,x+s*0.62,y-s*0.32,x,y+s*0.32);
  ctx.closePath();
}

// ---------------- DOM / canvas ----------------
const cvs = $('game'), ctx = cvs.getContext('2d');
const W = 960, H = 540;
cvs.width = W; cvs.height = H;

// ---------------- Audio ----------------
let AC = null, masterGain = null, muted = false;
function audioInit(){
  if (AC) { if(AC.state==='suspended') AC.resume(); return; }
  try{
    AC = new (window.AudioContext||window.webkitAudioContext)();
    masterGain = AC.createGain(); masterGain.gain.value = 0.45; masterGain.connect(AC.destination);
  }catch(e){ AC = null; }
}
function tone(freq, dur, type, vol, slide, delay){
  if(!AC || muted) return;
  type = type||'sine'; vol = vol||0.35; slide = slide||0; delay = delay||0;
  const t = AC.currentTime + delay;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(28,freq+slide), t+dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t+0.014);
  g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
  o.connect(g); g.connect(masterGain);
  o.start(t); o.stop(t+dur+0.05);
}
function noiseBurst(dur, vol, freq, delay){
  if(!AC || muted) return;
  dur = dur||0.18; vol = vol||0.25; freq = freq||1200; delay = delay||0;
  const t = AC.currentTime + delay;
  const len = Math.max(1, Math.floor(AC.sampleRate*dur));
  const buf = AC.createBuffer(1,len,AC.sampleRate);
  const d = buf.getChannelData(0);
  for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*(1-i/len);
  const src = AC.createBufferSource(); src.buffer=buf;
  const f = AC.createBiquadFilter(); f.type='bandpass'; f.frequency.value=freq; f.Q.value=0.8;
  const g = AC.createGain(); g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  src.connect(f); f.connect(g); g.connect(masterGain); src.start(t);
}
const SFX = {
  jump(){ tone(340,0.22,'square',0.22,380); },
  djump(){ tone(480,0.18,'square',0.2,380); },
  dash(){ noiseBurst(0.16,0.2,2400); tone(230,0.14,'sawtooth',0.12,480); },
  attack(){ noiseBurst(0.1,0.24,1800); tone(680,0.09,'square',0.15,-240); },
  hit(){ noiseBurst(0.14,0.28,800); tone(155,0.14,'square',0.22,-80); },
  hurt(){ tone(195,0.32,'sawtooth',0.28,-140); noiseBurst(0.2,0.18,480); },
  shard(){ tone(880,0.12,'sine',0.24,320); tone(1320,0.16,'sine',0.16,220,0.06); },
  levelup(){ [523,659,784,1046].forEach((f,i)=>tone(f,0.24,'triangle',0.26,0,i*0.11)); },
  power(){ tone(392,0.3,'triangle',0.24,392); noiseBurst(0.24,0.18,3200,0.08); tone(1568,0.5,'sine',0.13,392,0.2); },
  freeze(){ tone(1150,0.4,'sine',0.16,-700); tone(1750,0.5,'sine',0.1,-900,0.08); },
  meteor(){ tone(880,0.5,'sawtooth',0.18,-720); noiseBurst(0.5,0.3,420,0.16); },
  bossRoar(){ tone(90,0.85,'sawtooth',0.36,-40); noiseBurst(0.8,0.28,230); },
  bossHit(){ noiseBurst(0.18,0.28,640); tone(128,0.22,'square',0.24,-60); },
  bossDie(){ [440,330,247,165,98].forEach((f,i)=>tone(f,0.5,'sawtooth',0.28,-30,i*0.15)); noiseBurst(1.1,0.36,300,0.4); },
  rescue(){ [523,659,784,1046,1318,1568].forEach((f,i)=>tone(f,0.4,'triangle',0.24,0,i*0.12)); },
  death(){ [392,330,262,196,131].forEach((f,i)=>tone(f,0.4,'sawtooth',0.22,-20,i*0.15)); },
  victory(){ [523,659,784,1046,1318,1568,2093].forEach((f,i)=>tone(f,0.45,'triangle',0.28,0,i*0.13)); },
  click(){ tone(660,0.07,'square',0.14,180); },
};

// ---------------- Save ----------------
const SAVE_KEY = 'llr_save_v1';
let save = { runs:0, bestDist:0, bestScore:0, totalHearts:0, rescues:0, muted:false, tutorialSeen:false, everRescued:false };
try{
  const raw = localStorage.getItem(SAVE_KEY);
  if(raw) save = Object.assign(save, JSON.parse(raw));
}catch(e){}
muted = !!save.muted;
function persist(){ try{ localStorage.setItem(SAVE_KEY, JSON.stringify(save)); }catch(e){} }

// ---------------- Assets ----------------
function loadImg(src){
  const img = new Image(); img.src = src; img.loaded = false;
  img.onload = ()=>{ img.loaded = true; };
  return img;
}
const assets = {
  hero:   loadImg('sprites/hero.png'),
  heroine:loadImg('sprites/heroine.png'),
  enemy:  loadImg('sprites/enemy.png'),
  boss:   loadImg('sprites/boss.png'),
  bgForest: loadImg('assets/opt/bg-forest.jpg'),
  bgCastle: loadImg('assets/opt/bg-castle.jpg'),
  bgVolcano: loadImg('assets/opt/bg-volcano.jpg'),
};
setTimeout(()=>{ for(const k in assets) assets[k].loaded = assets[k].loaded; }, 0); // no-op guard

// ---------------- Input ----------------
const keys = {};
const pressed = new Set();
function consumePressed(code){ if(pressed.has(code)){ pressed.delete(code); return true; } return false; }
const GAME_KEYS = ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','KeyA','KeyD','KeyW','KeyJ','KeyK','KeyL','KeyP','KeyM','Enter'];
window.addEventListener('keydown', e=>{
  if(GAME_KEYS.includes(e.code)) e.preventDefault();
  if(!e.repeat) pressed.add(e.code);
  keys[e.code] = true;
  audioInit();
  if(e.code==='KeyM') toggleMute();
  if(e.code==='KeyP'){ if(state==='playing') pauseGame(); else if(state==='paused') resumeGame(); }
  if(e.code==='Enter'){
    if(state==='menu' || state==='howto') startGame();
    else if(state==='gameover') startGame();
    else if(state==='victory') continueEndless();
  }
});
window.addEventListener('keyup', e=>{ keys[e.code] = false; });
window.addEventListener('pointerdown', ()=>audioInit());

// Touch buttons
function bindTouch(id, code){
  const el = $(id); if(!el) return;
  const down = e=>{ e.preventDefault(); audioInit(); if(!keys[code]) pressed.add(code); keys[code]=true; };
  const up = e=>{ e.preventDefault(); keys[code]=false; };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('pointerleave', up);
}
bindTouch('t-left','ArrowLeft'); bindTouch('t-right','ArrowRight');
bindTouch('t-jump','Space'); bindTouch('t-atk','KeyJ'); bindTouch('t-spec','KeyK');

// ---------------- Constants ----------------
const GRAV = 0.62;
const PLAYER_SPEED = 0.46, PLAYER_MAX = 4.6;
const JUMP_VY = -13.4, DASH_SPEED = 13, DASH_TIME = 0.22, DASH_CD = 1.1;
const METER_PX = 55;
const BOSS_EVERY = 1000;
const ZONES = [
  { name:'FOREST',  bg:'bgForest',  top:'#173d26', bot:'#0b2418' },
  { name:'CASTLE',  bg:'bgCastle',  top:'#241a4d', bot:'#120a26' },
  { name:'VOLCANO', bg:'bgVolcano', top:'#4d1d12', bot:'#200a06' },
];
const POWER_POOL = [
  { id:'heartpulse', ic:'❤️', name:'Heart Pulse',    desc:'Explode outward — 70 dmg to everything on screen', cd:6 },
  { id:'meteor',     ic:'☄️', name:'Meteor Call',     desc:'Meteors rain on 3 nearest targets — 55 dmg each', cd:9 },
  { id:'inferno',    ic:'🔥', name:'Inferno',         desc:'6s: +60% attack speed & +30% damage, fire trail', cd:14 },
  { id:'freeze',     ic:'❄️', name:'Frost Freeze',    desc:'Freeze all enemies for 4s (boss 2.6s)', cd:10 },
  { id:'magnet',     ic:'🧲', name:'Magnet Soul',     desc:'5s: shards fly to you & +50% shard XP', cd:8 },
  { id:'chain',      ic:'⚡', name:'Chain Lightning', desc:'Strike nearest enemy for 55 dmg, chain to boss', cd:7 },
  { id:'heal',       ic:'🩹', name:'Miracle Mend',    desc:'Restore 45 HP instantly', cd:12 },
];
const POWERS = Object.fromEntries(POWER_POOL.map(p=>[p.id,p]));

// ---------------- State ----------------
let state = 'menu';
let howtoFromMenu = false;
let player, platforms, enemies, shards, boss, projectiles, meteors, particles, texts, effectBand, rescueBanner;
let camX = 0, shake = 0, shakeT = 0, flashA = 0;
let score = 0, hearts = 0, dist = 0, timeSec = 0;
let zone = 0, nextBossMeter = 1000, arenaGenMeter = 1000, nextBossMeterStart = 1000;
let tutorialStep = 0, tutorialT = 0;
let runBossCount = 0;
let bossHudCache = null;
let lastFrame = 0, acc = 0;
const TUTORIAL_STEPS = [
  { t:0.6,  msg:'⬅ ➡  — Move!' },
  { t:3.2,  msg:'⬆ / SPACE — Jump (press twice!)' },
  { t:6.4,  msg:'J — Attack! ⚔' },
  { t:9.6,  msg:'L — Dash / K — Power!' },
];

// ---------------- Reset / generation ----------------
function resetGame(countRun=true){
  if(countRun) save.runs = (save.runs||0) + 1;
  player = {
    x: 120, y: 300, w: 62, h: 86, vx:0, vy:0,
    facing:1, hp:100, maxHp:100, xp:0, level:1, xpNeed:60,
    jumps:0, onGround:false, attackT:0, attackCd:0,
    dashT:0, dashCd:0, hurtT:0, invulnT:0,
    powerId:null, powerCd:0, powerT:0, regenT:0, struck:false, safeX:null, safeY:null,
    dead:false,
  };
  platforms = []; enemies = []; shards = []; boss = null; projectiles = []; meteors = []; particles = []; texts = []; effectBand = null; rescueBanner = null;
  camX = 0; shake = 0; shakeT = 0; flashA = 0;
  score = 0; hearts = 0; dist = 0; timeSec = 0; zone = 0;
  nextBossMeter = 1000; arenaGenMeter = 1000; nextBossMeterStart = 1000;
  tutorialStep = 0; tutorialT = 0; runBossCount = 0; bossHudCache = null;
  GEN.nextX = 480; GEN.section = 0;
  platforms.push({ x:-80, y:430, w:580, h:130, spikes:false, ground:true });
  ensureWorld(W + 1100);
  persist();
}

const GEN = { nextX: 480 };
function inArenaRange(x){
  for(let m = arenaGenMeter; m <= arenaGenMeter + 2000; m += 1000){
    const cx = m * METER_PX;
    if(x > cx - 470 && x < cx + 470) return true;
  }
  return false;
}
function difficulty(){
  const m = dist;
  return {
    gap: clamp(75 + m*0.09, 75, 175),
    spikeChance: clamp(0.06 + m*0.00007, 0.06, 0.30),
    enemyChance: clamp(0.40 + m*0.00024, 0.40, 0.8),
    floatChance: 0.38,
    heightVar: clamp(28 + m*0.02, 28, 85),
  };
}
function ensureBossArena(uptoX){
  while(arenaGenMeter * METER_PX < uptoX){
    const cx = arenaGenMeter * METER_PX;
    platforms.push({ x: cx-450, y:430, w:900, h:130, spikes:false, ground:true, boss:true });
    arenaGenMeter += 1000;
  }
}
function ensureWorld(uptoX){
  ensureBossArena(uptoX);
  let guard = 0;
  while(GEN.nextX < uptoX && guard++ < 500){
    const d = difficulty();
    const gap = rand(d.gap*0.75, d.gap*1.35);
    const w = rand(260, 520);
    const x = GEN.nextX + gap;
    const y = clamp(430 + rand(-d.heightVar, d.heightVar), 350, 470);
    // arena range? skip past it
    let arenaEnd = null;
    for(let m = arenaGenMeter; m <= arenaGenMeter + 2000; m += 1000){
      const cx = m * METER_PX;
      if(x + w > cx - 470 && x < cx + 470){ arenaEnd = cx + 470; break; }
    }
    if(arenaEnd !== null){
      GEN.nextX = arenaEnd + rand(50,110);
      continue;
    }
    const p = { x, y, w, h:130, spikes:false, ground:true };
    p.spikes = Math.random() < d.spikeChance;
    if(p.spikes){ p.spikeX = p.x + rand(70, Math.max(90, p.w-150)); p.spikeW = rand(70, 120); }
    platforms.push(p);

    if(Math.random() < d.floatChance){
      const fw = rand(140, 220);
      const fy = clamp(p.y - rand(110, 170), 140, p.y-100);
      const fx = p.x + rand(40, Math.max(60, p.w - fw - 40));
      platforms.push({ x: fx, y: fy, w: fw, h: 60, spikes:false, ground:false });
      const sx = p.x + p.w/2;
      for(let i=0;i<3;i++){
        shards.push({ x: sx - 52 + i*52, y: fy - 60 - Math.abs(i-1)*26, t: Math.random()*TAU, taken:false });
      }
    } else if(Math.random() < 0.42){
      const sx = p.x + p.w + gap/2;
      for(let i=0;i<3;i++){
        shards.push({ x: sx - 48 + i*48, y: p.y - 92 - Math.abs(i-1)*30, t: Math.random()*TAU, taken:false });
      }
    }

    if(Math.random() < d.enemyChance){
      const n = Math.random() < 0.35 ? 2 : 1;
      for(let i=0;i<n;i++){
        const ex = p.x + rand(60, Math.max(80, p.w-60));
        enemies.push({
          x: ex, y: p.y - 58, w: 46, h: 58, vx:0, hp: 60, maxHp:60, dir: Math.random()<0.5?-1:1,
          attackT:0, attackCd:0, freezeT:0, flashT:0, hurtFlash:0, knockT:0, knockX:0,
          dead:false, walkP: Math.random()*TAU, struck:false,
        });
      }
    }
    GEN.nextX = x + w;
  }
  // cull behind
  const cull = camX - 800;
  platforms = platforms.filter(p=>p.x + p.w > cull);
  enemies = enemies.filter(e=>!e.dead && e.x > cull && e.x < camX + W + 1600);
  shards = shards.filter(s=>!s.taken && s.x > cull);
}

// ---------------- Powers ----------------
function pickPower(exclude){
  const pool = POWER_POOL.filter(p=>p.id!==exclude);
  const picks = [];
  const tmp = [...pool];
  while(picks.length<3 && tmp.length){
    picks.push(tmp.splice(randInt(0,tmp.length-1),1)[0]);
  }
  return picks;
}
function applyPower(id, silent){
  const p = POWERS[id]; if(!p) return;
  player.powerId = id; player.powerCd = 0;
}
function usePower(){
  if(!player.powerId || player.powerCd>0 || player.dead) return;
  const p = POWERS[player.powerId];
  const id = p.id;
  if(id==='heal'){
    if(player.hp >= player.maxHp) return;
    player.hp = Math.min(player.maxHp, player.hp + 45);
    floatText(player.x+player.w/2, player.y-14, '+45 HP', '#7dff8a');
    for(let i=0;i<14;i++) spawnHeartBurst(player.x+player.w/2, player.y+player.h/2, rand(1,3));
    SFX.power();
  } else if(id==='heartpulse'){
    SFX.power(); flashA = Math.max(flashA,0.32); shakeScreen(10);
    for(const e of enemies){ if(!e.dead && e.x>camX-40 && e.x<camX+W+40){ damageEnemy(e,70,'heartpulse'); } }
    if(boss && boss.state!=='dead' && boss.x>camX-260 && boss.x<camX+W+260){ damageBoss(70,'heartpulse'); }
    for(let i=0;i<24;i++) spawnHeartBurst(player.x+player.w/2, player.y+player.h/2, 1);
  } else if(id==='meteor'){
    SFX.meteor();
    const targets = [
      ...enemies.filter(e=>!e.dead && e.x>camX && e.x<camX+W),
      ...(boss && boss.state!=='dead' && boss.x>camX && boss.x<camX+W ? [boss] : []),
    ];
    targets.sort((a,b)=>Math.abs((a.x+a.w/2)-(player.x+player.w/2)) - Math.abs((b.x+b.w/2)-(player.x+player.w/2)));
    const top = targets.slice(0,3);
    if(top.length===0) top.push({ x: player.x+200, w:60, y: player.y+30, h:60 });
    top.forEach((t,i)=>{
      const tx = t.x + t.w/2, ty = t.y + t.h;
      meteors.push({ x: tx + rand(-50,50), y: -60 - i*140, tx, ty, delay: i*0.18 });
    });
  } else if(id==='inferno'){
    SFX.power(); player.powerT = 6;
    for(let i=0;i<16;i++) particles.push(mkParticle(player.x+rand(0,player.w), player.y+rand(0,player.h), rand(-2,2), rand(-3,-1), rand(22,44), '#ff9f1a','fire'));
  } else if(id==='freeze'){
    SFX.freeze();
    for(const e of enemies){ if(!e.dead && e.x>camX-60 && e.x<camX+W+60){ e.freezeT = 4; e.attackT = 0; } }
    if(boss && boss.state!=='dead') boss.freezeT = Math.max(boss.freezeT||0, 2.6);
    for(let i=0;i<20;i++) particles.push(mkParticle(player.x+rand(0,player.w), player.y+rand(0,player.h), rand(-1.5,1.5), rand(-2,0), rand(18,34), '#bfefff','ice'));
  } else if(id==='magnet'){
    SFX.power(); player.powerT = 5;
  } else if(id==='chain'){
    SFX.power();
    const targets = enemies.filter(e=>!e.dead && e.x>camX && e.x<camX+W);
    if(targets.length){
      targets.sort((a,b)=>Math.abs(a.x-player.x)-Math.abs(b.x-player.x));
      const t = targets[0];
      chainBolt(player.x+player.w/2, player.y+player.h/2, t.x+t.w/2, t.y+t.h/2);
      damageEnemy(t, 55, 'chain');
      if(boss && boss.state!=='dead' && boss.x>player.x){
        chainBolt(t.x+t.w/2, t.y+t.h/2, boss.x+boss.w/2, boss.y+boss.h/2);
        damageBoss(55, 'chain');
      }
    } else if(boss && boss.state!=='dead'){
      chainBolt(player.x+player.w/2, player.y+player.h/2, boss.x+boss.w/2, boss.y+boss.h/2);
      damageBoss(55, 'chain');
    }
  }
  player.powerCd = p.cd;
}
function chainBolt(x1,y1,x2,y2){
  const pts=[{x:x1,y:y1}];
  const segs=6;
  for(let i=1;i<segs;i++){
    const t=i/segs;
    pts.push({ x: lerp(x1,x2,t)+rand(-16,16), y: lerp(y1,y2,t)+rand(-16,16) });
  }
  pts.push({x:x2,y:y2});
  particles.push({ kind:'bolt', pts, life:0.28, t:0, max:0.28 });
}

// ---------------- Particles / texts ----------------
function mkParticle(x,y,vx,vy,life,color,kind){
  return { kind: kind||'spark', x,y,vx,vy, life:life, t:0, max:life, color:color, size: rand(3,6) };
}
function spawnHeartBurst(x,y,n){
  for(let i=0;i<n;i++){
    const a = rand(0,TAU), s = rand(1.2,4.6);
    particles.push({ kind:'heart', x, y, vx:Math.cos(a)*s, vy:Math.sin(a)*s - 1.2, life:rand(0.6,1.2), t:0, max:1.2, color:'#ff5d8f', size:rand(6,12) });
  }
}
function floatText(x,y,txt,color){ texts.push({x,y,txt,color:color||'#fff',life:1.1,t:0}); }
function shakeScreen(mag, dur){ shake = Math.max(shake, mag||8); shakeT = Math.max(shakeT, dur||0.4); }
function spawnSpark(x,y,color){
  const a = rand(0,TAU), s = rand(1.5,4.8);
  particles.push({ kind:'spark', x,y, vx:Math.cos(a)*s, vy:Math.sin(a)*s - 1, life:rand(0.3,0.7), t:0, max:0.7, color:color, size:rand(2,5) });
}
function spawnDust(x,y,n){
  for(let i=0;i<n;i++){
    particles.push({ kind:'dust', x:x+rand(-14,14), y:y+rand(-4,4), vx:rand(-1.6,1.6), vy:rand(-1.2,-0.2), life:rand(0.3,0.6), t:0, max:0.6, color:'#d9c9a8', size:rand(3,6) });
  }
}
function updateParticles(dt){
  for(const p of particles){
    p.t += dt;
    if(p.kind==='heart') p.vy += 0.09;
    if(p.kind==='spark'){ p.vx *= 0.96; p.vy += 0.08; }
    if(p.kind==='fire'){ p.vy -= 0.03; p.vx *= 0.95; }
    if(p.kind==='ice'){ p.vy += 0.02; }
    if(p.kind==='dust'){ p.vx *= 0.94; p.vy -= 0.01; }
    if(p.kind==='glow'){ p.vx *= 0.92; p.vy *= 0.92; }
    p.x += p.vx; p.y += p.vy;
  }
  particles = particles.filter(p=>p.t<p.max);
  for(const t of texts){ t.t += dt; t.y -= 34*dt; }
  texts = texts.filter(t=>t.t<t.life);
}

// ---------------- Combat ----------------
function damageEnemy(e, dmg, src){
  if(e.dead) return;
  e.hp -= dmg; e.flashT = 0.16;
  floatText(e.x+e.w/2, e.y-14, Math.round(dmg)+'', '#fff');
  SFX.hit();
  for(let i=0;i<8;i++) spawnSpark(e.x+e.w/2, e.y+e.h/2, '#ffd166');
  if(e.hp<=0) killEnemy(e);
}
function killEnemy(e){
  e.dead = true;
  score += 30;
  gainXp(25);
  for(let i=0;i<12;i++) spawnSpark(e.x+e.w/2, e.y+e.h/2, '#ff6b9d');
  shakeScreen(4, 0.2);
  floatText(e.x+e.w/2, e.y-30, '+30', '#ff9ecf');
}
function damageBoss(dmg, src){
  if(!boss || boss.state==='dead') return;
  boss.hp -= dmg; boss.flashT = 0.18;
  floatText(boss.x+boss.w/2+rand(-30,30), boss.y-10, Math.round(dmg)+'', '#ffb3c2');
  SFX.bossHit();
  for(let i=0;i<10;i++) spawnSpark(boss.x+boss.w/2, boss.y+boss.h/2, '#ff2e63');
  shakeScreen(5, 0.25);
  if(boss.hp<=0) killBoss();
}
function killBoss(){
  boss.state = 'dead'; boss.deadT = 0;
  SFX.bossDie();
  shakeScreen(16, 0.9); flashA = 0.6;
  runBossCount++;
  save.rescues = (save.rescues||0) + 1;
  save.totalHearts = (save.totalHearts||0) + 10;
  save.bestScore = Math.max(save.bestScore||0, score);
  persist();
  for(let i=0;i<44;i++){
    const a = rand(0,TAU), s = rand(2,7);
    particles.push({ kind:'heart', x:boss.x+boss.w/2, y:boss.y+boss.h/2, vx:Math.cos(a)*s, vy:Math.sin(a)*s - 2, life:rand(0.9,1.8), t:0, max:1.8, color: Math.random()<0.5?'#ff5d8f':'#ffc93c', size:rand(7,14) });
  }
  score += 500;
  gainXp(160);
  floatText(boss.x+boss.w/2, boss.y-50, 'RESCUED +500', '#ffc93c');
  setTimeout(()=>{ SFX.rescue(); }, 350);
  if(!save.everRescued){
    save.everRescued = true; persist();
    triggerVictory();
  } else {
    rescueBanner = { text:'MIRA RESCUED!', sub:'Love beat monsters!', t:0, dur:3.2 };
  }
}
function gainXp(amount){
  const magnet = (player.powerId==='magnet' && player.powerT>0);
  player.xp += magnet ? Math.round(amount*1.5) : amount;
  if(player.xp >= player.xpNeed){
    player.xp -= player.xpNeed; player.level++;
    player.xpNeed = 60 + (player.level-1)*78;
    player.maxHp += 12; player.hp = Math.min(player.maxHp, player.hp + 40);
    SFX.levelup();
    triggerLevelUp();
  }
}
function triggerLevelUp(){
  state = 'levelup';
  const picks = pickPower(player.powerId);
  const box = $('power-choices'); box.innerHTML = '';
  $('lu-level').textContent = 'LEVEL ' + player.level;
  for(const p of picks){
    const div = document.createElement('div');
    div.className = 'power-card';
    div.innerHTML = '<div class="ic">'+p.ic+'</div><h3>'+p.name+'</h3><p>'+p.desc+'</p><div style="margin-top:8px;font-size:11px;color:#9a9ac0">Cooldown '+p.cd+'s</div>';
    div.addEventListener('click', ()=>{ SFX.click(); applyPower(p.id); box.innerHTML=''; resumeGame(); });
    box.appendChild(div);
  }
  showScreen('levelup');
}

// ---------------- Screens ----------------
const screens = ['menu','howto','levelup','pause','gameover','victory'];
function hideAllScreens(){ for(const s of screens) $(s).classList.add('hidden'); }
function showScreen(name){
  for(const s of screens) $(s).classList.toggle('hidden', s!==name);
  $('hud').classList.toggle('hidden', name==='menu'||name==='howto'||name==='gameover'||name==='victory');
  $('touch').classList.toggle('hidden', state!=='playing');
}
function showNone(){
  hideAllScreens();
  $('hud').classList.remove('hidden');
  $('touch').classList.toggle('hidden', !(isMobile() && state==='playing'));
}
function isMobile(){ return window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window; }
function pauseGame(){ if(state!=='playing') return; state='paused'; showScreen('pause'); }
function resumeGame(){ if(state!=='levelup' && state!=='paused') return; state='playing'; showNone(); }
function quitToMenu(){
  state = 'menu';
  showScreen('menu');
  refreshMenuInfo();
}

// ---------------- Game flow ----------------
function startGame(){
  resetGame(true);
  state = 'playing';
  showNone();
  if(!save.tutorialSeen){
    howtoFromMenu = false;
    state = 'howto';
    showScreen('howto');
  } else {
    toast('Reach 1000m to face Rakshas Raj! ❤️', 3.0);
  }
  SFX.click();
}
function startPlayingAfterTutorial(){
  save.tutorialSeen = true; persist();
  state = 'playing'; showNone();
  toast('Reach 1000m to face Rakshas Raj! ❤️', 3.0);
}
function endGame(){
  state = 'gameover';
  SFX.death();
  save.bestDist = Math.max(save.bestDist||0, Math.floor(dist));
  save.bestScore = Math.max(save.bestScore||0, score);
  save.totalHearts = (save.totalHearts||0) + hearts;
  persist();
  const d = Math.floor(dist), s = score;
  $('go-stats').innerHTML =
    '<div>❤️ Hearts <b>'+fmt(s)+'</b></div>'+
    '<div>📏 Distance <b>'+fmt(d)+' m</b></div>'+
    '<div>⭐ Level <b>'+player.level+'</b></div>'+
    '<div>👑 Rescues <b>'+(save.rescues||0)+'</b></div>';
  setTimeout(()=>{ showScreen('gameover'); SFX.click(); }, 650);
}
function triggerVictory(){
  state = 'victory';
  SFX.victory();
  save.bestDist = Math.max(save.bestDist||0, Math.floor(dist));
  save.bestScore = Math.max(save.bestScore||0, score);
  save.totalHearts = (save.totalHearts||0) + hearts;
  persist();
  const d = Math.floor(dist), s = score;
  $('vic-stats').innerHTML =
    '<div>❤️ Hearts <b>'+fmt(s)+'</b></div>'+
    '<div>📏 Distance <b>'+fmt(d)+' m</b></div>'+
    '<div>⭐ Level <b>'+player.level+'</b></div>'+
    '<div>👑 Rescues <b>'+(save.rescues||0)+'</b></div>';
  showScreen('victory');
}
function continueEndless(){
  SFX.click();
  state = 'playing';
  showNone();
  toast('Endless journey — rescue more! ❤️', 2.6);
}
function toast(msg, dur){
  const t = $('toast');
  t.textContent = msg; t.style.opacity = 1;
  clearTimeout(toast._t);
  toast._t = setTimeout(()=>{ t.style.opacity = 0; }, (dur||2)*1000);
}
function refreshMenuInfo(){
  const el = $('save-info');
  if((save.runs||0)>0 || save.bestDist>0 || save.rescues>0){
    el.classList.remove('hidden');
    el.innerHTML = '🏆 Best: <b>'+fmt(save.bestDist||0)+'m</b> · ❤️ <b>'+fmt(save.totalHearts||0)+'</b> hearts · 👑 <b>'+(save.rescues||0)+'</b> rescues · '+(save.runs||0)+' journeys';
  } else {
    el.classList.add('hidden');
  }
  $('btn-mute').textContent = muted ? '🔇' : '🔊';
}
function toggleMute(){
  muted = !muted; save.muted = muted; persist();
  $('btn-mute').textContent = muted ? '🔇' : '🔊';
}

// ---------------- Boss ----------------
function spawnBossIfNeeded(){
  if(boss) return;
  const triggerX = (nextBossMeter - 6) * METER_PX;
  if(player.x > triggerX){
    const cx = nextBossMeter * METER_PX;
    boss = {
      x: cx - 10, y: 190, w: 130, h: 170, vx:0, vy:0,
      hp: 240 + player.level*70, maxHp: 240 + player.level*70,
      state:'idle', t:0, attackT:0, atkCd:2.4, freezeT:0, flashT:0,
      dir:-1, name:'RAKSHAS RAJ', deadT:0, chargeT:0,
    };
    nextBossMeter += 1000;
    SFX.bossRoar();
    toast('👑 RAKSHAS RAJ — boss time! Attack him!', 3);
    shakeScreen(10, 0.6);
    effectBand = { text:'BOSS — RAKSHAS RAJ', sub:'Rescue the love!', t:0, dur:2.6 };
  }
}
function updateBoss(dt){
  spawnBossIfNeeded();
  if(!boss) return;
  const b = boss;
  b.flashT = Math.max(0, b.flashT - dt);
  if(b.freezeT>0){ b.freezeT -= dt; return; }
  if(b.state==='dead'){ b.deadT += dt; return; }
  b.t += dt;
  b.attackT = Math.max(0, b.attackT - dt);
  // physics
  b.vy += 0.62; b.vy = Math.min(b.vy, 20);
  b.y += b.vy;
  const groundY = 430 - b.h;
  if(b.y >= groundY){
    b.y = groundY; b.vy = 0;
    if(b.state==='jump') slamLand(b);
  }
  b.x += b.vx;
  const dx = (player.x + player.w/2) - (b.x + b.w/2);
  const adx = Math.abs(dx);
  b.dir = dx>=0 ? 1 : -1;

  if(b.state==='idle'){
    if(adx > 95) b.vx = Math.sign(dx) * 1.5;
    else b.vx *= 0.55;
    b.atkCd -= dt;
    if(b.atkCd<=0){
      const roll = Math.random();
      if(roll < 0.33){ b.state='charge'; b.chargeT = 0; b.vx = 0; SFX.bossRoar(); }
      else if(roll < 0.66){ b.state='jump'; b.vy = -13.0; b.vx = Math.sign(dx||1)*2.1; SFX.click(); }
      else { b.state='shoot'; b.attackT = 0.9; SFX.click(); }
      b.atkCd = rand(1.9, 3.0);
    }
  }else if(b.state==='charge'){
    b.chargeT += dt;
    if(b.chargeT < 0.55){
      b.vx = 0;
      if(Math.random()<0.4) particles.push(mkParticle(b.x+rand(0,b.w), b.y+b.h+rand(0,10), rand(-1,1), rand(-1,0), 0.3, '#ff5d73','spark'));
    }else{
      b.vx = b.dir * 11;
      if(b.chargeT > 1.05){ b.state='idle'; b.vx = 0; }
    }
    if(overlap(b, player) && player.invulnT<=0){ damagePlayer(13, true); b.chargeT = 10; b.state='idle'; }
  }else if(b.state==='jump'){
    b.vx = Math.sign(dx||1) * 2.6;
  }else if(b.state==='shoot'){
    if(b.attackT<=0){
      b.state='idle';
      const baseAng = Math.atan2((player.y+player.h/2) - (b.y+b.h/2), (player.x+player.w/2) - (b.x+b.w/2));
      for(let i=0;i<3;i++){
        const ang = baseAng + (i-1)*0.26;
        const sp = 6.2;
        projectiles.push({ x: b.x+b.w/2, y: b.y+70, vx: Math.cos(ang)*sp, vy: Math.sin(ang)*sp, life:3.2, dmg:10 });
      }
      SFX.meteor();
    }
  }
  b.x = Math.max(b.x, camX - 150);
  b.x = Math.min(b.x, camX + W + 80);
  // cleanup dead boss
  if(b.state==='dead' && b.deadT > 2.4){ boss = null; }
}
function slamLand(b){
  shakeScreen(12, 0.5); SFX.bossHit();
  for(let i=0;i<18;i++) spawnSpark(b.x+b.w/2, b.y+b.h, '#ffb070');
  const dx = Math.abs((player.x+player.w/2) - (b.x+b.w/2));
  const dy = Math.abs((player.y+player.h/2) - (b.y+b.h/2));
  if(dx < 150 && dy < 100 && player.invulnT<=0) damagePlayer(15, true);
  b.state = 'idle'; b.vx = 0; b.vy = 0; b.atkCd = rand(1.4, 2.4);
}

// ---------------- Damage ----------------
function overlap(a,b){ return a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y; }
function damagePlayer(dmg, knockback){
  if(player.invulnT>0 || player.dead) return;
  player.hp -= dmg; player.hurtT = 0.4; player.invulnT = 0.9;
  SFX.hurt(); shakeScreen(8, 0.35); flashA = Math.max(flashA, 0.22);
  if(knockback){ player.vx = -player.facing*6; player.vy = Math.min(player.vy, -6); }
}
function tryDash(){
  if(player.dashCd>0 || player.dead) return;
  const boost = (player.powerId==='chain') ? 1.35 : 1;
  player.dashT = DASH_TIME * boost;
  player.dashCd = (player.powerId==='inferno' && player.powerT>0) ? DASH_CD*0.7 : DASH_CD;
  player.invulnT = Math.max(player.invulnT, DASH_TIME + 0.18);
  SFX.dash();
  spawnDust(player.x+player.w/2, player.y+player.h, 8);
}
function tryAttack(){
  if(player.attackCd>0 || player.dead) return;
  const haste = (player.powerId==='inferno' && player.powerT>0) ? 0.55 : 1;
  player.attackT = 0.26; player.attackCd = 0.42 * haste;
  const dmgBase = (player.powerId==='inferno' && player.powerT>0) ? 32 : 24;
  SFX.attack();
  const reach = 96;
  const x0 = player.facing>0 ? player.x+player.w-6 : player.x-reach+6;
  const arc = { x: x0, y: player.y-10, w: reach, h: player.h+18 };
  for(const e of enemies){
    if(e.dead) continue;
    if(overlap(arc, e)){
      e.knockT = 0.35; e.knockX = player.facing * 6.5;
      damageEnemy(e, dmgBase + rand(0,8), 'attack');
    }
  }
  if(boss && boss.state!=='dead' && overlap(arc, boss)){
    damageBoss(dmgBase + rand(0,10), 'attack');
  }
  for(let i=0;i<6;i++){
    const ang = player.facing>0 ? rand(-0.7,0.7) : Math.PI - rand(-0.7,0.7);
    const sp = player.facing>0 ? ang : Math.PI - ang;
    particles.push(mkParticle(player.x+player.w/2 + Math.cos(ang)*50*player.facing, player.y+player.h/2 + Math.sin(ang)*40, Math.cos(sp)*5*player.facing + rand(-0.5,0.5), Math.sin(ang)*4, rand(0.2,0.4), '#ffe3a3', 'spark'));
  }
}

// ---------------- Update ----------------
function update(dt){
  // decay flash & shake & banners always
  if(flashA>0) flashA -= dt*1.6;
  if(shakeT>0){ shakeT -= dt; if(shakeT<=0) shake = 0; }
  if(rescueBanner){ rescueBanner.t += dt; if(rescueBanner.t >= rescueBanner.dur) rescueBanner = null; }
  if(effectBand){ effectBand.t += dt; if(effectBand.t >= effectBand.dur) effectBand = null; }
  updateParticles(dt);

  if(state==='menu'){
    // attract mode: slow drift
    camX += 0.55;
    dist = Math.max(0, (camX - 100)/METER_PX);
    zone = Math.min(Math.floor(dist/1000), ZONES.length-1);
    ensureWorld(camX + W + 900);
    return;
  }
  if(state!=='playing') return;

  timeSec += dt;

  // tutorial hints (every run)
  if(tutorialStep < TUTORIAL_STEPS.length){
    tutorialT += dt;
    if(tutorialT >= TUTORIAL_STEPS[tutorialStep].t){
      toast(TUTORIAL_STEPS[tutorialStep].msg, 2.4);
      tutorialStep++; tutorialT = 0;
    }
  }

  // camera follows
  const camTarget = player.x - W*0.38;
  camX = lerp(camX, Math.max(0, camTarget), 1 - Math.pow(0.0015, dt));
  ensureWorld(camX + W + 900);

  // input
  const inferno = player.powerId==='inferno' && player.powerT>0;
  const maxSpd = PLAYER_MAX + (inferno ? 0.9 : 0);
  let move = 0;
  if(keys['ArrowLeft']||keys['KeyA']) move -= 1;
  if(keys['ArrowRight']||keys['KeyD']) move += 1;
  player.vx += move * PLAYER_SPEED;
  player.vx *= 0.86;
  if(move!==0) player.facing = move;

  player.vy += GRAV;
  player.vy = Math.min(player.vy, 18);

  if(consumePressed('Space')||consumePressed('KeyW')||consumePressed('ArrowUp')){
    if(player.jumps < 2 && !player.dead){
      player.vy = JUMP_VY; player.jumps++; player.onGround = false;
      if(player.jumps>1) SFX.djump(); else SFX.jump();
      spawnDust(player.x+player.w/2, player.y+player.h, 6);
    }
  }
  if(consumePressed('KeyL')) tryDash();
  if(consumePressed('KeyJ')) tryAttack();
  if(consumePressed('KeyK')) usePower();

  if(player.dashT>0){
    player.dashT -= dt;
    player.vx = player.facing * DASH_SPEED;
    player.vy = 0;
    if(Math.random()<0.6) particles.push(mkParticle(player.x+player.w/2, player.y+player.h*0.5, -player.vx*0.08+rand(-0.5,0.5), rand(-0.5,0.5), 0.35, '#a0e7ff','glow'));
  } else {
    player.vx = clamp(player.vx, -maxSpd, maxSpd);
  }
  player.dashCd = Math.max(0, player.dashCd - dt);
  player.attackCd = Math.max(0, player.attackCd - dt);
  player.attackT = Math.max(0, player.attackT - dt);
  player.hurtT = Math.max(0, player.hurtT - dt);
  player.invulnT = Math.max(0, player.invulnT - dt);
  player.powerCd = Math.max(0, player.powerCd - dt);
  if(player.powerT>0) player.powerT -= dt;
  player.regenT = (player.regenT||0) + dt;
  if(player.regenT >= 2.8 && player.hp < player.maxHp){ player.regenT = 0; player.hp = Math.min(player.maxHp, player.hp + 2); }

  // inferno fire trail
  if(inferno){
    for(let i=0;i<2;i++){
      particles.push(mkParticle(player.x+rand(0,player.w), player.y+rand(20,player.h), rand(-0.8,0.8) - player.vx*0.12, rand(-2.4,-0.9), rand(0.25,0.5), '#ff9f1a','fire'));
    }
  }

  player.y += player.vy;
  player.x += player.vx;
  player.x = Math.max(player.x, 20);
  dist = Math.max(0, (player.x - 100)/METER_PX);
  zone = Math.min(Math.floor(dist/1000), ZONES.length-1);

  // platform collision
  player.onGround = false;
  for(const p of platforms){
    if(player.x+player.w > p.x && player.x < p.x+p.w){
      const top = p.y;
      if(player.vy >= 0 && player.y+player.h > top && player.y+player.h < top+30){
        player.y = top - player.h; player.vy = 0; player.onGround = true; player.jumps = 0;
        if(p.ground){ player.safeX = player.x; player.safeY = player.y; }
      }
    }
  }
  // spikes
  for(const p of platforms){
    if(p.spikes && player.x+player.w > p.spikeX+6 && player.x < p.spikeX+p.spikeW-6 && player.y+player.h > p.y - 12){
      if(player.invulnT<=0){
        damagePlayer(14, true);
        player.vy = -9;
      }
    }
  }
  // fall off
  if(player.y > 760){
    damagePlayer(20, false);
    let best = null, bd = 1e9;
    for(const p of platforms){
      const cx = p.x + p.w/2, d2 = Math.abs(cx - player.x);
      if(d2 < bd){ bd = d2; best = p; }
    }
    if(player.safeX != null && best){
      // respawn at last safe ground (avoid respawning in far-behind platforms)
      player.x = player.safeX; player.y = player.safeY;
    } else if(best){
      player.x = best.x + best.w/2 - player.w/2;
      player.y = best.y - player.h - 4;
    }
    player.vx = 0; player.vy = 0; player.jumps = 0;
  }

  // enemies
  for(const e of enemies){
    if(e.dead) continue;
    if(e.freezeT>0){ e.freezeT -= dt; continue; }
    e.flashT = Math.max(0, e.flashT - dt);
    e.attackCd = Math.max(0, e.attackCd - dt);
    const dx = (player.x + player.w/2) - (e.x + e.w/2);
    const adx = Math.abs(dx);
    if(e.knockT>0){
      e.knockT -= dt; e.vx = e.knockX;
    } else if(adx < 190 && adx > 34 && Math.abs(e.y - player.y) < 90){
      e.vx = Math.sign(dx) * clamp(1.9 - (adx-60)*0.006, 0.45, 1.9);
      e.dir = Math.sign(dx);
    } else {
      e.vx = 0;
    }
    e.vx = Math.max(-2.2, Math.min(2.2, e.vx));
    e.x += e.vx;
    if(e.attackT>0) e.attackT -= dt;
    if(adx < 74 && Math.abs(e.y - player.y) < 70 && e.attackCd<=0){
      e.attackT = 0.55; e.attackCd = 1.9; e.struck = false;
      e.dir = Math.sign(dx); e.vx = 0;
    }
    if(e.attackT > 0 && e.attackT <= 0.22 && !e.struck){
      e.struck = true;
      if(adx < 100 && Math.abs(e.y - player.y) < 70) damagePlayer(9, true);
    }
    if(!e.dead && player.invulnT<=0 && overlap(player, e)){
      if(player.attackT<=0) damagePlayer(6, true);
    }
  }
  enemies = enemies.filter(e=>!e.dead);

  // shards
  for(const s of shards){
    if(s.taken) continue;
    s.t += dt*3;
    if(player.powerId==='magnet' && player.powerT>0){
      const dxx = player.x+player.w/2 - s.x, dyy = player.y+player.h/2 - s.y;
      const dd = Math.hypot(dxx,dyy);
      if(dd > 1 && dd < 430){ s.x += (dxx/dd) * Math.min(dd, 430*dt*2.6); s.y += (dyy/dd) * Math.min(dd, 430*dt*2.6); }
    }
    const dd = Math.hypot(player.x+player.w/2 - s.x, player.y+player.h/2 - s.y);
    if(dd < 44){
      s.taken = true;
      hearts++; score += 10;
      SFX.shard();
      for(let i=0;i<5;i++) spawnHeartBurst(s.x, s.y, 1);
      floatText(s.x, s.y-16, '+10', '#ff9ecf');
      gainXp(10);
    }
  }
  shards = shards.filter(s=>!s.taken);

  // boss
  updateBoss(dt);

  // meteors
  for(const m of meteors){
    if(m.delay>0){ m.delay -= dt; continue; }
    m.y += dt*520;
    if(m.y >= m.ty){
      shakeScreen(9, 0.4); SFX.meteor();
      for(let i=0;i<14;i++) spawnSpark(m.tx, m.ty, '#ff9f1a');
      if(boss && boss.state!=='dead' && Math.abs(m.tx - (boss.x+boss.w/2)) < (boss.w||50)){ damageBoss(55,'meteor'); }
      for(const e of enemies){ if(!e.dead && Math.abs(m.tx - (e.x+e.w/2)) < 90 && Math.abs(m.ty - e.y) < 90){ damageEnemy(e,55,'meteor'); } }
      m.done = true;
    }
  }
  meteors = meteors.filter(m=>!m.done);

  // projectiles
  for(const pr of projectiles){
    pr.x += pr.vx * dt * 60; pr.y += pr.vy * dt * 60;
    pr.life -= dt;
    if(player.invulnT<=0 && overlap(player, {x:pr.x-8,y:pr.y-8,w:16,h:16})){
      damagePlayer(pr.dmg, true);
      pr.life = 0;
      for(let i=0;i<8;i++) spawnSpark(pr.x, pr.y, '#ffb070');
    }
  }
  projectiles = projectiles.filter(p=>p.life>0 && p.x>camX-240 && p.x<camX+W+240 && p.y<H+200);

  // death
  if(player.hp<=0 && !player.dead){
    player.dead = true; player.hp = 0;
    setTimeout(()=>{ endGame(); }, 500);
  }
}

// ---------------- Render ----------------
function render(){
  ctx.clearRect(0,0,W,H);
  const zoneImg = ZONES[zone] ? assets[ZONES[zone].bg] : null;
  const grad = ctx.createLinearGradient(0,0,0,H);
  grad.addColorStop(0, ZONES[zone].top); grad.addColorStop(1, ZONES[zone].bot);
  ctx.fillStyle = grad; ctx.fillRect(0,0,W,H);

  if(zoneImg && zoneImg.loaded){
    const parallax = 0.35;
    const imgH = H*0.78;
    const off = -((camX*parallax) % W);
    ctx.globalAlpha = 0.9;
    ctx.drawImage(zoneImg, off - W, 0, W, imgH);
    ctx.drawImage(zoneImg, off, 0, W, imgH);
    ctx.drawImage(zoneImg, off + W, 0, W, imgH);
    ctx.globalAlpha = 1;
  }

  // drifting particles
  for(let i=0;i<30;i++){
    const t = timeSec*0.6 + i*1.7;
    const px = ((i*197.3 + Math.sin(t)*40 + camX*0.5) % (W+140)) - 70;
    const py = 60 + (i*97.7)%380 + Math.sin(timeSec*1.4 + i)*24;
    ctx.globalAlpha = 0.22 + 0.22*Math.sin(t);
    ctx.fillStyle = zone===2 ? '#ffb070' : '#ffe9a8';
    ctx.beginPath(); ctx.arc(px, py, 2.2 + (i%3)*0.9, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.save();
  if(shakeT>0 && shake>0){ const m = shake; ctx.translate(rand(-m,m), rand(-m,m)); }

  drawPlatforms();
  drawShards();
  if(boss) drawBoss();
  drawEnemies();
  drawMeteors();
  drawProjectiles();
  drawPlayer();
  drawParticles();

  const vg = ctx.createRadialGradient(W/2,H*0.55,H*0.35,W/2,H*0.55,H*0.92);
  vg.addColorStop(0,'rgba(0,0,0,0)'); vg.addColorStop(1,'rgba(0,0,0,0.55)');
  ctx.fillStyle = vg; ctx.fillRect(0,0,W,H);
  if(flashA>0){ ctx.fillStyle = 'rgba(255,220,230,'+flashA+')'; ctx.fillRect(0,0,W,H); }
  ctx.restore();

  if(player && player.dead){ ctx.fillStyle = 'rgba(20,0,20,0.55)'; ctx.fillRect(0,0,W,H); }

  drawFloatingTexts();
  drawRescueBanner();
  drawEffectBand();
  updateHUD();
}
function drawPlatforms(){
  for(const p of platforms){
    const x = p.x - camX;
    if(x + p.w < -50 || x > W+50) continue;
    const y = p.y;
    const g = ctx.createLinearGradient(0,y,0,y+p.h);
    if(p.ground){ g.addColorStop(0,'#3fae5a'); g.addColorStop(0.12,'#2e8b46'); g.addColorStop(1,'#173d26'); }
    else { g.addColorStop(0,'#8a6d4a'); g.addColorStop(0.2,'#6e5438'); g.addColorStop(1,'#3a2b1b'); }
    ctx.fillStyle = g; ctx.fillRect(x, y, p.w, p.h);
    ctx.fillStyle = p.ground ? '#57d56e' : '#a8845e';
    ctx.fillRect(x, y, p.w, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x, y, p.w, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(x, y, 5, p.h); ctx.fillRect(x+p.w-5, y, 5, p.h);
    if(p.spikes){
      const sx = p.spikeX - camX, sy = y;
      ctx.fillStyle = '#1d1d2b'; ctx.fillRect(sx, sy-8, p.spikeW, 10);
      ctx.fillStyle = '#d7d7e8';
      const n = Math.max(3, Math.floor(p.spikeW/18));
      for(let i=0;i<n;i++){
        const ix = sx + 4 + (i/Math.max(1, n-1))*(p.spikeW-8);
        ctx.beginPath(); ctx.moveTo(ix-7, sy-8); ctx.lineTo(ix, sy-26); ctx.lineTo(ix+7, sy-8); ctx.closePath(); ctx.fill();
      }
    }
  }
}
function drawShards(){
  for(const s of shards){
    const x = s.x - camX, y = s.y + Math.sin(s.t)*6;
    ctx.save();
    ctx.shadowColor = '#ff5d8f'; ctx.shadowBlur = 12;
    ctx.fillStyle = '#ff5d8f';
    heartPath(ctx, x, y, 12 + Math.sin(s.t*1.4)*1.5); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,255,255,0.7)';
    heartPath(ctx, x-3, y-4, 4); ctx.fill();
    ctx.restore();
  }
}
function drawEnemies(){
  for(const e of enemies){
    const x = e.x - camX, y = e.y;
    const freeze = e.freezeT>0;
    const wob = Math.sin(e.walkP + timeSec*8)*3;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(x+e.w/2, y+e.h, e.w*0.42, 9, 0, 0, TAU); ctx.fill();
    ctx.translate(x+e.w/2, y+e.h);
    ctx.scale(e.dir>=0?1:-1, 1);
    ctx.translate(-(x+e.w/2), -(y+e.h));
    if(freeze){ try{ ctx.filter = 'saturate(0.35) hue-rotate(170deg) brightness(1.15)'; }catch(err){} }
    if(e.flashT>0){ try{ ctx.filter = 'brightness(2.4) saturate(0.3)'; }catch(err){} }
    if(assets.enemy.loaded){
      ctx.drawImage(assets.enemy, x - 6, y - 6 + (e.attackT>0? -4 : wob), e.w+12, e.h+12);
    } else {
      ctx.fillStyle = freeze ? '#5ec8e8' : '#57d06a'; ctx.fillRect(x, y, e.w, e.h);
    }
    try{ ctx.filter = 'none'; }catch(err){}
    ctx.restore();
    const hp = Math.max(0, e.hp/e.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x+4, y-14, e.w-8, 6);
    ctx.fillStyle = '#7dff8a'; ctx.fillRect(x+4, y-14, (e.w-8)*hp, 6);
    if(freeze){ ctx.fillStyle = 'rgba(190,235,255,0.95)'; ctx.font = '11px sans-serif'; ctx.textAlign='center'; ctx.fillText('❄️', x+e.w/2, y-20); }
  }
}
function drawBoss(){
  const b = boss;
  const x = b.x - camX, y = b.y;
  const t = b.t;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(x+b.w/2, 430, 80, 14, 0, 0, TAU); ctx.fill();
  if(b.flashT>0){ try{ ctx.filter = 'brightness(2.2) saturate(0.4)'; }catch(err){} }
  if(b.freezeT>0){ try{ ctx.filter = 'saturate(0.3) hue-rotate(170deg) brightness(1.12)'; }catch(err){} }
  const bob = Math.sin(t*2.2)*6;
  ctx.translate(x+b.w/2, y+b.h);
  ctx.scale(b.dir>=0?1:-1, 1);
  ctx.translate(-(x+b.w/2), -(y+b.h));
  if(assets.boss.loaded){
    ctx.drawImage(assets.boss, x - 14, y - 14 + bob, b.w+28, b.h+28);
  } else {
    ctx.fillStyle = '#a31226'; ctx.fillRect(x, y, b.w, b.h);
  }
  ctx.filter = 'none';
  ctx.restore();
  if(b.state==='charge' && b.chargeT<0.55){
    ctx.save(); ctx.globalAlpha = 0.35 + 0.3*Math.sin(t*30);
    ctx.strokeStyle = '#ff3b5c'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(x+b.w/2, 430, 96, 20, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }
}
function drawMeteors(){
  for(const m of meteors){
    if(m.delay>0) continue;
    const x = m.tx - camX, y = m.y;
    ctx.save();
    ctx.shadowColor = '#ff6b1a'; ctx.shadowBlur = 20;
    ctx.strokeStyle = 'rgba(255,150,60,0.75)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x, y-8); ctx.lineTo(x - (m.tx-m.x)*0.4, y-70); ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(x, y, 12, 0, TAU); ctx.fill();
    ctx.restore();
  }
}
function drawProjectiles(){
  for(const pr of projectiles){
    const x = pr.x - camX;
    ctx.save();
    ctx.shadowColor = '#ff9f1a'; ctx.shadowBlur = 16;
    ctx.fillStyle = '#ffb070'; ctx.beginPath(); ctx.arc(x, pr.y, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff4d00'; ctx.beginPath(); ctx.arc(x, pr.y, 5, 0, TAU); ctx.fill();
    ctx.restore();
  }
}
function drawPlayer(){
  const p = player;
  if(!p) return;
  const x = p.x - camX, y = p.y;
  const t = timeSec;
  const moving = Math.abs(p.vx) > 0.6 && p.onGround;
  const runBounce = moving ? Math.abs(Math.sin(t*13))*4 : Math.sin(t*2.2)*2;
  const tilt = clamp(p.vx*0.04, -0.22, 0.22) + (p.vy<-5 ? -0.12 : 0) + (p.vy>8 ? 0.16 : 0);
  ctx.save();
  if(p.dashT>0){
    ctx.globalAlpha = 0.4; ctx.fillStyle = '#a0e7ff';
    ctx.fillRect(x + (p.facing>0? -34 : 20), y + 12, p.w, p.h - 20);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x+p.w/2, 430, p.w*0.4, 9, 0, 0, TAU); ctx.fill();
  ctx.translate(x+p.w/2, y+p.h);
  ctx.rotate(tilt);
  ctx.scale(p.facing>=0?1:-1, 1);
  ctx.translate(-(x+p.w/2), -(y+p.h));
  ctx.globalAlpha = (p.invulnT>0 && Math.floor(p.invulnT*14)%2===0) ? 0.42 : (p.dead ? 0.3 : 1);
  if(assets.hero.loaded){
    ctx.drawImage(assets.hero, x - 8, y - 8 - runBounce, p.w+16, p.h+16);
  } else {
    ctx.fillStyle = '#2563eb'; ctx.fillRect(x, y, p.w, p.h);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if(p.hurtT>0){
    ctx.save(); ctx.strokeStyle = 'rgba(255,46,99,'+(p.hurtT*0.7)+')'; ctx.lineWidth = 14; ctx.strokeRect(0,0,W,H); ctx.restore();
  }
  // attack arc
  if(p.attackT>0){
    const t2 = 1 - p.attackT/0.26;
    const ang0 = p.facing>0 ? -1.1 + t2*1.9 : Math.PI-0.8 - t2*1.9;
    const cx = x+p.w/2, cy = y+p.h*0.45;
    const r = 64 + t2*26;
    const haste = (p.powerId==='inferno' && p.powerT>0) ? 1.3 : 1;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = p.powerId==='inferno' ? '#ff9f1a' : '#ffe3a3';
    ctx.lineWidth = 9*haste;
    ctx.shadowColor = p.powerId==='inferno' ? '#ff6b1a' : '#ffc93c';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(cx, cy, r, ang0, ang0 + (p.facing>0?1.15:-1.15)*haste, p.facing<0);
    ctx.stroke();
    ctx.restore();
  }
}
function drawParticles(){
  for(const p of particles){
    const a = clamp(1 - p.t/p.max, 0, 1);
    if(p.kind==='bolt'){
      ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = '#aefcff'; ctx.lineWidth = 3.5;
      ctx.shadowColor = '#6ee7ff'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.moveTo(p.pts[0].x - camX, p.pts[0].y);
      for(let i=1;i<p.pts.length;i++) ctx.lineTo(p.pts[i].x - camX, p.pts[i].y);
      ctx.stroke(); ctx.restore();
      continue;
    }
    ctx.save(); ctx.globalAlpha = a;
    if(p.kind==='heart'){
      ctx.fillStyle = p.color; heartPath(ctx, p.x - camX, p.y, p.size*a+2); ctx.fill();
    } else if(p.kind==='fire'){
      ctx.fillStyle = p.color; ctx.shadowColor = '#ff6b1a'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(p.x-camX, p.y, p.size*a+1, 0, TAU); ctx.fill();
    } else if(p.kind==='ice'){
      ctx.fillStyle = p.color; ctx.shadowColor = '#9fd8ff'; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(p.x-camX, p.y, p.size*0.5*a+1, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = p.color; ctx.shadowColor = p.color; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(p.x-camX, p.y, p.size*a+1, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
}
function drawFloatingTexts(){
  ctx.save(); ctx.textAlign = 'center';
  for(const t of texts){
    const a = clamp(1 - t.t/t.life, 0, 1);
    ctx.globalAlpha = a;
    ctx.font = 'bold 17px Segoe UI, sans-serif';
    ctx.fillStyle = '#000'; ctx.fillText(t.txt, t.x - camX + 1, t.y + 1);
    ctx.fillStyle = t.color; ctx.fillText(t.txt, t.x - camX, t.y);
  }
  ctx.restore();
}
function drawRescueBanner(){
  if(!rescueBanner) return;
  const b = rescueBanner;
  const a = b.t < 0.4 ? b.t/0.4 : (b.t > b.dur-0.6 ? Math.max(0,(b.dur-b.t)/0.6) : 1);
  ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, H*0.32, W, 110);
  ctx.fillStyle = '#ffc93c'; ctx.font = '900 42px Segoe UI, sans-serif';
  ctx.shadowColor = '#ff2e63'; ctx.shadowBlur = 24;
  ctx.fillText(b.text, W/2, H*0.41);
  ctx.font = 'bold 20px Segoe UI, sans-serif'; ctx.fillStyle = '#fff'; ctx.shadowBlur = 8;
  ctx.fillText(b.sub, W/2, H*0.41+40);
  for(let i=0;i<5;i++){ ctx.fillStyle = '#ff5d8f'; heartPath(ctx, W/2 - 140 + i*70, H*0.41 + 58, 12); ctx.fill(); }
  ctx.restore();
}
function drawEffectBand(){
  if(!effectBand) return;
  const b = effectBand;
  const a = b.t < 0.35 ? b.t/0.35 : (b.t > b.dur-0.5 ? Math.max(0,(b.dur-b.t)/0.5) : 1);
  ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center';
  ctx.font = '900 44px Segoe UI, sans-serif'; ctx.fillStyle = '#ff3b5c';
  ctx.shadowColor = '#ff2e63'; ctx.shadowBlur = 26;
  ctx.fillText(b.text, W/2, H*0.22);
  ctx.font = 'bold 18px Segoe UI, sans-serif'; ctx.fillStyle = '#fff'; ctx.shadowBlur = 10;
  ctx.fillText(b.sub, W/2, H*0.22 + 40);
  ctx.restore();
}

// ---------------- HUD ----------------
function updateHUD(){
  if(state!=='playing' && state!=='levelup' && state!=='paused') return;
  $('hp-fill').style.width = clamp(player.hp/player.maxHp*100,0,100)+'%';
  $('hp-text').textContent = Math.max(0,Math.ceil(player.hp))+' / '+player.maxHp;
  $('xp-fill').style.width = clamp(player.xp/player.xpNeed*100,0,100)+'%';
  $('lvl-text').textContent = 'LV '+player.level;
  $('dist-text').textContent = fmt(dist)+' m';
  $('score-text').textContent = '❤️ '+fmt(score);
  // boss bar
  if(boss && boss.state!=='dead'){
    $('boss-bar').classList.remove('hidden');
    $('boss-fill').style.width = clamp(boss.hp/boss.maxHp*100,0,100)+'%';
    $('boss-name').textContent = boss.name + '  👑';
  } else {
    $('boss-bar').classList.add('hidden');
  }
  // power chip (cached)
  const box = $('power-hud');
  if(!player.powerId){ if(box.childElementCount) box.innerHTML=''; bossHudCache = null; return; }
  const p = POWERS[player.powerId];
  if(!bossHudCache || bossHudCache.dataset.pid !== player.powerId){
    box.innerHTML = '';
    const chip = document.createElement('div');
    chip.className = 'p-chip';
    chip.dataset.pid = player.powerId;
    chip.innerHTML = '<span style="font-size:17px">'+p.ic+'</span> '+p.name+' <b class="cd"></b><div style="height:4px;background:#222;border-radius:2px;margin-top:5px;overflow:hidden"><div class="bar" style="height:100%;width:100%;background:linear-gradient(90deg,#ffc93c,#ff2e63)"></div></div>';
    box.appendChild(chip);
    bossHudCache = chip;
  }
  const cd = clamp(player.powerCd/p.cd, 0, 1);
  bossHudCache.querySelector('.cd').textContent = player.powerCd>0 ? player.powerCd.toFixed(1)+'s' : 'READY';
  bossHudCache.querySelector('.bar').style.width = ((1-cd)*100)+'%';
}

// ---------------- Loop ----------------
function loop(ts){
  requestAnimationFrame(loop);
  const now = ts/1000;
  let dt = now - (lastFrame || now); lastFrame = now;
  dt = Math.min(dt, 1/20);
  acc += dt;
  const STEP = 1/60;
  let guard = 0;
  while(acc >= STEP && guard++ < 6){ update(STEP); acc -= STEP; }
  if(guard>=6) acc = 0;
  render();
  pressed.clear();
}

// ---------------- UI wiring ----------------
function bindUI(){
  $('btn-play').addEventListener('click', startGame);
  $('btn-how').addEventListener('click', ()=>{ SFX.click(); howtoFromMenu = true; state='howto'; showScreen('howto'); });
  $('btn-how-start').addEventListener('click', ()=>{ if(howtoFromMenu) startGame(); else startPlayingAfterTutorial(); });
  $('btn-how-back').addEventListener('click', ()=>{ SFX.click(); state='menu'; showScreen('menu'); refreshMenuInfo(); });
  $('btn-reset').addEventListener('click', ()=>{
    if(confirm('Reset all progress? (best distance, hearts, rescues)')){
      const keepMute = muted;
      save = { runs:0, bestDist:0, bestScore:0, totalHearts:0, rescues:0, muted:keepMute, tutorialSeen:false, everRescued:false };
      persist(); refreshMenuInfo(); toast('Progress reset.', 2);
    }
  });
  $('btn-pause').addEventListener('click', ()=>{ if(state==='playing') pauseGame(); });
  $('btn-mute').addEventListener('click', toggleMute);
  $('btn-resume').addEventListener('click', ()=>{ SFX.click(); resumeGame(); });
  $('btn-restart').addEventListener('click', ()=>{ SFX.click(); startGame(); });
  $('btn-quit').addEventListener('click', ()=>{ SFX.click(); quitToMenu(); });
  $('btn-retry').addEventListener('click', ()=>{ SFX.click(); startGame(); });
  $('btn-go-menu').addEventListener('click', ()=>{ SFX.click(); quitToMenu(); });
  $('btn-again').addEventListener('click', continueEndless);
  $('btn-vic-menu').addEventListener('click', ()=>{ SFX.click(); quitToMenu(); });
}

// ---------------- Boot ----------------
(function boot(){
  bindUI();
  resetGame(false);
  refreshMenuInfo();
  state = 'menu';
  showScreen('menu');
  requestAnimationFrame(loop);
})();
