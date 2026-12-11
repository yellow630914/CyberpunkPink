/**
 * 背包裡一件東西現在是誰穿著、帶著（0gz④）。
 * 穿著是引擎的 gear.dress（每個人的穿著與手上帶的）；名冊成員的名字是引擎的 people.roster。
 * 只讀名冊上的人（夥伴）；主角自己的穿著背包的按鈕已經標了（「卸下」）。
 */
export interface WearerLook {
  roster: () => { members: Array<{ id: string; name: string }> }
  dress: (actor: string) => { slots: Array<{ item: string | null }>; carry?: Array<{ item: string }> } | null
}

/** 物品（uid 或物品 id）→ 穿著或帶著它的夥伴名字 */
export function wearerNames(look: WearerLook): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const m of look.roster().members) {
    const d = look.dress(m.id)
    if (!d) continue
    const refs = [...d.slots.map((s) => s.item), ...(d.carry ?? []).map((c) => c.item)]
    for (const ref of refs) {
      if (!ref) continue
      const list = out.get(ref) ?? []
      if (!list.includes(m.name)) list.push(m.name)
      out.set(ref, list)
    }
  }
  return out
}
