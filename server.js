// SUSPECT - murder mystery multiplayer server (Node + ws)
const http=require('http'),fs=require('fs'),path=require('path');
const {WebSocketServer}=require('ws');
const ML=require('./public/map.js');const M=ML.build();
const PORT=process.env.PORT||3000,PUB=path.join(__dirname,'public');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.png':'image/png'};
const srv=http.createServer((req,res)=>{let p=decodeURIComponent(req.url.split('?')[0]);if(p=='/')p='/index.html';
 const f=path.join(PUB,path.normalize(p));if(!f.startsWith(PUB)){res.writeHead(403);return res.end()}
 fs.readFile(f,(e,d)=>{if(e){res.writeHead(404);return res.end('not found')}res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});res.end(d)})});
const wss=new WebSocketServer({server:srv});

const MAXP=8,ROUND=300,KILLCD=25;
const COLORS=['#e8403a','#3a7ae8','#3cc850','#f2c230','#a058e8','#f08a30','#30d0d0','#f478b8'];
const BOTN=['Blocky','Noob','Pixel','Bacon','Turbo','Nugget','Ziggy','Captain','Waffles','Sprout','Muffin','Rex','Jelly','Biscuit','Ninja','Pickles','Taco','Bolt','Coco','Dino'];
const games=new Map();let NID=1;
const rnd=a=>a[Math.random()*a.length|0];
function newCode(){let c;do{c=Math.random().toString(36).slice(2,7).toUpperCase()}while(c.length<5||games.has(c));return c}
function botCount(h,on){if(h<=1)return MAXP-1;if(!on)return 0;return Math.max(0,Math.min(3,MAXP-h))}
function newGame(priv){const g={code:newCode(),priv,players:[],botsOn:true,state:'lobby',host:null,t:0,bodies:[],chatQ:[],countdown:priv?null:15};games.set(g.code,g);return g}
const humans=g=>g.players.filter(p=>!p.bot);
function mkP(name,ws,bot){return{id:NID++,name,ws,bot,color:'#fff',x:0,z:0,ry:0,alive:true,role:'crew',sus:{},seen:{},found:new Set(),path:[],cd:0,aimT:0,chatT:6+Math.random()*15,lastShot:-9,idle:0,repath:0}}
function send(p,o){if(p.ws&&p.ws.readyState==1)p.ws.send(JSON.stringify(o))}
function bc(g,o){const s=JSON.stringify(o);for(const p of g.players)if(p.ws&&p.ws.readyState==1)p.ws.send(s)}
function fillBots(g){g.players=g.players.filter(p=>!p.bot);const n=botCount(g.players.length,g.botsOn),used=new Set(g.players.map(p=>p.name.toLowerCase()));
 for(let i=0;i<n;i++){let nm;do{nm=rnd(BOTN)+(Math.random()<.4?(10+Math.random()*89|0):'')}while(used.has(nm.toLowerCase()));used.add(nm.toLowerCase());g.players.push(mkP(nm,null,true))}
 g.players.forEach((p,i)=>p.color=COLORS[i%COLORS.length])}
function lobbyMsg(g){bc(g,{t:'lobby',code:g.code,priv:g.priv,host:g.host,botsOn:g.botsOn,countdown:g.countdown==null?null:Math.ceil(g.countdown),players:g.players.map(p=>({id:p.id,name:p.name,bot:p.bot,color:p.color}))})}
const area=p=>ML.areaOf(M,p.x,p.z),dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function canSee(a,b){const d=dist(a,b);if(d>16)return false;return area(a)==area(b)||d<5}

function start(g){fillBots(g);g.state='play';g.t=0;g.bodies=[];g.chatQ=[];
 const lob=M.rooms.find(r=>r.name=='Lobby');
 g.players.forEach((p,i)=>{const a=i/g.players.length*Math.PI*2;Object.assign(p,{x:lob.cx+Math.cos(a)*3.5,z:lob.cz+Math.sin(a)*3.5,ry:0,alive:true,role:'crew',sus:{},seen:{},found:new Set(),path:[],knows:null,aimT:0,victim:null,follow:null,stay:0,cd:0,lastShot:-9,idle:1+Math.random()*3,chatT:8+Math.random()*15})});
 const imp=rnd(g.players);imp.role='imp';imp.cd=15;g.imp=imp.id;
 for(const p of g.players)send(p,{t:'start',you:p.id,role:p.role,cd:p.role=='imp'?15:0,time:ROUND,players:g.players.map(q=>({id:q.id,name:q.name,bot:q.bot,color:q.color,x:q.x,z:q.z}))})}
