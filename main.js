// Mimi Runner — build v43.1 (anti-crash)
// Fix: no more interval race on holes. We schedule holes safely inside the loop with guards.
// Features kept: 30s timer, 1 hole visible, cat every 3 holes (single cat), bones + gold 10% (+5),
// tight hitboxes, centered tomb 1.5s, clear background, robust start button.

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const hud = document.getElementById('hud');
const timerEl = document.getElementById('timer');
const startOverlay = document.getElementById('startOverlay');
const startBtn = document.getElementById('startBtn');
const bigScoreEl = document.getElementById('bigScore');

function resize(){
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  baseGroundY = canvas.height - 96;
}
let baseGroundY = 0;
resize(); window.addEventListener('resize', resize);

// --- IMAGES (.PNG exact) ---
const bg        = new Image(); bg.src        = 'paris.PNG';
const mimi      = new Image(); mimi.src      = 'Mimi.PNG';
const boneI     = new Image(); boneI.src     = 'bone.PNG';
const goldBoneI = new Image(); goldBoneI.src = 'goldbone.PNG';
const catI      = new Image(); catI.src      = 'cat.PNG';
const tombI     = new Image(); tombI.src     = 'tomb.PNG';

// --- Joueur ---
const GRAV = 0.55;
const player = { x: 140, y: 0, w: 56, h: 56, vy: 0, onGround:false, speed: 4 };
player.y = baseGroundY - player.h;

// --- Monde & état de jeu ---
let camX = 0, moveL=false, moveR=false;
let score = 0;
let bones = [];            // {x,y,w,h,isGold,pts}
let holes = [];            // {x,w}
let nextHoleX = null;      // scheduled hole X (world)
let holeCount = 0;
let holesSinceLastCat = 0; // spawn cat every 3 holes
let cat = null;            // single cat object or null
let lastDeath = null;      // {x,y}
let overlayTimeout = null;

// Trous
const HOLE_MIN_W = 60, HOLE_MAX_W = 120;
const HOLE_MIN_GAP = 280;
let lastHoleEnd = -1e9;

// Chats
const CAT_SPEED = -0.9; // slow

let gameActive = false;
let timeLeft = 30;
let lastTs = 0;

// ---------- Spawns ----------
function spawnBone(){
  if(!gameActive) return;
  const gap = 180 + Math.random()*120;
  const x = camX + canvas.width + gap;
  const y = baseGroundY - (40 + Math.floor(Math.random()*70));
  const isGold = Math.random() < 0.10; // 10%
  const w = 28, h = 22;
  const pts = isGold ? 5 : 1;
  bones.push({x,y,w,h,isGold,pts});
}

// Remove interval-based hole spawns; we manage holes in the loop safely
function countVisibleHoles(){
  const L = camX, R = camX + canvas.width;
  let c = 0;
  for(const h of holes){
    const right = h.x + h.w, left = h.x;
    if (right >= L && left <= R) c++;
  }
  return c;
}
function scheduleHoleIfNeeded(){
  if (!gameActive) return;
  // If there is no hole visible and none scheduled, schedule one
  if (countVisibleHoles() === 0 && nextHoleX === null){
    const distance = 120; // from right edge
    const candidate = Math.max(camX + canvas.width + distance, lastHoleEnd + HOLE_MIN_GAP);
    nextHoleX = candidate;
  }
  // If hole is scheduled and camera has advanced near it, create it once
  if (nextHoleX !== null && (nextHoleX - camX) < canvas.width + 10){
    const w = Math.floor(HOLE_MIN_W + Math.random()*(HOLE_MAX_W - HOLE_MIN_W));
    holes.push({x: nextHoleX, w});
    lastHoleEnd = nextHoleX + w;
    holeCount++; holesSinceLastCat++;
    nextHoleX = null; // consume schedule
    trySpawnCat();
  }
}
function trySpawnCat(){
  if (holesSinceLastCat >= 3 && !cat){
    const distance = 140 + Math.random()*100;
    const x = camX + canvas.width + distance;
    const w = 64, h = 48;
    cat = {x, y: baseGroundY - h, w, h, vy:0, vx: CAT_SPEED};
    holesSinceLastCat = 0;
  }
}

// Keep only bone spawn interval
setInterval(spawnBone, 500);

