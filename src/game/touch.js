import * as THREE from 'three';

export const stickDirection=(x,y)=>{const length=Math.hypot(x,y),strength=Math.min(1,length);return length<0.12?null:{x:(x+y)/Math.SQRT2/length,z:(y-x)/Math.SQRT2/length,strength};};

export function bindTouchAction(button, action) {
  button.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    action();
  });
  // A pointer already activated the control. Keep keyboard and assistive clicks.
  button.addEventListener('click', e => { if (e.detail === 0 && !e.pointerType) action(); });
  if (button.tagName !== 'BUTTON') button.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault(); e.stopPropagation();
    if (!e.repeat) action();
  });
}

/** Touch input shares player movement, casting and the existing interaction queue. */
export class TouchControls {
  constructor(game) {
    this.g=game;this.stick=null;this.target=null;this.attack=false;this.secondary=false;
    const el=this.el=document.createElement('div');el.id='touch-controls';el.hidden=true;
    el.innerHTML=`<div id="move-stick" role="group" aria-label="移动摇杆"><i></i><span>移动</span></div>
      <button class="touch-action touch-attack" aria-label="普通攻击">攻击</button><button class="touch-action touch-secondary" aria-label="基础技能">副攻</button><button class="touch-action touch-dodge" aria-label="位移技能">闪避</button>
      <button class="touch-interact" aria-label="附近交互"><svg viewBox="0 0 32 32"><path d="M10 18V8a2 2 0 0 1 4 0v8-11a2 2 0 0 1 4 0v11-8a2 2 0 0 1 4 0v10-5a2 2 0 0 1 4 0v8c0 6-4 9-9 9-4 0-6-2-8-5l-4-6c-2-3 1-5 3-3l4 4"/></svg><span class="interact-caption">交互</span></button><div class="touch-potions"><button aria-label="使用生命药水"><svg viewBox="0 0 32 32"><path d="M12 3h8v7l6 10c5 10-25 10-20 0l6-10z"/><path d="M11 20h10M16 15v10"/></svg><b></b></button><button aria-label="使用资源药水"><svg viewBox="0 0 32 32"><path d="M12 3h8v7l6 10c5 10-25 10-20 0l6-10z"/><path d="m18 14-5 7h5l-3 6"/></svg><b></b></button></div><div class="touch-lock"></div>`;
    document.body.appendChild(el);
    const rotate=document.createElement('section');rotate.id='rotate-device';rotate.setAttribute('aria-label','请横屏游玩');rotate.setAttribute('role','dialog');rotate.setAttribute('aria-modal','true');
    rotate.innerHTML='<div class="rotate-phone" aria-hidden="true">↻</div><h2>横屏，踏入余烬</h2><p>请将手机横过来游玩</p><small>旋转期间战斗自动暂停</small><button>进入全屏</button>';
    document.body.appendChild(rotate);
    const full=rotate.querySelector('button');full.hidden=!document.documentElement.requestFullscreen;
    full.onclick=async()=>{try{await document.documentElement.requestFullscreen();await screen.orientation?.lock?.('landscape');}catch{}rotate.querySelector('p').textContent='如未自动旋转，请手动横置手机';};

    const joy=el.querySelector('#move-stick'),thumb=joy.querySelector('i');let pointer=null;
    const release=e=>{
      if(e&&e.pointerId!==pointer)return;
      const id=pointer;pointer=null;this.stick=null;
      if(id!==null&&joy.hasPointerCapture(id))joy.releasePointerCapture(id);
      thumb.style.transform='translate(-50%,-50%)';
    };
    this.releaseStick=release;
    const move=e=>{if(e.pointerId!==pointer)return;const r=joy.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2)/(r.width*.34),y=(e.clientY-r.top-r.height/2)/(r.height*.34),l=Math.max(1,Math.hypot(x,y));this.stick=stickDirection(x/l,y/l);thumb.style.transform=`translate(calc(-50% + ${x/l*32}px),calc(-50% + ${y/l*32}px))`;};
    joy.addEventListener('pointerdown',e=>{if(pointer!==null||e.button!==0||!this.active())return;e.preventDefault();pointer=e.pointerId;joy.setPointerCapture(pointer);move(e);});
    joy.addEventListener('pointermove',move);for(const type of ['pointerup','pointercancel','lostpointercapture'])joy.addEventListener(type,release);
    const held=(selector,key,slot)=>{
      const b=el.querySelector(selector);let id=null;
      b.addEventListener('pointerdown',e=>{
        if(this[key]||e.button!==0||!this.active())return;
        e.preventDefault();id=e.pointerId;b.setPointerCapture(id);this[key]=true;this.cast(slot);
      });
      for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,e=>{if(e.pointerId===id){id=null;this[key]=false;}});
      b.addEventListener('click',e=>{if(e.detail===0&&!e.pointerType)this.cast(slot);});
    };
    held('.touch-attack','attack',0);held('.touch-secondary','secondary',1);
    bindTouchAction(el.querySelector('.touch-dodge'),()=>this.cast(5));
    el.querySelector('.touch-interact').onclick=()=>this.interact();
    this.potions=[...el.querySelectorAll('.touch-potions button')];this.potions.forEach((b,i)=>bindTouchAction(b,()=>this.usePotion(i?'mp':'hp')));
    // Suppress compatibility mouse events: a tap must never become a held desktop attack.
    let tap=null;
    game.canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&!game.touchMode)return;e.preventDefault();tap={id:e.pointerId,x:e.clientX,y:e.clientY};game.canvas.setPointerCapture(e.pointerId);});
    game.canvas.addEventListener('pointerup',e=>{if(!tap||e.pointerId!==tap.id)return;e.preventDefault();if(Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<16)this.tap(e.clientX,e.clientY);tap=null;});
    game.canvas.addEventListener('pointercancel',()=>tap=null);
    window.addEventListener('blur',()=>this.reset());
    document.addEventListener('visibilitychange',()=>{if(document.hidden){this.reset();game.save(true);}});
    this.vitals=document.createElement('div');this.vitals.className='touch-vitals';this.vitals.innerHTML='<div class="touch-hp"><i></i><b></b></div><div class="touch-mp"><i></i><b></b></div>';game.ui.el.hud.appendChild(this.vitals);
  }
  skin(){
    const p=this.g.player;
    for(const [selector,slot,label]of [['.touch-attack',0,'普攻'],['.touch-secondary',1,p.skills[1].name],['.touch-dodge',5,p.skills[5].name]]){
      const b=this.el.querySelector(selector);b.innerHTML=`<span class="action-art">${p.skills[slot].icon}</span><span class="action-cooldown"></span><small class="action-label">${label}</small>`;
    }
  }
  reset(){this.releaseStick();this.attack=this.secondary=false;if(this.g.player)this.g.player.manualMove=null;this.el.hidden=true;}
  active(){const g=this.g;return innerWidth>innerHeight&&g.started&&g.player?.alive&&!g.loadingLevel&&!g.cinematic&&!g.paused&&!g.ui.inDialogue&&!g.ui.panelOpen;}
  enemy() {
    const g=this.g,p=g.player,valid=e=>e.alive&&e.pos.distanceTo(p.pos)<28&&g.level.clear(p.pos.x,p.pos.z,e.pos.x,e.pos.z,.1);
    if(this.target&&valid(this.target))return this.target;
    this.target=g.enemies.filter(valid).sort((a,b)=>a.pos.distanceToSquared(p.pos)-b.pos.distanceToSquared(p.pos))[0]??null;
    return this.target;
  }
  aim(slot) {
    const p=this.g.player,e=slot===5?null:this.enemy();
    const reach=p.skills?.[slot]?.melee;
    if(e&&(!this.stick||!reach||p.pos.distanceTo(e.pos)-e.radius<=reach-.4))return {point:e.pos.clone().setY(0),enemy:e};
    const d=this.stick??{x:Math.sin(p.facing),z:Math.cos(p.facing)};
    return {point:p.pos.clone().add(new THREE.Vector3(d.x*10,0,d.z*10)),enemy:null};
  }
  cast(slot) {
    if(!this.active())return;
    const {point,enemy}=this.aim(slot);this.g.player.castSlot(slot,point,enemy);
    if(enemy)this.g.ui.setTarget(enemy);
  }
  usePotion(kind) { if(this.active())this.g.player.usePotion(kind); }
  tap(x,y) {
    const g=this.g;if(!this.active())return;
    g.input.px={x,y};g.input.mouse.set(x/innerWidth*2-1,-y/innerHeight*2+1);g.input.update();
    const hit=g._pickHover();
    if(hit?.kind)g.queueInteraction(hit);
    else if(hit){this.target=hit;this.cast(0);}
    else {g.player.interactTarget=null;g.player.queued=null;g.player.moveTo(g.input.ground.x,g.input.ground.z);}
  }
  nearby() {
    const g=this.g;return [...g.npcs,...(g.level.interactions??[]),...g.chests.filter(c=>!c.open),...g.loot.filter(l=>l.kind==='item')].filter(o=>o.pos&&o.pos.distanceTo(g.player.pos)<12).sort((a,b)=>a.pos.distanceToSquared(g.player.pos)-b.pos.distanceToSquared(g.player.pos))[0];
  }
  interact() {
    if(!this.active())return;const o=this.nearby();if(!o)return this.g.ui.toast('靠近人物、宝箱或装备后点击交互');
    this.g.queueInteraction(o);
  }
  update() {
    const g=this.g,p=g.player,active=this.active();this.el.hidden=!active;
    p.manualMove=active?this.stick:null;
    const bars=this.vitals.children;for(const [i,value,max]of [[0,p.hp,p.maxHp],[1,p.mp,p.maxMp]]){bars[i].querySelector('i').style.width=Math.max(0,value/max*100)+'%';bars[i].querySelector('b').textContent=`${Math.ceil(value)} / ${max}`;}
    if(!active){this.reset();return;}
    if(this.stick){p.stop();p.queued=null;p.interactTarget=null;}
    if(this.attack)this.cast(0);if(this.secondary)this.cast(1);
    // Held basic attacks keep the hero planted through the gap between swings.
    if(this.attack&&(p.cds[p.skills[0].id]??0)>0)p.manualMove=null;
    for(const [selector,slot]of [['.touch-attack',0],['.touch-secondary',1],['.touch-dodge',5]]){const b=this.el.querySelector(selector),s=p.skills[slot],cd=p.cds[s.id]??0;b.querySelector('.action-cooldown').textContent=cd>.5?Math.ceil(cd):'';b.classList.toggle('cooling',cd>.5);}
    const o=this.nearby();const interact=this.el.querySelector('.touch-interact');interact.querySelector('.interact-caption').textContent=o?(o.kind==='npc'?'交谈':o.kind==='chest'?'开启':o.kind==='mechanism'?'操作':'拾取'):'交互';interact.setAttribute('aria-label',o?(o.kind==='npc'?'交谈 · ':o.kind==='chest'?'开启 · ':o.kind==='mechanism'?'操作 · ':'拾取 · ')+o.name:'附近交互');interact.classList.toggle('nearby',!!o);
    this.potions[0].querySelector('b').textContent=p.potions.hp;this.potions[1].querySelector('b').textContent=p.potions.mp;
    for(const b of this.potions){b.classList.toggle('cooling',p.potionCd>0);b.dataset.cooldown=p.potionCd>0?Math.ceil(p.potionCd):'';}
    this.el.querySelector('.touch-lock').textContent=this.target?.alive?'锁定：'+this.target.name:'自动锁敌';
  }
}
