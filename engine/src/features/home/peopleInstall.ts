// L6 功能 home：住戶、家務、訪客接上登錄表的地方（M5-home-people；install 與 ready 各呼叫一次）。
//   條件  home_resident { npc?, type? }（住在家裡的人，含掛點 home.people 回來的契約人；type 是 lodger、cohabit、contract）、home_exposed { faction? }（家被那個勢力找到了）、
//         home_room { for: 'resident', npc? }（家裡還住得下一個要睡床的人：住戶上限與床位都還有；npc 已經是住得下的住戶也算）、
//         home_staff { job?, effect?, firmware? }（家有一個家務現在作用中；家用機娘設成看家是 { effect: watch }；M7-small-13。firmware: 'maker'｜'doujin'：家用機娘付著原廠韌體的訂閱、或換成同人韌體了；M7-small-14）、
//         home_visitor { overnight? }（家有訪客在，overnight: true 是有人留下來過夜；只看還在家的訪客；M7-small-15）
//   效果  home_burgle { n? }（闖空門：從不在保險箱與暗格的箱子裡拿走 1～3 種；看家的機娘或加固門讓它先過一次檢定）、home_expose { faction }（家被那個勢力找到了：上門的機率 ×2）、
//         home_visitor { npc, hours? }（事件帶一個人上門：沒有擲）；都是 ai: false（只有內建的來源能用）
//   掛鉤  director.cast（spec.home：resident、lodger、cohabit、contract、visitor、staff：從家裡的這一類人挑一位當事件的登場角色）、rest.done（睡一覺之後：同居的人在 → 狀況 home_warmth，廚師在 → 狀況 well_fed）、time.passed（順序 15）、report.before（帶記號的草稿用新狀態重算變更）
//   衍生  max_hp 加 provider（well_fed +2）、所有檢定的修正（home_warmth +1）：兩個都等 ready 才加（沒有 character 就沒有 max_hp）
// 不讀別的功能的 state.ext：名冊問條件 in_roster，量表問 meterOf，契約人問掛點 home.people。

import type { Change, Condition, ConditionCtx, ContentEntry, Effect, EffectStepCtx, Kernel, RollPart } from '../../core'
import { Rng, computeDegree, deriveRng, hash32, isSafeInt, toMinutes } from '../../core'
import { nameOf } from './lodge'
import { sleepBase } from './sleep'
import { activeJobs, hasJobEffect, residentsOf, roomForResident, visitorCap } from './people'
import { JOB_EFFECTS, OWNER, homeRules, isText, mainBase, modEntry, readHome, staffJob, writeHome } from './model'
import { HIDDEN, boxesOf } from './stash'
import { debtBefore, peopleChanges, peopleDrafts, visitBefore } from './weekly'

export const WARMTH = 'home_warmth'
export const WELL_FED = 'well_fed'

const pairOk = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every((x) => isSafeInt(x) && x >= 1 && x <= 20) && (v[0] as number) <= (v[1] as number)
export const unknownFields = (raw: Record<string, unknown>, ok: string[]): string[] =>
  Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked' && !ok.includes(f)).map((f) => `${f}：沒有這個欄位（可以寫：${ok.join('、')}）`)

const factionName = (k: Pick<Kernel, 'content'>, id: string): string => k.content.get<ContentEntry & { name?: string }>('faction', id)?.name ?? id

// ---- 闖空門 ----

interface BurgleEffect extends Effect {
  n?: [number, number]
}

interface BurglePlan {
  /** 要套的變更（空的是沒拿走東西） */
  changes: Change[]
  text: string
  taken: Array<{ item: string; qty: number }>
  blocked: boolean
}

