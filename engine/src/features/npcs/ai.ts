// L6 功能 npcs 的 AI 接縫（M7-ai-wiring-b；dev/adr/0027 第一、五、六、七節；AI_TASKS 3.1、3.16、3.19、4.4 節；PROMPTS 3.2、5.8 節；NPC_SYSTEM 4.8、6.1、第 9 節）。
//   掛點 action.new_person：自由行動的判定說「帶出新的人」時由這裡回答——程式生一個成年的人（身分類固定 citizen，暫定）、認識、進名單，
//          結果多一行「認識了<名字>。」，報告宣告 flavor_roster 的填表代辦。亂數只來自 hash32(seed, 'npcs/gen', 區, key)，不推進 state.rng，同一個存檔同一句話生出同一個人。
//   填表 flavor_roster：生成的人的細節（外觀、性格、背景、職業，口癖與鉤子選填）寫進 actor.ext.flavor；欄位是 NPC_SYSTEM 4.8 與 PROMPTS 5.8 的聯集（暫定）。固定 NPC 不問。
//   填表 npc_news：重逢時，把程式擲的近況（newsOf）寫成一段，寫進 actor.ext.npc_news = { text, upto }；upto 之前的不再問。成人的變體不接（暫定）。
//   填表 memory_merge（M7-log-memory；NPC_SYSTEM 8.3 節；dev/adr/0034 第五節）：共同記憶合併之後，替每一筆合併寫一句摘要（只看被合併的那幾筆原本的字與參與人的名字），
//          原樣寫回（npcs.memory.summary）；AI 關著、失敗、被拒絕就留程式的「合併 N 筆：……等」。
//   讀表 npc_act：「請他幫一個大忙」之前的談判選項（只有一輪；沒有 apply）。deal 的驗證、DC 與結果在 interact.ts（dealOf、dealInput、tableEffects、report.before）。
//   資料種類 relations、memories、rel_tags（注入配方）。
// 只驗格式與範圍，不看字的內容、不比對詞表；玩家寫的字（談判的目標、稱呼、關係描述、記憶）原樣放進請求。表、資料種類與掛點的處理函式都是純函式。

import type { Actor, Change, FormFields, FormOut, GameState, Kernel, NewPersonAnswer, NewPersonQuery } from '../../core'
import { DC_TIERS, clone, isRecord, meterOf } from '../../core'
import { generateNpc, takenNames } from './generate'
import { DEAL_FAIL, DEAL_SUCCESS, dealRefDc, dealRowFields } from './interact'
import { untoldNewsOf } from './life'
import { lifeRules } from './lifeRules'
import { MEMORY_MERGE_QUEUE, MERGE_FORM, mateOutside, mentionedIn, plainMemory, recallForAi } from './memory'
import { nowAtText, npcSame } from './cells'
import { AFFINITY, KIND_NAME, OWNER, knows, npcOf, placeWhereMet, readNpcs } from './model'
import type { Memory, Npc } from './model'
import { relTags } from './rel'

export const FLAVOR_FORM = 'flavor_roster'
export const NEWS_FORM = 'npc_news'
export const ACT_FORM = 'npc_act'

export interface NpcsAiDeps {
  buildActor(k: Kernel, n: Npc): Actor
  /** 主角現在的位置（index.ts 的 placeOf；npcs.meet 的 at） */
  placeOf(state: GameState): { district?: string; block?: string }
}

// ---- 小工具 ----

const nameOf = (k: Kernel, state: GameState, id: string): string => state.actors[id]?.name ?? npcOf(k, state, id)?.name ?? id
/** 記憶裡的人的名字：臨時人物離場之後查不到，用記下時的名字。 */
const whoName = (k: Kernel, state: GameState, id: string, m: Pick<Memory, 'names'> | undefined): string => {
  const name = nameOf(k, state, id)
  return name === id ? m?.names?.[id] ?? id : name
}
const jobOf = (n: Npc): string => n.occupation ?? KIND_NAME[n.kind]
const refOf = (ctx: unknown): string | null => (isRecord(ctx) && typeof ctx.ref === 'string' ? ctx.ref : null)

/** 這個人的細節還沒有、而且是程式生成的（actor 在不在不看：新的人的 actor 在同一份報告裡才加）。 */
export function needsFlavor(k: Kernel, state: GameState, id: string): boolean {
  const n = npcOf(k, state, id)
  if (!n || n.source !== 'gen') return false
  const a = state.actors[id]
  return !(a && a.ext.flavor !== undefined)
}

