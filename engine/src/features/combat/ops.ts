// L6 功能 combat：通用的效果（op）。dev/adr/0015 第一節；dev/work/M1b-ops.md。
// 道具、技能、招牌行動、武器的附帶效果、快駭都只寫 [{ op, ... }]；這裡註冊的是「做一件事」的那一批，每一個 op 不看來源是技能還是道具。
// 只用核心的基本動作（BattleRun）與公式（amount）；落在掛著的東西（ctx.overlay）上時，只有 strike、damage、對防火牆的 check 有作用，其餘跳過。
// 每個 op 註冊時一起給格式檢查（problems）：欄位的型別、不認得的欄位、公式用 amountProblems；訊息開頭是欄位的名字。

import type { AttackOpts, AttrId, BattleEffectCtx, BattleRun, BattleUnit, BattleWeapon, DamageType, Kernel, RollPart, ShiftOwnTurn, StatusOpts, StatusTurnStart } from '../../core'
import { AREA_TAG, BATTLE_SLOTS, BattleBlocked, LACE_PINK_TAG, RESIST_LACE, RESIST_TAGS, SHIFT_OWN_TURNS, SIDE_NAME, STATUS_UNTILS, WOUND_PARTS, attrMod, damageTypeOf, detonateStatus, findToken, flipToken, isRecord, noteAttack, onField, otherSide, poolName, removeToken, revealKey, statusIs, statusRuleOf, statusSelectorProblem, stealToken, tokenMatches, unitTag, wielded } from '../../core'
import { hullPartOf, reachBlock } from './attack'
import { tagsOf } from './items'
import { ATTR, B, F, S, TYPE, UNTIL, adjacentPick, list, num, oneOf, orWord, pair, qty, schema, shape } from './schema'
import { LIGHT, PART_NAME, TORSO_HP_LOSS, isPart } from './wounds'

const OWNER = 'combat'
type Eff = Record<string, unknown>
type Ctx = BattleEffectCtx

// ---- 共用的小工具 ----

/** 這一筆落在哪個人身上：掛著的東西、替身、沒有對象都跳過。 */
function who(ctx: Ctx): BattleUnit | undefined {
  const u = ctx.unit
  return u && !ctx.run.isStandIn(u) ? u : undefined
}


/** 回復類的效果帶給 run.heal、run.vent 的標籤：道具照舊（['item', …物品的標籤]）、技能是 ['skill']，其餘是來源的種類。 */
function healTags(ctx: Ctx): string[] {
  const s = ctx.source
  if (s.kind === 'item') return ['item', ...tagsOf(ctx.run.k, s.id)]
  // 技能的回復與排感載多帶技能的 id（M7-skill-mech-a K20）：修正可以只限某一個技能（縫合手：除錯是手術刀的 id）
  if (s.kind === 'ability') return ['skill', s.id]
  return [s.kind]
}

/** 加一個資源（行動點、彈匣、RAM）：不帶 over_cap 不超過上限（本來就超過的不會被拉下來）；減不會低於 0。回傳新的值。 */
function grow(now: number, delta: number, max: number, over: boolean): number {
  if (delta < 0) return Math.max(0, now + delta)
  return over ? now + delta : Math.max(now, Math.min(max, now + delta))
}

/** 一筆落在哪一格（cover 用）：人、掛著的東西落在它的那一格；都不是就看玩家選的目標。 */
function cellOf(ctx: Ctx): { side: 'ally' | 'foe'; slot: number } | null {
  const t = ctx.target
  if (ctx.unit) return ctx.unit.slot >= 1 ? { side: ctx.unit.side, slot: ctx.unit.slot } : null
  if (!t) return null
  if ('slot' in t) return { side: t.side, slot: t.slot }
  if ('unit' in t) {
    const u = ctx.run.battle.units[t.unit]
    return u && u.slot >= 1 ? { side: u.side, slot: u.slot } : null
  }
  if ('overlay' in t) {
    const o = ctx.run.battle.overlays.find((x) => x.id === t.overlay)
    return o ? { side: o.side, slot: o.slot } : null
  }
  return null
}

/** pick 裡放的單位（id 或 { unit }）；挑不到、不在場上回傳 undefined。 */
function pickedUnit(ctx: Ctx, key: unknown): BattleUnit | undefined {
  const v = typeof key === 'string' ? ctx.pick[key] : undefined
  const id = typeof v === 'string' ? v : isRecord(v) && typeof v.unit === 'string' ? v.unit : undefined
  return id ? ctx.run.battle.units[id] : undefined
}

/** 沒有橋的人吃不到感載類的效果：記一句。 */
function noBridge(run: BattleRun, u: BattleUnit, name: string): void {
  run.say(`${unitTag(u)} 沒有橋，${name}對他無效。`, 'load', { target: u.id, amount: 0 })
}

// ---- 攻擊 ----

/** natural: true 的那一筆，同一串效果裡的每個落點共用同一個骰面：以（這一串的 last、這一筆資料）為鍵記下第一次擲的。 */
const sharedNatural = new WeakMap<object, WeakMap<object, number>>()
function naturalOf(ctx: Ctx, e: Eff): number | undefined {
  if (typeof e.natural === 'number') return e.natural
  if (e.natural !== true) return undefined
  let byEffect = sharedNatural.get(ctx.last)
  if (!byEffect) sharedNatural.set(ctx.last, (byEffect = new WeakMap()))
  let v = byEffect.get(e)
  if (v === undefined) byEffect.set(e, (v = ctx.run.d20()))
  return v
}

/** 一擊的結果寫進 ctx.last（核心的 noteAttack：沒有發生的一擊 hit 是 undefined，`if: miss` 不成立，另標 last.aborted）。 */
function writeLast(ctx: Ctx, r: Parameters<typeof noteAttack>[1]): void {
  noteAttack(ctx.last, r)
}

