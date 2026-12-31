// 모닥불: 제타 스타일 캐릭터 채팅 클라이언트
const SERVER = 'https://zeta-like.hangul-editor-cloud.workers.dev'
const API = (location.hostname.endsWith('github.io') ? SERVER : '') + '/api'
const $app = document.getElementById('app')
const COLORS = ['#3b5bdb', '#1c7ed6', '#0ca678', '#e8590c', '#d6336c', '#7048e8', '#495057', '#f08c00']
const TAGS = ['로맨스', '판타지', '학원', '일상', '액션', '이세계', '현대', '힐링', '미스터리', '친구']

let token = localStorage.getItem('token') || ''
let me = null

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const fmt = (s) => esc(s).replace(/\*([^*\n]+)\*/g, '<em>*$1*</em>')

function toast(msg) {
  const t = document.getElementById('toast')
  t.textContent = msg
  t.classList.add('show')
  clearTimeout(toast.t)
  toast.t = setTimeout(() => t.classList.remove('show'), 2200)
}

async function api(path, opts = {}) {
  const res = await fetch(API + path, {
    method: opts.method || 'GET',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })
  if (opts.raw) return res
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 401 && token) { logout(false) }
    throw new Error(data.error || '요청에 실패했어요.')
  }
  return data
}

function logout(go = true) {
  token = ''; me = null
  localStorage.removeItem('token')
  if (go) location.hash = '#/'
}
async function loadMe() {
  if (!token) return
  try { me = (await api('/me')).user } catch { me = null }
}

const avatar = (c, cls = '') =>
  `<div class="av ${cls}" style="background:${esc(c.color || '#3b5bdb')}">${esc((c.name || '?')[0])}</div>`

function shell(inner, active) {
  const nav = [['#/', '탐색', 'home'], ['#/chats', '내 대화', 'chats'], ['#/mine', '내 캐릭터', 'mine']]
  $app.innerHTML = `
  <header class="top">
    <a class="logo" href="#/">모닥불</a>
    <nav>${nav.map(([h, t, k]) => `<a href="${h}" class="${active === k ? 'on' : ''}">${t}</a>`).join('')}</nav>
    ${me
      ? `<a class="btn sm" href="#/profile">${esc(me.personaName || me.username)}</a>`
      : `<a class="btn primary sm" href="#/login">로그인</a>`}
  </header>${inner}`
}

