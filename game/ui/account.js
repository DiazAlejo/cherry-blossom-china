'use strict';
/* ================= who is playing: the sign-in screen, the profile and the way into the online hub ================= */
// The server knows this browser by a random key kept here. Without a server, or with a place in a hub already in the address, the page plays on without an account.
const account={me:null,token:'',googleId:null,off:/[#&](room=|views)/.test(location.hash),kept:{key:'',player:'',vest:''},hubPlayer:'',hubName:'',hubRoom:'',saving:0,
 keep(){try{localStorage.setItem('park-account',JSON.stringify(this.kept))}catch{}},  // a private window forgets the profile when it closes
 key(){if(!this.kept.key){this.kept.key=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');this.keep()}return this.kept.key},
 async ask(method,path,body){try{
   const send=()=>fetch(path,{method,headers:{'Content-Type':'application/json',...(this.token&&{Authorization:`Bearer ${this.token}`})},body:body&&JSON.stringify(body)});
   let r=await send();
   if(r.status===401&&this.token){this.token='';const s=await this.ask('POST','/api/session',{key:this.key()});if(s.ok){this.token=s.data.token;r=await send()}}  // a page left open outlives its session
   if(r.status===429)return{ok:false,status:429,data:{error:'Too many tries. Wait a minute and try again.'}};
   return{ok:r.ok,status:r.status,data:await r.json()}}
  catch{return{ok:false,status:0,data:{error:'The server is not answering. Try again.'}}}},
 async start(){if(this.off)return;
  try{Object.assign(this.kept,JSON.parse(localStorage.getItem('park-account')))}catch{}
  const c=await this.ask('GET','/api/config');if(!c.ok||this.off){this.off=true;return}
  this.googleId=c.data.googleClientId;
  if(this.kept.key){const s=await this.ask('POST','/api/session',{key:this.kept.key});if(this.off)return;if(s.ok)this.enter(s.data);else if(s.status!==404)this.say(s.data.error)}},
 // the first screen of the page. A server that is slow to answer is not waited for, and is then left alone until the page is opened again
 async first(){await Promise.race([this.ready,new Promise(k=>setTimeout(k,4000))]);if(!this.me&&!this.loaded)this.off=true;if(this.off||this.me)return'title';this.googleButton($('#signgoogle'));return'signin'},
 enter(me){const same=me.playerId===this.kept.player,picked=same&&settings.vest!==this.kept.vest;this.me=me;this.token=me.token;this.kept.player=me.playerId;
  // the vest last picked wins: here since the last visit, or else on the server
  if(me.vest&&!picked){settings.vest=me.vest;this.kept.vest=me.vest;applySettings()}else this.saveVest();
  this.keep();this.draw();this.joinHub()},
 async saveVest(){const vest=settings.vest;if(!this.me||vest===this.kept.vest&&vest===this.me.vest)return;const r=await this.ask('PATCH','/api/me',{vest});if(r.ok&&this.me){this.me.vest=this.kept.vest=vest;this.keep()}},
 roomAddress(ticket){return `${location.origin.replace(/^http/,'ws')}/ws?ticket=${encodeURIComponent(ticket)}`},
 async joinHub(){const{playerId,name}=this.me,same=this.hubPlayer===playerId;if(same&&this.hubName===name&&hub.others.net)return;Object.assign(this,{hubPlayer:playerId,hubName:name});
  let returning;try{if(location.hash==='#return-match'){const home=JSON.parse(sessionStorage.getItem('park-hub'));if(home?.playerId===playerId)returning=home.room}}catch{}
  const r=await this.ask('POST','/api/hub/join',{returning});if(this.me?.playerId!==playerId)return;
  if(r.ok){this.hubRoom=r.data.room;this.courtPad=r.data.courtPad;try{sessionStorage.setItem('park-hub',JSON.stringify({playerId,room:r.data.room}))}catch{}
   if(location.hash==='#return-match')history.replaceState(null,'',location.pathname+location.search);hub.others.join(this.roomAddress(r.data.ticket),same)}else{this.hubRoom='';this.courtPad=undefined;hub.others.quit();hub.others.say('Could not join the online hub. You are walking alone.')}},
 say(text){for(const e of $$('#signsay,#profilesay'))e.textContent=text},
 draw(){const{me}=this;if(!me)return;const guest=me.kind==='guest';
  if(!$('#openprofile')){const b=document.createElement('button');Object.assign(b,{id:'openprofile',className:'item',innerHTML:'Profile <small id="whoami"></small>',onclick:()=>this.open()});b.dataset.row='';$('#title [data-open=sound]').before(b)}
  $('#whoami').textContent=$('#profiletag').textContent=me.tag;
  $('#profilekind').textContent=guest?'Guest profile':'Signed in with Google';
  $('#profilestats').textContent=`Online matches: ${me.matches}. Wins: ${me.wins}. ${guest?'This profile is kept in this browser. Link a device or sign in with Google so you do not lose it.':'Your name, vest and matches are saved to your account.'}`;
  $('#rename input').value=me.name;$('#linkcode').textContent='';
  for(const e of $$('#profile [data-guest]'))e.hidden=!guest;$('#keepgoogle').hidden=!guest||!this.googleId;$('#signout').hidden=guest},
 async open(){this.say('');this.draw();menu.show('profile');if(this.me.kind==='guest')this.googleButton($('#profilegoogle'));
  const r=await this.ask('GET','/api/me');if(r.ok&&this.me){Object.assign(this.me,{matches:r.data.matches,wins:r.data.wins});if(app.screen==='profile'&&!$('#linkcode').textContent&&$('#rename input').value===this.me.name)this.draw()}},
 // any of the ways in; the screen it was asked from says why one failed
 async signIn(path,given){if(this.busy)return;this.busy=true;this.say('Signing in…');const r=await this.ask('POST',path,{key:this.key(),...given});this.busy=false;
  if(!r.ok)return this.say(r.data.error);const from=app.screen;this.enter(r.data);this.say(from==='profile'?`This device now has the profile ${r.data.tag}.`:'');if(from==='signin')menu.show('title')},
 async signOut(){const r=await this.ask('POST','/api/sign-out',{key:this.key()});if(!r.ok)return this.say(r.data.error);
  Object.assign(this,{me:null,token:'',hubPlayer:'',hubRoom:'',courtPad:undefined,kept:{key:'',player:'',vest:''}});this.keep();globalThis.google?.accounts.id.disableAutoSelect();
  hub.others.quit();hub.others.say('');$('#openprofile').remove();this.say('');this.googleButton($('#signgoogle'));menu.show('signin')},
 // Google draws its own button and opens its own window; the page only receives the signed answer
 async googleButton(slot){if(!this.googleId){if(slot.id==='signgoogle')this.say('Google sign-in is not set up on this server yet.');return}
  try{this.script??=new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client?hl=en';s.onload=ok;s.onerror=no;document.head.append(s)}).then(()=>google.accounts.id.initialize({client_id:this.googleId,callback:({credential})=>this.signIn('/api/google',{credential})}));
   await this.script;slot.replaceChildren();google.accounts.id.renderButton(slot,{type:'standard',theme:'outline',size:'large',text:'signin_with',width:320})}
  catch{this.script=null;this.say('The Google button could not load. You can go on as a guest.')}}};
HINTS.signin=[['↑↓','Select'],['Enter','Confirm']];HINTS.profile=[['↑↓','Select'],['Enter','Confirm'],['Esc','Back']];
$('#asguest').onclick=()=>account.signIn('/api/guest',{});
const onSend=(form,send)=>$(form).addEventListener('submit',e=>{e.preventDefault();send($(`${form} input`).value.trim())});
onSend('#signcode',code=>account.signIn('/api/link',{code}));
onSend('#usecode',code=>account.signIn('/api/link',{code}));
onSend('#rename',async name=>{const r=await account.ask('PATCH','/api/me',{name});if(!r.ok)return account.say(r.data.error);account.enter(r.data);account.say(`You are now ${r.data.tag}.`)});
onSend('#findplayer',async tag=>{const r=await account.ask('GET',`/api/players?tag=${encodeURIComponent(tag)}`);account.say(r.ok?`Found ${r.data.tag}. Vest: ${r.data.vest??'not chosen yet'}. Online matches: ${r.data.matches}.`:r.data.error)});
$('#makecode').onclick=async()=>{const r=await account.ask('POST','/api/link-code',{});if(!r.ok)return account.say(r.data.error);$('#linkcode').textContent=`${r.data.code.slice(0,4)}-${r.data.code.slice(4)}`;account.say('Enter this code on the other device. It works once, for 10 minutes.')};
$('#signout').onclick=()=>account.signOut();$('#profileback').onclick=()=>menu.show('title');
$('#vest').addEventListener('click',()=>{clearTimeout(account.saving);account.saving=setTimeout(()=>account.saveVest(),600)});  // arrow keys step through several
account.ready=account.start().finally(()=>{account.loaded=true});
