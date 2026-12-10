// 驗收測試：dev/work/M6-director-seams.md（cpp-feature）。規格：DATA 第 4 節（feed、later 的欄位與「玩家實際走過才排」）；EVENTS 2.4、3.1～3.3；
// NPC_SYSTEM 9.2（spawn）；dev/adr/0021 第五節「director 補的」、W34、W42、W44。
// 內容一律用測試自帶的最小假資料。feed、later 兩個效果真正的功能還沒做（M6-later）：用測試裡的替身登記，把收到的每一筆記在 ext.seam_stub。
// 三個接縫：
//   一、事件內文的 feed／later（選項、結果的某一組、事件本身）在結算那一刻換成效果
//   二、效果 event_seed { id, p? }：事件「長出來」，下一次它的觸發點出現時直接放行
//   三、掛點 director.pool：別的功能交給導演的合成候選

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, Report, ReportDraft, ReportTrigger } from '../../src'
import { ActionBlocked, ContentError, effectCtx, toMinutes } from '../../src'
import type { EventLike } from '../../src/features/director'
import { chooseOption, directorFeature, directorOf, eventRunFeature, eventView, openEventOf, seededOf } from '../../src/features/director'
import { makeActor, makeGame, observed } from '../../src/testkit'

// ---- 替身 ----

const SEAM_EXT = 'seam_stub'
interface Row { kind: string; [k: string]: unknown }
const rowsOf = (s: GameState): Row[] => (s.ext[SEAM_EXT] as Row[] | undefined) ?? []

/** later 的替身：登記 feed、later 兩個效果（ai: false），收到的每一筆原樣記下來。 */
const laterStub: Feature = {
  id: 'later_stub',
  install(k) {
    const text = (v: unknown): boolean => typeof v === 'string' && v.length > 0
    for (const kind of ['feed', 'later'] as const) {
      k.effects.register({
        kind, owner: 'later_stub', ai: false,
        validate: (raw) => (kind === 'feed' ? (text(raw.who) && text(raw.text) ? [] : ['who 與 text 要有']) : (typeof raw.after_hours === 'number' || raw.at !== undefined ? [] : ['after_hours 或 at 要有'])),
        toChanges(e, ctx) {
          const { kind: _k, ...rest } = e
          void _k
          return [{ op: 'ext', key: SEAM_EXT, value: [...rowsOf(ctx.state), { kind, ...rest }] }]
        },
        describe: () => `排了一則${kind}`,
      })
    }
  },
}

/** 登場角色：npc: npc_ann 由替身回答（回傳角色與 actor.add）。 */
const castStub: Feature = {
  id: 'cast_stub',
  install(k) {
    k.hooks.on('director.cast', 'cast_stub', ({ spec }) => {
      if (spec.npc !== 'npc_ann') return
      return { actor: 'npc_ann', changes: [{ op: 'actor.add', actor: makeActor({ id: 'npc_ann', name: '安', role: 'npc' }) }] }
    })
  },
}

/** 事件視窗的替身（導演的測試用；開著的時候不能再開一件）。 */
const STUB_EXT = 'event_stub'
const eventStub: Feature = {
  id: 'event_stub',
  install(k) {
    k.activity.define({
      kind: 'event', owner: 'event_stub', order: 30,
      active: (s) => (s.ext[STUB_EXT] ? { id: 'ev1', label: '事件視窗' } : null),
      allow: ['commit:event.', 'commit:test.'],
      reason: () => '先回應事件。',
      start(_k, state, setup, origin) {
        return [{ kind: 'event', action: 'event.start', location: { ...state.location }, party: [], timeline: [], changes: [{ op: 'ext', key: STUB_EXT, value: { setup, origin } }], outcome: { result: 'open', summary: '事件視窗開了。' } }]
      },
    })
  },
}

/** director.pool 的替身：照 table 回答（key 是「範圍/觸發點」）。 */
const poolStub = (table: Record<string, EventLike[]>, asked: string[] = []): Feature => ({
  id: 'pool_stub',
  install(k) {
    k.hooks.on('director.pool', 'pool_stub', ({ scope, point }) => {
      asked.push(`${scope}/${point}`)
      return table[`${scope}/${point}`]
    })
  },
})

// ---- 假資料 ----

type Fx = Record<string, unknown>
const flag = (key: string): Fx => ({ kind: 'flag', key, value: true })
const opt = (id: string, text: string, o: Fx = {}): Fx => ({ id, text, outcomes: { any: [] }, ...o })
const seed = (id: string, p?: number, extra: Fx = {}): Fx => ({ kind: 'event_seed', id, ...(p !== undefined ? { p } : {}), ...extra })

type Content = Record<string, Array<Record<string, unknown>>>
const START = { day: 3, hour: 10, minute: 0 }

const draftOf = (action: string, changes: ReportDraft['changes'], extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'action', action, location: { district: 'test', block: 'empty_room' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: action }, ...extra,
})

// ===================================================================================================================
// 一、事件內文的 feed／later
// ===================================================================================================================