// ---------- Contrôles ----------
document.addEventListener('keydown', e=>{
  if(e.code==='ArrowLeft')  moveL=true;
  if(e.code==='ArrowRight') moveR=true;
  if(e.code==='Space' || e.code==='ArrowUp') jump();
});
document.addEventListener('keyup', e=>{
  if(e.code==='ArrowLeft')  moveL=false;
  if(e.code==='ArrowRight') moveR=false;
});
const L=document.getElementById('left'),R=document.getElementById('right'),J=document.getElementById('jump');
['touchstart','mousedown'].forEach(ev=>{
  if (L) L.addEventListener(ev,e=>{e.preventDefault();moveL=true});
  if (R) R.addEventListener(ev,e=>{e.preventDefault();moveR=true});
  if (J) J.addEventListener(ev,e=>{e.preventDefault();jump()});
});
['touchend','touchcancel','mouseup','mouseleave'].forEach(ev=>{
  if (L) L.addEventListener(ev,()=>moveL=false);
  if (R) R.addEventListener(ev,()=>moveR=false);
});
function jump(){ if(gameActive && player.onGround){ player.vy=-11.5; player.onGround=false; } }

// ---------- Cycle de vie ----------
function startGame(){
  bigScoreEl.style.display = 'none';
  if (overlayTimeout){ clearTimeout(overlayTimeout); overlayTimeout = null; }
  score = 0; hud.textContent = 'Os: 0';
  timeLeft = 30; timerEl.textContent = '30s'; lastTs = 0;
  lastDeath = null;
  camX = 0;
  bones = []; holes = []; nextHoleX = null; holeCount = 0; holesSinceLastCat = 0; lastHoleEnd = -1e9;
  cat = null;
  player.x = 140; player.y = baseGroundY - player.h; player.vy = 0; player.onGround = true;

  for(let i=0;i<12;i++) spawnBone();
  // initial hole is scheduled by scheduler
  scheduleHoleIfNeeded();

  gameActive = true;
  startOverlay.style.display = 'none';
}
if (startBtn){
  const fire = (e)=>{ e.preventDefault(); e.stopPropagation(); startGame(); };
  ['click','touchstart','pointerup'].forEach(ev=> startBtn.addEventListener(ev, fire, {passive:false}));
}

// ---------- Fin de partie ----------
function showEndWithScore(){
  bigScoreEl.textContent = `Score : ${score} os`;
  bigScoreEl.style.display = 'block';
  timerEl.textContent = '30s';
  startOverlay.style.display = 'flex';
}
function die(){
  lastDeath = { x: camX + player.x, y: player.y };
  gameActive = false;
  if (overlayTimeout){ clearTimeout(overlayTimeout); }
  overlayTimeout = setTimeout(showEndWithScore, 1500);
}
function endByTimer(){
  lastDeath = null;
  gameActive = false;
  showEndWithScore();
}

