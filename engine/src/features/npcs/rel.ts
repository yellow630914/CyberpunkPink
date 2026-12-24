// L6 功能 npcs：關係標籤 rel（M6-npc-rel；NPC_SYSTEM 7.2 節、EVENTS 2.2、2.4 節、DATA 第 8 節；dev/adr/0021 W46～W48）。
// 一個詞，給條件與事件讀，不給 AI 當寫法；大多數人沒有（null）。預設五個：lover 戀人、partner 伴侶、ex 前任、friend 朋友、rival 宿敵（內容種類 rel_tag 可以新增、蓋名字）。
//   效果 relation_tag { npc, tag | null }：內建的來源直接寫；**AI 與玩家要的只放進待確認（rel_pending）**（W46：一個人只留最新一筆，下一次長休丟掉沒確認的）；tag 要在 rel_tag 裡或 null（清除）。
//   條件 relation_tag { npc, tag }；lover { npc? }（W47：rel 是戀人或伴侶，或掛點 npcs.lover 有人答 true；沒寫 npc 是「有任何一位」）。
//   掛點 npcs.lover { state, npc } → boolean | void（npcs 宣告、問；contract 回答主僕關係「戀人」）。
//   入口 confirmRel／dismissRel（待確認的一筆）、setRel（玩家自己在關係條目改）：都回報告草稿（npc.rel，social）。
//   變更 npcs.rel { npc, tag }、npcs.rel_pending { npc, tag, from, at }、npcs.rel_drop { npc? }（沒寫 npc 是全部）。
//   掛鉤 rest.done（sleep）：丟掉沒確認的。
// 對外：relTagOf、relTags、relPending。

import type { Change, Condition, ConditionCtx, ContentEntry, Effect, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, clone, isRecord } from '../../core'
import type { RelPending } from './model'
import { ensureNpcs, knows, npcOf, readNpcs } from './model'

export const REL_TAG_KIND = 'rel_tag'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

export interface RelTag {
  id: string
  name: string
}

/** 內建的五個標籤（NPC_SYSTEM 7.2 節）；內容種類 rel_tag 同 id 的蓋掉名字、新的 id 加進清單。 */
export const DEFAULT_REL_TAGS: readonly RelTag[] = [
  { id: 'lover', name: '戀人' },
  { id: 'partner', name: '伴侶' },
  { id: 'ex', name: '前任' },
  { id: 'friend', name: '朋友' },
  { id: 'rival', name: '宿敵' },
]

/** 這一刻有哪些標籤（內建的加上內容的）。 */
export function relTags(k: Pick<Kernel, 'content'>): RelTag[] {
  const out = new Map<string, RelTag>(DEFAULT_REL_TAGS.map((t) => [t.id, { ...t }]))
  if (k.content.hasKind(REL_TAG_KIND)) for (const e of k.content.list<ContentEntry & { name: string }>(REL_TAG_KIND)) out.set(e.id, { id: e.id, name: e.name })
  return [...out.values()]
}

const tagIn = (k: Pick<Kernel, 'content'>, id: string): RelTag | undefined => relTags(k).find((t) => t.id === id)
const tagName = (k: Pick<Kernel, 'content'>, id: string | null): string => (id === null ? '' : (tagIn(k, id)?.name ?? id))

/** 這個人現在的關係標籤（沒有是 null）。 */
export const relTagOf = (state: Pick<GameState, 'ext'>, npc: string): string | null => {
  const r = readNpcs(state).rel[npc]
  return r && typeof r.rel === 'string' ? r.rel : null
}

/** 等玩家確認的標籤提議（複製）。和現在的標籤一樣的不列（舊存檔裡掛著的）；確認、不要的第幾筆照這一份算。 */
export const relPending = (state: Pick<GameState, 'ext'>): RelPending[] => clone((readNpcs(state).rel_pending ?? []).filter((p) => relTagOf(state, p.npc) !== p.tag))