function attackOp(ctx: Ctx, e: Eff): void {
  const { run, user } = ctx
  const target = ctx.unit
  const w = wielded(user)
  if (!target || !w) return
  // 花掉幾格：'all' 是彈匣裡剩下的全部。公式裡的 spent 就是這個數字（連射：傷害骰多 spent − 1 顆）
  const spent = e.spend === 'all' ? (w.mag?.now ?? 0) : e.spend === undefined ? undefined : Math.max(0, qty(ctx, e.spend, 1))
  // 反應裡的一擊（技能的反應、狀態的 on_attacked／on_hit_taken；M7-DD4，GDD2-2 (b)）：照手上那一把看打不打得到（近戰要近身、彈匣要有、卡彈不行；射程是軟的不擋）。
  // 打不到記一拍「某某打不到某某（原因）。」就略過：不扣彈匣、不擲骰、不發掛點；ctx.last 記成沒有發生的一擊（aborted）
  if (run.reacting) {
    const why = reachBlock(user, target, w, e.spend === 'all' ? undefined : spent)
    if (why) {
      run.say(`${unitTag(user)} 打不到 ${unitTag(target)}（${why}）。`, undefined, { attacker: user.id, target: target.id, weapon: w.class, unreachable: why, reaction: true }, user)
      writeLast(ctx, { hit: false, crit: false, downed: false, dealt: 0, aborted: true })
      return
    }
  }
  const c = spent === undefined ? ctx : { run, user, n: { ...ctx.n, spent } }
  let hit = qty(c, e.hit, 0)
  // 換一組屬性與基本功算命中：加上兩組的差（武器的命中裡已經含它自己的那一組）
  const as = e.as
  if (isRecord(as)) {
    const skillOf = (id: string): number => user.skills[id] ?? 0
    hit += attrMod(user.attrs[as.attr as keyof BattleUnit['attrs']] ?? 10) + skillOf(String(as.skill)) - (attrMod(user.attrs[w.attr] ?? 10) + skillOf(w.skill))
  }
  const part = typeof ctx.pick.part === 'string' && isPart(ctx.pick.part) ? ctx.pick.part : undefined
  const opts: AttackOpts = {
    ...(hit ? { hit } : {}),
    ...(e.dice !== undefined ? { dice: qty(c, e.dice, 0) } : {}),
    ...(e.damage !== undefined ? { damage: qty(c, e.damage, 0) } : {}),
    ...(e.pierce !== undefined ? { pierce: qty(c, e.pierce, 0) } : {}),
    ...(e.cover_shift !== undefined ? { coverShift: qty(c, e.cover_shift, 0) } : {}),
    ...(typeof e.cover_mult_min === 'number' ? { coverMultMin: e.cover_mult_min } : {}),
    // 遮蔽倍率再乘幾倍（M7-skill-mech-a K2，破冰 ×2）、優勢與劣勢（K4：正的取高、負的取低）
    ...(typeof e.cover_mult === 'number' ? { coverMultX: e.cover_mult } : {}),
    ...(e.adv !== undefined ? { adv: qty(c, e.adv, 0) } : {}),
    ...(typeof e.armor_mult === 'number' ? { armorMult: e.armor_mult } : {}),
    ...(typeof e.type === 'string' ? { type: e.type as DamageType } : {}),
    ...(e.aimed === true ? { aimed: true } : {}),
    ...(e.no_cover === true ? { noCoverDamage: true } : {}),
    ...(e.no_wound === true ? { noWound: true } : {}),
    ...(e.auto_crit === true ? { autoCrit: true } : {}),
    ...(spent !== undefined ? { spend: spent } : {}),
    ...(typeof e.label === 'string' ? { label: e.label } : {}),
    // 範圍的落點（who: foes、area……；M7-DD7）帶 AREA_TAG：護衛不轉
    ...(Array.isArray(e.tags) || ctx.area ? { tags: [...(Array.isArray(e.tags) ? e.tags.map(String) : []), ...(ctx.area ? [AREA_TAG] : [])] } : {}),
    ...(part ? { part } : {}),
    // 打機甲的部位（M6-mech，W2）：瞄準過的技能宣告 pick.hull_part，這裡帶進攻擊；認得的部位才收
    ...(hullPartOf(ctx.pick) ? { hullPart: hullPartOf(ctx.pick)! } : {}),
  }
  const r = run.attack(user, target, opts)
  writeLast(ctx, r)
  if (spent !== undefined) ctx.n.spent = spent
}

function strikeOp(ctx: Ctx, e: Eff): void {
  const { run, user } = ctx
  if (!ctx.unit && !ctx.overlay) return
  // 臨時的武器：不吃彈匣、不看手上那把。名字是來源的名字（那顆手雷、那次撞擊）
  const w: BattleWeapon = {
    id: 'strike', name: ctx.source.name, class: 'strike', dice: Math.max(1, qty(ctx, e.dice, 1)), flat: 0,
    type: (typeof e.type === 'string' ? e.type : 'physical') as DamageType,
    range: Array.isArray(e.range) ? [Number(e.range[0]), Number(e.range[1])] : [1, 7], pierce: qty(ctx, e.pierce, 0), hit: qty(ctx, e.hit, 0),
    attr: 'body', skill: 'athletics', coverMult: typeof e.cover_mult === 'number' ? e.cover_mult : 0, traits: Array.isArray(e.traits) ? e.traits.map(String) : [],
  }
  const natural = naturalOf(ctx, e)
  const opts: AttackOpts = { weapon: w, spend: 0, ...(natural !== undefined ? { natural } : {}), ...(typeof e.label === 'string' ? { label: e.label } : {}), ...(ctx.area ? { tags: [AREA_TAG] } : {}) }
  const r = ctx.overlay ? run.attackOverlay(user, ctx.overlay, opts) : run.attack(user, ctx.unit!, opts)
  writeLast(ctx, r)
}

function damageOp(ctx: Ctx, e: Eff): void {
  const { run, user } = ctx
  const raw = qty(ctx, e.amount, 0)
  const type = (typeof e.type === 'string' ? e.type : 'physical') as DamageType
  const pierce = qty(ctx, e.pierce, 0)
  const overlay = ctx.overlay ?? (ctx.unit ? run.overlayOfStandIn(ctx.unit) : undefined)
  if (overlay) {
    // 直接的傷害打在掛著的東西上（不擲命中）：核心的算法（dev/work/M1b-core-closeout.md 第 1 項）
    const r = run.damageOverlay(overlay, raw, type, user, { pierce })
    ctx.last.dealt = r.dealt
    ctx.last.downed = r.downed
    return
  }
  const unit = who(ctx)
  if (!unit) return
  const before = !!unit.out
  const loadBefore = unit.load?.now
  const r = run.damage(unit, raw, type, user, { pierce })
  ctx.last.dealt = r.dealt
  ctx.last.downed = !before && !!unit.out
  // 感載類的直接傷害打到過載（同 load 的算法；機體吃下的不算本人過載）：後面的 if: overloaded 與 branch 才看得準（傾城；M7-engine-followups-3 第 2 項）
  ctx.last.overloaded = r.track === 'load' && loadBefore !== undefined && r.dealt > 0 && loadBefore + r.dealt >= unit.load!.max
}

// ---- 感載、回復、餘韻、狀態 ----

function loadOp(ctx: Ctx, e: Eff): void {
  const { run, user } = ctx
  const unit = who(ctx)
  if (!unit) return
  const type: DamageType = e.type === 'pleasure' ? 'pleasure' : 'neural'
  const rule = damageTypeOf(run.k.content, type)
  ctx.last.overloaded = false
  if (!unit.load) {
    noBridge(run, unit, `${rule.name}的感載`)
    return
  }
  const before = unit.load.now
  // 帶 type（M7-skill-mech-a）：先發 damage.before（開震動、媚態看得到效果直接打的快感）
  const got = run.addLoad(unit, qty(ctx, e.amount, 0), user, { exact: e.exact === true, type, tags: healTags(ctx) })
  // 快感：照核心的規則加沉溺（傷害類型資料的 sink；走 gainSink，sink.before 擋得下）
  if (got > 0 && rule.sink) run.gainSink(unit, rule.sink, { type, by: user })
  ctx.last.overloaded = got > 0 && before + got >= unit.load.max
}

function afterglowOp(ctx: Ctx, e: Eff): void {
  const { run } = ctx
  const unit = who(ctx)
  if (!unit) return
  const want = qty(ctx, e.amount !== undefined ? e.amount : e.layers, 0)
  const layers = Math.max(0, Math.min(unit.layersMax, unit.layers + want))
  const delta = layers - unit.layers
  unit.layers = layers
  if (delta) run.say(`${unitTag(unit)} 餘韻 ${delta > 0 ? '+' : '−'}${Math.abs(delta)} 層。`, undefined, { target: unit.id, layers: delta })
}

