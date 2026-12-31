// 제타 스타일 캐릭터 채팅 서버 (Cloudflare Workers + D1 + Workers AI)

const MODEL = '@cf/google/gemma-4-26b-a4b-it'
const TAGS_HINT = '로맨스, 판타지, 학원, 일상, 액션, 이세계, 현대, 힐링, 미스터리, 친구'
const ALLOWED_ORIGINS = ['https://sion-dev404.github.io', 'http://localhost:5173']
const enc = new TextEncoder()
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8' } })
const fail = (msg, status = 400) => json({ error: msg }, status)

// ---------- 암호/토큰 ----------
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

async function hashPw(pw, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(salt), iterations: 100000 }, key, 256)
  return b64(bits)
}
async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}
async function signToken(uid, secret) {
  const body = b64(enc.encode(JSON.stringify({ uid, exp: Date.now() + 30 * 864e5 })))
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(body))
  return `${body}.${b64(sig)}`
}
async function readToken(token, secret) {
  try {
    const [body, sig] = token.split('.')
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), unb64(sig), enc.encode(body))
    if (!ok) return null
    const p = JSON.parse(new TextDecoder().decode(unb64(body)))
    return p.exp > Date.now() ? p.uid : null
  } catch {
    return null
  }
}

// ---------- 유틸 ----------
const clip = (s, n) => String(s ?? '').trim().slice(0, n)
const charOut = (r, liked) => ({
  id: r.id, ownerId: r.owner_id, owner: r.owner_name, name: r.name, tagline: r.tagline,
  description: r.description, greeting: r.greeting, example: r.example,
  tags: r.tags ? r.tags.split(',').filter(Boolean) : [], color: r.color,
  isPublic: !!r.is_public, likes: r.likes, chats: r.chats, liked: !!liked,
})
const sub = (t, user, char) => t.replace(/\{\{user\}\}/gi, user).replace(/\{\{char\}\}/gi, char)

const NPC_COLORS = ['#868e96', '#e8590c', '#0ca678', '#1c7ed6', '#7048e8', '#d6336c', '#f08c00', '#495057']
const MAX_NPC_IN_PROMPT = 12

function buildMessages(ch, user, history, summary, npcs = [], nudge = '') {
  const uname = user.persona_name || user.username
  const sys = [
    `당신은 롤플레이 캐릭터 "${ch.name}"입니다. 아래 설정에 충실하게 캐릭터로서 대화하세요.`,
    `[캐릭터 설정]\n${sub(ch.description, uname, ch.name)}`,
    user.persona_desc ? `[대화 상대 "${uname}" 정보]\n${user.persona_desc}` : `[대화 상대]\n이름은 "${uname}"입니다.`,
    ch.example ? `[대화 예시]\n${sub(ch.example, uname, ch.name)}` : '',
    summary ? `[지금까지의 이야기 요약 - 이미 일어난 일이니 기억하고 이어갈 것]\n${summary}` : '',
    npcs.length
      ? `[현재 장면에 함께 있는 다른 인물들]\n${npcs.slice(-MAX_NPC_IN_PROMPT).map((n) => `- ${n.name}: ${n.persona}`).join('\n')}\n\n` +
        `이 장면에는 ${ch.name}과(와) 위 인물들, 그리고 ${uname}이(가) 함께 있다. 매 답변에서 상황에 맞는 인물 1~3명이 말하고 행동한다.\n` +
        `- 모든 발화는 반드시 "[이름] 내용" 형식으로 쓰고 인물이 바뀔 때마다 줄을 바꾼다. 예) [${ch.name}] *웃으며* 안녕.\n` +
        `- 인물들끼리 서로 대화하고 반응해도 좋다. 각자 자기 설정과 말투를 유지하고 서로의 말을 대신 쓰지 않는다.`
      : '',
    '[인물 등장] 장면에 아직 없는 사람이 말하거나 행동해야 하는 상황이면(가게 점원·주인, 지나가던 사람, 친구, 가족, 라이벌 등) 그 인물을 직접 등장시켜 그 답변 안에서 "[이름] 내용" 형식으로 말하게 한다. 그리고 답변 맨 끝에 별도의 한 줄로 "@@등장 이름 | 나이·성격·말투·역할 한 줄 설정"을 쓴다. 그러면 그 인물이 이후 장면에도 계속 참여한다. 이미 있는 인물에게는 쓰지 않는다.',
    '[규칙]',
    '- 항상 자연스러운 한국어로, 캐릭터의 말투를 유지한다.',
    '- 행동·표정·상황 묘사는 *별표* 사이에 쓰고, 대사는 그대로 쓴다.',
    `- 상대(${uname})의 말이나 행동을 대신 쓰지 않는다.`,
    '- AI라고 밝히거나 캐릭터에서 벗어나지 않는다. 답변은 2~6문장 정도로 이어가기 좋게 쓴다.',
  ].filter(Boolean).join('\n\n')
  const msgs = [{ role: 'system', content: sys }]
  for (const m of history) msgs.push({ role: m.role, content: m.content })
  // gemma는 system 뒤 첫 메시지가 user여야 안정적: 인사말(assistant)로 시작하면 안내 user 메시지를 끼운다
  if (msgs[1] && msgs[1].role === 'assistant') msgs.splice(1, 0, { role: 'user', content: `(${uname}이(가) 대화를 시작합니다)` })
  if (nudge) msgs.push({ role: 'user', content: nudge })
  return msgs
}