// ---------- Boucle ----------
function loop(ts){
  if (gameActive){
    if (!lastTs) lastTs = ts;
    const dt = (ts - lastTs)/1000;
    timeLeft -= dt;
    lastTs = ts;
    if (timeLeft <= 0){
      timeLeft = 0; endByTimer();
    }
    timerEl.textContent = `${Math.ceil(timeLeft)}s`;
  } else {
    lastTs = ts;
  }

  if (gameActive){
    const worldX = camX + player.x;
    const overHole = holes.some(h => worldX + player.w*0.5 > h.x && worldX + player.w*0.5 < h.x + h.w);
    const groundY = overHole ? canvas.height + 1000 : baseGroundY;

    player.y += player.vy;
    if(player.y + player.h < groundY){ player.vy += GRAV; player.onGround=false; }
    else { player.vy = 0; player.y = groundY - player.h; player.onGround=true; }

    if(player.y > canvas.height) die();

    if(moveR) camX += player.speed;
    if(moveL) camX = Math.max(0, camX - player.speed);
  }

  // Nettoyage & fond
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle = '#87c7ff'; // ciel
  ctx.fillRect(0,0,canvas.width,canvas.height);

  // Scheduler anti-crash (gère trous & chat)
  scheduleHoleIfNeeded();

  // housekeeping
  bones = bones.filter(b => (b.x - camX) > -300);
  holes = holes.filter(h => (h.x + h.w) > camX - 300);

  drawBackground();
  drawGround();
  drawMimi();
  drawBones();
  updateAndDrawCat();

  // Tombe grande et centrée (attente 1.5s)
  if (!gameActive && lastDeath && tombI.complete){
    const tombW = Math.min(canvas.width*0.35, 200);
    const tombH = tombW;
    const cx = canvas.width/2, cy = canvas.height/2;
    ctx.drawImage(tombI, cx - tombW/2, cy - tombH/2, tombW, tombH);
  }

  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ---------- Dessins & gameplay ----------
function drawBackground(){
  if(!bg.complete) return;
  const w=bg.width,h=bg.height;
  const scale = Math.max(canvas.height/h, 1);
  const dw = w*scale, dh = h*scale;
  const shift = (camX*0.5) % dw;
  for(let x=-shift; x<canvas.width; x+=dw) ctx.drawImage(bg, x, 0, dw, dh);
}

// Sol dessiné par segments (aucun clearRect), les trous révèlent le fond
function drawGround(){
  const vis = holes
    .map(h => ({ sx: h.x - camX, ex: h.x - camX + h.w }))
    .filter(h => h.ex > 0 && h.sx < canvas.width)
    .sort((a,b) => a.sx - b.sx);

  const segments = [];
  let from = 0;
  for (const h of vis) {
    const a = Math.max(0, h.sx);
    const b = Math.min(canvas.width, h.ex);
    if (a > from) segments.push([from, a]);
    from = Math.max(from, b);
  }
  if (from < canvas.width) segments.push([from, canvas.width]);

  ctx.fillStyle = '#3b2a1d';
  for (const [a,b] of segments) {
    ctx.fillRect(a, baseGroundY, b - a, canvas.height - baseGroundY);
  }

  const tw=48, th=20;
  for (const [a,b] of segments) {
    let x = a - ((camX * 0.8) % tw);
    for (; x < b; x += tw) {
      const xx = Math.max(x, a);
      const w = Math.min(tw - 2, b - xx);
      if (w <= 0) continue;
      ctx.fillStyle = '#b8743b';
      ctx.fillRect(xx, baseGroundY - 20, w, th);
      ctx.strokeStyle = '#8b5a2b';
      ctx.strokeRect(xx + 0.5, baseGroundY - 20.5, w - 1, th - 1);
    }
  }
}

function drawMimi(){
  ctx.drawImage(mimi, player.x, player.y, player.w, player.h);
  ctx.font='16px system-ui,-apple-system'; ctx.fillStyle='#fff'; ctx.textAlign='center';
  ctx.fillText('Mimi', player.x+player.w/2, player.y-10);
}

function drawBones(){
  for(let i=bones.length-1;i>=0;i--){
    const b = bones[i];
    b.x -= (gameActive && moveR?player.speed:0);
    b.x += (gameActive && moveL?player.speed:0);
    const sx = b.x - camX;

    const img = b.isGold ? goldBoneI : boneI;
    ctx.drawImage(img, sx, b.y, b.w, b.h);

    // Hitbox précise (même ratios que chats)
    const bPadX = b.w * 0.45;
    const bPadY = b.h * 0.50;
    const bx = sx + bPadX, by = b.y + bPadY;
    const bw = b.w - bPadX*2, bh = b.h - bPadY*2;

    if (gameActive && overlap(player.x,player.y,player.w,player.h, bx,by,bw,bh)){
      bones.splice(i,1);
      score += (b.pts || 1);
      hud.textContent = 'Os: ' + score;
    }
  }
}

function updateAndDrawCat(){
  if (!cat) return;
  if (gameActive){
    cat.x += cat.vx;
    cat.x -= (moveR?player.speed:0);
    cat.x += (moveL?player.speed:0);

    const cx = cat.x + cat.w*0.5;
    const overHole = holes.some(h => cx > h.x && cx < h.x + h.w);
    const gY = overHole ? canvas.height + 1000 : baseGroundY;
    if (cat.y + cat.h < gY){ cat.vy += GRAV; cat.y += cat.vy; } else { cat.vy = 0; cat.y = gY - cat.h; }

    if ((cat.x - camX) < -400 || cat.y > canvas.height){
      cat = null;
    }
  }
  const sx = cat.x - camX;
  ctx.drawImage(catI, sx, cat.y, cat.w, cat.h);

  const hitPadX = cat.w * 0.45;
  const hitPadY = cat.h * 0.50;
  const hx = sx + hitPadX;
  const hy = cat.y + hitPadY;
  const hw = cat.w - hitPadX * 2;
  const hh = cat.h - hitPadY * 2;

  if (gameActive && overlap(player.x,player.y,player.w,player.h, hx,hy,hw,hh)) die();
}

function overlap(ax,ay,aw,ah,bx,by,bw,bh){
  return ax < bx+bw && ax+aw > bx && ay < by+bh && ay+ah > by;
}
