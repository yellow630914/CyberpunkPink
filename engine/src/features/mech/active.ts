// L6 功能 mech：給技能讀的條件 mech_active（M6-mech-skills；dev/adr/0021 第十三節）。
// { kind: 'mech_active', unit? }：這個人現在開著機甲——有進行中的戰鬥、戰鬥裡有他（unit 是戰鬥單位的 id；沒寫就看 ctx 的角色：單位的 actor 等於他）、
// 那個單位身上掛著這個功能的機體而且還在場。戰鬥外一律不成立。唯讀。
// 戰鬥裡的技能直接用 when.hull（看單位自己）；這個條件給戰鬥外的條件式（事件、結果的 requires）問「他現在是不是在機甲裡」。
// 檢定的情境標籤 mech（M7-tuning-engine E10；dev/adr/0059 第五節）：戰鬥裡擲的檢定（ctx.battle），他的單位開著這個功能的機體而且還在場，帶 mech。

import type { Kernel } from '../../core'
import { MECH_TAG } from '../../core'
import { isMech, OWNER } from './model'

export function installActive(k: Kernel): void {
  k.conditions.register({
    kind: 'mech_active', owner: OWNER,
    validate: (raw) => (raw.unit !== undefined && !(typeof raw.unit === 'string' && raw.unit.length > 0) ? ['unit 要是戰鬥單位的 id（不寫就看這個角色）'] : []),
    test: (cond, ctx) => {
      const b = ctx.state.battle
      if (!b) return false
      const want = typeof cond.unit === 'string' ? cond.unit : undefined
      const actor = ctx.actor ?? ctx.state.pc
      return Object.values(b.units).some((u) => (want !== undefined ? u.id === want : u.actor === actor) && !u.out && isMech(u))
    },
    describe: () => '要正開著機甲',
  })
  k.stats.addCheckTags(OWNER, (state, actor, ctx) => {
    const b = state.battle
    return ctx.battle && b && Object.values(b.units).some((u) => u.actor === actor && !u.out && isMech(u)) ? [MECH_TAG] : []
  })
}