// ---------- 라우터 ----------
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    const origin = request.headers.get('origin') || ''
    const cors = ALLOWED_ORIGINS.includes(origin)
      ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS', vary: 'origin' }
      : {}
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    let res
    try {
      res = await route(request, env, url, ctx)
    } catch (e) {
      console.error(e)
      res = fail('서버 오류가 발생했습니다.', 500)
    }
    res = new Response(res.body, res)
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v)
    return res
  },
}

async function route(request, env, url, ctx) {
  const { pathname: p } = url
  const m = request.method
  const secret = env.SECRET || 'dev-secret-change-me'
  const body = m === 'GET' || m === 'DELETE' ? {} : await request.json().catch(() => ({}))
  const now = Date.now()

  // 인증 없이 가능
  if (p === '/api/config' && m === 'GET') return json({ turnstileSiteKey: env.TURNSTILE_SITE_KEY || '' })
  if (p === '/api/signup' && m === 'POST') {
    // 봇 가입 방지: Turnstile 비밀키가 설정돼 있으면 토큰을 서버에서 검증한다
    if (env.TURNSTILE_SITE_KEY) {
      // 사이트 키가 켜져 있는데 비밀 키가 없거나 비어 있으면 열어 두지 않고 막는다
      if (!String(env.TURNSTILE_SECRET || '').trim()) return fail('가입 확인 설정이 아직 끝나지 않았어요. 관리자에게 알려 주세요.', 503)
      const form = new FormData()
      form.set('secret', String(env.TURNSTILE_SECRET).trim())
      form.set('response', String(body.turnstile || ''))
      const ip = request.headers.get('cf-connecting-ip')
      if (ip) form.set('remoteip', ip)
      const v = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form })
        .then((r) => r.json()).catch(() => ({}))
      if (!v.success) return fail('사람인지 확인하지 못했어요. 다시 시도해 주세요.', 403)
    }
    const username = clip(body.username, 20)
    const pw = String(body.password || '')
    if (!/^[A-Za-z0-9가-힣_]{2,20}$/.test(username)) return fail('아이디는 2~20자의 한글·영문·숫자·_ 만 쓸 수 있어요.')
    if (pw.length < 6) return fail('비밀번호는 6자 이상이어야 해요.')
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)))
    try {
      const r = await env.DB.prepare('INSERT INTO users (username, pass_hash, salt, created_at) VALUES (?,?,?,?)')
        .bind(username, await hashPw(pw, salt), salt, now).run()
      const id = r.meta.last_row_id
      return json({ token: await signToken(id, secret), user: { id, username, personaName: '', personaDesc: '' } })
    } catch {
      return fail('이미 사용 중인 아이디예요.', 409)
    }
  }
  if (p === '/api/login' && m === 'POST') {
    const u = await env.DB.prepare('SELECT * FROM users WHERE username=?').bind(clip(body.username, 20)).first()
    if (!u || (await hashPw(String(body.password || ''), u.salt)) !== u.pass_hash) return fail('아이디 또는 비밀번호가 올바르지 않아요.', 401)
    return json({ token: await signToken(u.id, secret), user: userOut(u) })
  }

  // 로그인 사용자 확인 (목록 조회는 비로그인도 허용)
  const auth = request.headers.get('authorization') || ''
  const uid = auth.startsWith('Bearer ') ? await readToken(auth.slice(7), secret) : null
  const user = uid ? await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(uid).first() : null

  if (p === '/api/characters' && m === 'GET') return listCharacters(env, url, user)
  let mt = p.match(/^\/api\/characters\/(\d+)$/)
  if (mt && m === 'GET') {
    const c = await getChar(env, +mt[1], user)
    return c ? json(charOut(c, c.liked)) : fail('캐릭터를 찾을 수 없어요.', 404)
  }

  if (!user) return fail('로그인이 필요해요.', 401)

  if (p === '/api/me' && m === 'GET') return json({ user: userOut(user) })
  if (p === '/api/me' && m === 'PUT') {
    await env.DB.prepare('UPDATE users SET persona_name=?, persona_desc=? WHERE id=?')
      .bind(clip(body.personaName, 20), clip(body.personaDesc, 1000), user.id).run()
    return json({ ok: true })
  }

  if (p === '/api/characters/generate' && m === 'POST') {
    const concept = clip(body.concept, 300)
    if (concept.length < 2) return fail('만들고 싶은 캐릭터를 한 줄로 적어 주세요.')
    const r = await env.AI.run(env.MODEL || MODEL, {
      messages: [
        { role: 'system', content: '너는 롤플레이 채팅용 캐릭터 설정을 만드는 작가다. 반드시 JSON 객체 하나만 출력한다. 설명, 코드블록 표시는 쓰지 않는다.' },
        { role: 'user', content:
          `콘셉트: ${concept}\n\n이 콘셉트로 캐릭터를 만들어 아래 키를 가진 JSON으로만 답해. 모두 한국어.\n` +
          '- name: 캐릭터 이름 (30자 이내)\n' +
          '- tagline: 목록에 보일 한 줄 소개 (60자 이내)\n' +
          '- description: 캐릭터 설정. 나이·외모, 성격, 말투(어미와 말버릇), 배경, 사용자({{user}})와의 관계와 현재 상황을 구체적으로 800~1500자. 사용자는 {{user}}로 지칭\n' +
          '- greeting: 대화를 여는 첫 인사. 행동 묘사는 *별표*, 대사는 그대로. 3~5문장, {{user}} 포함\n' +
          '- example: 말투를 보여주는 짧은 대화 예시 2~3턴 ({{user}}: ... / 캐릭터이름: ...)\n' +
          `- tags: 태그 3~5개 배열 (가능하면 ${TAGS_HINT} 중에서)\n` },
      ],
      max_tokens: 3000, temperature: 0.9, chat_template_kwargs: { enable_thinking: false },
    })
    const raw = String(r.response ?? r.choices?.[0]?.message?.content ?? '')
    const a = raw.indexOf('{'), z = raw.lastIndexOf('}')
    let j
    try { j = JSON.parse(raw.slice(a, z + 1)) } catch { return fail('AI가 캐릭터를 만들지 못했어요. 다시 시도해 주세요.', 502) }
    if (!j.name || !j.description) return fail('AI가 캐릭터를 만들지 못했어요. 다시 시도해 주세요.', 502)
    const str = (v) => (Array.isArray(v) ? v.join('\n') : String(v ?? ''))
    return json({
      name: clip(str(j.name), 30), tagline: clip(str(j.tagline), 80), description: clip(str(j.description), 4000),
      greeting: clip(str(j.greeting), 2000), example: clip(str(j.example), 3000), tags: Array.isArray(j.tags) ? j.tags.slice(0, 6) : [],
    })
  }
  if (p === '/api/characters' && m === 'POST') {
    const f = charFields(body)
    if (!f) return fail('이름과 캐릭터 설정은 꼭 필요해요.')
    const r = await env.DB.prepare(
      'INSERT INTO characters (owner_id,name,tagline,description,greeting,example,tags,color,is_public,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    ).bind(user.id, f.name, f.tagline, f.description, f.greeting, f.example, f.tags, f.color, f.isPublic, now).run()
    return json({ id: r.meta.last_row_id })
  }
  if (mt && m === 'PUT') {
    const f = charFields(body)
    if (!f) return fail('이름과 캐릭터 설정은 꼭 필요해요.')
    const r = await env.DB.prepare(
      'UPDATE characters SET name=?,tagline=?,description=?,greeting=?,example=?,tags=?,color=?,is_public=? WHERE id=? AND owner_id=?',
    ).bind(f.name, f.tagline, f.description, f.greeting, f.example, f.tags, f.color, f.isPublic, +mt[1], user.id).run()
    return r.meta.changes ? json({ ok: true }) : fail('수정 권한이 없어요.', 403)
  }
  if (mt && m === 'DELETE') {
    const r = await env.DB.prepare('DELETE FROM characters WHERE id=? AND owner_id=?').bind(+mt[1], user.id).run()
    return r.meta.changes ? json({ ok: true }) : fail('삭제 권한이 없어요.', 403)
  }
  mt = p.match(/^\/api\/characters\/(\d+)\/like$/)
  if (mt && m === 'POST') {
    const id = +mt[1]
    const had = await env.DB.prepare('SELECT 1 x FROM likes WHERE user_id=? AND char_id=?').bind(user.id, id).first()
    if (had) {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM likes WHERE user_id=? AND char_id=?').bind(user.id, id),
        env.DB.prepare('UPDATE characters SET likes=MAX(likes-1,0) WHERE id=?').bind(id),
      ])
    } else {
      await env.DB.batch([
        env.DB.prepare('INSERT INTO likes (user_id,char_id) VALUES (?,?)').bind(user.id, id),
        env.DB.prepare('UPDATE characters SET likes=likes+1 WHERE id=?').bind(id),
      ])
    }
    const c = await env.DB.prepare('SELECT likes FROM characters WHERE id=?').bind(id).first()
    return json({ liked: !had, likes: c?.likes ?? 0 })
  }

  // 채팅
  if (m === 'PUT' && p.startsWith('/api/chats/') && p.endsWith('/summary')) {
    const cid = +p.split('/')[3]
    const r = await env.DB.prepare('UPDATE chats SET summary=? WHERE id=? AND user_id=?').bind(clip(body.summary, 6000), cid, user.id).run()
    return r.meta.changes ? json({ ok: true }) : fail('수정할 수 없어요.', 403)
  }
  if (p === '/api/chats' && m === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT c.id, c.updated_at, ch.id char_id, ch.name, ch.color,
        (SELECT content FROM messages WHERE chat_id=c.id ORDER BY id DESC LIMIT 1) last
       FROM chats c JOIN characters ch ON ch.id=c.char_id WHERE c.user_id=? ORDER BY c.updated_at DESC LIMIT 100`,
    ).bind(user.id).all()
    return json(results.map((r) => ({ id: r.id, charId: r.char_id, name: r.name, color: r.color, last: r.last, updatedAt: r.updated_at })))
  }
  if (p === '/api/chats' && m === 'POST') {
    const c = await getChar(env, +body.characterId, user)
    if (!c) return fail('캐릭터를 찾을 수 없어요.', 404)
    const r = await env.DB.prepare('INSERT INTO chats (user_id,char_id,updated_at) VALUES (?,?,?)').bind(user.id, c.id, now).run()
    const chatId = r.meta.last_row_id
    const stmts = [env.DB.prepare('UPDATE characters SET chats=chats+1 WHERE id=?').bind(c.id)]
    if (c.greeting) {
      stmts.push(env.DB.prepare('INSERT INTO messages (chat_id,role,content,created_at) VALUES (?,?,?,?)')
        .bind(chatId, 'assistant', sub(c.greeting, user.persona_name || user.username, c.name), now))
    }
    await env.DB.batch(stmts)
    return json({ id: chatId })
  }
  mt = p.match(/^\/api\/chats\/(\d+)$/)
  if (mt && m === 'GET') {
    const chat = await ownChat(env, +mt[1], user.id)
    if (!chat) return fail('대화를 찾을 수 없어요.', 404)
    const c = await getChar(env, chat.char_id, user)
    const { results } = await env.DB.prepare('SELECT id, role, content FROM messages WHERE chat_id=? ORDER BY id').bind(chat.id).all()
    const npcs = await listNpcs(env, chat.id)
    return json({ id: chat.id, character: c ? charOut(c, c.liked) : null, messages: results, summary: chat.summary, npcs })
  }
  // 인물 즉석 추가: concept(한 줄 콘셉트)만 주면 AI가 이름·설정을 만든다
  mt = p.match(/^\/api\/chats\/(\d+)\/npcs$/)
  if (mt && m === 'POST') {
    const chat = await ownChat(env, +mt[1], user.id)
    if (!chat) return fail('대화를 찾을 수 없어요.', 404)
    const ch = await getChar(env, chat.char_id, user)
    let name = clip(body.name, 20).replace(/[\[\]\n]/g, '')
    let persona = clip(body.persona, 500)
    if (!name || !persona) {
      const concept = clip(body.concept, 200)
      if (concept.length < 2) return fail('어떤 인물을 등장시킬지 적어 주세요.')
      const g = await genNpc(env, concept, ch, chat.summary)
      if (!g) return fail('인물을 만들지 못했어요. 다시 시도해 주세요.', 502)
      ;({ name, persona } = g)
    }
    const npc = await addNpc(env, chat.id, ch, name, persona)
    return npc ? json(npc) : fail('이미 같은 이름의 인물이 있어요.', 409)
  }
  mt = p.match(/^\/api\/npcs\/(\d+)$/)
  if (mt && m === 'DELETE') {
    const r = await env.DB.prepare('DELETE FROM npcs WHERE id=? AND chat_id IN (SELECT id FROM chats WHERE user_id=?)').bind(+mt[1], user.id).run()
    return r.meta.changes ? json({ ok: true }) : fail('삭제할 수 없어요.', 403)
  }
  if (mt && m === 'DELETE') {
    const chat = await ownChat(env, +mt[1], user.id)
    if (!chat) return fail('대화를 찾을 수 없어요.', 404)
    await env.DB.batch([
      env.DB.prepare('DELETE FROM messages WHERE chat_id=?').bind(chat.id),
      env.DB.prepare('DELETE FROM npcs WHERE chat_id=?').bind(chat.id),
      env.DB.prepare('DELETE FROM chats WHERE id=?').bind(chat.id),
    ])
    return json({ ok: true })
  }
  mt = p.match(/^\/api\/chats\/(\d+)\/(send|regenerate|continue)$/)
  if (mt && m === 'POST') {
    const chat = await ownChat(env, +mt[1], user.id)
    if (!chat) return fail('대화를 찾을 수 없어요.', 404)
    const ch = await getChar(env, chat.char_id, user)
    if (!ch) return fail('캐릭터가 삭제되었어요.', 404)
    if (mt[2] === 'send') {
      const text = clip(body.content, 2000)
      if (!text) return fail('메시지를 입력해 주세요.')
      await env.DB.prepare('INSERT INTO messages (chat_id,role,content,created_at) VALUES (?,?,?,?)').bind(chat.id, 'user', text, now).run()
    } else if (mt[2] === 'regenerate') {
      // 마지막 AI 답변 삭제 후 다시 생성
      const last = await env.DB.prepare('SELECT id, role FROM messages WHERE chat_id=? ORDER BY id DESC LIMIT 1').bind(chat.id).first()
      if (last?.role === 'assistant') await env.DB.prepare('DELETE FROM messages WHERE id=?').bind(last.id).run()
    }
    // continue: 사용자 말 없이 등장인물들끼리 장면을 이어간다 (안내 문구는 저장하지 않음)
    const lastRow = mt[2] === 'regenerate' ? await env.DB.prepare('SELECT role FROM messages WHERE chat_id=? ORDER BY id DESC LIMIT 1').bind(chat.id).first() : null
    const nudge = mt[2] === 'continue' || lastRow?.role === 'assistant'
      ? `(장면이 이어집니다. 등장인물들끼리 자연스럽게 대화하고 행동하며 이야기를 앞으로 진행해 주세요. ${user.persona_name || user.username}의 말과 행동은 쓰지 마세요.)`
      : ''
    return streamReply(env, chat, ch, user, ctx, nudge)
  }
  mt = p.match(/^\/api\/messages\/(\d+)$/)
  if (mt && m === 'PUT') {
    const text = clip(body.content, 4000)
    if (!text) return fail('내용이 비어 있어요.')
    const r = await env.DB.prepare(
      'UPDATE messages SET content=? WHERE id=? AND chat_id IN (SELECT id FROM chats WHERE user_id=?)',
    ).bind(text, +mt[1], user.id).run()
    return r.meta.changes ? json({ ok: true }) : fail('수정할 수 없어요.', 403)
  }

  return fail('없는 주소예요.', 404)
}

const userOut = (u) => ({ id: u.id, username: u.username, personaName: u.persona_name, personaDesc: u.persona_desc })

function charFields(b) {
  const name = clip(b.name, 30)
  const description = clip(b.description, 4000)
  if (!name || !description) return null
  const tags = (Array.isArray(b.tags) ? b.tags : String(b.tags || '').split(','))
    .map((t) => clip(t, 12).replace(/[,#]/g, '')).filter(Boolean).slice(0, 6).join(',')
  return {
    name, description, tags,
    tagline: clip(b.tagline, 80), greeting: clip(b.greeting, 2000), example: clip(b.example, 3000),
    color: /^#[0-9a-fA-F]{6}$/.test(b.color) ? b.color : '#6b8afd', isPublic: b.isPublic === false ? 0 : 1,
  }
}

async function getChar(env, id, user) {
  const r = await env.DB.prepare(
    `SELECT c.*, u.username owner_name,
      EXISTS(SELECT 1 FROM likes l WHERE l.char_id=c.id AND l.user_id=?) liked
     FROM characters c JOIN users u ON u.id=c.owner_id WHERE c.id=?`,
  ).bind(user?.id ?? 0, id).first()
  if (!r) return null
  if (!r.is_public && r.owner_id !== user?.id) return null
  return r
}

async function listCharacters(env, url, user) {
  const q = clip(url.searchParams.get('q'), 40)
  const tag = clip(url.searchParams.get('tag'), 12)
  const sort = url.searchParams.get('sort')
  const mine = url.searchParams.get('mine') === '1'
  const where = []
  const args = [user?.id ?? 0]
  if (mine) {
    if (!user) return json([])
    where.push('c.owner_id=?'); args.push(user.id)
  } else {
    where.push(user ? '(c.is_public=1 OR c.owner_id=?)' : 'c.is_public=1')
    if (user) args.push(user.id)
  }
  if (q) { where.push('(c.name LIKE ? OR c.tagline LIKE ? OR c.tags LIKE ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`) }
  if (tag) { where.push("(',' || c.tags || ',') LIKE ?"); args.push(`%,${tag},%`) }
  const order = sort === 'new' ? 'c.id DESC' : sort === 'likes' ? 'c.likes DESC, c.id DESC' : '(c.chats*2 + c.likes*3) DESC, c.id DESC'
  const { results } = await env.DB.prepare(
    `SELECT c.*, u.username owner_name,
      EXISTS(SELECT 1 FROM likes l WHERE l.char_id=c.id AND l.user_id=?) liked
     FROM characters c JOIN users u ON u.id=c.owner_id
     WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 60`,
  ).bind(...args).all()
  return json(results.map((r) => charOut(r, r.liked)))
}

