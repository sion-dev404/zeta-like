(function(){const e=document.createElement("link").relList;if(e&&e.supports&&e.supports("modulepreload"))return;for(const n of document.querySelectorAll('link[rel="modulepreload"]'))a(n);new MutationObserver(n=>{for(const i of n)if(i.type==="childList")for(const r of i.addedNodes)r.tagName==="LINK"&&r.rel==="modulepreload"&&a(r)}).observe(document,{childList:!0,subtree:!0});function s(n){const i={};return n.integrity&&(i.integrity=n.integrity),n.referrerPolicy&&(i.referrerPolicy=n.referrerPolicy),n.crossOrigin==="use-credentials"?i.credentials="include":n.crossOrigin==="anonymous"?i.credentials="omit":i.credentials="same-origin",i}function a(n){if(n.ep)return;n.ep=!0;const i=s(n);fetch(n.href,i)}})();const K="https://zeta-like.hangul-editor-cloud.workers.dev",W=(location.hostname.endsWith("github.io")?K:"")+"/api",V=document.getElementById("app"),C=["#3b5bdb","#1c7ed6","#0ca678","#e8590c","#d6336c","#7048e8","#495057","#f08c00"],H=["로맨스","판타지","학원","일상","액션","이세계","현대","힐링","미스터리","친구"];let f=localStorage.getItem("token")||"",u=null;const o=t=>String(t??"").replace(/[&<>"']/g,e=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[e]),L=t=>o(t).replace(/\*([^*\n]+)\*/g,"<em>*$1*</em>");function $(t){const e=document.getElementById("toast");e.textContent=t,e.classList.add("show"),clearTimeout($.t),$.t=setTimeout(()=>e.classList.remove("show"),2200)}async function c(t,e={}){const s=await fetch(W+t,{method:e.method||"GET",headers:{"content-type":"application/json",...f?{authorization:"Bearer "+f}:{}},body:e.body?JSON.stringify(e.body):void 0});if(e.raw)return s;const a=await s.json().catch(()=>({}));if(!s.ok)throw s.status===401&&f&&M(!1),new Error(a.error||"요청에 실패했어요.");return a}function M(t=!0){f="",u=null,localStorage.removeItem("token"),t&&(location.hash="#/")}async function N(){if(f)try{u=(await c("/me")).user}catch{u=null}}const I=(t,e="")=>`<div class="av ${e}" style="background:${o(t.color||"#3b5bdb")}">${o((t.name||"?")[0])}</div>`;function p(t,e){const s=[["#/","탐색","home"],["#/chats","내 대화","chats"],["#/mine","내 캐릭터","mine"]];V.innerHTML=`
  <header class="top">
    <a class="logo" href="#/">모닥불</a>
    <nav>${s.map(([a,n,i])=>`<a href="${a}" class="${e===i?"on":""}">${n}</a>`).join("")}</nav>
    ${u?`<a class="btn sm" href="#/profile">${o(u.personaName||u.username)}</a>`:'<a class="btn primary sm" href="#/login">로그인</a>'}
  </header>${t}`}const Q=[[/^#\/?$/,A],[/^#\/login$/,Y],[/^#\/c\/(\d+)$/,X],[/^#\/chats$/,z],[/^#\/chat\/(\d+)$/,Z],[/^#\/mine$/,_],[/^#\/new$/,()=>D()],[/^#\/edit\/(\d+)$/,t=>D(t)],[/^#\/profile$/,tt]];let P=0;async function R(){const t=++P,e=location.hash||"#/";for(const[s,a]of Q){const n=e.match(s);if(n){try{await a(n[1],t)}catch(i){t===P&&p(`<main><div class="empty">${o(i.message)}</div></main>`)}return}}location.hash="#/"}window.addEventListener("hashchange",R);const v=()=>{if(!u)return $("로그인이 필요해요."),location.hash="#/login",!0},h={q:"",tag:"",sort:"hot"};async function A(){p(`<main>
    <div class="bar">
      <input type="search" id="q" placeholder="캐릭터 이름, 설명, 태그 검색" value="${o(h.q)}" />
      <select id="sort" style="width:auto">
        <option value="hot">인기순</option><option value="new">최신순</option><option value="likes">좋아요순</option>
      </select>
    </div>
    <div class="chips" id="chips"></div>
    <div class="grid" id="grid"></div></main>`,"home");const t=document.getElementById("sort");t.value=h.sort;const e=document.getElementById("chips");e.innerHTML=["전체",...H].map(a=>`<span class="chip ${(a==="전체"?"":a)===h.tag?"on":""}" data-t="${a==="전체"?"":a}">${a}</span>`).join(""),e.onclick=a=>{const n=a.target.closest(".chip");n&&(h.tag=n.dataset.t,A())};let s;document.getElementById("q").oninput=a=>{h.q=a.target.value,clearTimeout(s),s=setTimeout(T,300)},t.onchange=()=>{h.sort=t.value,T()},await T()}async function T(){const t=document.getElementById("grid");if(!t)return;const e=new URLSearchParams({q:h.q,tag:h.tag,sort:h.sort}),s=await c("/characters?"+e);t.innerHTML=s.length?s.map(U).join(""):'<div class="empty" style="grid-column:1/-1">조건에 맞는 캐릭터가 없어요.</div>',t.onclick=a=>{const n=a.target.closest(".card");n&&(location.hash="#/c/"+n.dataset.id)}}const U=t=>`
  <div class="card" data-id="${t.id}">
    <div class="row">${I(t)}<div><div class="nm">${o(t.name)}</div><div class="sub">@${o(t.owner)}${t.isPublic?"":" · 비공개"}</div></div></div>
    <div class="tl">${o(t.tagline||t.description.slice(0,80))}</div>
    <div>${t.tags.map(e=>`<span class="tag">${o(e)}</span>`).join("")}</div>
    <div class="meta"><span>대화 ${t.chats}</span><span>좋아요 ${t.likes}</span></div>
  </div>`;async function X(t){const e=await c("/characters/"+t),s=u&&u.id===e.ownerId;p(`<main><div class="panel">
    <div class="detail">${I(e,"lg")}
      <div class="info">
        <h2>${o(e.name)}</h2>
        <div class="sub">@${o(e.owner)} · 대화 ${e.chats} · 좋아요 <span id="lk">${e.likes}</span></div>
        <div style="margin-top:8px">${e.tags.map(a=>`<span class="tag">${o(a)}</span>`).join("")}</div>
        <p class="pre">${o(e.tagline)}</p>
        <div class="bar">
          <button class="btn primary" id="start">대화 시작하기</button>
          <button class="btn" id="like">${e.liked?"좋아요 취소":"좋아요"}</button>
          ${s?`<a class="btn" href="#/edit/${e.id}">수정</a>`:""}
        </div>
      </div>
    </div>
    ${e.greeting?`<div class="sec"><h3>첫 인사</h3><div class="pre">${L(e.greeting)}</div></div>`:""}
    <div class="sec"><h3>캐릭터 설정</h3><div class="pre">${o(e.description)}</div></div>
  </div></main>`),document.getElementById("start").onclick=async()=>{if(v())return;const a=await c("/chats",{method:"POST",body:{characterId:e.id}});location.hash="#/chat/"+a.id},document.getElementById("like").onclick=async a=>{if(v())return;const n=await c(`/characters/${e.id}/like`,{method:"POST"});document.getElementById("lk").textContent=n.likes,a.target.textContent=n.liked?"좋아요 취소":"좋아요"}}function Y(){p(`<main><div class="panel authbox"><h1 id="ttl">로그인</h1>
    <form class="form" id="f">
      <label>아이디<input name="username" autocomplete="username" required /></label>
      <label>비밀번호<input name="password" type="password" autocomplete="current-password" required /></label>
      <div class="err" id="err"></div>
      <button class="btn primary" id="go">로그인</button>
      <button class="btn" type="button" id="sw">처음이신가요? 회원가입</button>
    </form></div></main>`);let t="login";const e=document.getElementById("f");document.getElementById("sw").onclick=()=>{t=t==="login"?"signup":"login",document.getElementById("ttl").textContent=document.getElementById("go").textContent=t==="login"?"로그인":"회원가입",document.getElementById("sw").textContent=t==="login"?"처음이신가요? 회원가입":"이미 계정이 있어요"},e.onsubmit=async s=>{s.preventDefault();try{const a=await c("/"+t,{method:"POST",body:{username:e.username.value,password:e.password.value}});f=a.token,localStorage.setItem("token",f),u=a.user,location.hash="#/"}catch(a){document.getElementById("err").textContent=a.message}}}async function z(){if(v())return;const t=await c("/chats");p(`<main><h1>내 대화</h1><div class="list">${t.length?t.map(e=>`
    <div class="item" data-id="${e.id}">${I(e)}<div class="t"><b>${o(e.name)}</b><span>${o((e.last||"").replace(/\n/g," "))}</span></div>
    <button class="btn sm danger" data-del="${e.id}">삭제</button></div>`).join(""):'<div class="empty">아직 대화가 없어요. 탐색에서 마음에 드는 캐릭터를 찾아보세요.</div>'}</div></main>`,"chats"),document.querySelector(".list").onclick=async e=>{const s=e.target.closest("[data-del]");if(s)return confirm("이 대화를 삭제할까요?")?(await c("/chats/"+s.dataset.del,{method:"DELETE"}),z()):void 0;const a=e.target.closest(".item");a&&(location.hash="#/chat/"+a.dataset.id)}}async function Z(t,e){if(v())return;const s=await c("/chats/"+t),a=s.character;if(!a)throw new Error("이 캐릭터는 삭제되었어요.");let n=s.messages,i=!1;p(`<div class="chat">
    <div class="head"><a class="btn sm" href="#/chats">뒤로</a>${I(a,"sm")}
      <a class="nm" href="#/c/${a.id}">${o(a.name)}</a><button class="btn sm" id="memb" type="button">기억</button></div>
    <div id="memp" class="mem" hidden><div class="sub">대화가 길어지면 AI가 앞부분을 요약해 기억해요. 틀린 내용은 고칠 수 있어요.</div>
      <textarea id="memt" rows="6" placeholder="아직 요약된 내용이 없어요. 대화가 40개를 넘으면 자동으로 만들어져요."></textarea>
      <div class="bar" style="margin:8px 0 0"><button class="btn primary sm" id="mems" type="button">저장</button></div></div>
    <div class="msgs" id="msgs"></div>
    <form class="composer" id="cf"><textarea id="inp" rows="1" placeholder="메시지를 입력하세요 (Enter 전송, Shift+Enter 줄바꿈)"></textarea>
      <button class="btn primary" id="sendbtn">보내기</button></form></div>`),document.getElementById("memt").value=s.summary||"",document.getElementById("memb").onclick=async()=>{const l=document.getElementById("memp");l.hidden=!l.hidden,l.hidden||(document.getElementById("memt").value=(await c("/chats/"+t)).summary||"")},document.getElementById("mems").onclick=async()=>{await c("/chats/"+t+"/summary",{method:"PUT",body:{summary:document.getElementById("memt").value}}),$("기억을 저장했어요.")};const r=document.getElementById("msgs"),d=document.getElementById("inp"),G=(l,m)=>`
    <div class="m ${l.role}" data-id="${l.id}">
      ${l.role==="assistant"?I(a,"sm"):""}
      <div class="col"><div class="bub">${L(l.content)}</div>
        <div class="tools"><button data-act="edit">수정</button>${l.role==="assistant"&&m?'<button data-act="regen">다시 생성</button>':""}</div></div>
    </div>`,x=()=>{r.innerHTML=n.map((l,m)=>G(l,m===n.length-1)).join(""),r.scrollTop=r.scrollHeight};x();async function S(l,m){i=!0,document.getElementById("sendbtn").disabled=!0,m&&n.push({id:0,role:"user",content:m}),n.push({id:0,role:"assistant",content:""}),x();const k=r.lastElementChild.querySelector(".bub");k.innerHTML='<span class="typing">입력 중…</span>';try{const g=await c(l,{method:"POST",body:m?{content:m}:{},raw:!0});if(!g.ok)throw new Error((await g.json().catch(()=>({}))).error||"응답을 받지 못했어요.");const w=g.body.getReader(),b=new TextDecoder;let E="",B="";for(;;){const{done:F,value:J}=await w.read();if(F)break;E+=b.decode(J,{stream:!0});const j=E.split(`

`);E=j.pop();for(const O of j){if(!O.startsWith("data:"))continue;const y=JSON.parse(O.slice(5));if(y.t&&(B+=y.t,k.innerHTML=L(B),r.scrollTop=r.scrollHeight),y.error)throw new Error(y.error);y.done&&(n[n.length-1].id=y.id)}}n[n.length-1].content=B.trim()}catch(g){$(g.message),n.pop(),m&&!n[n.length-1].id&&n.pop(),n=(await c("/chats/"+t)).messages}i=!1,document.getElementById("sendbtn").disabled=!1,e===P&&(x(),d.focus())}const q=()=>{const l=d.value.trim();!l||i||(d.value="",d.style.height="",S(`/chats/${t}/send`,l))};document.getElementById("cf").onsubmit=l=>{l.preventDefault(),q()},d.onkeydown=l=>{l.key==="Enter"&&!l.shiftKey&&!l.isComposing&&(l.preventDefault(),q())},d.oninput=()=>{d.style.height="auto",d.style.height=Math.min(d.scrollHeight,140)+"px"},r.onclick=async l=>{const m=l.target.closest("[data-act]");if(!m||i)return;const g=+m.closest(".m").dataset.id;if(m.dataset.act==="regen")return S(`/chats/${t}/regenerate`,null);const w=n.find(E=>E.id===g);if(!w)return;const b=prompt("메시지 수정",w.content);b==null||!b.trim()||(await c("/messages/"+g,{method:"PUT",body:{content:b}}),w.content=b.trim(),x())},d.focus()}async function _(){if(v())return;const t=await c("/characters?mine=1");p(`<main><div class="bar"><h1 style="flex:1;margin:0">내 캐릭터</h1><a class="btn primary" href="#/new">캐릭터 만들기</a></div>
    <div class="grid">${t.length?t.map(U).join(""):'<div class="empty" style="grid-column:1/-1">아직 만든 캐릭터가 없어요.</div>'}</div></main>`,"mine"),document.querySelector(".grid").onclick=e=>{const s=e.target.closest(".card");s&&(location.hash="#/c/"+s.dataset.id)}}async function D(t){if(v())return;const e=t?await c("/characters/"+t):{name:"",tagline:"",description:"",greeting:"",example:"",tags:[],color:C[0],isPublic:!0};p(`<main><h1>${t?"캐릭터 수정":"캐릭터 만들기"}</h1><div class="panel"><form class="form" id="f">
    <label>이름<input name="name" maxlength="30" required value="${o(e.name)}" /></label>
    <label>한 줄 소개 <small>목록 카드에 보여요</small><input name="tagline" maxlength="80" value="${o(e.tagline)}" /></label>
    <label>캐릭터 설정 <small>성격, 말투, 외모, 배경, 사용자와의 관계 등을 자세히 쓸수록 좋아요. {{user}}는 내 이름으로 바뀌어요.</small>
      <textarea name="description" rows="8" maxlength="4000" required>${o(e.description)}</textarea></label>
    <label>첫 인사 <small>대화를 시작할 때 캐릭터가 먼저 하는 말</small><textarea name="greeting" rows="4" maxlength="2000">${o(e.greeting)}</textarea></label>
    <label>대화 예시 <small>말투를 보여주는 예시 (선택)</small><textarea name="example" rows="4" maxlength="3000">${o(e.example)}</textarea></label>
    <label>태그 <small>쉼표로 구분, 최대 6개</small><input name="tags" value="${o(e.tags.join(", "))}" list="taglist" /></label>
    <datalist id="taglist">${H.map(i=>`<option value="${i}">`).join("")}</datalist>
    <div><div style="font-weight:600;font-size:14px;margin-bottom:5px">대표 색상</div>
      <div class="colors" id="colors">${C.map(i=>`<i data-c="${i}" class="${i===e.color?"on":""}" style="background:${i}"></i>`).join("")}</div></div>
    <label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" name="isPublic" style="width:auto" ${e.isPublic?"checked":""} />다른 사람에게 공개</label>
    <div class="err" id="err"></div>
    <div class="bar"><button class="btn primary">${t?"저장":"만들기"}</button>
      ${t?'<button type="button" class="btn danger" id="del">삭제</button>':""}</div>
  </form></div></main>`,"mine");let s=e.color;document.getElementById("colors").onclick=i=>{const r=i.target.closest("i");r&&(s=r.dataset.c,document.querySelectorAll("#colors i").forEach(d=>d.classList.toggle("on",d===r)))};const a=document.getElementById("f");a.onsubmit=async i=>{i.preventDefault();const r={name:a.name.value,tagline:a.tagline.value,description:a.description.value,greeting:a.greeting.value,example:a.example.value,tags:a.tags.value,color:s,isPublic:a.isPublic.checked};try{const d=await c(t?"/characters/"+t:"/characters",{method:t?"PUT":"POST",body:r});location.hash="#/c/"+(t||d.id)}catch(d){document.getElementById("err").textContent=d.message}};const n=document.getElementById("del");n&&(n.onclick=async()=>{confirm("이 캐릭터를 삭제할까요? 되돌릴 수 없어요.")&&(await c("/characters/"+t,{method:"DELETE"}),location.hash="#/mine")})}async function tt(){if(v())return;p(`<main><h1>프로필</h1><div class="panel"><form class="form" id="f">
    <div class="sub">계정: ${o(u.username)}</div>
    <label>대화에서 쓸 내 이름 <small>캐릭터가 나를 이 이름으로 불러요</small><input name="pn" maxlength="20" value="${o(u.personaName)}" /></label>
    <label>내 소개 <small>캐릭터가 알고 있으면 좋은 나의 설정 (선택)</small><textarea name="pd" rows="5" maxlength="1000">${o(u.personaDesc)}</textarea></label>
    <div class="bar"><button class="btn primary">저장</button><button type="button" class="btn" id="lo">로그아웃</button></div>
  </form></div></main>`);const t=document.getElementById("f");t.onsubmit=async e=>{e.preventDefault(),await c("/me",{method:"PUT",body:{personaName:t.pn.value,personaDesc:t.pd.value}}),await N(),$("저장했어요.")},document.getElementById("lo").onclick=()=>M()}N().then(R);
