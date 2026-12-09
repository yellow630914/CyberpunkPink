import type { ChoiceOption, SceneInput, SceneOptions } from '@engine/src/features/scene'

/**
 * 成人場景送給引擎的輸入怎麼組（只做組裝：補對象、找選項；能不能做、要選什麼部位全是引擎的）。
 */

/** 這個輸入自己已經帶了 target（選項寫好的：姿態開在自己身上、放在對象身上） */
export const hasTarget = (input: SceneInput): boolean => 'target' in input && input.target !== undefined

/**
 * 玩家指定了行動的對象時，把對象補到「照對象算的」那幾種行動上。
 * 輸入已經帶 target 的不蓋掉：開在自己身上的姿態（target 是自己）不能被放到選中的對象身上。
 */
export function withTargetInput(input: SceneInput, target: string | null, targeted: ReadonlySet<string>): SceneInput {
  if (!target || !targeted.has(input.kind) || hasTarget(input)) return input
  return { ...input, target } as SceneInput
}

const same = (a: SceneInput, b: SceneInput): boolean =>
  a.kind === b.kind && 'id' in a && 'id' in b && a.id === b.id
  && ('tag' in a ? a.tag : undefined) === ('tag' in b ? b.tag : undefined)
  && ('target' in a ? a.target : undefined) === ('target' in b ? b.target : undefined)

/**
 * 技能或道具的選項（引擎 sceneOptions 的 choices）裡，哪一個是這個輸入。
 * 同一個技能可以有好幾個選項（選標籤的每個標籤一個、姿態開在自己身上與放在對象身上各一個）：先認選項送出來的那一份 input，再退回同一個技能、標籤與對象。
 */
export function choiceOfInput(opts: SceneOptions, input: SceneInput): ChoiceOption | null {
  if (input.kind !== 'skill' && input.kind !== 'item') return null
  // 基本接觸（SC-contact）的輸入是 { kind: 'skill', id }：先看 opts.basics，再看技能那一組
  const list = [...(input.kind === 'skill' ? opts.basics ?? [] : []), ...(opts.actions.find((x) => x.id === input.kind)?.choices ?? [])]
  return list.find((x) => x.input === input) ?? list.find((x) => same(x.input, input)) ?? null
}