/** 闖空門會發生什麼（純函式；固定亂數：存檔種子與游標、時間）。 */
export function burglePlan(k: Kernel, ctx: EffectStepCtx, e: BurgleEffect): BurglePlan {
  const state = ctx.state
  const none = (text: string, blocked = false): BurglePlan => ({ changes: [{ op: 'rng', advance: 1 }], text, taken: [], blocked })
  const h = readHome(state)
  const b = h.main ? h.bases[h.main] : undefined
  if (!b) return { changes: [], text: '你沒有家，沒有東西可以偷。', taken: [], blocked: false }
  const r = homeRules(k).people
  const now = toMinutes(state.time)
  // 先過一次檢定：看家的機娘、加固門
  const door = b.mods.reduce((n, id) => {
    const m = modEntry(k, id)
    return n + (m && m.effect.key === 'door_dc' ? (m.effect.value ?? 0) : 0)
  }, 0)
  const watch = hasJobEffect(k, state, b, 'watch')
  if (watch || door > 0) {
    const dc = r.burgle_dc + door + (watch ? r.burgle_watch : 0)
    const natural = deriveRng(state.rng, `home.burgle/${now}/check`).int(1, 20)
    const degree = computeDegree(natural, natural + r.burgle_bonus, dc)
    if (degree !== 'success' && degree !== 'critical') return none(`有人想闖進你家，被${watch ? '看家的機娘' : '加固的門'}擋了下來（${natural + r.burgle_bonus} 對 ${dc}）。`, true)
  }
  // 不在保險箱與暗格的箱子裡的每一「種」
  const closed = new Set([HIDDEN, ...boxesOf(k, state, b).filter((x) => x.kind !== 'box').map((x) => x.id)])
  const kinds: Array<{ box: string; i: number; item: string; qty: number }> = []
  for (const box of Object.keys(b.stash).sort()) {
    if (closed.has(box)) continue
    b.stash[box]!.forEach((s, i) => kinds.push({ box, i, item: s.id, qty: s.qty }))
  }
  if (kinds.length === 0) return none('有人闖進你家翻了一遍，沒有拿走什麼。')
  const [lo, hi] = e.n ?? r.burgle_n
  const rng = new Rng(hash32(state.rng.seed, state.rng.cursor, `home.burgle/${now}/pick`))
  const want = Math.min(kinds.length, rng.int(Math.min(lo, hi), Math.max(lo, hi)))
  const pool = [...kinds]
  const picked: typeof kinds = []
  while (picked.length < want) picked.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]!)
  for (const box of new Set(picked.map((p) => p.box))) {
    const gone = new Set(picked.filter((p) => p.box === box).map((p) => p.i))
    b.stash[box] = b.stash[box]!.filter((_, i) => !gone.has(i))
    if (b.stash[box]!.length === 0) delete b.stash[box]
  }
  const itemName = (id: string): string => (k.content.hasKind('item') && k.content.has('item', id) ? ((k.content.get('item', id) as { name?: unknown }).name as string | undefined) : undefined) ?? id
  const taken = picked.map((p) => ({ item: p.item, qty: p.qty }))
  return {
    changes: [writeHome(h), { op: 'rng', advance: 1 }],
    text: `有人闖進你家，拿走了${taken.map((t) => `${itemName(t.item)} ×${t.qty}`).join('、')}。保險箱與暗格沒有被動到。`,
    taken, blocked: false,
  }
}

// ---- 安裝 ----