/** 還沒寫過的近況：晚於 actor.ext.npc_news.upto 的那幾則（沒有 npc_news 是全部）。 */
export function untoldNews(state: GameState, id: string): ReturnType<typeof untoldNewsOf> {
  return untoldNewsOf(state, id)
}

/** 要不要在「認識」這一份報告上宣告填表：第一次認識生成的人 → flavor_roster；又見到而且有新的近況 → npc_news。 */
export function meetForms(k: Kernel, state: GameState, id: string, again: boolean): Array<{ form: string; ref: string }> {
  const out: Array<{ form: string; ref: string }> = []
  if (!again) {
    if (needsFlavor(k, state, id)) out.push({ form: FLAVOR_FORM, ref: id })
  } else if (state.actors[id] && untoldNews(state, id).length > 0) out.push({ form: NEWS_FORM, ref: id })
  return out
}

/** 性別 → 寫到這個人時用的代名詞（0ll-C；r44 錯 7：「問做法」的 AI 把小麥寫成「他」；歷來各處都是這一張對照） */
const PRONOUN: Record<string, string> = { female: '她', male: '他', femboy: '他', trans_f: '她', futa: '她' }

/** 「<名字>（<職業或身分>，代名詞：她）：親密度 <n>」，有關係的描述就接上；沒有性別就沒有代名詞那一段。 */
function personLine(k: Kernel, state: GameState, id: string): string {
  const n = npcOf(k, state, id)
  const rel = readNpcs(state).rel[id]
  const pro = n?.gender !== undefined ? PRONOUN[n.gender] : undefined
  return `${nameOf(k, state, id)}（${n ? jobOf(n) : '不明'}${pro !== undefined ? `，代名詞：${pro}` : ''}）：親密度 ${meterOf(k, state, AFFINITY, id)}${rel && rel.relation ? `；${rel.relation}` : ''}`
}

// ---- 新的人 ----

function answerNewPerson(k: Kernel, deps: NpcsAiDeps, q: NewPersonQuery): NewPersonAnswer | undefined {
  const { state } = q
  const district = state.location.district
  if (!district) return undefined
  const uid = state.seq.uid + 1
  const id = `tmp_${uid}_new`
  // 身分類固定 citizen（暫定）
  const n = generateNpc(k, state, district, `new:${uid}`, { id, kind: 'citizen', taken: takenNames(k, state) })
  if (!n) return undefined
  // 不掛臨時記號：一認識就留在名單上
  const actor = deps.buildActor(k, n)
  return {
    actor: id,
    changes: [
      { op: 'uid', advance: 1 },
      { op: 'npcs.gen', npc: n },
      { op: 'actor.add', actor },
      { op: 'npcs.meet', npc: id, time: clone(state.time), at: deps.placeOf(state) },
      { op: 'npcs.promote', npc: id },
      // 新生成的人遇見的當下放在主角這一塊，直到下一個時段（0i8；使用者 2026-12-11）
      ...placeWhereMet(k, state, id),
    ] as Change[],
    lines: [`認識了${n.name}。`],
    forms: [{ form: FLAVOR_FORM, ref: id }],
  }
}

// ---- 談判的選項 ----

const actCtx = (ctx: unknown): { npc: string; goal?: string } | null => (isRecord(ctx) && typeof ctx.npc === 'string' ? { npc: ctx.npc, ...(typeof ctx.goal === 'string' ? { goal: ctx.goal } : {}) } : null)