function statusOp(ctx: Ctx, e: Eff): void {
  const { run, user } = ctx
  const unit = who(ctx)
  if (!unit || unit.out) return
  // 鎖槍類（不能「射擊」的狀態）：目標身上沒有任何能射擊的武器（全是近戰，例：電擊爪）就不上、不寫「槍被鎖住」（0ku-1）
  if (statusRuleOf(run.k.content, String(e.status))?.noTags?.includes('shoot') && !unit.hull && !unit.weapons.some((w) => !w.traits.includes('melee'))) {
    run.say(`${unitTag(unit)} 身上沒有槍，這個效果對他沒有作用。`, 'status', { target: unit.id, status: String(e.status), skipped: 'no_gun' }, user)
    return
  }
  // 豁免（M7-DD1：擲骰搬到核心的 applyStatus，控制類帶 resist_control、勸降帶 resist_lure 也在那裡）：
  // 寫了 save 照它擲；寫 save: false 不擲；沒寫用狀態資料的預設豁免（資料沒寫就不擲）
  const sv = e.save
  const save: StatusOpts['save'] = sv === false ? undefined : isRecord(sv)
    ? { attr: sv.attr as AttrId, ...(typeof sv.skill === 'string' ? { skill: sv.skill } : {}), dc: qty(ctx, sv.dc, 10), ...(Array.isArray(sv.tags) ? { tags: sv.tags.map(String) } : {}) }
    : 'default'
  const ts = isRecord(e.turn_start) ? e.turn_start : undefined
  const turnStart = ts ? Object.fromEntries(TURN_START_KEYS.filter(([key]) => ts[key] !== undefined).map(([key, to]) => [to, qty(ctx, ts[key], 0)])) : undefined
  run.applyStatus(unit, String(e.status), {
    by: user,
    ...(e.turns !== undefined ? { turns: Math.max(1, qty(ctx, e.turns, 1)) } : {}),
    ...(typeof e.until === 'string' ? { until: e.until as (typeof STATUS_UNTILS)[number] } : {}),
    ...(isRecord(e.data) ? { data: Object.fromEntries(Object.entries(e.data).map(([k, v]) => [k, Number(v)])) } : {}),
    ...(e.stacks !== undefined ? { stacks: Math.max(1, qty(ctx, e.stacks, 1)) } : {}),
    ...(turnStart && Object.keys(turnStart).length ? { turnStart } : {}),
    ...(save ? { save } : {}),
    // 改打的目標（M7-skill-mech-a K5，傀儡）：user 是做的人、attacker 是打他的人、pick:<鍵> 是選的那個人；找不到就不帶
    ...(aimOf(ctx, e.aim) ? { aim: aimOf(ctx, e.aim)! } : {}),
    // 給的那一刻的數字（樹階等）記在狀態上：狀態自己的效果（on_end、on_turn_start……）的公式照它算（M7-DD2）
    n: ctx.n,
  })
}

/** 效果 status 的 aim（M7-skill-mech-a K5）：user、attacker、pick:<鍵> → 單位 id；寫錯或找不到是 undefined。 */
function aimOf(ctx: Ctx, v: unknown): string | undefined {
  if (v === 'user') return ctx.user.id
  if (v === 'attacker') return ctx.attacker?.id
  if (typeof v === 'string' && v.startsWith('pick:')) {
    const p = ctx.pick[v.slice(5)]
    const id = typeof p === 'string' ? p : isRecord(p) && typeof p.unit === 'string' ? p.unit : undefined
    return id && ctx.run.battle.units[id] ? id : undefined
  }
  return undefined
}

/** 效果 status 的 turn_start 的鍵 → 核心 StatusTurnStart 的鍵（M7-DD1）。 */
const TURN_START_KEYS: ReadonlyArray<[string, keyof StatusTurnStart]> = [['ap', 'ap'], ['hp', 'hp'], ['hp_dice', 'hpDice'], ['load', 'load']]

/**
 * 解除（M7-DD4 起走代幣登錄表：戰鬥狀態之外，技能的 buff 也驅散得到）。status 是 id：照登記的順序第一個對到的（戰鬥狀態優先）；
 * kinds 是選擇子（五種 kind、推導的 dot、tag:<字>）：照登記的順序（先戰鬥狀態、再 buff），每個來源照身上的順序，解掉 count 個（沒寫 1）。
 * stacks（M7-DD1）：每一個對到的拿掉幾層（疊不了的整個拿掉）；沒寫整個拿掉。
 */
function unstatusOp(ctx: Ctx, e: Eff): void {
  const { run } = ctx
  const unit = who(ctx)
  if (!unit) return
  const layers = e.stacks !== undefined ? Math.max(1, qty(ctx, e.stacks, 1)) : undefined
  if (typeof e.status === 'string') {
    const tok = findToken(run, unit, e.status)
    if (tok) removeToken(run, unit, tok, layers)
    return
  }
  const kinds = Array.isArray(e.kinds) ? e.kinds.map(String) : []
  let left = Math.max(0, qty(ctx, e.count, 1))
  for (const tok of run.k.battle.tokensOf(run.k.content, unit)) {
    if (left <= 0) break
    if (kinds.some((k) => tokenMatches(tok, k)) && removeToken(run, unit, tok, layers)) left -= 1
  }
}

/** 選擇子的清單（kinds）：沒寫用 fallback。 */
const kindsOf = (e: Eff, fallback: string[]): string[] => (Array.isArray(e.kinds) ? e.kinds.map(String) : fallback)

/**
 * 偷取（M7-DD4）：從落在的那個人身上拿 count 個（沒寫 1）對到 kinds（沒寫是 ['buff']）的代幣到做的人身上：給的人換成做的人、時間照資料重算、層數照搬
 * （核心的 stealToken；搬不過去的跳過、找下一個）。做的人自己、退出的人不做。last.ok 是有沒有偷到。
 */
function stealOp(ctx: Ctx, e: Eff): void {
  const { run, user } = ctx
  const from = who(ctx)
  ctx.last.ok = false
  if (!from || from === user || from.out || user.out || run.isStandIn(user)) return
  const kinds = kindsOf(e, ['buff'])
  let left = Math.max(0, qty(ctx, e.count, 1))
  for (const tok of run.k.battle.tokensOf(run.k.content, from)) {
    if (left <= 0) break
    if (kinds.some((k) => tokenMatches(tok, k)) && stealToken(run, from, user, tok)) {
      left -= 1
      ctx.last.ok = true
    }
  }
}

/**
 * 反轉（M7-DD4）：落在的那個人身上 count 個（沒寫 1）反轉得了的代幣（有 flipTo）換成相反的：戰鬥狀態照 opposite 換、層數照搬；
 * 技能的 buff 每一筆修正取負號、名字前加「反」（AR3）。kinds 有寫只挑對到的。last.ok 是有沒有反轉到。
 */
function flipOp(ctx: Ctx, e: Eff): void {
  const { run, user } = ctx
  const unit = who(ctx)
  ctx.last.ok = false
  if (!unit || unit.out) return
  const kinds = Array.isArray(e.kinds) ? e.kinds.map(String) : undefined
  let left = Math.max(0, qty(ctx, e.count, 1))
  for (const tok of run.k.battle.tokensOf(run.k.content, unit)) {
    if (left <= 0) break
    if (!tok.flipTo || (kinds && !kinds.some((k) => tokenMatches(tok, k)))) continue
    if (flipToken(run, unit, tok, user)) {
      left -= 1
      ctx.last.ok = true
    }
  }
}

/**
 * 引爆（M7-DD4）：落在的那個人身上的持續傷害（戰鬥狀態裡算 dot 的）把剩下的量乘 pct%（沒寫 100）一次結算、然後清掉（核心的 detonateStatus）。
 * status 有寫只引爆那一個；沒寫的話引爆每一個對到 kinds（沒寫是 ['dot']）而且算持續傷害的。做的人算傷害的來源。last.ok 是有沒有引爆到，last.dealt 是扣的生命。
 */
