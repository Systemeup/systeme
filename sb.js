/* SYSTÈME — couche PWA : connexion Supabase, synchronisation, notifications push.
   Chargé avant le script principal. Inactif si config.js n'est pas rempli. */
(function(){
 const CFG=window.SYS_CONFIG||{};
 const ok=!!(CFG.supabaseUrl&&CFG.supabaseAnonKey&&window.supabase&&!/A_REMPLIR/.test(CFG.supabaseUrl+CFG.supabaseAnonKey));
 const SBX={enabled:ok,user:null,client:null,_wait:[],pushOK:('serviceWorker' in navigator)&&('PushManager' in window)&&('Notification' in window)};
 window.SBX=SBX;
 const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 SBX.standalone=standalone;
 const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 SBX.isIOS=isIOS;

 /* ---------- service worker ---------- */
 if('serviceWorker' in navigator){window.addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').catch(()=>{})})}

 if(!ok)return;
 const sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 SBX.client=sb;

 /* ---------- écran de connexion ---------- */
 const css=`#sbx{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:rgba(5,8,15,.92);backdrop-filter:blur(6px);font-family:inherit;padding:20px}
 #sbx .bx{width:min(380px,100%);background:#0E1424;border:1px solid #24304D;border-radius:18px;padding:22px;color:#E6ECF7;box-shadow:0 20px 60px rgba(0,0,0,.5)}
 #sbx h2{margin:0 0 4px;font-size:20px}#sbx p{margin:0 0 14px;color:#93A0BC;font-size:14px;line-height:1.45}
 #sbx input{width:100%;box-sizing:border-box;margin:0 0 10px;padding:12px 14px;border-radius:12px;border:1px solid #2A3757;background:#0A0F1B;color:#E6ECF7;font-size:16px}
 #sbx button{width:100%;padding:12px;border-radius:12px;border:0;font-weight:700;font-size:15px;margin-top:4px;cursor:pointer}
 #sbx .p{background:#00F0FF;color:#06101C}#sbx .s{background:#1A2338;color:#E6ECF7}#sbx .g{background:none;color:#93A0BC;font-weight:500}
 #sbx .er{color:#FF6B8B;font-size:13px;min-height:18px;margin:2px 0 6px}`;
 function loginUI(){
  if(document.getElementById('sbx'))return;
  const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
  const d=document.createElement('div');d.id='sbx';
  d.innerHTML=`<div class="bx"><h2>Connexion au SYSTÈME</h2><p>Ton compte synchronise ta progression entre ton iPhone et ton ordinateur.</p>
  <input id="sbe" type="email" autocomplete="email" placeholder="Email" inputmode="email">
  <input id="sbp" type="password" autocomplete="current-password" placeholder="Mot de passe (8 caractères min.)">
  <div class="er" id="sber"></div>
  <button class="p" id="sbin">Se connecter</button><button class="s" id="sbup">Créer mon compte</button><button class="g" id="sbla">Plus tard (sauvegarde locale)</button></div>`;
  document.body.appendChild(d);
  const er=t=>{d.querySelector('#sber').textContent=t||''};
  const vals=()=>[d.querySelector('#sbe').value.trim(),d.querySelector('#sbp').value];
  d.querySelector('#sbin').onclick=async()=>{const[e,p]=vals();er('Connexion…');const{error}=await sb.auth.signInWithPassword({email:e,password:p});if(error)er(trad(error.message))};
  d.querySelector('#sbup').onclick=async()=>{const[e,p]=vals();if(p.length<8)return er('Mot de passe : 8 caractères minimum.');er('Création du compte…');const{data,error}=await sb.auth.signUp({email:e,password:p});if(error)return er(trad(error.message));if(!data.session)er('Compte créé. Confirme l’email reçu, puis connecte-toi.')};
  d.querySelector('#sbla').onclick=()=>{d.remove();window.dispatchEvent(new Event('sbx-later'))};
 }
 function trad(m){if(/Invalid login/i.test(m))return'Email ou mot de passe incorrect.';if(/already registered/i.test(m))return'Ce compte existe déjà : connecte-toi.';if(/Email not confirmed/i.test(m))return'Confirme d’abord l’email reçu.';return m}
 SBX.showLogin=loginUI;
 SBX.logout=async()=>{await sb.auth.signOut();location.reload()};

 function setUser(u){const was=SBX.user;SBX.user=u||null;if(u){const el=document.getElementById('sbx');if(el)el.remove();if(!was){SBX._wait.splice(0).forEach(f=>f(u))}}}
 sb.auth.onAuthStateChange((_ev,session)=>setUser(session&&session.user));
 sb.auth.getSession().then(({data})=>{if(data.session)setUser(data.session.user);else{const go=()=>loginUI();document.readyState==='loading'?document.addEventListener('DOMContentLoaded',go):go()}});
 SBX.whenUser=()=>SBX.user?Promise.resolve(SBX.user):new Promise(r=>SBX._wait.push(r));

 /* ---------- référence de sauvegarde (même interface que le db de Claude) ---------- */
 SBX.ref=async()=>{const u=await SBX.whenUser();const uid=u.id;
  const snap=row=>({exists:!!row,data:()=>row?{json:row.json,savedAt:+row.saved_at}:{},metadata:{fromCache:false}});
  return{
   async set(p){const{error}=await sb.from('saves').upsert({user_id:uid,json:p.json,saved_at:p.savedAt,updated_at:new Date().toISOString()});if(error)throw error},
   onSnapshot(cb,onErr){
    const pull=async()=>{const{data,error}=await sb.from('saves').select('json,saved_at').eq('user_id',uid).maybeSingle();if(error){onErr&&onErr(error);return}cb(snap(data))};
    pull();
    try{sb.channel('saves-'+uid).on('postgres_changes',{event:'*',schema:'public',table:'saves',filter:'user_id=eq.'+uid},pl=>{if(pl.new)cb(snap(pl.new))}).subscribe()}catch(e){}
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')pull()});
    return()=>{}}}};


 /* ---------- amis ---------- */
 const CODE_CH='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
 const mkCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>CODE_CH[b%CODE_CH.length]).join('');
 SBX.social={
  _me:null,
  async me(){if(!SBX.user)return null;if(this._me)return this._me;const{data,error}=await sb.from('profiles').select('code,name').eq('user_id',SBX.user.id).maybeSingle();if(error)throw error;this._me=data;return data},
  async publish(name,card){if(!SBX.user)return;let me=await this.me().catch(()=>null);
   if(!me){for(let i=0;i<4;i++){const code=mkCode();const{error}=await sb.from('profiles').insert({user_id:SBX.user.id,code,name,card});if(!error){this._me={code,name};return}if(!/duplicate|unique/i.test(error.message))throw error}return}
   const{error}=await sb.from('profiles').update({name,card,updated_at:new Date().toISOString()}).eq('user_id',SBX.user.id);if(error)throw error;me.name=name},
  async add(code){const{data,error}=await sb.rpc('add_friend',{friend_code:code});if(error)throw new Error(error.message.replace(/^.*?: /,''));return data},
  async requests(){const{data,error}=await sb.rpc('friend_requests');if(error)throw error;return data||[]},
  async accept(id){const{error}=await sb.from('friendships').update({status:'accepted'}).eq('id',id);if(error)throw error},
  async remove(id){const{error}=await sb.from('friendships').delete().eq('id',id);if(error)throw error},
  async friends(){const uid=SBX.user.id;const{data:fr,error}=await sb.from('friendships').select('id,requester,addressee').eq('status','accepted');if(error)throw error;
   const ids=(fr||[]).map(f=>f.requester===uid?f.addressee:f.requester);if(!ids.length)return[];
   const{data:ps,error:e2}=await sb.from('profiles').select('user_id,name,card,updated_at').in('user_id',ids);if(e2)throw e2;
   return(ps||[]).map(p=>({...p,fid:(fr.find(f=>f.requester===p.user_id||f.addressee===p.user_id)||{}).id}))}
 };
 /* ---------- notifications push ---------- */
 const b64u=s=>{const p='='.repeat((4-s.length%4)%4),b=(s+p).replace(/-/g,'+').replace(/_/g,'/'),r=atob(b);return Uint8Array.from(r,c=>c.charCodeAt(0))};
 SBX.pushState=async()=>{
  if(!SBX.pushOK)return isIOS&&!standalone()?'install':'unsupported';
  if(isIOS&&!standalone())return'install';
  if(Notification.permission==='denied')return'denied';
  const reg=await navigator.serviceWorker.ready;const s=await reg.pushManager.getSubscription();
  return s?'on':'off'};
 SBX.enablePush=async(prefs)=>{
  if(!SBX.user)throw new Error('Connecte-toi d’abord.');
  const perm=await Notification.requestPermission();if(perm!=='granted')throw new Error('Notifications refusées dans les réglages de l’iPhone.');
  const reg=await navigator.serviceWorker.ready;let s=await reg.pushManager.getSubscription();
  if(!s)s=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(CFG.vapidPublicKey)});
  return SBX.savePrefs(prefs,s)};
 SBX.savePrefs=async(prefs,s)=>{
  if(!SBX.user)return;const reg=await navigator.serviceWorker.ready;s=s||await reg.pushManager.getSubscription();if(!s)return;
  const j=s.toJSON();const{error}=await sb.from('push_subs').upsert({endpoint:j.endpoint,user_id:SBX.user.id,p256dh:j.keys.p256dh,auth:j.keys.auth,tz:Intl.DateTimeFormat().resolvedOptions().timeZone||'Europe/Paris',prefs},{onConflict:'endpoint'});
  if(error)throw error;return true};
 SBX.disablePush=async()=>{const reg=await navigator.serviceWorker.ready;const s=await reg.pushManager.getSubscription();if(s){await sb.from('push_subs').delete().eq('endpoint',s.endpoint);await s.unsubscribe()}};
 SBX.testPush=async()=>{const reg=await navigator.serviceWorker.ready;const s=await reg.pushManager.getSubscription();if(!s)throw new Error('Notifications non activées.');
  const{data:{session}}=await sb.auth.getSession();
  const r=await fetch(CFG.supabaseUrl+'/functions/v1/'+(CFG.fnName||'notify'),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token,apikey:CFG.supabaseAnonKey},body:JSON.stringify({test:true,endpoint:s.endpoint})});
  if(!r.ok)throw new Error('Serveur : '+r.status+' '+(await r.text()).slice(0,120));return true};
})();