describe('feed／later：事件視窗結算的那一刻換成效果', () => {
  const SCOPES = [{ id: 'street', triggers: { enter_block: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }]
  const ev = (id: string, body: Fx, o: Fx = {}): Fx => ({ id, scope: 'street', triggers: ['enter_block'], ...body, ...o })
  const FEED = { who: '$a', as: 'party', text: '今晚的酒，比我想的好喝。', delay_hours: 3 }
  const LATER = { after_hours: 12, npc: '$a', life: '她隔天中午才出門。' }

  const make = (events: Fx[], o: { features?: Feature[]; seed?: number; content?: Content; patch?: Partial<GameState> } = {}) =>
    makeGame({
      features: [directorFeature, eventRunFeature, castStub, ...(o.features ?? [laterStub])],
      content: [{ id: 'seams_test', content: { event_scope: SCOPES, event: events, ...o.content } as unknown as ContentPack['content'] }],
      seed: o.seed ?? 7, pc: { skills: { negotiate: 2 } }, patch: { money: { cred: 0, cash: 100 }, time: START, ...o.patch },
    }).game
  type G = ReturnType<typeof make>
  const open = (g: G, event: string) => g.launch('event', { event }, { by: 'test', ref: 'x1' })
  const pick = (g: G, id: string): Report[] => g.commit(chooseOption(g.k, g.state, id))
  const withCast = { cast: [{ role: 'a', npc: 'npc_ann' }] }

  it('選項寫的 feed、later：選了就多兩筆效果（報告的白話多兩行），$a 換成實際的 id，夾在句子裡的 $a 換成名字', () => {
    const g = make([ev('ev_pair', {
      text: '雷在吧台等你。', ...withCast,
      options: [
        opt('o1', '陪他喝一杯。', {
          outcomes: { any: [flag('drank')] },
          feed: [FEED, { who: 'passerby', as: 'witness', text: '看到 $a 和一個熟面孔在吧台。', audience: { knows: 'nana' } }],
          later: [LATER],
        }),
        opt('o2', '走開。', { outcomes: { any: [flag('left')] } }),
      ],
    })])
    open(g, 'ev_pair')
    const draft = chooseOption(g.k, g.state, 'o1')
    expect(draft.action).toBe('event.close')
    // 效果的順序：結果自己的在前，選項的 feed 在 later 之前
    // 旗標不寫成結果的一行（0av；dev/adr/0088）
    expect(draft.narration!.results).toEqual(['排了一則feed', '排了一則feed', '排了一則later'])
    const rs = g.commit(draft)
    expect(g.state.flags.drank).toBe(true)
    expect(rowsOf(g.state)).toEqual([
      { kind: 'feed', who: 'npc_ann', as: 'party', text: '今晚的酒，比我想的好喝。', delay_hours: 3 },
      { kind: 'feed', who: 'passerby', as: 'witness', text: '看到 安 和一個熟面孔在吧台。', audience: { knows: 'nana' } },
      { kind: 'later', after_hours: 12, npc: 'npc_ann', life: '她隔天中午才出門。' },
    ])
    expect(rs.some((r) => r.action === 'event.close')).toBe(true)
  })

  it('選了沒寫的那一支不排；沒開事件視窗就不排', () => {
    const g = make([ev('ev_pair', { text: '雷在吧台等你。', ...withCast, options: [opt('o1', '陪他。', { feed: [FEED], later: [LATER] }), opt('o2', '走開。')] })])
    expect(rowsOf(g.state)).toEqual([])
    open(g, 'ev_pair')
    expect(rowsOf(g.state)).toEqual([])
    pick(g, 'o2')
    expect(rowsOf(g.state)).toEqual([])
  })

  it('結果的某一組裡直接放效果 { kind: feed }：只有走到那一組才排（有檢定的選項照成功程度）', () => {
    const body = (dc: number): Fx => ev('ev_roll', {
      text: '一個人擋住了去路。',
      options: [opt('o1', '試試看。', { check: ['negotiate', 'charm', dc], outcomes: { success: [{ kind: 'feed', who: 'passerby', as: 'witness', text: '有人談成了一筆。' }], fail: [{ kind: 'later', after_hours: 5, npc: 'x' }] } })],
    })
    for (const dc of [1, 40]) {
      const g = make([body(dc)])
      open(g, 'ev_roll')
      const rs = pick(g, 'o1')
      const result = rs.find((r) => r.action === 'event.close')!.outcome.result
      const won = result === 'success' || result === 'critical'
      expect(rowsOf(g.state).map((r) => r.kind), `dc ${dc} 結果 ${result}`).toEqual([won ? 'feed' : 'later'])
    }
  })

  it('事件本身寫的 feed、later：最後一段收尾時排一次，多段的事件中間那一段不排（選「我要做別的」收尾沒有選項，不排：freeClose 不經過結算）', () => {
    const staged = ev('ev_two', {
      text: '兩段的事。', ...withCast, feed: [FEED], later: [LATER],
      stages: [{ options: [opt('a', '往下。')] }, { text: '第二段。', options: [opt('b', '結束。', { feed: [{ who: 'passerby', as: 'witness', text: '選項的貼文。' }] })] }],
    })
    const g = make([staged])
    open(g, 'ev_two')
    expect(chooseOption(g.k, g.state, 'a').action).toBe('event.choose')
    pick(g, 'a')
    expect(rowsOf(g.state)).toEqual([])
    pick(g, 'b')
    // 選項的在前，事件本身的接在最後
    expect(rowsOf(g.state).map((r) => `${r.kind}:${String(r.text ?? r.life)}`)).toEqual(['feed:選項的貼文。', 'feed:今晚的酒，比我想的好喝。', 'later:她隔天中午才出門。'])
  })

  it('沒觸發、被內容篩選擋掉的事件不排：開不起來就沒有結算', () => {
    const tagged = ev('ev_dark', { text: '黑暗的版本。', ...withCast, feed: [FEED], options: [opt('a', '甲。', { later: [LATER] })] }, { tags: ['pc_unwilling'] })
    const g = make([tagged], { patch: { rules: { contentOff: ['pc_unwilling'] } } as never })
    expect(() => open(g, 'ev_dark')).toThrow(ActionBlocked)
    expect(rowsOf(g.state)).toEqual([])
    // 導演也不會放行它（範圍的機率 1 也一樣）
    const h = make([tagged], { patch: { rules: { contentOff: ['pc_unwilling'] } } as never, content: { event_scope: [{ ...SCOPES[0], triggers: { enter_block: 1 } }] } })
    h.commit(draftOf('test.step', [{ op: 'time', minutes: 5 }], { triggers: [{ point: 'enter_block' }] }))
    expect(openEventOf(h.state)).toBeNull()
    expect(rowsOf(h.state)).toEqual([])
  })

  it('沒人註冊 feed、later：內文寫了也略過，結算的報告和沒寫時逐位元組一樣；載入照樣過', () => {
    const plain = ev('ev_x', { text: '雷在吧台等你。', ...withCast, options: [opt('o1', '陪他。', { outcomes: { any: [flag('drank')] } })] })
    const written = ev('ev_x', {
      text: '雷在吧台等你。', ...withCast, feed: [FEED], later: [LATER],
      options: [opt('o1', '陪他。', { outcomes: { any: [flag('drank'), { kind: 'feed', who: '$a', as: 'party', text: '一則。' }] }, feed: [FEED], later: [LATER] })],
    })
    const a = make([plain], { features: [] })
    const b = make([written], { features: [] })
    expect(b.k.effects.has('feed')).toBe(false)
    open(a, 'ev_x')
    open(b, 'ev_x')
    const da = chooseOption(a.k, a.state, 'o1')
    const db = chooseOption(b.k, b.state, 'o1')
    expect(JSON.stringify(db)).toBe(JSON.stringify(da))
    expect(db.narration?.results ?? []).toEqual([])
  })

  it('格式的載入檢查：不是陣列整批擋；有人註冊就問那個效果的 validate（缺欄位擋），沒人註冊只查是陣列', () => {
    const bad = (o: Fx): Fx => ev('ev_bad', { text: '壞的。', options: [opt('o1', '甲。', o)] })
    expect(() => make([bad({ feed: 'nope' })], { features: [] })).toThrow(ContentError)
    expect(() => make([bad({ later: [1] })], { features: [] })).toThrow(ContentError)
    expect(() => make([bad({ feed: [{ who: 'passerby' }] })], { features: [] })).not.toThrow()
    expect(() => make([bad({ feed: [{ who: 'passerby' }] })])).toThrow(/feed\[0\]/)
    expect(() => make([ev('ev_bad', { text: '壞的。', later: [{ npc: 'x' }], options: [opt('o1', '甲。')] })])).toThrow(/later\[0\]/)
    expect(() => make([bad({ feed: [{ who: 'passerby', as: 'witness', text: '一則。' }], later: [{ after_hours: 4 }] })])).not.toThrow()
    // 含 $ 代號的等登場角色定了才驗得完整：載入時只查是物件
    expect(() => make([{ ...bad({ feed: [{ who: '$a' }] }), cast: [{ role: 'a', gen: {} }] }])).not.toThrow()
  })

  it('不擋的通知事件放行時也一樣：feed、later 接在效果後面', () => {
    const note = { id: 'ev_note', scope: 'street', triggers: ['enter_block'], blocking: false, text: '街角的傳聞。', effects: [flag('heard')], feed: [{ who: 'passerby', as: 'witness', text: '聽說了。' }], later: [{ after_hours: 2, npc: 'x', life: '近況。' }] }
    const g = make([note], { content: { event_scope: [{ ...SCOPES[0], triggers: { enter_block: 1 } }] } })
    const rs = g.commit(draftOf('test.step', [{ op: 'time', minutes: 5 }], { triggers: [{ point: 'enter_block' }] }))
    const n = rs.find((r) => r.action === 'event.notice')!
    expect(n.narration!.results).toEqual(['排了一則feed', '排了一則later'])
    expect(g.state.flags.heard).toBe(true)
    expect(rowsOf(g.state).map((r) => r.kind)).toEqual(['feed', 'later'])
    // 沒人註冊：只剩原本的效果
    const h = make([note], { features: [], content: { event_scope: [{ ...SCOPES[0], triggers: { enter_block: 1 } }] } })
    const hs = h.commit(draftOf('test.step', [{ op: 'time', minutes: 5 }], { triggers: [{ point: 'enter_block' }] }))
    expect(hs.find((r) => r.action === 'event.notice')!.narration?.results ?? []).toEqual([])
    expect(h.state.flags.heard).toBe(true)
  })

  it('feed、later 繼承事件的內容標籤：選項寫的、結果裡直接寫的、事件本身寫的都帶；自己寫的 tags 保留、聯集不重複；事件沒標籤的不多出 tags 欄位', () => {
    const tagged = ev('ev_tag', {
      text: '帶標籤的事。', ...withCast, feed: [{ ...FEED, tags: ['own_tag'] }], later: [LATER],
      options: [opt('o1', '陪他。', {
        outcomes: { any: [{ kind: 'feed', who: 'passerby', as: 'witness', text: '結果的貼文。', tags: ['ntr', 'extra'] }] },
        feed: [FEED], later: [{ ...LATER, tags: ['ntr'] }],
      })],
    }, { tags: ['ntr', 'pc_unwilling'] })
    const g = make([tagged])
    open(g, 'ev_tag')
    pick(g, 'o1')
    expect(rowsOf(g.state).map((r) => [r.kind, r.text ?? r.life, r.tags])).toEqual([
      ['feed', '結果的貼文。', ['ntr', 'extra', 'pc_unwilling']], // 結果的：自己的在前，事件的補在後，ntr 不重複
      ['feed', '今晚的酒，比我想的好喝。', ['ntr', 'pc_unwilling']], // 選項的
      ['later', '她隔天中午才出門。', ['ntr', 'pc_unwilling']], // 選項的 later（自己的 ntr 保留、不重複）
      ['feed', '今晚的酒，比我想的好喝。', ['own_tag', 'ntr', 'pc_unwilling']], // 事件本身的
      ['later', '她隔天中午才出門。', ['ntr', 'pc_unwilling']],
    ])
    // 事件沒有標籤：效果原樣，沒有 tags 這個鍵
    const h = make([ev('ev_plain', { text: '沒標籤。', ...withCast, feed: [FEED], options: [opt('o1', '甲。', { feed: [FEED] })] })])
    open(h, 'ev_plain')
    pick(h, 'o1')
    expect(rowsOf(h.state).every((r) => !('tags' in r))).toBe(true)
    expect(rowsOf(h.state)).toHaveLength(2)
  })

  it('不擋的通知事件的 feed、later（內文與效果裡直接寫的）也繼承事件的標籤', () => {
    const note = {
      id: 'ev_note', scope: 'street', triggers: ['enter_block'], blocking: false, text: '街角的傳聞。', tags: ['ntr'],
      effects: [{ kind: 'feed', who: 'passerby', as: 'witness', text: '效果裡的。', tags: ['own_tag'] }],
      feed: [{ who: 'passerby', as: 'witness', text: '內文的。' }], later: [{ after_hours: 2, npc: 'x', life: '近況。' }],
    }
    const g = make([note], { content: { event_scope: [{ ...SCOPES[0], triggers: { enter_block: 1 } }] } })
    g.commit(draftOf('test.step', [{ op: 'time', minutes: 5 }], { triggers: [{ point: 'enter_block' }] }))
    expect(rowsOf(g.state).map((r) => [r.kind, r.tags])).toEqual([['feed', ['own_tag', 'ntr']], ['feed', ['ntr']], ['later', ['ntr']]])
  })

  it('報告的紀錄不變式成立（結算 feed、later 的那一份）', async () => {
    const g = make([ev('ev_pair', { text: '雷在吧台等你。', ...withCast, feed: [FEED], options: [opt('o1', '陪他。', { later: [LATER] })] })])
    open(g, 'ev_pair')
    const { violations } = await observed(g, () => pick(g, 'o1'))
    expect(violations).toEqual([])
  })
})

// ===================================================================================================================
// 二、效果 event_seed
// ===================================================================================================================

describe('event_seed：事件長出來，下一次它的觸發點出現時直接放行', () => {
  // rare 範圍的機率是 0：靠自己永遠擲不中；cd 範圍有 24 小時冷卻
  const scope = (id: string, o: Fx = {}): Fx => ({ id, triggers: { enter_block: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop', ...o })
  const ev = (id: string, sc = 'rare', o: Fx = {}): Fx => ({ id, scope: sc, triggers: ['enter_block'], ...o })
  const note = (id: string, sc = 'rare', o: Fx = {}): Fx => ev(id, sc, { blocking: false, text: `通知 ${id}`, ...o })

  const make = (content: Content = {}, o: { seed?: number; flags?: GameState['flags'] } = {}) =>
    makeGame({
      features: [directorFeature, eventStub],
      content: [{ id: 'seed_test', content: { event_scope: [scope('rare'), scope('cd', { triggers: { enter_block: 1 }, cooldown_hours: 24 })], event: [ev('ev_seeded')], ...content } as unknown as ContentPack['content'] }],
      seed: o.seed ?? 7, patch: { time: START, ...(o.flags ? { flags: o.flags } : {}) },
    }).game
  type G = ReturnType<typeof make>
  const resolve = (g: G, effects: unknown[], source: 'builtin' | 'ai' | 'player' = 'builtin') => g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source }))
  const apply = (g: G, effects: unknown[]) => {
    const r = resolve(g, effects)
    expect(r.errors).toEqual([])
    g.commit(draftOf('test.seed', r.changes), { turn: false })
    return r
  }
  const step = (g: G, triggers: ReportTrigger[] = [{ point: 'enter_block' }], minutes = 5): Report[] => g.commit(draftOf('test.step', [{ op: 'time', minutes }], { triggers }))
  const opened = (g: G): string | null => ((g.state.ext[STUB_EXT] as { setup: { event: string } } | undefined)?.setup.event ?? null)
  const closeWindow = (g: G) => g.commit(draftOf('event.close', [{ op: 'ext', key: STUB_EXT, value: null }]), { turn: false })
  const noticesOf = (rs: Report[]): string[] => rs.filter((r) => r.action === 'event.notice').map((r) => String(r.timeline[0]!.data!.event))

  it('p 不寫（＝1）：之後那件事件在下一次觸發點出現時不擲範圍的機率就出現，只一次', () => {
    const g = make()
    step(g)
    expect(opened(g)).toBeNull() // 範圍的機率是 0：自己出不來
    const r = apply(g, [seed('ev_seeded')])
    expect(r.lines.filter((x) => x.length > 0)).toEqual([]) // 看不見的機制：沒有白話
    expect(seededOf(g.state)).toEqual([{ id: 'ev_seeded', since: toMinutes(g.state.time) }])
    step(g, [{ point: 'walk' }]) // 不是它的觸發點：不出現、留著
    expect(opened(g)).toBeNull()
    expect(seededOf(g.state)).toHaveLength(1)
    const rs = step(g)
    expect(opened(g)).toBe('ev_seeded')
    expect(rs.map((x) => x.action)).toContain('event.start')
    expect(seededOf(g.state)).toEqual([])
    expect('seeded' in directorOf(g.state)).toBe(false) // 用完就沒有這個欄位
    // 只一次
    closeWindow(g)
    step(g)
    expect(opened(g)).toBeNull()
  })

  it('seeded 只經由導演專用的變更改：導演整份寫回（director.save）時保留現況的 seeded，不蓋掉同一個 time.passed 裡別人剛記的', () => {
    const g = make({ event_scope: [scope('rare'), scope('walky', { triggers: { walk: 0 } }), scope('cd', { triggers: { enter_block: 1 }, cooldown_hours: 24 })], event: [ev('ev_seeded'), note('n_cd', 'cd'), ev('ev_other', 'walky', { triggers: ['walk'] })] })
    // 別的功能先記了一件長出來的；之後導演放行通知、整份寫回，那一件還在
    apply(g, [seed('ev_other')])
    expect(seededOf(g.state).map((x) => x.id)).toEqual(['ev_other'])
    const rs = step(g) // 導演放行 n_cd，整份寫回
    expect(noticesOf(rs)).toEqual(['n_cd'])
    expect(seededOf(g.state).map((x) => x.id)).toEqual(['ev_other'])
    // 變更本身：save 帶舊的 seeded 也不影響；unseed 只拿指定的那一件；seed 已經有的不重複
    const ops = (changes: ReportDraft['changes']) => g.commit(draftOf('test.ops', changes), { turn: false })
    ops([{ op: 'director.seed', id: 'ev_seeded', since: 5 }, { op: 'director.seed', id: 'ev_seeded', since: 9 }])
    expect(seededOf(g.state)).toEqual([{ id: 'ev_other', since: expect.any(Number) }, { id: 'ev_seeded', since: 5 }])
    ops([{ op: 'director.save', value: { ...directorOf(g.state), seeded: [{ id: 'stale', since: 1 }] } }])
    expect(seededOf(g.state).map((x) => x.id)).toEqual(['ev_other', 'ev_seeded'])
    ops([{ op: 'director.unseed', id: 'ev_other' }, { op: 'director.unseed', id: 'nope' }])
    expect(seededOf(g.state).map((x) => x.id)).toEqual(['ev_seeded'])
    ops([{ op: 'director.unseed', id: 'ev_seeded' }])
    expect('seeded' in directorOf(g.state)).toBe(false)
  })

  it('沒人用 event_seed 的存檔：導演的 ext 沒有 seeded 欄位', () => {
    const g = make({ event_scope: [scope('rare', { triggers: { enter_block: 1 } })] })
    step(g)
    expect(opened(g)).toBe('ev_seeded')
    expect(Object.keys(g.state.ext.director as object)).not.toContain('seeded')
  })

  it('略過範圍的冷卻：範圍在冷卻中，長出來的照樣出現（放行之後冷卻照記）', () => {
    const g = make({ event: [ev('ev_first', 'cd', { repeat_days: 99 }), ev('ev_next', 'cd', { repeat_days: 99 })] })
    step(g)
    expect(opened(g)).toMatch(/ev_first|ev_next/)
    const first = opened(g)!
    closeWindow(g)
    const other = first === 'ev_first' ? 'ev_next' : 'ev_first'
    step(g)
    expect(opened(g)).toBeNull() // 冷卻 24 小時：一般的擲不到（也都放過了）
    apply(g, [seed(other)])
    step(g)
    expect(opened(g)).toBe(other)
    expect(seededOf(g.state)).toEqual([])
    expect(directorOf(g.state).scopes.cd!.count).toBe(2)
  })

  it('略過通知每回合的上限：一次長出三件通知，同一個回合三則都放', () => {
    const g = make({ event: [note('n1'), note('n2'), note('n3')] })
    apply(g, [seed('n1'), seed('n2'), seed('n3')])
    expect(seededOf(g.state).map((x) => x.id)).toEqual(['n1', 'n2', 'n3'])
    const rs = step(g)
    expect(noticesOf(rs).sort()).toEqual(['n1', 'n2', 'n3'])
    expect(seededOf(g.state)).toEqual([])
    expect(directorOf(g.state).notices).toEqual([]) // 不是排到下一回合
  })

  it('requires、where、when、內容篩選照查：不成立不出現、留著；之後成立了就出現', () => {
    const g = make({ event: [ev('ev_need', 'rare', { requires: { kind: 'flag', key: 'ready' } }), ev('ev_place', 'rare', { where: { block: 'bar' } }), ev('ev_dark', 'rare', { tags: ['pc_unwilling'] })] })
    apply(g, [seed('ev_need'), seed('ev_place'), seed('ev_dark')])
    g.commit(draftOf('test.rules', [{ op: 'rules', patch: { contentOff: ['pc_unwilling'] } }]), { turn: false })
    step(g)
    expect(opened(g)).toBeNull()
    expect(seededOf(g.state)).toHaveLength(3)
    // requires 成立
    g.commit(draftOf('test.flag', [{ op: 'flag', key: 'ready', value: true }]), { turn: false })
    step(g)
    expect(opened(g)).toBe('ev_need')
    closeWindow(g)
    expect(seededOf(g.state).map((x) => x.id)).toEqual(['ev_place', 'ev_dark'])
    // where：觸發點帶的 where 對上了
    step(g, [{ point: 'enter_block', where: { block: 'bar' } }])
    expect(opened(g)).toBe('ev_place')
    closeWindow(g)
    // 內容篩選：關著不出現、留著；打開之後出現
    step(g)
    expect(opened(g)).toBeNull()
    expect(seededOf(g.state).map((x) => x.id)).toEqual(['ev_dark'])
    g.commit(draftOf('test.rules', [{ op: 'rules', patch: { contentOff: [] } }]), { turn: false })
    step(g)
    expect(opened(g)).toBe('ev_dark')
  })

  it('一直沒有觸發的不過期：過了很多天還在存檔裡；同一件不重複記', () => {
    const g = make()
    apply(g, [seed('ev_seeded')])
    step(g, [{ point: 'walk' }], 60 * 24 * 30)
    expect(seededOf(g.state)).toHaveLength(1)
    const r = resolve(g, [seed('ev_seeded')])
    expect(r.effects).toEqual([]) // 已經在了：整筆拿掉
    expect(r.changes).toEqual([])
  })

  it('p: 0.3 照固定亂數：同一個種子同一個結果，換種子有中有不中，比例大致對得上', () => {
    const hit = (seedNo: number): boolean => resolve(make({}, { seed: seedNo }), [seed('ev_seeded', 0.3)]).effects.length === 1
    const results = Array.from({ length: 60 }, (_, i) => hit(i + 1))
    expect(results).toEqual(Array.from({ length: 60 }, (_, i) => hit(i + 1)))
    expect(results.some(Boolean)).toBe(true)
    expect(results.some((x) => !x)).toBe(true)
    const rate = results.filter(Boolean).length / results.length
    expect(rate).toBeGreaterThan(0.1)
    expect(rate).toBeLessThan(0.55)
    // 沒擲中的沒有變更；p: 0 永遠不中、p: 1 永遠中
    const miss = results.findIndex((x) => !x) + 1
    expect(resolve(make({}, { seed: miss }), [seed('ev_seeded', 0.3)]).changes).toEqual([])
    expect(results.map((_, i) => resolve(make({}, { seed: i + 1 }), [seed('ev_seeded', 0)]).effects.length)).toEqual(results.map(() => 0))
    expect(results.map((_, i) => resolve(make({}, { seed: i + 1 }), [seed('ev_seeded', 1)]).effects.length)).toEqual(results.map(() => 1))
  })

  it('p 擲的是「那一筆的序號」：seq 不同擲的結果會不同（同一份報告擲同一件好幾次的人用它錯開）', () => {
    const g = make({}, { seed: 3 })
    const byseq = Array.from({ length: 40 }, (_, i) => resolve(g, [seed('ev_seeded', 0.5, { seq: i })]).effects.length)
    expect(byseq.some((x) => x === 1) && byseq.some((x) => x === 0)).toBe(true)
  })

  it('AI 與玩家的來源整批驗證不過（封閉清單：ai: false）；id 查不到、p 超出範圍也不收', () => {
    const g = make()
    for (const source of ['ai', 'player'] as const) {
      const r = resolve(g, [seed('ev_seeded'), { kind: 'flag', key: 'x', value: true }], source)
      expect(r.errors.join(), source).toContain('不是 AI 與玩家要的結果可以用的效果')
      expect(r.changes).toEqual([])
    }
    expect(g.k.effects.aiKinds()).not.toContain('event_seed')
    expect(resolve(g, [seed('nope')]).errors.join()).toContain('沒有「nope」這件事件')
    expect(resolve(g, [seed('ev_seeded', 1.5)]).errors.join()).toContain('p 要是 0～1')
    expect(resolve(g, [seed('ev_seeded', -0.1)]).errors.join()).toContain('p 要是 0～1')
    expect(resolve(g, [{ kind: 'event_seed' }]).errors.join()).toContain('id 要是事件的 id')
    expect(resolve(g, [seed('ev_seeded', 0.5, { seq: 1.5 })]).errors.join()).toContain('seq 要是整數')
  })

  it('不擋的通知事件的效果裡寫 event_seed：長出來的記進導演的狀態，不被這一回合最後那一筆寫回去蓋掉；冷卻等紀錄也都在', () => {
    const g = make({ event: [note('n_grow', 'cd', { effects: [seed('ev_seeded')] }), ev('ev_seeded')] })
    const rs = step(g)
    expect(noticesOf(rs)).toEqual(['n_grow'])
    expect(seededOf(g.state).map((x) => x.id)).toEqual(['ev_seeded'])
    const d = directorOf(g.state)
    expect(d.scopes.cd!.count).toBe(1)
    expect(d.seen.n_grow).toBe(3)
  })

  it('同一回合兩則通知各自長出一件：兩件都留下（沒有互相蓋掉）', () => {
    const g = make({ event: [note('n1', 'rare', { effects: [seed('ev_a')] }), note('n2', 'rare', { effects: [seed('ev_b')] }), ev('ev_a'), ev('ev_b')] })
    apply(g, [seed('n1'), seed('n2')])
    const rs = step(g)
    expect(noticesOf(rs).sort()).toEqual(['n1', 'n2'])
    expect(seededOf(g.state).map((x) => x.id).sort()).toEqual(['ev_a', 'ev_b'])
    expect(directorOf(g.state).seen).toMatchObject({ n1: 3, n2: 3 })
  })

  it('擋住型的事件被別的事件視窗佔著時不放行、留著；之後有空了就出現', () => {
    const g = make()
    apply(g, [seed('ev_seeded')])
    g.commit(draftOf('event.start', [{ op: 'ext', key: STUB_EXT, value: { setup: {} } }]), { turn: false })
    step(g)
    expect(seededOf(g.state)).toHaveLength(1)
    closeWindow(g)
    step(g)
    expect(opened(g)).toBe('ev_seeded')
    expect(seededOf(g.state)).toEqual([])
  })

  it('事件視窗的結果裡寫 event_seed：收尾清 open 的那一筆不蓋掉剛長出來的（導演的 ext 同一個鍵）', () => {
    const g = makeGame({
      features: [directorFeature, eventRunFeature],
      content: [{
        id: 'seed_run', content: {
          event_scope: [scope('street', { triggers: { enter_block: 1 } }), scope('rare')],
          event: [
            ev('ev_win', 'street', { text: '一件事。', options: [opt('o1', '做了。', { outcomes: { any: [flag('done'), seed('ev_later')] } })] }),
            ev('ev_later', 'rare', { text: '之後的事。', options: [opt('o1', '好。')] }),
          ],
        },
      } as unknown as ContentPack],
      seed: 7, patch: { time: START },
    }).game
    g.commit(draftOf('test.step', [{ op: 'time', minutes: 5 }], { triggers: [{ point: 'enter_block' }] }))
    expect(openEventOf(g.state)!.event).toBe('ev_win')
    const rs = g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(openEventOf(g.state)).toBeNull()
    expect(g.state.flags.done).toBe(true)
    expect(seededOf(g.state).map((x) => x.id)).toEqual(['ev_later'])
    // 白話沒有空行
    expect(rs.find((r) => r.action === 'event.close')!.narration?.results ?? []).not.toContain('')
    // 多段的事件中間那一段也一樣
    const h = makeGame({
      features: [directorFeature, eventRunFeature],
      content: [{
        id: 'seed_run2', content: {
          event_scope: [scope('street', { triggers: { enter_block: 1 } }), scope('rare')],
          event: [
            ev('ev_win', 'street', { text: '兩段。', stages: [{ options: [opt('a', '甲。', { outcomes: { any: [seed('ev_later')] } })] }, { options: [opt('b', '乙。')] }] }),
            ev('ev_later', 'rare', { text: '之後的事。', options: [opt('o1', '好。')] }),
          ],
        },
      } as unknown as ContentPack],
      seed: 7, patch: { time: START },
    }).game
    h.commit(draftOf('test.step', [{ op: 'time', minutes: 5 }], { triggers: [{ point: 'enter_block' }] }))
    h.commit(chooseOption(h.k, h.state, 'a'))
    expect(openEventOf(h.state)).not.toBeNull()
    expect(seededOf(h.state).map((x) => x.id)).toEqual(['ev_later'])
    expect(eventView(h.k, h.state)!.stage.index).toBe(1)
  })

  it('回退再做一次：長出來與放行都跟著報告回退', () => {
    const g = make()
    apply(g, [seed('ev_seeded')])
    expect(g.undoSteps(1)).toBe(true)
    expect(seededOf(g.state)).toEqual([])
    apply(g, [seed('ev_seeded')])
    step(g)
    expect(opened(g)).toBe('ev_seeded')
    expect(g.undoSteps(1)).toBe(true)
    expect(opened(g)).toBeNull()
    expect(seededOf(g.state)).toHaveLength(1)
  })

  it('報告的紀錄不變式成立（長出來與放行）', async () => {
    const g = make()
    const a = await observed(g, () => apply(g, [seed('ev_seeded')]))
    expect(a.violations).toEqual([])
    const b = await observed(g, () => step(g))
    expect(b.violations).toEqual([])
  })
})

// ===================================================================================================================
// 三、掛點 director.pool
// ===================================================================================================================

describe('director.pool：別的功能交給導演的合成候選', () => {
  const scope = (id: string, o: Fx = {}): Fx => ({ id, triggers: { bond: 1, enter_block: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop', ...o })
  const like = (id: string, o: Partial<EventLike> = {}): EventLike => ({ id, scope: 'street', triggers: ['bond'], weight: 1, notice: [flag(`got_${id.replace(/\W/g, '_')}`)], ...o })

  const make = (table: Record<string, EventLike[]> | null, o: { content?: Content; asked?: string[]; seed?: number; features?: Feature[] } = {}) =>
    makeGame({
      features: [directorFeature, eventStub, ...(table ? [poolStub(table, o.asked)] : []), ...(o.features ?? [])],
      content: [{ id: 'pool_test', content: { event_scope: [scope('street')], event: [], ...o.content } as unknown as ContentPack['content'] }],
      seed: o.seed ?? 7, patch: { time: START },
    }).game
  type G = ReturnType<typeof make>
  const step = (g: G, triggers: ReportTrigger[] = [{ point: 'bond' }], minutes = 5): Report[] => g.commit(draftOf('test.step', [{ op: 'time', minutes }], { triggers }))
  const noticesOf = (rs: Report[]): string[] => rs.filter((r) => r.action === 'event.notice').map((r) => String(r.timeline[0]!.data!.event))

  it('替身回一筆合成候選：bond 觸發時進候選、被挑中後效果當場結算、一份 event.notice（帶範圍與觸發點）', () => {
    const g = make({ 'street/bond': [like('quest:bond_nana', { text: '奈奈在等你。' })] })
    const rs = step(g)
    expect(noticesOf(rs)).toEqual(['quest:bond_nana'])
    const n = rs.find((r) => r.action === 'event.notice')!
    expect(n.timeline[0]).toMatchObject({ text: '奈奈在等你。', data: { event: 'quest:bond_nana', scope: 'street', trigger: 'bond' } })
    expect(g.state.flags.got_quest_bond_nana).toBe(true)
    expect(directorOf(g.state).seen['quest:bond_nana']).toBe(3)
    expect(directorOf(g.state).scopes.street!.count).toBe(1)
  })

  it('問的是 { scope, point }：範圍擲中了才問；觸發點不是它寫的不進候選；範圍不對的略過', () => {
    const asked: string[] = []
    const g = make({
      'street/bond': [like('quest:a'), like('quest:wrong_scope', { scope: 'other' }), like('quest:other_point', { triggers: ['enter_block'] })],
    }, { asked })
    const rs = step(g)
    expect(asked).toEqual(['street/bond'])
    expect(noticesOf(rs)).toEqual(['quest:a'])
    // 別的觸發點：問的是那個觸發點；沒有答案就沒有合成候選
    step(g, [{ point: 'enter_block' }])
    expect(asked).toEqual(['street/bond', 'street/enter_block'])
  })

  it('requires、where、when、內容篩選照同一條流程：不成立不進；成立才進', () => {
    const g = make({
      'street/bond': [
        like('quest:need', { requires: { kind: 'flag', key: 'ready' } }),
        like('quest:dark', { tags: ['pc_unwilling'] }),
        like('quest:place', { where: { block: 'bar' } }),
      ],
    })
    g.commit(draftOf('test.rules', [{ op: 'rules', patch: { contentOff: ['pc_unwilling'] } }]), { turn: false })
    expect(noticesOf(step(g))).toEqual([])
    g.commit(draftOf('test.flag', [{ op: 'flag', key: 'ready', value: true }]), { turn: false })
    expect(noticesOf(step(g))).toEqual(['quest:need'])
    // 內容篩選打開之後 dark 進得來
    g.commit(draftOf('test.rules', [{ op: 'rules', patch: { contentOff: [] } }]), { turn: false })
    const both = noticesOf(step(g))
    expect(both).toHaveLength(1) // 一個範圍一次擲只挑一件
    expect(['quest:dark', 'quest:need']).toContain(both[0])
    // where：觸發點帶的
    const h = make({ 'street/bond': [like('quest:place', { where: { block: 'bar' } })] })
    expect(noticesOf(step(h))).toEqual([])
    expect(noticesOf(step(h, [{ point: 'bond', where: { block: 'bar' } }]))).toEqual(['quest:place'])
  })

  it('權重照寫的：權重 0 不進；權重大的被挑中的次數多（固定種子）', () => {
    const picks = (seed: number, ws: [number, number]): string => noticesOf(step(make({ 'street/bond': [like('quest:a', { weight: ws[0] }), like('quest:b', { weight: ws[1] })] }, { seed })))[0] ?? ''
    expect(Array.from({ length: 20 }, (_, i) => picks(i + 1, [0, 1]))).toEqual(Array.from({ length: 20 }, () => 'quest:b'))
    const a = Array.from({ length: 60 }, (_, i) => picks(i + 1, [9, 1])).filter((x) => x === 'quest:a').length
    expect(a).toBeGreaterThan(40)
    expect(Array.from({ length: 60 }, (_, i) => picks(i + 1, [9, 1]))).toEqual(Array.from({ length: 60 }, (_, i) => picks(i + 1, [9, 1])))
    // 資料裡的事件與合成的一起抽（同一份權重）
    const g = make({ 'street/bond': [like('quest:a', { weight: 0 })] }, { content: { event: [{ id: 'ev_data', scope: 'street', triggers: ['bond'], blocking: false, text: '資料的。' }] } })
    expect(noticesOf(step(g))).toEqual(['ev_data'])
  })

  it('repeat_days 不寫就沒有冷卻（範圍的 repeat_days 不套用）；寫了照算', () => {
    const g = make({ 'street/bond': [like('quest:a')] }, { content: { event_scope: [scope('street', { repeat_days: 5 })] } })
    expect(noticesOf(step(g))).toEqual(['quest:a'])
    expect(noticesOf(step(g))).toEqual(['quest:a'])
    const h = make({ 'street/bond': [like('quest:a', { repeat_days: 5 })] })
    expect(noticesOf(step(h))).toEqual(['quest:a'])
    expect(noticesOf(step(h))).toEqual([])
  })

  it('範圍的機率與冷卻照舊管：機率 0 的範圍不問、不進', () => {
    const asked: string[] = []
    const g = make({ 'street/bond': [like('quest:a')] }, { asked, content: { event_scope: [scope('street', { triggers: { bond: 0 } })] } })
    expect(noticesOf(step(g))).toEqual([])
    expect(asked).toEqual([])
  })

  it('格式不對的一筆略過（不丟錯）：id 沒有「功能:」開頭、缺權重、notice 不是效果陣列、重複的 id', () => {
    const bad = [
      like('nofeature'), like('Quest:upper'), like('quest:'),
      { ...like('quest:noweight'), weight: undefined } as unknown as EventLike,
      { ...like('quest:badnotice'), notice: 'x' } as unknown as EventLike,
      { ...like('quest:badweight'), weight: -1 },
      { ...like('quest:badtriggers'), triggers: [] },
      like('quest:ok'), like('quest:ok', { weight: 5 }),
    ]
    const g = make({ 'street/bond': bad })
    expect(noticesOf(step(g))).toEqual(['quest:ok'])
    // 整個回答不是陣列也略過
    const h = make({ 'street/bond': 'nope' as unknown as EventLike[] })
    expect(noticesOf(step(h))).toEqual([])
  })

  it('沒有人回答（沒裝、或沒有東西要給）：候選、報告與導演的狀態和沒掛一模一樣', () => {
    const content = { event: [{ id: 'ev_data', scope: 'street', triggers: ['bond'], blocking: false, text: '資料的。', effects: [flag('data_seen')] }] }
    const run = (table: Record<string, EventLike[]> | null) => {
      const g = make(table, { content, seed: 11 })
      const rs = [...step(g), ...step(g, [{ point: 'bond' }], 30), ...step(g, [{ point: 'enter_block' }])]
      return { reports: JSON.stringify(rs), director: JSON.stringify(g.state.ext.director), flags: g.state.flags }
    }
    const none = run(null)
    expect(run({})).toEqual(none)
    expect(run({ 'other/bond': [like('quest:a')] })).toEqual(none)
    expect(none.flags.data_seen).toBe(true)
  })

  it('合成候選的通知被每回合上限擠到下一回合：排隊之後再問一次那個功能，還要給就放', () => {
    const table = { 'a/bond': [like('quest:a1', { scope: 'a' })], 'b/bond': [like('quest:b1', { scope: 'b' })] }
    const g = make(table, { content: { event_scope: [scope('a'), scope('b')], event_rule: [{ id: 'default', per_turn: { blocking: 1, notices: 1 } }] } })
    const first = noticesOf(step(g))
    expect(first).toHaveLength(1)
    expect(directorOf(g.state).notices).toHaveLength(1)
    const second = noticesOf(step(g, []))
    expect(second).toHaveLength(1)
    expect([...first, ...second].sort()).toEqual(['quest:a1', 'quest:b1'])
    expect(directorOf(g.state).notices).toEqual([])
    // 那個功能不給了：排隊的作廢
    const live: Record<string, EventLike[]> = { ...table }
    const asked = make(live, { content: { event_scope: [scope('a'), scope('b')], event_rule: [{ id: 'default', per_turn: { blocking: 1, notices: 1 } }] } })
    const f = noticesOf(step(asked))
    expect(f).toHaveLength(1)
    delete live['a/bond']
    delete live['b/bond']
    expect(noticesOf(step(asked, []))).toEqual([])
    expect(directorOf(asked.state).notices).toEqual([])
  })

  it('合成候選的效果格式不對（結算不成立）：不放行、不記冷卻', () => {
    const g = make({ 'street/bond': [like('quest:broke', { notice: [{ kind: 'cash', amount: 'many' }] })] })
    expect(noticesOf(step(g))).toEqual([])
    expect(directorOf(g.state).seen).toEqual({})
  })

  it('報告的紀錄不變式成立', async () => {
    const g = make({ 'street/bond': [like('quest:a')] })
    const { violations } = await observed(g, () => step(g))
    expect(violations).toEqual([])
  })
})

// ===================================================================================================================
// director.cast 帶觸發點的代號（M6-people 寅；不變式 1346）、事件的收尾句串法（B115）
// ===================================================================================================================

describe('director.cast 的 payload 帶 tokens；事件的結果句用 joinSentences', () => {
  const SCOPES = [{ id: 'street', triggers: { enter_block: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }]
  const seen: Array<Record<string, string> | undefined> = []
  const recorder: Feature = {
    id: 'cast_recorder',
    install(k) {
      k.hooks.on('director.cast', 'cast_recorder', ({ tokens }) => {
        seen.push(tokens)
      })
    },
  }
  const make = () =>
    makeGame({
      features: [directorFeature, eventRunFeature, recorder],
      content: [{
        id: 'cast_tokens', content: {
          event_scope: SCOPES,
          event: [{
            id: 'ev_with', scope: 'street', triggers: ['enter_block'], text: '有人同行。', cast: [{ role: 'a', trigger: 'with' }],
            options: [{ id: 'o1', text: '好！', outcomes: { any: [] } }],
          }],
        } as unknown as ContentPack['content'],
      }],
      seed: 7, pc: {}, patch: { time: START },
    }).game

  it('事件開起來時，每個 cast 問 director.cast 都帶這件事的 setup.tokens（不靠暫存）；沒有代號就沒有這個欄位', () => {
    seen.length = 0
    const g = make()
    g.launch('event', { event: 'ev_with', tokens: { with: 'npc_x' } }, { by: 'test', ref: 'x1' })
    expect(seen).toEqual([{ with: 'npc_x' }])
    seen.length = 0
    const h = make()
    h.launch('event', { event: 'ev_with' }, { by: 'test', ref: 'x2' })
    expect(seen).toEqual([undefined])
  })

  it('結算的白話：選項句與結果句用 joinSentences 相接，已經有句尾符號的不再加句號', () => {
    const g = make()
    g.launch('event', { event: 'ev_with' }, { by: 'test', ref: 'x3' })
    const rs = g.commit(chooseOption(g.k, g.state, 'o1'))
    const close = rs.find((r) => r.action === 'event.close')!
    expect(close.outcome.summary).not.toMatch(/！。|。。/)
  })
})