function detonateOp(ctx: Ctx, e: Eff): void {
  const { run, user } = ctx
  const unit = who(ctx)
  ctx.last.ok = false
  if (!unit || unit.out) return
  const pct = e.pct !== undefined ? Math.max(0, qty(ctx, e.pct, 100)) : 100
  const ids = typeof e.status === 'string' ? [e.status] : unit.statuses.filter((s) => {
    const rule = statusRuleOf(run.k.content, s.id)
    return !!rule && kindsOf(e, ['dot']).some((k) => statusIs(rule, s, k))
  }).map((s) => s.id)
  let dealt = 0
  for (const id of ids) {
    if (unit.out || run.over) break
    const r = detonateStatus(run, unit, id, { pct, by: user })
    if (!r) continue
    ctx.last.ok = true
    dealt += r.hp
  }
  ctx.last.dealt = dealt
  ctx.last.downed = !!unit.out
}

// ---- 檢定 ----

/** vs 可以對的三種防守值（防火牆、迴避、意志）。 */
const DEFENSES = ['firewall', 'evade', 'will'] as const

/**
 * 被打的人的抵抗標籤加減（CORE_RULES 4.3 節「兩種抵抗」的抵抗標籤 resist_*；RESIST_TAGS；M4-followups-2 第 6 項）：檢定的標籤照核心的 RESIST_TAGS
 * 對到抵抗標籤（勸降 persuade、誘惑攻擊 tease → resist_lure，快駭的控制類 hack:control → resist_control），單位有對到角色就讀他身上被動效果
 * check.tags 含那些標籤的合計（沉溺迷醉的「抵抗控制 −2」就是 −2）。加進他的防守值：抵抗變差，DC 就低。
 * 出手的人帶 lace:pink（粉蕾絲）時另帶 resist_lace（冰后；M7-tuning-engine E7）。所有抵抗標籤一次問齊：同一筆被動效果對上兩個也只算一次。
 * 戰鬥修正 resist（抵抗修正）不在這裡：它由 run.save 加在 DC 上（checkOp 帶 other）。
 */
function resistTagBonus(ctx: Ctx, unit: BattleUnit, tags: string[]): number {
  const { run, user } = ctx
  if (!unit.actor || !run.state.actors[unit.actor]) return 0
  const wanted = [...new Set([
    ...tags.flatMap((t) => (typeof RESIST_TAGS[t] === 'string' ? [RESIST_TAGS[t]] : [])),
    ...(user?.tags?.includes(LACE_PINK_TAG) ? [RESIST_LACE] : []),
  ])]
  if (wanted.length === 0) return 0
  return run.k.passives.checkParts(run.state, unit.actor, { skill: undefined, tags: wanted }).reduce((s, p) => s + p.value, 0)
}

/** 一種防守值（check 的 vs）。掛著的東西只有防火牆（等於它的迴避，E5）；沒有對象、這一種算不出來回傳 null（整筆跳過）。 */
function defenseOf(ctx: Ctx, key: string, unit: BattleUnit | undefined, tags: string[]): number | null {
  const { run, user } = ctx
  if (ctx.overlay) return key === 'firewall' ? run.standIn(ctx.overlay).evade : null
  if (!unit) return null
  if (key === 'evade') return run.evadeOf(unit, user).total
  if (key === 'will') return 10 + attrMod(unit.attrs.resolve ?? 10) + (unit.skills.composure ?? 0) + resistTagBonus(ctx, unit, tags)
  // 防火牆（dev/adr/0015 E5）：有甲板（unit.ext.deck，有 grade）用甲板的（沒寫是 10），沒有的用不含遮蔽與狀態的迴避；再加修正 firewall（問的是目標，帶這次檢定的標籤）
  const deck = unit.ext.deck
  const hasDeck = isRecord(deck) && typeof deck.grade === 'number' && Number.isFinite(deck.grade)
  const base = hasDeck ? (typeof deck.firewall === 'number' && Number.isFinite(deck.firewall) ? deck.firewall : 10) : unit.evade
  return base + run.mods('firewall', unit, user, undefined, tags).reduce((sum, p) => sum + p.value, 0) + resistTagBonus(ctx, unit, tags)
}

/** 加值：一個數字或公式（標成「加值」），或一串 { label, value }（每一項各自標名字，檢定的明細才分得出來源）。 */
function bonusParts(ctx: Ctx, v: unknown): RollPart[] {
  if (Array.isArray(v)) return v.map((x) => ({ label: String((x as Eff).label), value: qty(ctx, (x as Eff).value, 0), source: 'skill' }))
  const bonus = qty(ctx, v, 0)
  return bonus ? [{ label: '加值', value: bonus, source: 'skill' }] : []
}

/**
 * 檢定：做的人（ctx.user）擲 1d20 ＋ mod(attr) ＋ 基本功 ＋ 修正 ＋ 加值，對 DC。對別人擲的檢定（對象不是自己）在擲之前發 check.before
 * （unit 是擲骰的人、other 是對象；對象那一邊的反應改 DC，dev/adr/0015 補記）。落在掛著的東西上：只有對防火牆的檢定擲（它沒有甲板，防火牆就是它的迴避），其餘跳過。
 * vs：數字；evade、firewall、will；{ firewall | evade | will: true, elite?, boss? }（對象是精英、首領時 DC 再加 elite、boss：快駭的控制類）；
 * { base, per_grade?, elite?, boss? }（照場景等級與位階的固定難度）。
 */
function checkOp(ctx: Ctx, e: Eff): void {
  const { run, user } = ctx
  const unit = ctx.unit
  const vs = e.vs
  const tags = Array.isArray(e.tags) ? e.tags.map(String) : []
  const named = typeof vs === 'string' ? vs : isRecord(vs) ? DEFENSES.find((d) => vs[d] === true) : undefined
  let dc: number
  if (typeof vs === 'number') {
    if (ctx.overlay) return
    dc = vs
  } else if (named) {
    // 這幾種要看對象：沒有對象（落在一格、沒有目標）就沒有東西可以對，整筆跳過
    const base = defenseOf(ctx, named, unit, tags)
    if (base === null) return
    const rank = unit?.rank
    dc = base + (isRecord(vs) && !ctx.overlay ? (rank === 'elite' ? qty(ctx, vs.elite, 0) : rank === 'boss' ? qty(ctx, vs.boss, 0) : 0) : 0)
  } else if (isRecord(vs)) {
    if (ctx.overlay) return
    const grade = unit?.grade ?? run.battle.grade
    const rank = unit?.rank
    dc = qty(ctx, vs.base, 0) + qty(ctx, vs.per_grade, 0) * grade + (rank === 'elite' ? qty(ctx, vs.elite, 0) : rank === 'boss' ? qty(ctx, vs.boss, 0) : 0)
  } else return
  const skill = typeof e.skill === 'string' ? e.skill : undefined
  const attr = e.attr as keyof BattleUnit['attrs']
  const label = typeof e.label === 'string' ? e.label : skill ? run.k.stats.skillName(skill) : run.k.stats.attrName(attr)
  const { ok } = run.save(user, attr, skill, dc, label, bonusParts(ctx, e.bonus), tags, unit && unit.id !== user.id ? unit : undefined)
  ctx.last.ok = ok
  if (e.stop === true && !ok) ctx.last.stop = true
}

// ---- 站位與遮蔽 ----

function shiftOp(ctx: Ctx, e: Eff): void {
  const unit = who(ctx)
  if (!unit) return
  const delta = e.dir === 'pull' ? -1 : 1
  for (let i = Math.max(1, qty(ctx, e.n, 1)); i > 0; i--) if (!ctx.run.shift(unit, delta, ctx.user)) break
}

function moveOp(ctx: Ctx, e: Eff): void {
  const unit = who(ctx)
  if (!unit || !onField(unit)) return
  const to = ctx.pick.slot
  if (typeof to !== 'number' || !Number.isInteger(to) || to < 1 || to > BATTLE_SLOTS) throw new BattleBlocked(['要選一格。'])
  if (to === unit.slot) return
  if (e.to === 'adjacent' && Math.abs(to - unit.slot) !== 1) throw new BattleBlocked(['只能換到相鄰的格。'])
  ctx.run.move(unit, to)
}

