/**
 * 示意的技能（M7-deferred-entry）：正式的技能內容（偽裝、入戲）還沒有匯入，戰鬥外的姿態（引擎 features/abilities 的 out.ts：meat.out）
 * 在示意世界裡沒有東西可以開，所以示意包補一個「偽裝」：姿態，戰鬥外開著時帶 infiltrate 標籤的表演檢定 +2，開打時還開著就帶進戰鬥。
 * 掛在中間人那棵樹的一階（和「戰前佈置」並排）；規則與數字都是引擎的，這裡只是資料。
 */
export function abilityContent(): Record<string, unknown[]> {
  return {
    ability: [{
      id: 'sk_demo_disguise', name: '偽裝', path: 'fixer', category: 'social', tier: 1, layer: 'front', after: 'sk_fixer_face', kind: 'stance', cap: 1, xp: 20, cells: 2,
      use: { ap: 1 },
      text: '換上別人的樣子。戰鬥外開著時，帶「潛入」標籤的表演檢定 +2；開打時還開著就帶進戰鬥：第一回合第一次攻擊命中 +2，開場多一點閃避。被識破了就不生效。',
      meat: {
        mods: [{ kind: 'hit', value: 2, when: { first_round: true, first_attack: true, not_spotted: true } }],
        out: { check: { tags: ['infiltrate'], skill: 'perform', value: 2 }, on_start: [{ op: 'buff', who: 'self', id: 'disguise_start', name: '偽裝開場', turns: 2, until: 'own_turn_end', mods: [{ kind: 'evade', value: 1 }] }] },
      },
      net: null, opinion: null,
    }],
  }
}