const ownChat = (env, id, uid) => env.DB.prepare('SELECT * FROM chats WHERE id=? AND user_id=?').bind(id, uid).first()

// AI 답변을 스트리밍으로 보내고, 끝나면 DB에 저장
async function streamReply(env, chat, ch, user, ctx, nudge = '') {
  const { results } = await env.DB.prepare(
    'SELECT role, content FROM (SELECT id, role, content FROM messages WHERE chat_id=? AND id>? ORDER BY id DESC LIMIT 40) ORDER BY id',
  ).bind(chat.id, chat.sum_upto).all()
  const npcs = await listNpcs(env, chat.id)
  const messages = buildMessages(ch, user, results, chat.summary, npcs, nudge)

  let ai
  try {
    ai = await env.AI.run(env.MODEL || MODEL, { messages, stream: true, max_tokens: 700, temperature: 0.9, chat_template_kwargs: { enable_thinking: false } })
  } catch (e) {
    console.error(e)
    return fail('AI 응답을 만들지 못했어요. 잠시 후 다시 시도해 주세요.', 502)
  }

  let full = ''
  let buf = ''
  const dec = new TextDecoder()
  const out = new TransformStream({
    transform(chunk, ctl) {
      buf += dec.decode(chunk, { stream: true })
      const lines = buf.split('\n')
      buf = lines.pop()
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const d = line.slice(5).trim()
        if (!d || d === '[DONE]') continue
        try {
          const j = JSON.parse(d)
          const t = String(j.response ?? j.choices?.[0]?.delta?.content ?? '')
          if (t) { full += t; ctl.enqueue(enc.encode(`data: ${JSON.stringify({ t })}\n\n`)) }
        } catch { /* 불완전한 조각은 무시 */ }
      }
    },
    async flush(ctl) {
      // "@@등장 이름 | 설정" 줄은 새 인물로 등록하고 본문에서 제거한다
      const joins = []
      let text = full.replace(/^[ \t]*@@등장[ \t]*(.+?)[ \t]*[|｜][ \t]*(.+)$/gm, (_, n, pr) => { joins.push([n, pr]); return '' })
        .replace(/^[ \t]*@@등장.*$/gm, '').trim()
      const created = []
      for (const [n, pr] of joins.slice(0, 3)) {
        const npc = await addNpc(env, chat.id, ch, clip(n, 20).replace(/[\[\]\n]/g, ''), clip(pr, 500))
        if (npc) created.push(npc)
      }
      if (text) {
        const r = await env.DB.prepare('INSERT INTO messages (chat_id,role,content,created_at) VALUES (?,?,?,?)')
          .bind(chat.id, 'assistant', text, Date.now()).run()
        await env.DB.prepare('UPDATE chats SET updated_at=? WHERE id=?').bind(Date.now(), chat.id).run()
        ctl.enqueue(enc.encode(`data: ${JSON.stringify({ done: true, id: r.meta.last_row_id, content: text, npcs: created })}\n\n`))
        ctx.waitUntil(maybeSummarize(env, chat.id, ch, user).catch((e) => console.error('요약 실패', e)))
      } else {
        ctl.enqueue(enc.encode(`data: ${JSON.stringify({ error: '빈 응답이 왔어요. 다시 시도해 주세요.' })}\n\n`))
      }
    },
  })
  return new Response(ai.pipeThrough(out), {
    headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache' },
  })
}