function swapOp(ctx: Ctx, e: Eff): void {
  const unit = who(ctx)
  if (!unit || !onField(unit)) return
  const mate = pickedUnit(ctx, e.with)
  if (!mate || mate.id === unit.id || mate.side !== unit.side || !onField(mate)) throw new BattleBlocked(['要選另一名隊友。'])
  ctx.run.move(unit, mate.slot)
}

/**
 * 遮蔽：levels 正的升、負的降。造的人記成做的人（M7-skill-mech-a K2：值機讀 BattleCover.by）。
 * rounds（M7-skill-mech-a K1、K2）：暫時的升降（run.shiftCover），到第 rounds 回合結束拿掉，不動那一格本身（煙幕護航 +1 兩回合、灌流的節點干擾 −2 一回合）；
 *   目標是掛著的一台時落在它那一格（煙幕護航：守衛程式掛的那一格）。
 * until（M7-tuning-core MA17；取代 abilities 的 cover_temp）：暫時的升降照做的人的回合拿掉——own_turn_start 到他的下一個回合開始、own_turn_end 到他的回合結束
 *   （在自己的回合裡做的，這個回合的結束不算）；他退出戰鬥時也拿掉。跑位射擊寫 { op: cover, who: self, levels: 1, until: own_turn_start }。和 rounds 只能寫一個。
 * also（M7-skill-mech-a K1，改寫地形的「一次做相鄰的兩格」）：再對 pick[also] 那一格（同一方）做一次；沒選、選的不相鄰、不在 1～4 就只做一格。
 */
function coverOp(ctx: Ctx, e: Eff): void {
  const rounds = typeof e.rounds === 'number' ? Math.max(1, Math.round(e.rounds)) : undefined
  const until = (SHIFT_OWN_TURNS as readonly unknown[]).includes(e.until) ? (e.until as ShiftOwnTurn) : undefined
  const span = rounds ?? until
  if (ctx.overlay && span === undefined) return
  const levels = qty(ctx, e.levels, 0)
  const max: [number, number] | undefined = Array.isArray(e.max) ? [Number(e.max[0]), Number(e.max[1])] : undefined
  const apply = (side: 'ally' | 'foe', slot: number): void => {
    if (span !== undefined) ctx.run.shiftCover(side, slot, levels, span, ctx.user)
    else if (levels > 0) ctx.run.raiseCover(side, slot, levels, max, undefined, ctx.user)
    else if (levels < 0) ctx.run.lowerCover(side, slot, -levels, ctx.user)
  }
  let cell: { side: 'ally' | 'foe'; slot: number } | null
  // at：落在 pick[at] 選的那一格（值是第幾格；side 是做的人的我方 ally〔預設〕或敵方 foe）。封鎖的防爆門放在選的那一格（M7-skill-keys K13）
  if (typeof e.at === 'string') {
    const slot = ctx.pick[e.at]
    if (typeof slot !== 'number') return
    cell = { side: e.side === 'foe' ? otherSide(ctx.user.side) : ctx.user.side, slot }
  } else cell = cellOf(ctx)
  if (!cell || !levels) return
  apply(cell.side, cell.slot)
  if (typeof e.also === 'string') {
    const also = ctx.pick[e.also]
    if (typeof also === 'number' && Number.isInteger(also) && also >= 1 && also <= BATTLE_SLOTS && Math.abs(also - cell.slot) === 1) apply(cell.side, also)
  }
}

// ---- 行動點、彈匣、資源池 ----

function apOp(ctx: Ctx, e: Eff): void {
  const unit = who(ctx)
  if (!unit) return
  const now = unit.ap.now
  unit.ap.now = grow(now, qty(ctx, e.amount, 0), unit.ap.max, e.over_cap === true)
  const d = unit.ap.now - now
  if (d) ctx.run.say(`${unitTag(unit)} 行動點 ${d > 0 ? '+' : '−'}${Math.abs(d)}。`, undefined, { target: unit.id, ap: d })
}

function magOp(ctx: Ctx, e: Eff): void {
  const unit = who(ctx)
  const mag = unit ? wielded(unit)?.mag : undefined
  if (!unit || !mag) return
  const now = mag.now
  mag.now = e.amount === 'full' ? Math.max(now, mag.max) : grow(now, qty(ctx, e.amount, 0), mag.max, e.over_cap === true)
  const d = mag.now - now
  if (d) ctx.run.say(`${unitTag(unit)} 的彈匣 ${d > 0 ? '+' : '−'}${Math.abs(d)} 格。`, undefined, { target: unit.id, mag: d })
}

/** 彈匣容量的上限（BattleWeapon 的 mag 與 rules 的 1～4 格一致）。 */
const MAG_CAP_LIMIT = 4

/** 手上這把武器的彈匣容量加 amount 格（最多到 max，max 預設與上限都是 4）；多出來的那一格是裝滿的（開戰時預備用：擦槍）。已經到上限就沒有效果。 */
function magCapOp(ctx: Ctx, e: Eff): void {
  const unit = who(ctx)
  const mag = unit ? wielded(unit)?.mag : undefined
  if (!unit || !mag) return
  const limit = typeof e.max === 'number' ? Math.min(MAG_CAP_LIMIT, e.max) : MAG_CAP_LIMIT
  const delta = Math.min(Math.max(0, qty(ctx, e.amount, 0)), Math.max(0, limit - mag.max))
  if (!delta) return
  mag.max += delta
  mag.now += delta
  ctx.run.say(`${unitTag(unit)} 的彈匣容量 +${delta}（現在 ${mag.max} 格）。`, undefined, { target: unit.id, mag: delta, magMax: mag.max })
}

/**
 * 承受層數（餘韻疊到幾層再過載就昏過去；BattleUnit.layersMax）加減（傾城：被打到過載的敵人這一場 −1；M7-engine-followups-3 第 2 項）。
 * 只動戰鬥單位，戰鬥結束不寫回角色（「這一場」）。最低到 min（沒寫是 0）；降到比已經疊的層數低時，層數跟著降到上限（等於疊滿，下一次過載就昏過去）。
 * 沒有橋（沒有感載）的人沒有承受層數可言，不做。
 */
function layersMaxOp(ctx: Ctx, e: Eff): void {
  const unit = who(ctx)
  if (!unit || !unit.load || unit.out) return
  const floor = typeof e.min === 'number' ? Math.max(0, Math.trunc(e.min)) : 0
  const want = Math.max(floor, unit.layersMax + Math.trunc(qty(ctx, e.amount, 0)))
  const delta = want - unit.layersMax
  if (!delta) return
  unit.layersMax = want
  if (unit.layers > want) unit.layers = want
  ctx.run.say(`${unitTag(unit)} 這一場能承受的餘韻 ${delta > 0 ? '+' : '−'}${Math.abs(delta)} 層（現在 ${want} 層）。`, undefined, { target: unit.id, layersMax: want, delta })
}

function poolOp(ctx: Ctx, e: Eff): void {
  const unit = who(ctx)
  const pool = unit ? unit.pools[String(e.pool)] : undefined
  if (!unit || !pool) return
  const now = pool.now
  pool.now = e.amount === 'full' ? Math.max(now, pool.max) : grow(now, qty(ctx, e.amount, 0), pool.max, false)
  const d = pool.now - now
  if (d) ctx.run.say(`${unitTag(unit)} 的${poolName(String(e.pool))} ${d > 0 ? '+' : '−'}${Math.abs(d)}。`, undefined, { target: unit.id, pool: e.pool, amount: d })
}