const nameOf = (k: Pick<Kernel, 'content'>, state: Pick<GameState, 'actors' | 'ext'>, id: string): string => state.actors[id]?.name ?? npcOf(k, state, id)?.name ?? id

// ---- 戀人（W47） ----

/** 掛點 npcs.lover 有人答 true（契約的「戀人」關係在 contract 回答）。 */
function hookLover(k: Kernel, state: GameState, npc: string): boolean {
  return k.hooks.run('npcs.lover', { state, npc }).some((a) => a.result === true)
}

/** 條件 lover：rel 是戀人或伴侶，或掛點有人答 true。 */
export function isLover(k: Kernel, state: GameState, npc: string): boolean {
  const tag = relTagOf(state, npc)
  return tag === 'lover' || tag === 'partner' || hookLover(k, state, npc)
}

// ---- 報告 ----

const REPORT = 'npc.rel'

function draft(state: GameState, text: string, changes: Change[], result: string): ReportDraft {
  return {
    kind: 'social', action: REPORT, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{ layer: 'meat', text, tag: REPORT }], changes, outcome: { result, summary: text },
  }
}

/** 玩家自己改這個人的關係標籤（tag 是 null 就是清除）。不成立回傳原因（完整的句子）；可以是 null。 */
export function setRelBlock(k: Kernel, state: GameState, npc: string, tag: string | null): string | null {
  if (!knows(state, npc)) return '你還不認識這個人，沒辦法改他的關係標籤。'
  if (tag !== null && !tagIn(k, tag)) return `沒有「${String(tag)}」這個關係標籤。`
  if (relTagOf(state, npc) === tag) return tag === null ? '他本來就沒有關係標籤。' : `他已經是「${tagName(k, tag)}」了。`
  return null
}

export function setRel(k: Kernel, state: GameState, npc: string, tag: string | null): ReportDraft {
  const block = setRelBlock(k, state, npc, tag)
  if (block) throw new ActionBlocked(block)
  const name = nameOf(k, state, npc)
  const text = tag === null ? `清掉了和${name}的關係標籤。` : `和${name}的關係標籤改成「${tagName(k, tag)}」。`
  return draft(state, text, [{ op: 'npcs.rel', npc, tag }], tag === null ? 'clear' : 'set')
}

function pendingAt(state: GameState, index: number): RelPending {
  const p = relPending(state)[index]
  if (!p) throw new ActionBlocked('這筆提議已經不在了。')
  return p
}

/** 確認一筆待確認的標籤：寫進關係條目、丟掉這筆。 */
export function confirmRel(k: Kernel, state: GameState, index: number): ReportDraft {
  const p = pendingAt(state, index)
  const block = !knows(state, p.npc) ? '你還不認識這個人。' : p.tag !== null && !tagIn(k, p.tag) ? `沒有「${p.tag}」這個關係標籤。` : null
  if (block) throw new ActionBlocked(block)
  const name = nameOf(k, state, p.npc)
  const text = p.tag === null ? `確認了：清掉和${name}的關係標籤。` : `確認了：和${name}的關係是「${tagName(k, p.tag)}」。`
  return draft(state, text, [{ op: 'npcs.rel', npc: p.npc, tag: p.tag }], 'confirm')
}

/** 不確認：丟掉這一筆提議。 */
export function dismissRel(_k: Kernel, state: GameState, index: number): ReportDraft {
  const p = pendingAt(state, index)
  return draft(state, '沒有採用這筆關係標籤的提議。', [{ op: 'npcs.rel_drop', npc: p.npc }], 'dismiss')
}

// ---- 安裝 ----

interface TagEffect extends Effect { npc: string; tag: string | null }
const TAG_FIELDS = ['npc', 'tag']