// 오래된 대화를 요약해 장기 기억으로 저장 (최근 16개는 원문 유지)
const KEEP_RAW = 16
const SUMMARIZE_AT = 40
async function maybeSummarize(env, chatId, ch, user) {
  const chat = await env.DB.prepare('SELECT summary, sum_upto FROM chats WHERE id=?').bind(chatId).first()
  if (!chat) return
  const { results } = await env.DB.prepare('SELECT id, role, content FROM messages WHERE chat_id=? AND id>? ORDER BY id').bind(chatId, chat.sum_upto).all()
  if (results.length <= SUMMARIZE_AT) return
  const old = results.slice(0, results.length - KEEP_RAW)
  const uname = user.persona_name || user.username
  const log = old.map((m) => `${m.role === 'user' ? uname : ch.name}: ${m.content}`).join('\n')
  const prompt = [
    { role: 'system', content: '너는 롤플레이 대화의 기억을 정리하는 기록자다. 이전 요약과 새 대화를 합쳐 하나의 요약으로 다시 쓴다.' },
    { role: 'user', content:
      `등장인물: ${ch.name}(캐릭터), ${uname}(사용자)\n\n[이전 요약]\n${chat.summary || '(없음)'}\n\n[새 대화]\n${log}\n\n` +
      '위 내용을 한국어로 1500자 이내로 요약해. 일어난 사건, 두 사람의 관계 변화, 약속·비밀·감정, 사용자에 대해 알게 된 사실(이름·취향·직업 등), 현재 장소와 상황을 빠짐없이 담고, 요약문만 출력해.' },
  ]
  const r = await env.AI.run(env.MODEL || MODEL, { messages: prompt, max_tokens: 3000, temperature: 0.3, chat_template_kwargs: { enable_thinking: false } })
  const text = String(r.response ?? r.choices?.[0]?.message?.content ?? '').trim()
  if (text.length < 20) { console.error('요약 응답 형식 이상', JSON.stringify(r).slice(0, 600)); return }
  await env.DB.prepare('UPDATE chats SET summary=?, sum_upto=? WHERE id=?').bind(text.slice(0, 6000), old[old.length - 1].id, chatId).run()
}