// ---- 義體、救回來、重創、退出、場地、先攻、沉溺 ----

/**
 * 被卸下的義體（改造師的卸下、拆光）：BattleImplant 沒有「被拆下」的欄位（不改核心），索引記在 unit.ext.implants_gone。
 * 到戰鬥結束都失效；變成戰利品是 M4 的事，這裡只標記，並在結束的報告多一行（registerOps 的 onEnd）。
 */
export const goneImplants = (u: BattleUnit): number[] => {
  const g = u.ext.implants_gone
  return Array.isArray(g) ? g.filter((i): i is number => Number.isInteger(i)) : []
}

/** take：挑一件還沒被拆下的（pick.implant、kind 優先；其次是還沒失效的，最後才是已經被干擾而還沒拆下的）讓它到戰鬥結束都失效，並記成被拆下。 */
function takeImplant(ctx: Ctx, unit: BattleUnit, e: Eff): void {
  const { run } = ctx
  const list = unit.implants ?? []
  const gone = goneImplants(unit)
  const statusOf = (i: { kind: string }): string => (statusRuleOf(run.k.content, `off_${i.kind}`) ? `off_${i.kind}` : 'off_generic')
  const ok = (i: number): boolean => !!list[i] && !gone.includes(i) && (typeof e.kind !== 'string' || list[i]!.kind === e.kind)
  const asked = ctx.pick.implant
  const all = list.map((_, i) => i).filter(ok)
  const idx = typeof asked === 'number' && ok(asked) ? asked : (all.find((i) => !unit.statuses.some((st) => st.id === statusOf(list[i]!))) ?? all[0])
  const got = idx === undefined || unit.out ? null : run.implantStatus(unit, 'off', { by: ctx.user, pick: idx, until: 'battle_end' })
  ctx.last.ok = got !== null
  if (got === null || idx === undefined) return
  unit.ext.implants_gone = [...gone, idx]
  run.say(`${unitTag(unit)} 的${got.name}被卸下了。`, 'status', { target: unit.id, implant: got.kind, index: idx, take: true, by: ctx.user.id }, ctx.user)
}

function implantOp(ctx: Ctx, e: Eff): void {
  const unit = who(ctx)
  if (!unit) return
  if (e.take === true) return takeImplant(ctx, unit, e)
  const idx = ctx.pick.implant
  const got = ctx.run.implantStatus(unit, e.mode === 'boost' ? 'boost' : 'off', {
    by: ctx.user,
    ...(typeof idx === 'number' && Number.isInteger(idx) ? { pick: idx } : {}),
    ...(typeof e.kind === 'string' ? { kind: e.kind } : {}),
    ...(e.turns !== undefined ? { turns: Math.max(1, qty(ctx, e.turns, 1)) } : {}),
    ...(typeof e.until === 'string' ? { until: e.until as (typeof STATUS_UNTILS)[number] } : {}),
  })
  ctx.last.ok = got !== null
}

function reviveOp(ctx: Ctx, e: Eff): void {
  const unit = who(ctx)
  if (unit) ctx.run.revive(unit, qty(ctx, e.hp, 1))
}

/**
 * 處理重創：treat 是輕的解除（狀態拿掉）、重的降成輕的（軀幹的生命值上限與橋的承受層數加回來；護甲失效是「直到修理」，不在這裡還）；
 * clear 是全部清掉。part 沒寫就四個部位都處理一次。
 */
function woundOp(ctx: Ctx, e: Eff): void {
  const { run } = ctx
  const unit = who(ctx)
  if (!unit) return
  const clear = e.mode === 'clear'
  // 醫療有裝（效果 op wound_treat）就轉呼叫它的同一套，兩邊只維護一份（M4-followups-2 第 5 項）；只有現實的戰場有重創，內海與沒有裝醫療時照下面自己做
  const treat = run.mode.layer === 'meat' ? run.k.battle.getEffect('wound_treat') : undefined
  if (treat) {
    treat.fn(ctx, { op: 'wound_treat', all: clear, ...(typeof e.part === 'string' ? { part: e.part } : {}) })
    return
  }
  const parts = typeof e.part === 'string' ? [e.part] : Object.keys(PART_NAME)
  for (const part of parts) {
    if (!isPart(part)) continue
    const level = unit.wounds[part] ?? 0
    if (!level) continue
    if (level === 2) {
      if (part === 'torso' && unit.hp) unit.hp.max += TORSO_HP_LOSS
      else if (part === 'bridge') unit.layersMax += 1
    }
    const light = part === 'bridge' ? undefined : LIGHT[part]
    if (level === 2 && !clear) {
      unit.wounds[part] = 1
      // 肢體的重創把命中改成 −4：降成輕的就回到狀態自己的數字
      if (part === 'limb') run.applyStatus(unit, 'limb_hurt', { quiet: true })
    } else {
      delete unit.wounds[part]
      if (light) run.removeStatus(unit, light, true)
    }
    run.say(`${unitTag(unit)} 的${PART_NAME[part]}${level === 2 && !clear ? '傷勢減輕了，只剩輕傷' : '傷處理好了'}。`, undefined, { target: unit.id, part, level: unit.wounds[part] ?? 0 })
  }
}

function outOp(ctx: Ctx, e: Eff): void {
  const unit = who(ctx)
  if (unit) ctx.run.setOut(unit, e.how === 'fled' ? 'fled' : 'surrendered', ctx.user)
}

const FIELD_WORD: Record<string, [string, string]> = { dark: ['場上的燈滅了：全場迴避 +2，有夜視的不受影響。', '燈亮了，黑暗散去。'] }
function fieldOp(ctx: Ctx, e: Eff): void {
  const key = String(e.key)
  const value = e.value === undefined ? true : e.value === true
  const field = ctx.run.battle.field
  if (!!field[key] === value) return
  field[key] = value
  ctx.run.say(FIELD_WORD[key]?.[value ? 0 : 1] ?? `${key}：${value ? '開' : '關'}。`, 'field', { key, value })
}

/**
 * 攤開狀態（M7-skill-keys K3：代理的「買情報」）：那一方（side：做的人的敵方 foe〔預設〕或我方 ally）全部單位的狀態對另一方攤開，到戰鬥結束。
 * 寫 battle.field 的 reveal:<方>（核心 revealed 讀）；已經攤開的不再記。
 */
function revealOp(ctx: Ctx, e: Eff): void {
  const side = e.side === 'ally' ? ctx.user.side : otherSide(ctx.user.side)
  const key = revealKey(side)
  const field = ctx.run.battle.field
  ctx.last.ok = true
  if (field[key] === true) return
  field[key] = true
  ctx.run.say(`${SIDE_NAME[side]}全部單位的狀態攤開了：到戰鬥結束都看得一清二楚。`, 'field', { key, value: true, side }, ctx.user)
}

/**
 * 先攻對調：對象和 pick[with] 兩個人換順位。act_next（dev/adr/0015 E7）：被換到前面的那一個（對調之前排比較後面的），
 * **對調之前**這一輪還沒動過的話馬上輪到他（排在現在這一位後面）；已經動過的只換順位；兩種都讓他拿回 1 點行動點（不超過上限）。
 * 「一個動過、一個沒動過」的對調：動過的那一個被換到後面，原本沒動過、被換到前面的那一個接著動。
 */