function end(g,winner,why){if(g.state!='play')return;g.state='end';const imp=g.players.find(p=>p.id==g.imp);
 bc(g,{t:'end',winner,why,imp:g.imp,impName:imp?imp.name:'(left)'});
 setTimeout(()=>{if(!games.has(g.code)||g.state!='end')return;g.state='lobby';g.countdown=g.priv?null:15;fillBots(g);lobbyMsg(g)},9000)}
function checkWin(g){if(g.state!='play')return;const imp=g.players.find(p=>p.role=='imp');
 if(!imp||!imp.alive)return end(g,'crew',imp?'The imposter is dead.':'The imposter left the game.');
 if(g.players.filter(p=>p.alive&&p.role!='imp').length<=1)end(g,'imp',`${imp.name} eliminated the crew.`)}
function sys(g,text){bc(g,{t:'chat',sys:1,text})}
function say(g,b,text,delay){g.chatQ.push({at:g.t+(delay==null?1+Math.random()*2.5:delay),id:b.id,text})}

function die(g,p,how,by){if(!p.alive)return;p.alive=false;const a=area(p);g.bodies.push({id:p.id,name:p.name,x:p.x,z:p.z,a});
 bc(g,{t:'dead',id:p.id,by:by?by.id:0,how,x:p.x,z:p.z});
 if(how=='knife')for(const w of g.players)if(w.bot&&w.alive&&w!==by&&w.role!='imp'&&canSee(w,p)&&dist(w,p)<12){w.knows=by;w.sus[by.id]=300;say(g,w,rnd([`${by.name} JUST KILLED ${p.name} IN ${a.toUpperCase()}!!`,`I SAW IT!! ${by.name} is the imposter!`,`${by.name} stabbed ${p.name}!! get them!`]),.5+Math.random())}}
function shoot(g,s,t){if(g.state!='play'||!s.alive||!t||!t.alive||s===t)return;if(g.t-s.lastShot<.8||dist(s,t)>40)return;s.lastShot=g.t;
 bc(g,{t:'shot',from:s.id,to:t.id});
 if(t.role=='imp'){die(g,t,'shot',s);return end(g,'crew',`${s.name} shot the imposter, ${t.name}!`)}
 die(g,t,'shot',s);die(g,s,'misfire',s);sys(g,`💥 ${s.name} shot ${t.name}, who was innocent. They both died.`);checkWin(g)}
function knife(g,k,v){if(g.state!='play'||!k.alive||k.role!='imp'||k.cd>0||!v||!v.alive||v===k||dist(k,v)>3)return;die(g,v,'knife',k);k.cd=KILLCD;send(k,{t:'cd',v:KILLCD});checkWin(g)}