export function installPeople(k: Kernel): void {
  // ---- 條件（都是唯讀的純函式） ----
  // 種類的欄位叫 type（condition 的 kind 已經是條件自己的名字：dev/work/M5-home-people.md 寫的 kind 衝突，照契約條件的寫法改叫 type）
  k.conditions.register<Condition & { npc?: string; type?: string }>({
    kind: 'home_resident', owner: OWNER,
    validate: (raw) => [
      ...(raw.npc === undefined || isText(raw.npc) ? [] : ['npc 要是角色的 id']),
      ...(raw.type === undefined || raw.type === 'lodger' || raw.type === 'cohabit' || raw.type === 'contract' ? [] : ["type 只能是 'lodger'（留宿）、'cohabit'（同居）或 'contract'（契約人）"]),
    ],
    test(c, { state }: ConditionCtx) {
      const b = mainBase(state)
      return !!b && residentsOf(k, state, b).some((p) => p.fits && (c.npc === undefined || p.npc === c.npc) && (c.type === undefined || p.kind === c.type))
    },
    describe: (c) => `${c.npc ?? '有人'}要住在你家${c.type === 'lodger' ? '（留宿）' : c.type === 'cohabit' ? '（同居）' : c.type === 'contract' ? '（契約人）' : ''}`,
  })
  k.conditions.register<Condition & { faction?: string }>({
    kind: 'home_exposed', owner: OWNER,
    validate: (raw) => (raw.faction === undefined || isText(raw.faction) ? [] : ['faction 要是勢力的 id']),
    test(c, { state }: ConditionCtx) {
      const b = mainBase(state)
      return !!b && (c.faction === undefined ? b.exposed_to.length > 0 : b.exposed_to.includes(c.faction))
    },
    describe: (c) => (c.faction === undefined ? '你的家要已經被人找到' : `你的家要已經被${factionName(k, c.faction)}找到`),
  })
  // npc（選填）：這個人已經是住得下的住戶（含契約人）就算還住得下（設定契約人的住處時他自己已經在名單裡）
  k.conditions.register<Condition & { for?: string; npc?: string }>({
    kind: 'home_room', owner: OWNER,
    validate: (raw) => [...(raw.for === 'resident' ? [] : ["for 只能是 'resident'（家裡還住得下一個人）"]), ...(raw.npc === undefined || isText(raw.npc) ? [] : ['npc 要是角色的 id'])],
    test(c, { state }: ConditionCtx) {
      const b = mainBase(state)
      if (!b) return false
      if (c.npc !== undefined && residentsOf(k, state, b).some((p) => p.npc === c.npc && p.fits)) return true
      return roomForResident(k, state, b)
    },
    describe: () => '家裡要還住得下一個人（住戶上限與床位都還有）',
  })
  // home_staff { job?, effect? }（M7-small-13）：家（主屋）有一個家務現在作用中，和闖空門先過關讀的是同一個 activeJobs（要的家具有、被駭的機娘不算看家）。
  // job 是職位的 id（staff_job），effect 是作用中的效果（comfort、watch、fed、guard、shop、chores）；至少寫一個，兩個都寫要同一個家務都對上。
  // 「家用機娘設成看家」是 { effect: watch }。不另立旗標：雇、辭、被駭、換韌體、搬家、拆充電座，每一條路都會改這件事，條件現算就不會和狀態脫鉤。
  // firmware（M7-small-14）：韌體的訂閱——'maker' 是付著原廠韌體的訂閱（花錢雇的、會被駭的職位〔staff_job.hackable，家用機娘〕，而且沒換成同人韌體；工錢就是那筆訂閱，
  // 沒付成就辭了，所以在職就是付著），'doujin' 是換成同人韌體了（reflash）。不看有沒有被駭、有沒有充電座（訂閱照付）；寫了 firmware 時 job、effect 看的是那一個機娘的
  // （effect 是機娘現在的模式：設成看家是 watch、預設是 comfort）。契約人做的家務不付工錢，沒有訂閱，不算。
  k.conditions.register<Condition & { job?: string; effect?: string; firmware?: string }>({
    kind: 'home_staff', owner: OWNER,
    validate: (raw) => [
      ...(raw.job === undefined || isText(raw.job) ? [] : ['job 要是家務職位的 id（staff_job，例 robot）']),
      ...(raw.effect === undefined || (JOB_EFFECTS as readonly unknown[]).includes(raw.effect) ? [] : [`effect 只能是 ${JOB_EFFECTS.join('、')}`]),
      ...(raw.firmware === undefined || raw.firmware === 'maker' || raw.firmware === 'doujin' ? [] : ["firmware 只能是 'maker'（付著原廠韌體的訂閱）或 'doujin'（換成同人韌體了）"]),
      ...(raw.job === undefined && raw.effect === undefined && raw.firmware === undefined ? ['job、effect 與 firmware 至少寫一個'] : []),
    ],
    test(c, { state }: ConditionCtx) {
      const b = mainBase(state)
      if (!b) return false
      if (c.firmware === undefined) return activeJobs(k, state, b).some((a) => a.ok && (c.job === undefined || a.job.id === c.job) && (c.effect === undefined || a.effect.key === c.effect))
      return b.staff.some((row) => {
        const job = staffJob(k, row.job)
        if (!job || job.hackable !== true || (row.firmware === 'doujin') !== (c.firmware === 'doujin')) return false
        return (c.job === undefined || row.job === c.job) && (c.effect === undefined || (row.mode === 'alt' && job.alt ? job.alt : job.effect).key === c.effect)
      })
    },
    describe(c) {
      if (c.firmware !== undefined) {
        const who = (c.job !== undefined ? staffJob(k, c.job)?.name ?? c.job : undefined) ?? '家用機娘'
        return c.firmware === 'doujin' ? `家裡的${who}要換成同人韌體` : `家裡要有付著原廠韌體訂閱的${who}${c.effect === 'watch' ? '，而且設成看家' : ''}`
      }
      return c.effect === 'watch' && c.job === undefined ? '家裡要有家用機娘在看家'
        : c.job !== undefined ? `家裡要請了${staffJob(k, c.job)?.name ?? c.job}${c.effect === 'watch' ? '，而且在看家' : ''}`
          : `家裡要有「${c.effect}」效果的家務在作用`
    },
  })

  // home_visitor { overnight? }（M7-small-15；dev/adr/0070）：家（主屋）現在有一位訪客在家，而且他的過夜記號對得上。和效果 home_visitor（帶人上門）同名不同種（條件與效果各有各的登錄表）。
  // overnight: true ＝ 現在有一位訪客是留下來過夜的（`Visitor.overnight`，留他過夜時寫，待到隔天 08:00 離開時整筆拿掉）；overnight: false ＝ 現在有一位訪客在家、而且沒有說要過夜；不寫 overnight ＝ 現在有任何訪客在家。
  // 「上一次有別的訪客在這裡過夜」的最小讀法：只看**還在家裡**的訪客——他離開（過夜的 08:00、送走）時 `Visitor` 那一筆就整筆拿掉，引擎不記「上一次誰過夜」，所以他走了之後不成立。
  // 只看家（主屋）、不看人在不在家；沒有家不成立。住戶（留宿、同居）不是訪客，不算。
  k.conditions.register<Condition & { overnight?: boolean }>({
    kind: 'home_visitor', owner: OWNER,
    validate: (raw) => [...unknownFields(raw, ['overnight']), ...(raw.overnight === undefined || typeof raw.overnight === 'boolean' ? [] : ['overnight 要是 true 或 false'])],
    test(c, { state }: ConditionCtx) {
      const b = mainBase(state)
      if (!b) return false
      const now = toMinutes(state.time)
      return b.visitors.some((v) => v.until > now && (c.overnight === undefined || (v.overnight === true) === c.overnight))
    },
    describe: (c) => (c.overnight === true ? '家裡要有訪客留下來過夜' : c.overnight === false ? '家裡要有訪客，而且他沒有要過夜' : '家裡要有訪客'),
  })

  // ---- 效果（只有內建的來源能用） ----
  k.effects.register<BurgleEffect>({
    kind: 'home_burgle', owner: OWNER, ai: false,
    validate: (raw) => [...unknownFields(raw, ['n']), ...(raw.n === undefined || pairOk(raw.n) ? [] : ['n 要是 [最少, 最多]，兩個 1～20 的整數'])],
    clamp: (e, ctx) => (mainBase(ctx.state) ? { effect: e } : { effect: null, note: { from: 1, to: 0, notice: '你沒有家，這一筆沒有算。' } }),
    toChanges: (e, ctx) => burglePlan(k, ctx, e).changes,
    describe: (e, ctx) => burglePlan(k, ctx, e).text,
  })
  interface ExposeEffect extends Effect {
    faction: string
  }
  k.effects.register<ExposeEffect>({
    kind: 'home_expose', owner: OWNER, ai: false,
    validate: (raw) => [
      ...unknownFields(raw, ['faction']),
      ...(isText(raw.faction) ? (k.content.hasKind('faction') && !k.content.has('faction', raw.faction) ? [`faction：查不到勢力 ${raw.faction}`] : []) : ['faction 要是勢力的 id']),
    ],
    clamp(e, ctx) {
      const b = mainBase(ctx.state)
      if (!b) return { effect: null, note: { from: 1, to: 0, notice: '你沒有家，這一筆沒有算。' } }
      if (b.exposed_to.includes(e.faction)) return { effect: null }
      return { effect: e }
    },
    toChanges(e, ctx) {
      const h = readHome(ctx.state)
      const b = h.main ? h.bases[h.main] : undefined
      if (!b || b.exposed_to.includes(e.faction)) return []
      b.exposed_to.push(e.faction)
      return [writeHome(h)]
    },
    describe: (e) => `${factionName(k, e.faction)}找到了你的家`,
  })
  interface VisitorEffect extends Effect {
    npc: string
    hours?: number
  }
  k.effects.register<VisitorEffect>({
    kind: 'home_visitor', owner: OWNER, ai: false,
    validate: (raw) => [
      ...unknownFields(raw, ['npc', 'hours']),
      ...(isText(raw.npc) ? [] : ['npc 要是角色的 id']),
      ...(raw.hours === undefined || (isSafeInt(raw.hours) && raw.hours >= 1 && raw.hours <= 24) ? [] : ['hours 要是 1～24 的整數']),
    ],
    clamp(e, ctx) {
      const b = mainBase(ctx.state)
      if (!b || b.level < 1) return { effect: null, note: { from: 1, to: 0, notice: '你沒有家可以讓人上門，這一筆沒有算。' } }
      const now = toMinutes(ctx.state.time)
      if (b.visitors.some((v) => v.npc === e.npc)) return { effect: null }
      if (b.visitors.filter((v) => v.until > now).length >= visitorCap(k, b)) return { effect: null, note: { from: 1, to: 0, notice: '家裡已經容納不下更多訪客了，這一筆沒有算。' } }
      return { effect: e }
    },
    toChanges(e, ctx) {
      const h = readHome(ctx.state)
      const b = h.main ? h.bases[h.main] : undefined
      if (!b) return []
      const r = homeRules(k).people
      const hours = e.hours ?? new Rng(hash32(ctx.state.rng.seed, ctx.state.rng.cursor, 'home.visitor', e.npc)).int(r.visit_hours[0], r.visit_hours[1])
      b.visitors.push({ npc: e.npc, until: toMinutes(ctx.state.time) + hours * 60 })
      return [writeHome(h), { op: 'rng', advance: 1 }]
    },
    describe: (e, ctx) => `${nameOf(ctx.state, e.npc)}上門來了`,
  })

  // ---- 登場角色（director.cast）：事件的 cast 寫 { role, home: 'resident' | 'lodger' | 'cohabit' | 'contract' | 'visitor' | 'staff' }，從家裡的這一類人裡挑一位 ----
  // 居家事件的「同居的人準備了晚餐」「訪客過夜之後吃醋」要有人當登場角色；沒有這一類的人就不回答（導演退回臨時角色）。
  k.hooks.on('director.cast', OWNER, ({ state, event, role, spec }) => {
    const want = spec.home
    if (typeof want !== 'string') return
    const b = mainBase(state)
    if (!b) return
    const now = toMinutes(state.time)
    const res = residentsOf(k, state, b).filter((p) => p.fits)
    const pool = (want === 'visitor' ? b.visitors.filter((v) => v.until > now).map((v) => v.npc) : want === 'staff' ? b.staff.flatMap((s) => (s.npc ? [s.npc] : [])) : res.filter((p) => want === 'resident' || p.kind === want).map((p) => p.npc))
      .filter((id) => Object.hasOwn(state.actors, id) && id !== state.pc).sort()
    if (pool.length === 0) return
    return { actor: new Rng(hash32(state.rng.seed, 'home/cast', event, role, state.time.day)).pick(pool) }
  })

  // ---- 睡一覺之後：家的溫暖、吃得好（到下次睡一覺） ----
  k.hooks.on('rest.done', OWNER, ({ state, kind, spot }): Change[] | void => {
    if (kind !== 'sleep') return
    const b = sleepBase(k, state, spot)
    const home = !!b && b.home
    const warm = home && residentsOf(k, state, b).some((p) => p.fits && p.kind === 'cohabit')
    const fed = home && hasJobEffect(k, state, b, 'fed')
    const changes: Change[] = []
    for (const id of new Set(state.party)) {
      const a = state.actors[id]
      if (!a) continue
      for (const c of a.conditions) if (c.id === WARMTH || c.id === WELL_FED) changes.push({ op: 'actor.condition', id, condition: c.id, remove: true })
      if (warm) changes.push({ op: 'actor.condition', id, condition: WARMTH })
      if (fed) changes.push({ op: 'actor.condition', id, condition: WELL_FED })
    }
    return changes.length > 0 ? changes : undefined
  })
  k.stats.addCheckModifier(OWNER, (state, actor): RollPart[] => {
    const a = state.actors[actor]
    const v = homeRules(k).people.warm_check
    return a && v !== 0 && a.conditions.some((c) => c.id === WARMTH) ? [{ label: '家的溫暖', value: v, source: 'condition' }] : []
  })

  // ---- 時間：每天、每週、訪客離開、在家待滿 3 小時 ----
  k.hooks.on('time.passed', OWNER, ({ state, from, to }) => {
    const last = state.reports[state.reports.length - 1]
    if (!last || last.rewind) return
    const drafts = peopleDrafts(k, state, from, to)
    return drafts.length > 0 ? drafts : undefined
  }, 15)
  k.hooks.on('report.before', OWNER, ({ state, draft }) => peopleChanges(k, state, draft))
  // 討債：帳單那一份結完之後欠繳週數到了門檻，就在那一份報告上補觸發點（週一結算的當下，不用等下一個週一）
  k.hooks.on('report.before', OWNER, ({ state, draft }) => debtBefore(k, state, draft))
  // 勢力上門：討債或回收員來的那一週不上（v0.1.7 F20）
  k.hooks.on('report.before', OWNER, ({ state, draft }) => visitBefore(state, draft))
}

/** 全部裝好之後：max_hp 有人定義才加「吃得好」的生命上限。 */
export function readyPeople(k: Kernel): void {
  if (!k.stats.hasStat('max_hp')) return
  k.stats.addStatProvider('max_hp', OWNER, (state, actor): RollPart[] => {
    const a = state.actors[actor]
    const v = homeRules(k).people.fed_hp
    return a && v !== 0 && a.conditions.some((c) => c.id === WELL_FED) ? [{ label: '吃得好', value: v, source: 'condition' }] : []
  })
}