function orderOp(ctx: Ctx, e: Eff): void {
  const { run } = ctx
  const unit = who(ctx)
  if (!unit) return
  // to: 'last'：延後到這一輪最後（這一輪已經動過的，下一輪排最後；那一輪結束後放回原位；M7-DD5）
  if (e.to === 'last') {
    run.delayToEnd(unit)
    return
  }
  const mate = pickedUnit(ctx, e.with)
  if (!mate || mate.id === unit.id) throw new BattleBlocked(['要選另一個人來對調行動的順序。'])
  // 對調之後，排在前面的是對調之前排在後面的那一個；他動過沒有要在對調之前問
  const order = run.battle.order
  const front = order.indexOf(unit.id) > order.indexOf(mate.id) ? unit : mate
  const acted = run.hasActed(front)
  if (!run.swapOrder(unit, mate)) throw new BattleBlocked(['要選另一個人來對調行動的順序。'])
  if (e.act_next !== true) return
  run.actNext(front, { acted })
  run.refund(front, 1)
}

function sinkOp(ctx: Ctx, e: Eff): void {
  const { run, user } = ctx
  const unit = who(ctx)
  if (!unit) return
  let reduce = 0
  const sv = e.save
  if (isRecord(sv)) {
    const skill = typeof sv.skill === 'string' ? sv.skill : undefined
    const attr = sv.attr as keyof BattleUnit['attrs']
    const { ok } = run.save(unit, attr, skill, qty(ctx, sv.dc, 10), skill ? run.k.stats.skillName(skill) : run.k.stats.attrName(attr), [], ['sink'], unit.id !== user.id ? user : undefined)
    // reduce：成功只擋掉幾點（灌頂的快感版：擋掉其中 1 點；M7-skill-keys K13）；沒寫是整筆擋掉
    if (ok && sv.reduce === undefined) return
    if (ok) reduce = Math.max(0, qty(ctx, sv.reduce, 0))
  }
  const add = Math.max(0, qty(ctx, e.amount, 0) - reduce)
  if (!add) return
  // 沉溺只經由 run.gainSink 加（sink.before 擋得下；已經退出的人、替身加不上；不變式第 68 條）
  const got = run.gainSink(unit, add, { by: user })
  if (got > 0) run.say(`${unitTag(unit)} 沉溺 +${got}。`, undefined, { target: unit.id, sink: got })
}

// ---- 登錄 ----

const SAVE = shape({ attr: ATTR, skill: S, dc: F, tags: list(S) }, ['attr', 'dc'])
const SINK_SAVE = shape({ attr: ATTR, skill: S, dc: F, reduce: F }, ['attr', 'dc'])
const VS = (v: unknown): string | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? null : '要是有限的數字'
  if (typeof v === 'string') return oneOf(DEFENSES)(v)
  if (isRecord(v)) {
    const named = DEFENSES.filter((d) => v[d] !== undefined)
    if (named.length > 1) return `${DEFENSES.join('、')} 只能寫一個`
    if (named.length === 1) {
      if (v[named[0]!] !== true) return `${named[0]!}：要是 true`
      return shape({ firewall: B, evade: B, will: B, elite: F, boss: F })(v)
    }
  }
  return shape({ base: F, per_grade: F, elite: F, boss: F }, ['base'])(v)
}
const BONUS = (v: unknown): string | null => (Array.isArray(v) ? list(shape({ label: S, value: F }, ['label', 'value']))(v) : F(v))

// ---- 次數與擋下（0km-W1 G6-h、G6-k；dev/adr/0126） ----

/**
 * count 記在做的人身上的鍵（unit.uses）：key 以 turn: 開頭的記成 turn:count:<其餘>（核心每回合開始清掉 turn: 開頭的，所以「每回合」），
 * 其餘記成 count:<key>（整場）。不同的東西用同一個 key 就共用同一個數（資料作者用不同的名字分開）。
 */
export function countKey(key: string): string {
  return key.startsWith('turn:') ? `turn:count:${key.slice(5)}` : `count:${key}`
}

/**
 * count { key, at, do }：做的人身上這個 key 的次數 +1，剛好等於 at 時做 do（同一個目標、來源、pick、last 傳下去）。
 * 「每場一次」at 1；「每回合第二次」key 寫 turn: 開頭、at 2。不看 who（一筆只數一次）。
 */
function countOp(ctx: Ctx, e: Eff): void {
  const key = countKey(String(e.key))
  const n = (ctx.user.uses[key] ?? 0) + 1
  ctx.user.uses[key] = n
  if (n !== (typeof e.at === 'number' ? e.at : 1) || !Array.isArray(e.do) || !e.do.length) return
  const target = ctx.unit ? { unit: ctx.unit.id } : ctx.overlay ? { overlay: ctx.overlay.id } : ctx.target
  ctx.run.effects(e.do as Eff[], {
    user: ctx.user, target, source: ctx.source, pick: ctx.pick, n: ctx.n, last: ctx.last,
    ...(ctx.attacker ? { attacker: ctx.attacker } : {}), ...(ctx.victim ? { victim: ctx.victim } : {}),
  })
}

/**
 * negate { odds? }：狀態的 on_attacked 裡用（誘餌）：正在打帶著它的人、還沒擲命中的那一擊不算（核心 run.negateStrike：照樣擲命中，打中了沒有傷害）。
 * odds [a, b]：b 面骰擲出 a 以下才成（[1, 3] 是三分之一）；沒寫一定成。last.ok 記成不成（後面的 if: ok 看它：誘餌 IV 成了再打攻擊的人）。
 * 不在 on_attacked 裡（沒有正在打他的一擊）last.ok 是 false、什麼都不做。
 */
function negateOp(ctx: Ctx, e: Eff): void {
  const holder = ctx.victim ?? ctx.user
  const odds = Array.isArray(e.odds) ? (e.odds as number[]) : undefined
  const lucky = !odds || ctx.run.roll(1, odds[1]!)[0]! <= odds[0]!
  ctx.last.ok = lucky && ctx.run.negateStrike(holder, ctx.source.name)
}

