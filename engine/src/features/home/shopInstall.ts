// L6 功能 home：店面接上核心的地方（M5-shop）。內容種類 shop_kind、條件 has_shop／at_own_shop、記號變更 shop.mark、掛點 away.jobs（店長的派工）與 report.after（店面大失敗那一週的觸發點）。
// 每週帳單與住戶名額、衍生數值 studio_slots 在 index.ts 與 people.ts 接（那幾處本來就在那裡）。

import type { Change, Condition, ConditionCtx, GameState, Kernel } from '../../core'
import { isRecord, isSafeInt } from '../../core'
import { isText, readHome, residenceEntry } from './model'
import { ownShopHere, shopBases, troubleDraft } from './shop'
import { SHOP_KIND, TROUBLE_OP, shopKindOf, shopKindProblems, skillsOf } from './shopModel'

type AnyHook = (name: string, owner: string, fn: (p: never) => unknown) => void

/** away.jobs 的一個回答（away 宣告；格式在 features/away/model.ts，這裡自己寫一份，不 import）。 */
interface AwayAnswer {
  id: string
  owner: string
  name: string
  skills: string[]
  grade: number
  pay: number
  free: true
  block: string
}

export const SHOP_MANAGER_JOB = 'shop_manager'

/** 條件的參數：工單寫的是 { kind }，可是 kind 是條件自己的種類鍵（{ kind: 'has_shop' }），撞名，所以叫 shop。 */
interface KindCond extends Condition {
  shop?: string
}

export function installShop(k: Kernel, owner: string): void {
  k.content.defineKind({ kind: SHOP_KIND, owner, overridable: true, validate: shopKindProblems })

  // ---- 條件（唯讀的純函式；都有 describe） ----
  const kindProblem = (raw: Record<string, unknown>): string[] => (raw.shop === undefined || isText(raw.shop) ? [] : ['shop 要是店面種類的 id'])
  // has_shop { shop? }：有開起來的店面（不寫 shop 是任何一種；寫了只認那一種）。診所的治療折扣、同人工坊接訂做讀它（medical、craft 是之後的事）
  k.conditions.register<KindCond>({
    kind: 'has_shop', owner, validate: kindProblem,
    test: (c, { state }: ConditionCtx) => shopBases(readHome(state)).some((b) => c.shop === undefined || b.store!.kind === c.shop),
    describe: (c) => (c.shop === undefined ? '要有自己的店面' : `要有自己的${shopKindOf(k, c.shop)?.name ?? c.shop}`),
  })
  // at_own_shop { shop? }：人站在自己的店裡（店面的一樓，或那個住處的門口）；轉播站算剪片的地點（media 讀它，接線是 M5-home-links）
  k.conditions.register<KindCond>({
    kind: 'at_own_shop', owner, validate: kindProblem,
    test: (c, { state }: ConditionCtx) => ownShopHere(k, state, c.shop) !== null,
    describe: (c) => (c.shop === undefined ? '要在自己的店裡' : `要在自己的${shopKindOf(k, c.shop)?.name ?? c.shop}裡`),
  })

  // ---- 記號變更：帳單那一份裡帶著「這家店這一週大失敗」，report.after 看到它就接一份帶觸發點 shop_trouble 的短報告；沒有別的作用 ----
  k.changes.register<Change & { base: string; kind: string; week: number; district: string }>({
    op: TROUBLE_OP, owner,
    validate: (_s, c) => [
      ...(isText(c.base) ? [] : ['base 要是住處的 id']), ...(isText(c.kind) ? [] : ['kind 要是店面種類的 id']),
      ...(isSafeInt(c.week) ? [] : ['week 要是整數']), ...(isText(c.district) ? [] : ['district 要是區的 id']),
    ],
    apply: () => undefined,
    // 寫住處與店面種類的名稱（待修 0al）：查不到退回 id
    describe: (c) => `店面大失敗：${residenceEntry(k, c.base)?.name ?? c.base}（${shopKindOf(k, c.kind)?.name ?? c.kind}）`,
  })
  k.hooks.on('report.after', owner, ({ state, report }) => {
    if (!report.action?.startsWith('bill.') || !report.changes.some((c) => c.op === TROUBLE_OP)) return undefined
    const draft = troubleDraft(k, state, report.changes)
    return draft ? [draft] : undefined
  })

  // ---- 名冊上的人當店長：回答 away 的 away.jobs（不 import away）。對他回一件 shop_manager（不拿出場費、錢是 0），灰掉：他已經在店裡了 ----
  const on = (k.hooks.on as unknown as AnyHook).bind(k.hooks)
  on('away.jobs', owner, ((p: { state: GameState; who: string }): AwayAnswer[] | undefined => {
    for (const b of shopBases(readHome(p.state))) {
      if (b.store!.manager !== p.who) continue
      const kind = shopKindOf(k, b.store!.kind)
      return [{
        id: SHOP_MANAGER_JOB, owner, name: `${kind?.name ?? b.store!.kind}的店長`, skills: kind ? skillsOf(kind) : [], grade: 1, pay: 0, free: true,
        block: '對方已經是你的店長，這一週在店裡幫你。',
      }]
    }
    return undefined
  }) as never)
}

/** ready：格式的檢查（區與基本功查得到）。 */
export function readyShop(k: Kernel): string[] {
  const problems: string[] = []
  const hasDistricts = k.content.hasKind('district')
  const hasSkills = k.content.list('skill').length > 0
  for (const e of k.content.hasKind(SHOP_KIND) ? k.content.list<Record<string, unknown> & { id: string }>(SHOP_KIND) : []) {
    const at = `${SHOP_KIND}/${e.id}`
    if (hasDistricts && Array.isArray(e.districts)) for (const d of e.districts) if (isText(d) && !k.content.has('district', d)) problems.push(`${at}：districts 的 ${d} 沒有這個區`)
    if (hasSkills && isRecord(e.check)) {
      const skills = Array.isArray(e.check.skill) ? e.check.skill : [e.check.skill]
      for (const s of skills) if (isText(s) && !k.content.has('skill', s)) problems.push(`${at}：check.skill ${s} 沒有這項基本功`)
    }
  }
  return problems
}