// ---------- bot brain: answers questions from what each bot actually saw ----------
const ago=(g,t)=>{const s=Math.round(g.t-t);return s<5?'just now':s+'s ago'};
function topSus(g,b){let top=null,ts=25;for(const o of g.players){if(o===b||!o.alive)continue;const s=(b.knows===o?999:0)+(b.sus[o.id]||0);if(s>ts){ts=s;top=o}}return top}
function answer(g,b,from,low,others){
 const lie=b.role=='imp',a=area(b),fake=()=>rnd(g.players.filter(p=>p.alive&&p!==b&&p.role!='imp'));
 const tgt=others[0];
 if(/^(hi|hey|hello|yo|sup|hii+)\b/.test(low))return rnd([`hey ${from.name}!`,'yo','hi 👋',`sup ${from.name}`]);
 if(/thank|thx|ty\b/.test(low))return rnd(['np!','anytime','👍']);
 if(/are you (the )?(imp|killer|murder)|is it you|did you (do it|kill)|r u (the )?imp|you('re| are) (the )?imp|you('re| are) sus/.test(low))return rnd(lie?["no?? I've been doing my rounds","why would it be me","I'm literally innocent bro",`nah, I bet it's ${(fake()||from).name}`]:["no! I'm crew 😭","not me, I swear","I'm innocent, I've been in "+a,"it's not me, ask anyone"]);
 if(tgt&&/(is|was) .*(imp|killer|sus|safe|innocent|crew|trust)|(trust|clear|suspect)/.test(low)){const s=(b.knows===tgt?999:0)+(b.sus[tgt.id]||0);
  if(lie)return tgt.role=='imp'?'idk':rnd([`${tgt.name} has been acting weird tbh`,`I don't trust ${tgt.name}`,`${tgt.name}?? kinda sus yeah`]);
  if(s>200)return `YES. I SAW ${tgt.name} kill someone!!`;if(s>60)return `${tgt.name} is really sus to me`;if(s>20)return `a little sus maybe`;return rnd([`I think ${tgt.name} is safe`,`${tgt.name} seems fine to me`,`no idea about ${tgt.name} yet`])}
 if(tgt&&/where|seen|see|saw|last|find/.test(low)){if(!tgt.alive)return `${tgt.name} is dead...`;const s=b.seen[tgt.id];
  if(lie&&Math.random()<.4)return `last saw ${tgt.name} in ${rnd(M.rooms).name}`;return s?`last saw ${tgt.name} in ${s.a}, ${ago(g,s.t)}`:`haven't seen ${tgt.name} at all`}
 if(/where (are|r) (you|u)|where you at|wya|where are y/.test(low))return rnd([`I'm in ${a}`,`${a}`,`in ${a} rn`]);
 if(/who.*(with|see|saw|seen)|see anyone|seen anyone|saw anyone/.test(low)){const l=Object.entries(b.seen).filter(([,s])=>g.t-s.t<30).map(([id])=>g.players.find(p=>p.id==+id)).filter(p=>p&&p.alive&&p!==b);
  return l.length?`recently I saw ${l.map(p=>p.name).join(', ')}`:'nobody, been alone for a while 😬'}
 if(/who.*(imp|killer|did it|kill|murder|sus)|any (idea|clue)|suspect|thoughts|what do you think/.test(low)){if(lie){const f=fake();return f?rnd([`I think it's ${f.name}`,`${f.name} for sure`,`${f.name} keeps disappearing...`]):'idk'}
  const t=topSus(g,b);return t?(b.knows===t?`it's ${t.name}! I SAW IT`:`my guess is ${t.name}`):rnd(['no clue yet','idk, no evidence','nobody stands out yet'])}
 if(/body|bodies|dead|died|who.*(dead|died|gone)/.test(low)){const l=g.bodies.filter(x=>b.found.has(x.id));const all=g.bodies.length;
  return l.length?`I found ${l.map(x=>x.name+' in '+x.a).join(', ')}`:all?`${all} dead so far, I haven't found any bodies myself`:'nobody died yet'}
 if(/time|how long|minute|clock/.test(low)){const s=Math.max(0,Math.ceil(ROUND-g.t));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')} left`}
 if(/how many|alive|players|people left|us left/.test(low)){const n=g.players.filter(p=>p.alive).length;return `${n} of us alive`}
 if(/follow|come( with| here|)|help me|protect|stick with/.test(low)){b.follow=from;b.followT=25;b.path=[];return rnd(['coming!','on my way','ok I\'ll stick with you','got your back'])}
 if(/stay|wait|stop|stand/.test(low)){b.follow=null;b.stay=10;b.path=[];return rnd(['ok waiting','staying here','👍'])}
 if(tgt&&/shoot|kill|get|attack/.test(low)){if(lie)return `ok I'll watch ${tgt.name}`;b.sus[tgt.id]=(b.sus[tgt.id]||0)+30;return (b.sus[tgt.id]||0)>69?`on it 🔫`:`I'm not sure about ${tgt.name} yet...`}
 if(/what.*(doing|up)|wyd/.test(low))return b.victim||b.knows?'hunting 👀':b.follow?`following ${b.follow.name}`:`walking around ${a}`;
 if(/lol|lmao|haha|😂/.test(low))return rnd(['lol','😂','LMAO']);
 if(/innocent|not me|trust me/.test(low))return rnd(lie?['ok I believe you','sure 👍']:(b.sus[from.id]||0)>40?['hmm idk...','prove it',"that's what the imposter would say"]:['ok I trust you','alright','👍']);
 if(/how are|how r u|you ok/.test(low))return rnd(['scared lol','fine, just paranoid','ok so far']);
 if(/name|who are you/.test(low))return `I'm ${b.name}`;
 if(/yes|yeah|yep/.test(low))return rnd(['ok','alright','👍']);if(/\bno\b|nope|nah/.test(low))return rnd(['ok...','fair','hmm']);
 return rnd(['hmm?','what do you mean','idk','huh','true','ok','fr?','not sure tbh'])}
function hear(g,from,text){const low=text.toLowerCase();const accuse=/sus|imp|kill|did it|shoot|liar|murder|it was|its /.test(low)&&!/\?/.test(low);
 const named=g.players.filter(p=>p!==from&&p.name.length>=2&&low.includes(p.name.toLowerCase()));
 if(accuse)for(const p of named)for(const b of g.players)if(b.bot&&b.alive&&b!==p&&b.role!='imp')b.sus[p.id]=(b.sus[p.id]||0)+(from.bot?14:24);
 if(from.bot)return; // bots only answer humans (avoids endless bot chatter)
 const live=g.players.filter(b=>b.bot&&b.alive);
 let resp=named.filter(p=>p.bot&&p.alive);const others=named.filter(p=>!resp.includes(p)||named.length>1);
 if(resp.length){const r=resp[0];const rest=named.filter(p=>p!==r);
  if(!rest.length&&/imp|sus|kill|did it|murder|liar|shoot/.test(low)){say(g,r,rnd(["it wasn't me!!","what?? I was in "+area(r),"no way, I'm innocent","why me 😭","stop lying "+from.name,"I'm crew I swear"]));return}
  if(!rest.length&&/where/.test(low)){say(g,r,rnd([`I'm in ${area(r)}`,`${area(r)}`,`in ${area(r)} rn`]));return}
  say(g,r,answer(g,r,from,low,rest.length?rest:named.filter(p=>p!==r)));return}
 if(/\?|anyone|guys|everyone|where|who|how|what|help|follow|you/.test(low)||named.length){const near=live.slice().sort((x,y)=>dist(x,from)-dist(y,from));
  const n=/everyone|guys|all/.test(low)?Math.min(3,near.length):1;for(let i=0;i<n;i++)say(g,near[i],answer(g,near[i],from,low,named),1+i*1.2+Math.random())}}

function nearestWp(x,z){const ar=ML.areaOf(M,x,z);let best=0,bd=1e9;for(let i=0;i<M.wps.length;i++){const w=M.wps[i];const d=Math.hypot(w.x-x,w.z-z)+(ML.areaOf(M,w.x,w.z)==ar?0:60);if(d<bd){bd=d;best=i}}return best}
function pathTo(b,x,z){const s=nearestWp(b.x,b.z),e=nearestWp(x,z),prev=new Map([[s,-1]]),q=[s];
 while(q.length){const c=q.shift();if(c==e)break;for(const n of M.wps[c].n)if(!prev.has(n)){prev.set(n,c);q.push(n)}}
 const pts=[];let c=e;while(c!=null&&c!=-1){pts.unshift({x:M.wps[c].x,z:M.wps[c].z});c=prev.get(c)}pts.push({x,z});b.path=pts}
function idleChat(g,b,alive){const a=area(b),r=rnd(alive)||b;let top=null,ts=30;for(const o of alive){const s=b.sus[o.id]||0;if(s>ts){ts=s;top=o}}
 if(top&&b.role!='imp'&&Math.random()<.6)return say(g,b,rnd([`${top.name} is acting kinda sus`,`I don't trust ${top.name}`,`keep an eye on ${top.name} 👀`,`${top.name} where were you??`]),0);
 if(b.role=='imp'&&Math.random()<.3)return say(g,b,rnd([`${r.name} is sus ngl`,`${r.name} was following me...`,`I think it's ${r.name}`]),0);
 say(g,b,rnd([`${a} is clear`,`anyone in ${a}?`,`where is everyone??`,`I'm in ${a}`,`this is sus...`,`stick together guys`,`gun ready 🔫`,`who is it 👀`,`I trust ${r.name}`,`${r.name} where are you?`,`so quiet...`,`I'm scared lol`]),0)}

function botTick(g,b,dt){if(!b.alive)return;const alive=g.players.filter(p=>p.alive&&p!==b);
 for(const o of alive)if(canSee(b,o))b.seen[o.id]={a:area(o),t:g.t};
 for(const body of g.bodies){if(b.found.has(body.id))continue;
  if(Math.hypot(body.x-b.x,body.z-b.z)<6&&ML.areaOf(M,body.x,body.z)==area(b)){b.found.add(body.id);
   const sus=Object.entries(b.seen).filter(([id,s])=>s.a==body.a&&g.t-s.t<45&&+id!=body.id).map(([id])=>g.players.find(p=>p.id==+id)).filter(p=>p&&p.alive&&p!==b);
   if(b.role=='imp'){if(!body.rep&&Math.random()<.6){body.rep=1;const fr=alive.filter(p=>p.role!='imp');const v=rnd(fr);say(g,b,`${body.name} is dead in ${body.a}!! I think ${v?v.name:'someone'} did it`)}}
   else{for(const s of sus)b.sus[s.id]=(b.sus[s.id]||0)+(sus.length==1?55:28);
    if(!body.rep){body.rep=1;say(g,b,`I found ${body.name}'s body in ${body.a}! `+(sus.length?`I saw ${sus.map(s=>s.name).join(' and ')} around there.`:`I didn't see anyone...`))}}}}
 b.chatT-=dt;if(b.chatT<=0){b.chatT=20+Math.random()*30;idleChat(g,b,alive)}
 let goal=null,spd=3.6;
 if(b.role=='imp'){b.cd-=dt;
  if(b.cd<=0){if(b.victim&&!b.victim.alive)b.victim=null;
   const iso=v=>!alive.some(o=>o!==v&&dist(o,v)<6.5);
   if(!b.victim){const c=alive.filter(v=>v.role!='imp'&&dist(b,v)<30&&iso(v)).sort((x,y)=>dist(b,x)-dist(b,y))[0];if(c)b.victim=c}
   if(b.victim){const v=b.victim;if(!iso(v))b.victim=null;else if(dist(b,v)<1.8){if(!alive.some(o=>o!==v&&dist(o,b)<6)){die(g,v,'knife',b);b.cd=18+Math.random()*8;b.victim=null;b.path=[];checkWin(g);return}}else{goal=v;spd=4.4}}}}
 else{if(b.knows&&!b.knows.alive)b.knows=null;let tgt=b.knows;
  if(!tgt){let bs=69;for(const o of alive){const s=b.sus[o.id]||0;if(s>bs){bs=s;tgt=o}}}
  if(tgt){if(canSee(b,tgt)&&dist(b,tgt)<18){b.aimT+=dt;b.path=[];b.ry=Math.atan2(tgt.x-b.x,tgt.z-b.z);if(b.aimT>(b.knows?1.2:2.6)){b.aimT=0;shoot(g,b,tgt)}return}b.aimT=0;goal=tgt;spd=4.2}}
 if(!goal&&b.follow){b.followT-=dt;if(!b.follow.alive||b.followT<=0)b.follow=null;else if(dist(b,b.follow)>3){goal=b.follow;spd=4.6}else{b.path=[];return}}
 if(!goal&&b.stay>0){b.stay-=dt;b.path=[];return}
 if(goal){b.repath-=dt;if(b.repath<=0||!b.path.length){b.repath=1;if(area(b)==area(goal)||dist(b,goal)<4)b.path=[{x:goal.x,z:goal.z}];else pathTo(b,goal.x,goal.z)}}
 else if(!b.path.length){b.idle-=dt;if(b.idle<=0){const r=rnd(M.rooms);pathTo(b,r.cx+(Math.random()-.5)*6,r.cz+(Math.random()-.5)*6);b.idle=2+Math.random()*6}}
 if(b.path.length){const p=b.path[0],dx=p.x-b.x,dz=p.z-b.z,d=Math.hypot(dx,dz);if(d<.3)b.path.shift();else{const s=Math.min(d,spd*dt);b.x+=dx/d*s;b.z+=dz/d*s;b.ry=Math.atan2(dx,dz)}}}

setInterval(()=>{const dt=.1;for(const g of games.values()){
 if(g.state=='lobby'){if(!g.priv&&humans(g).length){const before=Math.ceil(g.countdown);g.countdown-=dt;if(Math.ceil(g.countdown)!=before)lobbyMsg(g);if(g.countdown<=0)start(g)}}
 else if(g.state=='play'){g.t+=dt;
  for(const p of g.players){if(p.bot)botTick(g,p,dt);else if(p.role=='imp')p.cd-=dt;if(g.state!='play')break}
  if(g.state!='play')continue;
  g.chatQ=g.chatQ.filter(m=>{if(m.at>g.t)return true;const b=g.players.find(p=>p.id==m.id);if(b&&b.alive){bc(g,{t:'chat',id:b.id,name:b.name,color:b.color,text:m.text});hear(g,b,m.text)}return false});
  if(g.t>=ROUND)end(g,'crew','Time ran out. The imposter failed.');
  bc(g,{t:'s',time:Math.max(0,Math.ceil(ROUND-g.t)),p:g.players.map(p=>[p.id,Math.round(p.x*100)/100,Math.round(p.z*100)/100,Math.round(p.ry*100)/100,p.alive?1:0])})}}},100);

wss.on('connection',ws=>{let me=null,g=null;
 const leave=()=>{if(!g||!me)return;const gg=g;g=null;gg.players=gg.players.filter(p=>p!==me);
  if(!humans(gg).length){games.delete(gg.code);return}
  if(gg.host==me.id)gg.host=humans(gg)[0].id;
  if(gg.state=='lobby'){fillBots(gg);lobbyMsg(gg)}else{bc(gg,{t:'left',id:me.id});sys(gg,`${me.name} left the game.`);if(gg.state=='play')checkWin(gg);lobbyMsg(gg)}};
 ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch(e){return}
  if(m.t=='quick'||m.t=='create'||m.t=='join'){leave();
   const name=String(m.name||'').replace(/[<>&"]/g,'').trim().slice(0,16)||'Player'+(Math.random()*999|0);let gg;
   if(m.t=='quick')gg=[...games.values()].find(x=>!x.priv&&x.state=='lobby'&&humans(x).length<MAXP)||newGame(false);
   else if(m.t=='create')gg=newGame(true);
   else{gg=games.get(String(m.code||'').trim().toUpperCase());if(!gg)return ws.send(JSON.stringify({t:'err',msg:'No server found with that code.'}));if(humans(gg).length>=MAXP)return ws.send(JSON.stringify({t:'err',msg:'That server is full (8/8).'}))}
   g=gg;me=mkP(name,ws,false);
   if(g.state=='lobby'){g.players=g.players.filter(p=>!p.bot);g.players.push(me);if(!g.host||!g.players.some(p=>p.id==g.host))g.host=me.id;fillBots(g);lobbyMsg(g)}
   else{me.alive=false;me.color='#bbbbbb';g.players.push(me);send(me,{t:'spectate',code:g.code})}
   return}
  if(!g||!me)return;
  if(m.t=='bots'&&g.host==me.id&&g.priv&&g.state=='lobby'){g.botsOn=!!m.on;fillBots(g);lobbyMsg(g)}
  else if(m.t=='start'&&g.host==me.id&&g.state=='lobby')start(g);
  else if(m.t=='pos'&&g.state=='play'&&me.alive){const x=+m.x,z=+m.z;if(isFinite(x)&&isFinite(z)){me.x=Math.max(-2,Math.min(M.W+2,x));me.z=Math.max(-2,Math.min(M.W+2,z));me.ry=+m.ry||0}}
  else if(m.t=='shoot')shoot(g,me,g.players.find(p=>p.id==m.id));
  else if(m.t=='kill')knife(g,me,g.players.find(p=>p.id==m.id));
  else if(m.t=='chat'){const text=String(m.text||'').replace(/[<>]/g,'').trim().slice(0,120);if(!text)return;
   if(g.state=='play'&&!me.alive){for(const p of g.players)if(!p.bot&&!p.alive)send(p,{t:'chat',id:me.id,name:me.name,color:me.color,text,dead:1})}
   else{bc(g,{t:'chat',id:me.id,name:me.name,color:me.color,text});if(g.state=='play')hear(g,me,text)}}});
 ws.on('close',leave)});
srv.listen(PORT,()=>console.log('SUSPECT server on http://localhost:'+PORT));