export function registerOps(k: Kernel): void {
  const op = (name: string, fn: (ctx: Ctx, e: Eff) => void, problems: (e: Eff) => string[]): void => k.battle.effect(name, OWNER, fn, { problems })

  op('attack', attackOp, schema({
    hit: F, dice: F, damage: F, pierce: F, type: TYPE, aimed: B, spend: orWord('all'), cover_shift: F, cover_mult_min: num(0), cover_mult: num(0), adv: F, no_cover: B, no_wound: B, auto_crit: B,
    armor_mult: num(0), as: shape({ attr: ATTR, skill: S }, ['attr', 'skill']), label: S, tags: list(S),
  }))
  op('strike', strikeOp, schema({
    dice: F, type: TYPE, hit: F, range: pair, pierce: F, cover_mult: num(0),
    natural: (v) => (v === true || (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 20) ? null : '要是 true（擲一次、每個落點共用）或 1～20 的整數'),
    label: S, traits: list(S),
  }, ['dice']))
  op('damage', damageOp, schema({ amount: F, type: TYPE, pierce: F }, ['amount']))
  op('load', loadOp, schema({ amount: F, type: oneOf(['neural', 'pleasure']), exact: B }, ['amount']))
  op('heal', (ctx, e) => {
    const u = who(ctx)
    if (!u) return
    const want = qty(ctx, e.amount, 0)
    const got = ctx.run.heal(u, want, ctx.user, healTags(ctx))
    // 一點也沒回（生命本來就滿了）：說出來，不讓玩家以為道具沒用（0go-9；回了多少 run.heal 自己寫「生命 +N」）
    if (got === 0 && want > 0 && u.hp && !u.out) ctx.run.say(`${unitTag(u)} 生命已經是滿的，沒有回復。`, 'heal', { target: u.id, amount: 0, full: true, ...(ctx.user ? { by: ctx.user.id } : {}) }, ctx.user)
  }, schema({ amount: F }, ['amount']))
  op('vent', (ctx, e) => {
    const u = who(ctx)
    if (u) ctx.run.vent(u, qty(ctx, e.amount, 0), ctx.user, healTags(ctx))
  }, schema({ amount: F }, ['amount']))
  op('afterglow', afterglowOp, schema({ amount: F, layers: F }, [], [['amount', 'layers']]))
  op('status', statusOp, schema({
    status: S, turns: F, until: UNTIL, data: (v) => (isRecord(v) && Object.values(v).every((x) => typeof x === 'number' && Number.isFinite(x)) ? null : '要是「名字 → 數字」的物件'),
    save: (v) => (v === false ? null : SAVE(v)), stacks: F, turn_start: shape({ ap: F, hp: F, hp_dice: F, load: F }),
    aim: (v) => (v === 'user' || v === 'attacker' || (typeof v === 'string' && v.startsWith('pick:') && v.length > 5) ? null : 'aim 要是 user、attacker 或 pick:<鍵>（改打的目標）'),
  }, ['status']))
  op('unstatus', unstatusOp, schema({ status: S, kinds: list(statusSelectorProblem), count: F, stacks: F }, [], [['status', 'kinds']]))
  // by：資料寫了 cleansed_by 那個字的戰鬥狀態；status：那個 id 的代幣（戰鬥狀態優先，再來是技能的 buff；M7-DD4）
  op('cleanse', ({ run, unit }, e) => {
    if (!unit || run.isStandIn(unit)) return
    if (typeof e.by === 'string') run.cleanse(unit, e.by)
    else if (typeof e.status === 'string') {
      const tok = findToken(run, unit, e.status)
      if (tok) removeToken(run, unit, tok)
    }
  }, schema({ by: S, status: S }, [], [['by', 'status']]))
  // 代幣操作（M7-DD4，dev/adr/0051）：偷取、反轉、引爆
  op('steal', stealOp, schema({ kinds: list(statusSelectorProblem), count: F }))
  op('flip', flipOp, schema({ kinds: list(statusSelectorProblem), count: F }))
  op('detonate', detonateOp, (e) => [
    ...schema({ status: S, kinds: list(statusSelectorProblem), pct: F })(e),
    ...(e.status !== undefined && e.kinds !== undefined ? ['status、kinds：只能寫一個（status 是引爆那一個狀態，kinds 是引爆每一個對到的持續傷害）'] : []),
  ])
  // also: true：目標那一格之外，再加玩家選的相鄰一格（pick.also；煙霧彈 III 級的兩格）。目標在邊上又沒選時，只有一個相鄰的格就用它
  op('soft_cover', ({ run, target, pick }, e) => {
    if (!target || !('slot' in target)) return
    const rounds = typeof e.rounds === 'number' ? e.rounds : undefined
    run.softCover(target.side, target.slot, String(e.kind), rounds)
    if (e.also !== true) return
    run.softCover(target.side, adjacentPick(pick.also, target.slot), String(e.kind), rounds)
  }, schema({ kind: S, rounds: num(1), also: B }, ['kind']))
  op('check', checkOp, schema({ attr: ATTR, skill: S, vs: VS, bonus: BONUS, tags: list(S), label: S, stop: B }, ['attr', 'vs']))
  op('shift', shiftOp, schema({ dir: oneOf(['push', 'pull']), n: F }, ['dir']))
  op('move', moveOp, schema({ to: oneOf(['pick', 'adjacent']) }, ['to']))
  op('swap', swapOp, schema({ with: S }, ['with']))
  const coverSchema = schema({ levels: F, max: pair, at: S, side: oneOf(['ally', 'foe']), rounds: num(1), until: oneOf(SHIFT_OWN_TURNS), also: S }, ['levels'])
  op('cover', coverOp, (e) => [...coverSchema(e), ...(e.rounds !== undefined && e.until !== undefined ? ['rounds、until 只能寫一個（rounds 照輪、until 照做的人的回合）'] : [])])
  op('ap', apOp, schema({ amount: F, over_cap: B }, ['amount']))
  op('mag', magOp, schema({ amount: orWord('full'), over_cap: B }, ['amount']))
  op('mag_cap', magCapOp, schema({ amount: F, max: num(1) }, ['amount']))
  op('layers_max', layersMaxOp, schema({ amount: F, min: num(0) }, ['amount']))
  op('pool', poolOp, schema({ pool: S, amount: orWord('full') }, ['pool', 'amount']))
  const implantSchema = schema({ mode: oneOf(['off', 'boost']), kind: S, turns: F, until: UNTIL, take: B }, ['mode'])
  op('implant', implantOp, (e) => [
    ...implantSchema(e),
    ...(e.take === true && e.mode !== 'off' ? ['take：只有 mode 是 off 才能用（卸下是讓義體到戰鬥結束都失效）'] : []),
    ...(e.take === true && (e.turns !== undefined || e.until !== undefined) ? ['take：已經是到戰鬥結束都失效，不能再寫 turns、until'] : []),
  ])
  // 戰鬥結束：被卸下的義體多一行（戰後算戰利品，是受損的二手件；真的拿到是 M4）
  k.battle.onEnd(OWNER, ({ battle }) => {
    const lines: string[] = []
    for (const u of Object.values(battle.units) as BattleUnit[]) {
      for (const i of goneImplants(u)) if (u.implants?.[i]) lines.push(`卸下：${u.name}的${u.implants[i]!.name}（戰後算戰利品，受損的二手件）`)
    }
    return lines.length ? { lines } : undefined
  })
  op('revive', reviveOp, schema({ hp: F }))
  op('wound', woundOp, schema({ mode: oneOf(['treat', 'clear']), part: oneOf(WOUND_PARTS.map((p) => p.id)) }, ['mode']))
  op('out', outOp, schema({ how: oneOf(['surrendered', 'fled']) }, ['how']))
  op('field', fieldOp, schema({ key: oneOf(['dark']), value: B }, ['key']))
  op('reveal', revealOp, schema({ side: oneOf(['ally', 'foe']) }))
  const orderSchema = schema({ with: S, act_next: B, to: oneOf(['last']) }, [], [['with', 'to']])
  op('order', orderOp, (e) => [
    ...orderSchema(e),
    ...(e.with !== undefined && e.to !== undefined ? ['with、to：只能寫一個（with 是和另一個人對調，to 是延後到這一輪最後）'] : []),
    ...(e.act_next !== undefined && e.with === undefined ? ['act_next：只有 with（對調）用'] : []),
  ])
  op('sink', sinkOp, schema({ amount: F, save: SINK_SAVE }, ['amount']))
  // 0km-W1 G6-h、G6-k：兩個都是一筆只做一次的（不收 who）
  const countSchema = schema({ key: S, at: (v) => (Number.isInteger(v) && (v as number) >= 1 ? null : '要是 1 以上的整數（第幾次）'), do: (v) => (Array.isArray(v) && v.length ? null : '要是效果的陣列') }, ['key', 'do'])
  op('count', countOp, (e) => [
    ...countSchema(e),
    ...(e.who !== undefined ? ['who：count 不收（記在做的人身上，一筆只數一次；do 裡的效果自己寫 who）'] : []),
    ...(Array.isArray(e.do) && e.do.length ? k.battle.effectProblems(e.do as Eff[]).map((m) => `do：${m}`) : []),
  ])
  const negateSchema = schema({ odds: (v) => (Array.isArray(v) && v.length === 2 && v.every((x) => Number.isInteger(x) && x >= 1) && (v[0] as number) <= (v[1] as number) ? null : '要是 [a, b]（b 面骰擲出 a 以下才成，1 ≤ a ≤ b）') })
  op('negate', negateOp, (e) => [
    ...negateSchema(e),
    ...(e.who !== undefined ? ['who：negate 不收（擋的是正在打帶著這個狀態的人的那一擊）'] : []),
  ])
}