export function installNpcsAi(k: Kernel, deps: NpcsAiDeps): void {
  k.hooks.on('action.new_person', OWNER, (q) => answerNewPerson(k, deps, q))

  // ---- 生成的人的細節（填） ----
  k.forms.define({
    id: FLAVOR_FORM, owner: OWNER, name: '生成的人的細節', group: 'on_demand', size: 'S', submit: 'submit_roster',
    describe: '替一個程式生成的人補上細節：外觀、性格、背景、職業，可以加一句口癖與一個故事的鉤子。照 <skeleton> 寫，不改名字、年齡、性別、勢力與任何數字。',
    fields: (): FormFields => ({
      appearance: { type: 'text', name: '外觀', max: 120 },
      personality: { type: 'text', name: '性格', max: 120 },
      background: { type: 'text', name: '背景', max: 120 },
      job: { type: 'text', name: '職業', max: 30 },
      quirk: { type: 'text', name: '口癖', max: 30, optional: true },
      hook: { type: 'text', name: '鉤子', max: 60, optional: true },
    }),
    input: (state, ctx) => {
      const id = refOf(ctx)
      if (id === null || !state.actors[id] || !needsFlavor(k, state, id)) return null
      const n = npcOf(k, state, id)!
      const faction = n.faction === undefined ? undefined : String(k.content.get('faction', n.faction)?.name ?? n.faction)
      const skeleton = {
        名字: n.name, ...(n.nick !== undefined ? { 外號: n.nick } : {}), ...(n.gender !== undefined ? { 性別: n.gender } : {}), 年齡: n.age, 身分: n.kind,
        ...(faction !== undefined ? { 勢力: faction } : {}), ...(n.occupation !== undefined ? { 職業: n.occupation } : {}), ...(n.body !== undefined ? { 身材: n.body } : {}),
        個性: n.persona.attrs, 外觀: n.look,
      }
      return { sections: [['skeleton', JSON.stringify(skeleton)]], who: [id] }
    },
    // AI 不可用時沒有細節，畫面照舊
    fallback: () => null,
    apply: (state, id, out: FormOut): Change[] => {
      if (!state.actors[id] || !needsFlavor(k, state, id)) return []
      return [{ op: 'actor.ext', id, key: 'flavor', value: out }]
    },
  })

  // ---- 認識的人的近況（填） ----
  k.forms.define({
    id: NEWS_FORM, owner: OWNER, name: '認識的人的近況', group: 'on_demand', size: 'S', submit: 'submit_news',
    describe: '主角又見到一個認識的人。照 <events> 的近況（程式擲的，已經發生的事）寫一段對方這陣子過得怎樣，可以帶對方自己的語氣。不加 <events> 以外的大事。',
    fields: (): FormFields => ({ text: { type: 'text', name: '近況', max: 200 } }),
    input: (state, ctx) => {
      const id = refOf(ctx)
      if (id === null || !knows(state, id) || !state.actors[id]) return null
      const untold = untoldNews(state, id)
      if (untold.length === 0) return null
      return {
        sections: [
          ['person', personLine(k, state, id)],
          ['events', untold.map((x) => `第 ${x.at.day} 天：${x.text}`).join('\n')],
        ],
        who: [id],
      }
    },
    fallback: () => null,
    // upto 是一個時間（{ day, hour, minute }，數字）：寫回前後「數字不能變」的檢查會擋掉它，所以放行這個人的 npc_news 那一格
    // （窄版放行，M7-engine-followups 第二輪第 13 項）；其他地方的數字照舊一個都不能變
    numbers: ['actors.{ref}.ext.npc_news.**'],
    apply: (state, id, out: FormOut): Change[] => {
      const untold = state.actors[id] ? untoldNews(state, id) : []
      if (untold.length === 0) return []
      return [{ op: 'actor.ext', id, key: 'npc_news', value: { text: out.text, upto: clone(untold[untold.length - 1]!.at) } }]
    },
  })

  // ---- 合併的記憶的摘要（填；M7-log-memory） ----
  // 一次處理佇列最前面的 MEMORY_MERGE_QUEUE 筆（剩下的寫回之後接著問，memory.ts 的 report.before）：每一列挑一筆合併（清單是佇列裡還在的那幾筆）、寫一句摘要。
  // 只給被合併的那幾筆原本的字與參與人的名字（不帶注入配方要的 who、不帶 names：字裡出現別的名字照收，原樣存）
  const allWaiting = (state: GameState) => {
    const ids = new Set((readNpcs(state).memories ?? []).map((m) => m.id))
    return (readNpcs(state).merges ?? []).filter((q) => ids.has(q.id))
  }
  const waiting = (state: GameState) => allWaiting(state).slice(0, MEMORY_MERGE_QUEUE)
  k.forms.define({
    id: MERGE_FORM, owner: OWNER, name: '合併的記憶的摘要', group: 'on_demand', size: 'S', submit: 'submit_memory_summary',
    describe: '共同記憶太多時，程式把幾筆舊的日常記憶合併成一筆。替 <merged> 的每一筆合併寫一句摘要：只用那幾筆原本寫的事與 <people> 裡的人，不加新的事。',
    rules: [
      '1. <merged> 的每一筆合併各寫一列：id 從清單挑那一筆，text 是一句摘要（不超過字數）。每一筆只寫一次。',
      '2. 摘要把那幾筆串成一句：寫發生了什麼、和誰；照原本的字，不加它們沒有的事、地點與數字。',
      '3. 提到人用 <people> 的名字；主角寫「你」。',
    ],
    fields: (state): FormFields => {
      const list = waiting(state)
      const max = lifeRules(k).memory.text_max
      return {
        summaries: {
          type: 'rows', name: '摘要', min: 1, max: Math.max(1, list.length),
          of: {
            id: { type: 'pick', name: '哪一筆合併', from: list.map((q) => ({ id: q.id, name: `合併 ${q.texts.length} 句` })), min: 1, max: 1 },
            text: { type: 'text', name: '一句摘要', max },
          },
        },
      }
    },
    input: (state) => {
      const list = waiting(state)
      if (list.length === 0) return null
      const names = new Map<string, string>()
      for (const q of list) {
        const m = readNpcs(state).memories?.find((x) => x.id === q.id)
        for (const id of q.who) names.set(id, whoName(k, state, id, m))
      }
      return {
        sections: [
          ['merged', list.map((q) => [`${q.id}${q.who.length ? `（${q.who.map((id) => names.get(id)!).join('、')}）` : ''}`, ...q.texts.map((t) => `- ${t}`)].join('\n')).join('\n\n')],
          ['people', names.size ? [...names.values()].join('、') : '（沒有別人，只有你）'],
        ],
      }
    },
    // AI 不可用時不寫回：那一筆留程式的字
    fallback: () => null,
    refine: (_state, _ctx, out: FormOut): string[] => {
      const seen = new Set<string>()
      const twice: string[] = []
      for (const row of (Array.isArray(out.summaries) ? out.summaries : []) as Array<{ id?: unknown }>) {
        const id = Array.isArray(row.id) ? String(row.id[0]) : ''
        if (seen.has(id)) twice.push(id)
        seen.add(id)
      }
      return twice.length ? [`每一筆合併只寫一次：${[...new Set(twice)].join('、')} 寫了不只一次。`] : []
    },
    ops: ['npcs.memory.summary'],
    apply: (state, _ref, out: FormOut): Change[] => {
      const ids = new Set(allWaiting(state).map((q) => q.id))
      const out2: Change[] = []
      for (const row of (Array.isArray(out.summaries) ? out.summaries : []) as Array<{ id?: unknown; text?: unknown }>) {
        const id = Array.isArray(row.id) ? row.id[0] : undefined
        if (typeof id !== 'string' || !ids.has(id) || typeof row.text !== 'string' || row.text === '') continue
        ids.delete(id)
        out2.push({ op: 'npcs.memory.summary', id, text: row.text })
      }
      return out2
    },
  })

  // ---- 談判的選項（讀；沒有 apply） ----
  k.forms.define({
    id: ACT_FORM, owner: OWNER, name: '談判的選項', group: 'on_demand', size: 'M', submit: 'submit_options',
    describe: '主角要請這個人幫一個大忙。寫對方此刻的態度一句，與 2～5 個主角可以採取的做法：每個做法用哪一項基本功、難度多少、成功與失敗各是什麼結果（從清單挑）。',
    fields: (state, ctx): FormFields => {
      const c = actCtx(ctx)
      const ref = c ? dealRefDc(k, state, c.npc) : DC_TIERS.normal
      return {
        attitude: { type: 'text', name: '態度', max: 60 },
        options: { type: 'rows', name: '做法', min: 2, max: 5, of: dealRowFields(k, ref) },
      }
    },
    input: (state, ctx) => {
      const c = actCtx(ctx)
      // 不認識但就在這裡的人也問（0lc-B；互動的起手才認識他，所以做法要在認識之前就列得出來）：只有查不到人才回 null
      if (!c || !npcOf(k, state, c.npc)) return null
      const ref = dealRefDc(k, state, c.npc)
      const pc = state.pc ? state.actors[state.pc] : undefined
      const skills = Object.entries(pc?.skills ?? {}).map(([id, lv]) => `${id} ${lv}`).join('、')
      return {
        sections: [
          ['cast', personLine(k, state, c.npc)],
          ['goal', c.goal ?? '（玩家沒有寫，照「請對方幫一個大忙」）'],
          ['outcomes', [...DEAL_SUCCESS, ...DEAL_FAIL].map((o) => `${o.id}：${o.name}`).join('\n')],
          ['dice', `參考難度 ${ref}（可以在 ${ref - 3}～${ref + 3}）\n主角的基本功：${skills}`],
        ],
        who: [c.npc],
      }
    },
    fallback: (state, ctx): FormOut | null => {
      const c = actCtx(ctx)
      if (!c || !npcOf(k, state, c.npc)) return null
      const ids = k.content.list('skill').map((s) => s.id)
      if (ids.length === 0) return null
      const s1 = ids.includes('negotiate') ? 'negotiate' : ids[0]!
      const s2 = ids.includes('intimidate') ? 'intimidate' : s1
      const ref = dealRefDc(k, state, c.npc)
      return {
        attitude: `${nameOf(k, state, c.npc)}在等你開口。`,
        options: [
          { text: '好好說明來意', skill: [s1], dc: ref, success: ['agree'], fail: ['refuse'] },
          { text: '答應事後還對方一份人情', skill: [s1], dc: ref - 2, success: ['agree_owe'], fail: ['refuse'] },
          { text: '把話說重一點', skill: [s2], dc: ref + 1, success: ['agree'], fail: ['refuse_cold'] },
        ],
      }
    },
  })

  // ---- 注入配方的資料種類 ----
  k.prompts.data.define({
    id: 'relations', owner: OWNER, name: '和主角的關係',
    // 這一次涉及的人，再接話裡提到的認識的人；提到的人不在這裡（或留在內海外面）時寫明不在場；不是隊友的先寫他現在在哪（v0.1.8 F3：只寫不在場，AI 替他編了不在這裡的理由）
    rows: (state, q) => {
      const out: string[] = []
      const said = mentionedIn(k, state, q.said).filter((id) => !q.who.includes(id))
      const away = (id: string): boolean => !npcSame(k, state, id) || mateOutside(k, state, id)
      const [first, ...rest] = q.who.filter((id) => id !== state.pc)
      for (const id of [...(first !== undefined ? [first] : []), ...said, ...rest]) {
        if (!knows(state, id) || !npcOf(k, state, id)) continue
        const r = readNpcs(state).rel[id]!
        const tag = typeof r.rel === 'string' ? relTags(k).find((t) => t.id === r.rel)?.name ?? r.rel : ''
        const gone = said.includes(id) && away(id)
        const at = gone && !state.party.includes(id) ? nowAtText(k, state, id) : undefined
        out.push(`${nameOf(k, state, id)}：親密度 ${meterOf(k, state, AFFINITY, id)}${tag ? `；${tag}` : ''}${r.relation ? `；${r.relation}` : ''}${r.call_them ? `；你叫他「${r.call_them}」` : ''}${r.call_me ? `；他叫你「${r.call_me}」` : ''}${at ? `；${at}` : ''}${gone ? '；不在場' : ''}`)
      }
      return out
    },
  })
  k.prompts.data.define({
    id: 'memories', owner: OWNER, name: '共同的記憶',
    // 照對象、重要程度與時間挑（recallForAi），最該給的在前。寫上是和誰的事：隊友與對象的記憶混在一起，不寫就分不出誰在場
    // 對象不在裡面的多寫一句「他沒參與」：問甲關於乙的事時，帶的是主角和乙的記憶，不寫就會寫成甲也在；只是在旁邊的寫「也在場」；
    // 沒記下是誰的（舊存檔的任務，who 與 with 都空）不寫人，也不寫誰沒參與（不知道）
    rows: (state, q) => {
      const target = q.who.find((id) => id !== state.pc)
      return recallForAi(k, state, q).map((m) => {
        const beside = (m.with ?? []).filter((id) => q.who.includes(id) && id !== state.pc && !m.who.includes(id))
        const known = m.who.length > 0 || beside.length > 0
        const notes = [
          ...(m.who.length > 0 ? [m.who.map((id) => whoName(k, state, id, m)).join('、')] : []),
          ...(beside.length > 0 ? [`${beside.map((id) => nameOf(k, state, id)).join('、')}${m.who.length > 0 ? '也' : ''}在場`] : []),
          ...(known && target !== undefined && !m.who.includes(target) && !m.with?.includes(target) ? [`${nameOf(k, state, target)}沒參與`] : []),
        ]
        return `第 ${m.at.day} 天${notes.length > 0 ? `（${notes.join('；')}）` : ''}：${plainMemory(m.text)}`
      })
    },
  })
  k.prompts.data.define({
    id: 'rel_tags', owner: OWNER, name: '關係標籤',
    rows: () => relTags(k).map((t) => `${t.id}：${t.name}`),
  })
}