export function installRel(k: Kernel): void {
  k.content.defineKind({
    kind: REL_TAG_KIND, owner: 'npcs', overridable: true,
    validate: (e) => (isText(e.name) ? [] : ['name 要是給玩家看的名字']),
  })

  const needKnown = (state: GameState, id: unknown): string[] => (isText(id) && knows(state, id) ? [] : [`還不認識 ${String(id)}：要先 meet`])
  const tagProblems = (tag: unknown): string[] => (tag === null || (isText(tag) && tagIn(k, tag)) ? [] : [`tag 要是 ${relTags(k).map((t) => t.id).join('、')} 其中一個，或 null（清除）`])

  k.changes.register<Change & { npc: string; tag: string | null }>({
    op: 'npcs.rel', owner: 'npcs',
    validate: (state, c) => [...needKnown(state, c.npc), ...tagProblems(c.tag)],
    apply(state, c) {
      const s = ensureNpcs(state)
      s.rel[c.npc]!.rel = c.tag
      // 這個人的待確認提議已經處理掉了
      if (s.rel_pending) {
        s.rel_pending = s.rel_pending.filter((p) => p.npc !== c.npc)
        if (s.rel_pending.length === 0) delete s.rel_pending
      }
    },
    describe: (c, s) => `關係標籤：${nameOf(k, s, c.npc)}${c.tag === null ? '（清除）' : ` → ${tagName(k, c.tag)}`}`,
  })
  k.changes.register<Change & { npc: string; tag: string | null; from: string; at: RelPending['at'] }>({
    op: 'npcs.rel_pending', owner: 'npcs',
    validate: (state, c) => [...needKnown(state, c.npc), ...tagProblems(c.tag), ...(isText(c.from) ? [] : ['from 要是來源（字串）']), ...(isRecord(c.at) ? [] : ['at 要是時間'])],
    apply(state, c) {
      const s = ensureNpcs(state)
      // 同一個人只留最新一筆
      s.rel_pending = [...(s.rel_pending ?? []).filter((p) => p.npc !== c.npc), { npc: c.npc, tag: c.tag, from: c.from, at: clone(c.at) }]
    },
  })
  k.changes.register<Change & { npc?: string }>({
    op: 'npcs.rel_drop', owner: 'npcs',
    validate: (_s, c) => (c.npc === undefined || isText(c.npc) ? [] : ['npc 要是人的 id']),
    apply(state, c) {
      const s = ensureNpcs(state)
      if (!s.rel_pending) return
      s.rel_pending = c.npc === undefined ? [] : s.rel_pending.filter((p) => p.npc !== c.npc)
      if (s.rel_pending.length === 0) delete s.rel_pending
    },
  })

  // 效果 relation_tag：AI 可用，但只能提議（W46）
  k.effects.register<TagEffect>({
    kind: 'relation_tag', owner: 'npcs',
    guide: { name: '關係標籤', fields: { npc: '人的 id（必填）', tag: '關係標籤的 id，或 null 清除（必填）' } },
    validate: (raw, ctx) => [
      ...Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked' && !TAG_FIELDS.includes(f)).map((f) => `${f}：沒有這個欄位（可以寫：${TAG_FIELDS.join('、')}）`),
      ...(isText(raw.npc) ? [] : ['npc 要是人的 id']),
      ...(raw.tag === null || (isText(raw.tag) && (relTags({ content: ctx.content }).some((t) => t.id === raw.tag))) ? [] : [`tag 要是 ${relTags({ content: ctx.content }).map((t) => t.id).join('、')} 其中一個，或 null（清除）`]),
    ],
    clamp(e, ctx) {
      if (!knows(ctx.state, e.npc)) return { effect: null, note: { from: e.npc, to: null, limit: 'relation_tag', notice: '你還不認識這個人，關係標籤沒有記下來。' } }
      // 提議的和現在的關係一樣、或同樣的提議已經在等確認：不提，也不提醒
      if (ctx.source !== 'builtin' && (relTagOf(ctx.state, e.npc) === e.tag || relPending(ctx.state).some((p) => p.npc === e.npc && p.tag === e.tag))) return { effect: null }
      return { effect: e }
    },
    toChanges(e, ctx): Change[] {
      if (ctx.source === 'builtin') return [{ op: 'npcs.rel', npc: e.npc, tag: e.tag }]
      return [{ op: 'npcs.rel_pending', npc: e.npc, tag: e.tag, from: ctx.source, at: clone(ctx.state.time) }]
    },
    describe(e, ctx) {
      const name = nameOf(k, ctx.state, e.npc)
      if (ctx.source !== 'builtin') return e.tag === null ? `提議：清掉和${name}的關係標籤（要你確認）` : `提議：和${name}的關係是「${tagName(k, e.tag)}」（要你確認）`
      return e.tag === null ? `和${name}的關係標籤清掉了` : `和${name}的關係：${tagName(k, e.tag)}`
    },
  })

  const whose = (c: { npc?: unknown }, ctx: ConditionCtx): string => (typeof c.npc === 'string' ? c.npc : (ctx.actor ?? ''))
  k.conditions.register<Condition & { npc?: string; tag: string }>({
    kind: 'relation_tag', owner: 'npcs',
    validate: (raw) => [...(raw.npc === undefined || isText(raw.npc) ? [] : ['npc 要是人的 id']), ...(isText(raw.tag) ? [] : ['tag 要是關係標籤的 id'])],
    test: (c, ctx) => relTagOf(ctx.state, whose(c, ctx)) === c.tag,
    describe: (c, ctx) => `${typeof c.npc === 'string' ? nameOf(k, ctx.state, c.npc) : '他'}和你的關係要是「${tagName(k, c.tag)}」`,
  })
  k.conditions.register<Condition & { npc?: string }>({
    kind: 'lover', owner: 'npcs',
    validate: (raw) => (raw.npc === undefined || isText(raw.npc) ? [] : ['npc 要是人的 id']),
    test(c, ctx) {
      if (typeof c.npc === 'string') return isLover(k, ctx.state, c.npc)
      // 沒寫 npc：有任何一位（關係條目上的人，加上戲裡的角色：契約的戀人不一定有條目）
      const ids = new Set([...Object.keys(readNpcs(ctx.state).rel), ...Object.keys(ctx.state.actors)])
      ids.delete(ctx.state.pc ?? '')
      for (const id of ids) if (isLover(k, ctx.state, id)) return true
      return false
    },
    describe: (c, ctx) => (typeof c.npc === 'string' ? `${nameOf(k, ctx.state, c.npc)}要是你的戀人` : '你要有一位戀人'),
  })

  // 待處理清單（掛點 pending.list；0i7，0fn C3）：AI 提議的關係標籤等玩家確認，列在待處理，「處理」開關係頁（確認、不要都在那裡）
  k.hooks.on('pending.list', 'npcs', ({ state }) => relPending(state).map((p) => {
    const name = nameOf(k, state, p.npc)
    return {
      id: `npcs:rel:${p.npc}`, kind: 'relation', who: p.npc, ref: p.npc,
      title: p.tag === null ? `提議：清掉和${name}的關係標籤` : `提議：和${name}的關係是「${tagName(k, p.tag)}」`,
      body: '這是 AI 在正文裡提議的，要你確認才算；下一次長休沒確認就丟掉。',
    }
  }))

  // 下一次長休：丟掉沒確認的標籤提議（W46）
  k.hooks.on('rest.done', 'npcs', ({ state, kind }): Change[] | void => {
    if (kind !== 'sleep' || !readNpcs(state).rel_pending?.length) return
    return [{ op: 'npcs.rel_drop' }]
  })
}

declare module '../../core' {
  interface HookMap {
    /**
     * 他是不是主角的戀人（npcs 宣告；契約回答：主角和他有主僕關係「戀人」的契約，M6-npc-rel）。回 true 算是；沒有就不回。回答要從狀態導出，唯讀。
     * 條件 lover 與同居的難度（home）都問它。
     */
    'npcs.lover': [{ state: GameState; npc: string }, boolean | void]
  }
}