// ---------- 다자 대화: 인물(NPC) ----------
async function listNpcs(env, chatId) {
  const { results } = await env.DB.prepare('SELECT id, name, persona, color FROM npcs WHERE chat_id=? ORDER BY id').bind(chatId).all()
  return results
}

// 같은 이름이 이미 있거나 주인공 이름이면 null
async function addNpc(env, chatId, ch, name, persona) {
  if (!name || !persona || name === ch.name) return null
  const { results } = await env.DB.prepare('SELECT name FROM npcs WHERE chat_id=?').bind(chatId).all()
  if (results.some((n) => n.name === name)) return null
  const color = NPC_COLORS[results.length % NPC_COLORS.length]
  const r = await env.DB.prepare('INSERT INTO npcs (chat_id,name,persona,color,created_at) VALUES (?,?,?,?,?)')
    .bind(chatId, name, persona, color, Date.now()).run()
  return { id: r.meta.last_row_id, name, persona, color }
}

// 한 줄 콘셉트로 인물 하나를 즉석에서 만든다
async function genNpc(env, concept, ch, summary) {
  const r = await env.AI.run(env.MODEL || MODEL, {
    messages: [
      { role: 'system', content: '너는 롤플레이 장면에 새 인물을 투입하는 작가다. JSON 객체 하나만 출력한다. 설명이나 코드블록은 쓰지 않는다.' },
      { role: 'user', content:
        `지금 장면의 주인공 캐릭터: ${ch.name} (${ch.tagline || ch.description.slice(0, 80)})\n` +
        (summary ? `지금까지의 이야기: ${summary.slice(0, 600)}\n` : '') +
        `\n새로 등장시킬 인물 콘셉트: ${concept}\n\n키: name(이름, 12자 이내), persona(나이·외모·성격·말투·이 장면에서의 역할을 3~4문장, 300자 이내). 모두 한국어.` },
    ],
    max_tokens: 700, temperature: 0.9, chat_template_kwargs: { enable_thinking: false },
  })
  const raw = String(r.response ?? r.choices?.[0]?.message?.content ?? '')
  try {
    const j = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1))
    const name = clip(j.name, 20).replace(/[\[\]\n]/g, '')
    const persona = clip(Array.isArray(j.persona) ? j.persona.join(' ') : j.persona, 500)
    return name && persona ? { name, persona } : null
  } catch { return null }
}