// ---------- 라우터 ----------
const routes = [
  [/^#\/?$/, home],
  [/^#\/login$/, login],
  [/^#\/c\/(\d+)$/, charDetail],
  [/^#\/chats$/, chatList],
  [/^#\/chat\/(\d+)$/, chatRoom],
  [/^#\/mine$/, mine],
  [/^#\/new$/, () => charForm()],
  [/^#\/edit\/(\d+)$/, (id) => charForm(id)],
  [/^#\/profile$/, profile],
]
let renderId = 0
async function render() {
  const myId = ++renderId
  const hash = location.hash || '#/'
  for (const [re, fn] of routes) {
    const m = hash.match(re)
    if (m) {
      try { await fn(m[1], myId) } catch (e) { if (myId === renderId) shell(`<main><div class="empty">${esc(e.message)}</div></main>`) }
      return
    }
  }
  location.hash = '#/'
}
window.addEventListener('hashchange', render)

const needLogin = () => { if (!me) { toast('로그인이 필요해요.'); location.hash = '#/login'; return true } }

// ---------- 화면: 탐색 ----------
const state = { q: '', tag: '', sort: 'hot' }
async function home() {
  shell(`<main>
    <div class="bar">
      <input type="search" id="q" placeholder="캐릭터 이름, 설명, 태그 검색" value="${esc(state.q)}" />
      <select id="sort" style="width:auto">
        <option value="hot">인기순</option><option value="new">최신순</option><option value="likes">좋아요순</option>
      </select>
    </div>
    <div class="chips" id="chips"></div>
    <div class="grid" id="grid"></div></main>`, 'home')
  const sortEl = document.getElementById('sort'); sortEl.value = state.sort
  const chips = document.getElementById('chips')
  chips.innerHTML = ['전체', ...TAGS].map((t) => `<span class="chip ${(t === '전체' ? '' : t) === state.tag ? 'on' : ''}" data-t="${t === '전체' ? '' : t}">${t}</span>`).join('')
  chips.onclick = (e) => { const t = e.target.closest('.chip'); if (t) { state.tag = t.dataset.t; home() } }
  let timer
  document.getElementById('q').oninput = (e) => { state.q = e.target.value; clearTimeout(timer); timer = setTimeout(loadGrid, 300) }
  sortEl.onchange = () => { state.sort = sortEl.value; loadGrid() }
  await loadGrid()
}
async function loadGrid() {
  const grid = document.getElementById('grid')
  if (!grid) return
  const qs = new URLSearchParams({ q: state.q, tag: state.tag, sort: state.sort })
  const list = await api('/characters?' + qs)
  grid.innerHTML = list.length ? list.map(cardHtml).join('') : '<div class="empty" style="grid-column:1/-1">조건에 맞는 캐릭터가 없어요.</div>'
  grid.onclick = (e) => { const c = e.target.closest('.card'); if (c) location.hash = '#/c/' + c.dataset.id }
}
const cardHtml = (c) => `
  <div class="card" data-id="${c.id}">
    <div class="row">${avatar(c)}<div><div class="nm">${esc(c.name)}</div><div class="sub">@${esc(c.owner)}${c.isPublic ? '' : ' · 비공개'}</div></div></div>
    <div class="tl">${esc(c.tagline || c.description.slice(0, 80))}</div>
    <div>${c.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
    <div class="meta"><span>대화 ${c.chats}</span><span>좋아요 ${c.likes}</span></div>
  </div>`

// ---------- 화면: 캐릭터 상세 ----------
async function charDetail(id) {
  const c = await api('/characters/' + id)
  const mineChar = me && me.id === c.ownerId
  shell(`<main><div class="panel">
    <div class="detail">${avatar(c, 'lg')}
      <div class="info">
        <h2>${esc(c.name)}</h2>
        <div class="sub">@${esc(c.owner)} · 대화 ${c.chats} · 좋아요 <span id="lk">${c.likes}</span></div>
        <div style="margin-top:8px">${c.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
        <p class="pre">${esc(c.tagline)}</p>
        <div class="bar">
          <button class="btn primary" id="start">대화 시작하기</button>
          <button class="btn" id="like">${c.liked ? '좋아요 취소' : '좋아요'}</button>
          ${mineChar ? `<a class="btn" href="#/edit/${c.id}">수정</a>` : ''}
        </div>
      </div>
    </div>
    ${c.greeting ? `<div class="sec"><h3>첫 인사</h3><div class="pre">${fmt(c.greeting)}</div></div>` : ''}
    <div class="sec"><h3>캐릭터 설정</h3><div class="pre">${esc(c.description)}</div></div>
  </div></main>`)
  document.getElementById('start').onclick = async () => {
    if (needLogin()) return
    const r = await api('/chats', { method: 'POST', body: { characterId: c.id } })
    location.hash = '#/chat/' + r.id
  }
  document.getElementById('like').onclick = async (e) => {
    if (needLogin()) return
    const r = await api(`/characters/${c.id}/like`, { method: 'POST' })
    document.getElementById('lk').textContent = r.likes
    e.target.textContent = r.liked ? '좋아요 취소' : '좋아요'
  }
}

// ---------- 화면: 로그인/가입 ----------
function login() {
  shell(`<main><div class="panel authbox"><h1 id="ttl">로그인</h1>
    <form class="form" id="f">
      <label>아이디<input name="username" autocomplete="username" required /></label>
      <label>비밀번호<input name="password" type="password" autocomplete="current-password" required /></label>
      <div id="ts"></div>
      <div class="err" id="err"></div>
      <button class="btn primary" id="go">로그인</button>
      <button class="btn" type="button" id="sw">처음이신가요? 회원가입</button>
    </form></div></main>`)
  let mode = 'login'
  let tsToken = '', tsId = null, siteKey = ''
  const f = document.getElementById('f')
  // 가입 화면에서만 Turnstile(봇 확인) 위젯을 띄운다. 키가 설정되지 않았으면 건너뛴다.
  const showTs = async () => {
    const box = document.getElementById('ts')
    box.innerHTML = ''; tsToken = ''; tsId = null
    if (mode !== 'signup') return
    try { siteKey = siteKey || (await api('/config')).turnstileSiteKey || '' } catch { return }
    if (!siteKey) return
    await new Promise((ok) => {
      if (window.turnstile) return ok()
      const s = document.createElement('script')
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      s.onload = ok; s.onerror = ok; document.head.appendChild(s)
    })
    if (mode === 'signup' && window.turnstile) {
      tsId = window.turnstile.render(box, { sitekey: siteKey, callback: (t) => { tsToken = t }, 'expired-callback': () => { tsToken = '' } })
    }
  }
  document.getElementById('sw').onclick = () => {
    mode = mode === 'login' ? 'signup' : 'login'
    showTs()
    document.getElementById('ttl').textContent = document.getElementById('go').textContent = mode === 'login' ? '로그인' : '회원가입'
    document.getElementById('sw').textContent = mode === 'login' ? '처음이신가요? 회원가입' : '이미 계정이 있어요'
  }
  f.onsubmit = async (e) => {
    e.preventDefault()
    if (mode === 'signup' && siteKey && !tsToken) { document.getElementById('err').textContent = '아래 "사람입니다" 확인을 먼저 해 주세요.'; return }
    try {
      const r = await api('/' + mode, { method: 'POST', body: { username: f.username.value, password: f.password.value, turnstile: tsToken } })
      token = r.token; localStorage.setItem('token', token); me = r.user
      location.hash = '#/'
    } catch (err) {
      document.getElementById('err').textContent = err.message
      if (tsId !== null && window.turnstile) { window.turnstile.reset(tsId); tsToken = '' }
    }
  }
}

// ---------- 화면: 내 대화 ----------
async function chatList() {
  if (needLogin()) return
  const list = await api('/chats')
  shell(`<main><h1>내 대화</h1><div class="list">${list.length ? list.map((c) => `
    <div class="item" data-id="${c.id}">${avatar(c)}<div class="t"><b>${esc(c.name)}</b><span>${esc((c.last || '').replace(/\n/g, ' '))}</span></div>
    <button class="btn sm danger" data-del="${c.id}">삭제</button></div>`).join('') : '<div class="empty">아직 대화가 없어요. 탐색에서 마음에 드는 캐릭터를 찾아보세요.</div>'}</div></main>`, 'chats')
  document.querySelector('.list').onclick = async (e) => {
    const d = e.target.closest('[data-del]')
    if (d) {
      if (!confirm('이 대화를 삭제할까요?')) return
      await api('/chats/' + d.dataset.del, { method: 'DELETE' }); return chatList()
    }
    const it = e.target.closest('.item'); if (it) location.hash = '#/chat/' + it.dataset.id
  }
}

// ---------- 화면: 채팅방 ----------
async function chatRoom(id, rid) {
  if (needLogin()) return
  const data = await api('/chats/' + id)
  const ch = data.character
  if (!ch) throw new Error('이 캐릭터는 삭제되었어요.')
  let msgs = data.messages
  let npcs = data.npcs || []
  let busy = false
  shell(`<div class="chat">
    <div class="head"><a class="btn sm" href="#/chats">뒤로</a>${avatar(ch, 'sm')}
      <a class="nm" href="#/c/${ch.id}">${esc(ch.name)}</a>
      <button class="btn sm" id="npcb" type="button">인물 <span id="npcn"></span></button>
      <button class="btn sm" id="memb" type="button">기억</button></div>
    <div id="memp" class="mem" hidden><div class="sub">대화가 길어지면 AI가 앞부분을 요약해 기억해요. 틀린 내용은 고칠 수 있어요.</div>
      <textarea id="memt" rows="6" placeholder="아직 요약된 내용이 없어요. 대화가 40개를 넘으면 자동으로 만들어져요."></textarea>
      <div class="bar" style="margin:8px 0 0"><button class="btn primary sm" id="mems" type="button">저장</button></div></div>
    <div id="npcp" class="mem" hidden>
      <div class="sub">이야기에 필요한 인물을 한 줄로 적으면 AI가 만들어 장면에 투입해요. 이야기 중에 AI가 직접 새 인물을 등장시키기도 해요.</div>
      <div id="npcl"></div>
      <div class="bar" style="margin:8px 0 0"><input id="npcc" maxlength="200" placeholder="예) 주인공을 질투하는 라이벌 선배" />
        <button class="btn primary sm" id="npca" type="button">등장시키기</button></div>
      <div class="sub" id="npcs"></div></div>
    <div class="msgs" id="msgs"></div>
    <form class="composer" id="cf"><textarea id="inp" rows="1" placeholder="메시지를 입력하세요 (Enter 전송, Shift+Enter 줄바꿈)"></textarea>
      <button class="btn" id="contbtn" type="button" title="내 말 없이 등장인물들끼리 장면을 이어가요">이어서</button>
      <button class="btn primary" id="sendbtn">보내기</button></form></div>`)
  const $ = (x) => document.getElementById(x)
  $('memt').value = data.summary || ''
  $('memb').onclick = async () => {
    const p = $('memp'); p.hidden = !p.hidden
    if (!p.hidden) { $('npcp').hidden = true; $('memt').value = (await api('/chats/' + id)).summary || '' }
  }
  $('mems').onclick = async () => {
    await api('/chats/' + id + '/summary', { method: 'PUT', body: { summary: $('memt').value } })
    toast('기억을 저장했어요.')
  }
  const box = $('msgs')
  const inp = $('inp')

  // ----- 인물 패널 -----
  const drawNpcs = () => {
    $('npcn').textContent = npcs.length ? '(' + npcs.length + ')' : ''
    $('npcl').innerHTML = npcs.length
      ? npcs.map((n) => `<div class="npc"><i class="dot" style="background:${esc(n.color)}"></i><div class="t"><b>${esc(n.name)}</b><span>${esc(n.persona)}</span></div>
          <button class="btn sm danger" data-del="${n.id}" type="button">내보내기</button></div>`).join('')
      : '<div class="sub" style="padding:8px 0">아직 다른 인물이 없어요.</div>'
  }
  drawNpcs()
  $('npcb').onclick = () => { const p = $('npcp'); p.hidden = !p.hidden; if (!p.hidden) $('memp').hidden = true }
  $('npcl').onclick = async (e) => {
    const b = e.target.closest('[data-del]'); if (!b) return
    await api('/npcs/' + b.dataset.del, { method: 'DELETE' })
    npcs = npcs.filter((n) => n.id !== +b.dataset.del); drawNpcs(); draw()
  }
  $('npca').onclick = async () => {
    const concept = $('npcc').value.trim()
    if (concept.length < 2) { $('npcs').textContent = '어떤 인물인지 한 줄로 적어 주세요.'; return }
    $('npca').disabled = true; $('npcs').textContent = '인물을 만드는 중이에요… (5~10초)'
    try {
      const n = await api(`/chats/${id}/npcs`, { method: 'POST', body: { concept } })
      npcs.push(n); $('npcc').value = ''; $('npcs').textContent = n.name + '이(가) 장면에 합류했어요.'
      drawNpcs(); draw()
    } catch (err) { $('npcs').textContent = err.message }
    $('npca').disabled = false
  }

  // ----- 말풍선: "[이름] 내용" 형식을 인물별 말풍선으로 나눈다 -----
  const who = (name) => (name === ch.name ? ch : npcs.find((n) => n.name === name) || { name, color: '#868e96' })
  const clean = (t) => t.replace(/^[ \t]*@@등장.*$/gm, '').trim()
  const segments = (text) => {
    const out = []
    let cur = { name: ch.name, text: '' }
    for (const line of clean(text).split('\n')) {
      const m = line.match(/^\s*\[([^\]\n]{1,20})\]\s*(.*)$/)
      if (m) { if (cur.text.trim()) out.push(cur); cur = { name: m[1].trim(), text: m[2] } }
      else cur.text += (cur.text ? '\n' : '') + line
    }
    if (cur.text.trim()) out.push(cur)
    return out
  }
  const inner = (m, isLast) => {
    const tools = `<div class="tools"><button data-act="edit">수정</button>${m.role === 'assistant' && isLast ? '<button data-act="regen">다시 생성</button>' : ''}</div>`
    if (m.role === 'user') return `<div class="m user" data-id="${m.id}"><div class="col"><div class="bub">${fmt(m.content)}</div>${tools}</div></div>`
    const segs = segments(m.content)
    if (!segs.length) return `<div class="m assistant" data-id="${m.id}">${avatar(ch, 'sm')}<div class="col"><div class="bub"><span class="typing">입력 중…</span></div></div></div>`
    const multi = npcs.length > 0 || segs.some((s) => s.name !== ch.name)
    return segs.map((s, i) => {
      const w = who(s.name)
      return `<div class="m assistant" data-id="${m.id}">${avatar(w, 'sm')}<div class="col">
        ${multi ? `<div class="who" style="color:${esc(w.color || '#6b7385')}">${esc(s.name)}</div>` : ''}
        <div class="bub">${fmt(s.text)}</div>${i === segs.length - 1 ? tools : ''}</div></div>`
    }).join('')
  }
  const draw = () => {
    box.innerHTML = msgs.map((m, i) => `<div class="g">${inner(m, i === msgs.length - 1)}</div>`).join('')
    box.scrollTop = box.scrollHeight
  }
  draw()

  async function stream(path, userText) {
    busy = true
    $('sendbtn').disabled = $('contbtn').disabled = true
    if (userText) msgs.push({ id: 0, role: 'user', content: userText })
    msgs.push({ id: 0, role: 'assistant', content: '' })
    draw()
    const live = box.lastElementChild
    try {
      const res = await api(path, { method: 'POST', body: userText ? { content: userText } : {}, raw: true })
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || '응답을 받지 못했어요.')
      const reader = res.body.getReader(); const dec = new TextDecoder()
      let buf = '', text = ''
      const last = msgs[msgs.length - 1]
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buf += dec.decode(value, { stream: true })
        const parts = buf.split('\n\n'); buf = parts.pop()
        for (const p of parts) {
          if (!p.startsWith('data:')) continue
          const j = JSON.parse(p.slice(5))
          if (j.t) { text += j.t; last.content = text; live.innerHTML = inner(last, true); box.scrollTop = box.scrollHeight }
          if (j.error) throw new Error(j.error)
          if (j.done) {
            last.id = j.id; text = j.content ?? text
            if (j.npcs?.length) { npcs.push(...j.npcs); drawNpcs(); toast('새 인물 등장: ' + j.npcs.map((n) => n.name).join(', ')) }
          }
        }
      }
      last.content = text.trim()
    } catch (e) {
      toast(e.message)
      msgs.pop()
      if (userText && !msgs[msgs.length - 1].id) msgs.pop()
      // 서버 상태와 맞추기 위해 다시 불러온다
      const d = await api('/chats/' + id); msgs = d.messages; npcs = d.npcs || []; drawNpcs()
    }
    busy = false
    $('sendbtn').disabled = $('contbtn').disabled = false
    if (rid === renderId) { draw(); inp.focus() }
  }

  const send = () => {
    const t = inp.value.trim()
    if (!t || busy) return
    inp.value = ''; inp.style.height = ''
    stream(`/chats/${id}/send`, t)
  }
  $('cf').onsubmit = (e) => { e.preventDefault(); send() }
  $('contbtn').onclick = () => { if (!busy) stream(`/chats/${id}/continue`, null) }
  inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send() } }
  inp.oninput = () => { inp.style.height = 'auto'; inp.style.height = Math.min(inp.scrollHeight, 140) + 'px' }

  box.onclick = async (e) => {
    const b = e.target.closest('[data-act]'); if (!b || busy) return
    const row = b.closest('.m'); const mid = +row.dataset.id
    if (b.dataset.act === 'regen') return stream(`/chats/${id}/regenerate`, null)
    const m = msgs.find((x) => x.id === mid); if (!m) return
    const nv = prompt('메시지 수정', m.content)
    if (nv == null || !nv.trim()) return
    await api('/messages/' + mid, { method: 'PUT', body: { content: nv } })
    m.content = nv.trim(); draw()
  }
  inp.focus()
}

// ---------- 화면: 내 캐릭터 / 만들기 ----------
async function mine() {
  if (needLogin()) return
  const list = await api('/characters?mine=1')
  shell(`<main><div class="bar"><h1 style="flex:1;margin:0">내 캐릭터</h1><a class="btn primary" href="#/new">캐릭터 만들기</a></div>
    <div class="grid">${list.length ? list.map(cardHtml).join('') : '<div class="empty" style="grid-column:1/-1">아직 만든 캐릭터가 없어요.</div>'}</div></main>`, 'mine')
  document.querySelector('.grid').onclick = (e) => { const c = e.target.closest('.card'); if (c) location.hash = '#/c/' + c.dataset.id }
}

async function charForm(id) {
  if (needLogin()) return
  const c = id ? await api('/characters/' + id) : { name: '', tagline: '', description: '', greeting: '', example: '', tags: [], color: COLORS[0], isPublic: true }
  shell(`<main><h1>${id ? '캐릭터 수정' : '캐릭터 만들기'}</h1>
    ${id ? '' : `<div class="panel" style="margin-bottom:14px"><div class="form" style="max-width:none">
      <label>AI로 자동 만들기 <small>어떤 캐릭터를 원하는지 한 줄만 적으면 아래 칸을 채워 줘요. 채운 뒤 자유롭게 고칠 수 있어요.</small>
        <input id="concept" maxlength="300" placeholder="예) 마법학교에서 나를 몰래 챙겨주는 차가운 선배" /></label>
      <div class="bar" style="margin:0"><button type="button" class="btn primary" id="gen">자동으로 채우기</button><span class="sub" id="genst"></span></div>
    </div></div>`}
    <div class="panel"><form class="form" id="f">
    <label>이름<input name="name" maxlength="30" required value="${esc(c.name)}" /></label>
    <label>한 줄 소개 <small>목록 카드에 보여요</small><input name="tagline" maxlength="80" value="${esc(c.tagline)}" /></label>
    <label>캐릭터 설정 <small>성격, 말투, 외모, 배경, 사용자와의 관계 등을 자세히 쓸수록 좋아요. {{user}}는 내 이름으로 바뀌어요.</small>
      <textarea name="description" rows="8" maxlength="4000" required>${esc(c.description)}</textarea></label>
    <label>첫 인사 <small>대화를 시작할 때 캐릭터가 먼저 하는 말</small><textarea name="greeting" rows="4" maxlength="2000">${esc(c.greeting)}</textarea></label>
    <label>대화 예시 <small>말투를 보여주는 예시 (선택)</small><textarea name="example" rows="4" maxlength="3000">${esc(c.example)}</textarea></label>
    <label>태그 <small>쉼표로 구분, 최대 6개</small><input name="tags" value="${esc(c.tags.join(', '))}" list="taglist" /></label>
    <datalist id="taglist">${TAGS.map((t) => `<option value="${t}">`).join('')}</datalist>
    <div><div style="font-weight:600;font-size:14px;margin-bottom:5px">대표 색상</div>
      <div class="colors" id="colors">${COLORS.map((x) => `<i data-c="${x}" class="${x === c.color ? 'on' : ''}" style="background:${x}"></i>`).join('')}</div></div>
    <label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" name="isPublic" style="width:auto" ${c.isPublic ? 'checked' : ''} />다른 사람에게 공개</label>
    <div class="err" id="err"></div>
    <div class="bar"><button class="btn primary">${id ? '저장' : '만들기'}</button>
      ${id ? '<button type="button" class="btn danger" id="del">삭제</button>' : ''}</div>
  </form></div></main>`, 'mine')
  let color = c.color
  document.getElementById('colors').onclick = (e) => {
    const i = e.target.closest('i'); if (!i) return
    color = i.dataset.c
    document.querySelectorAll('#colors i').forEach((x) => x.classList.toggle('on', x === i))
  }
  const f = document.getElementById('f')
  const gen = document.getElementById('gen')
  if (gen) gen.onclick = async () => {
    const concept = document.getElementById('concept').value.trim()
    const st = document.getElementById('genst')
    if (concept.length < 2) { st.textContent = '만들고 싶은 캐릭터를 한 줄로 적어 주세요.'; return }
    gen.disabled = true; st.textContent = '캐릭터를 만드는 중이에요… (10~20초)'
    try {
      const r = await api('/characters/generate', { method: 'POST', body: { concept } })
      f.name.value = r.name; f.tagline.value = r.tagline; f.description.value = r.description
      f.greeting.value = r.greeting; f.example.value = r.example; f.tags.value = r.tags.join(', ')
      st.textContent = '채웠어요. 내용을 확인하고 고쳐서 만들어 주세요.'
    } catch (err) { st.textContent = err.message }
    gen.disabled = false
  }
  f.onsubmit = async (e) => {
    e.preventDefault()
    const body = {
      name: f.name.value, tagline: f.tagline.value, description: f.description.value, greeting: f.greeting.value,
      example: f.example.value, tags: f.tags.value, color, isPublic: f.isPublic.checked,
    }
    try {
      const r = await api(id ? '/characters/' + id : '/characters', { method: id ? 'PUT' : 'POST', body })
      location.hash = '#/c/' + (id || r.id)
    } catch (err) { document.getElementById('err').textContent = err.message }
  }
  const del = document.getElementById('del')
  if (del) del.onclick = async () => {
    if (!confirm('이 캐릭터를 삭제할까요? 되돌릴 수 없어요.')) return
    await api('/characters/' + id, { method: 'DELETE' }); location.hash = '#/mine'
  }
}

// ---------- 화면: 프로필(페르소나) ----------
async function profile() {
  if (needLogin()) return
  shell(`<main><h1>프로필</h1><div class="panel"><form class="form" id="f">
    <div class="sub">계정: ${esc(me.username)}</div>
    <label>대화에서 쓸 내 이름 <small>캐릭터가 나를 이 이름으로 불러요</small><input name="pn" maxlength="20" value="${esc(me.personaName)}" /></label>
    <label>내 소개 <small>캐릭터가 알고 있으면 좋은 나의 설정 (선택)</small><textarea name="pd" rows="5" maxlength="1000">${esc(me.personaDesc)}</textarea></label>
    <div class="bar"><button class="btn primary">저장</button><button type="button" class="btn" id="lo">로그아웃</button></div>
  </form></div></main>`)
  const f = document.getElementById('f')
  f.onsubmit = async (e) => {
    e.preventDefault()
    await api('/me', { method: 'PUT', body: { personaName: f.pn.value, personaDesc: f.pd.value } })
    await loadMe(); toast('저장했어요.')
  }
  document.getElementById('lo').onclick = () => logout()
}

loadMe().then(render)
