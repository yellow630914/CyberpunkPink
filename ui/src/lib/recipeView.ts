import type { DescField, DescriberInfo, PromptDefaults, Promptset, RecipeItem, RecipeTune } from '@engine/src'
import { SCENE_KIND_NAMES, SCENE_KIND_ROLE, charsOf, countOf, eachOf, fieldsOf, isSceneKind, sanitizeRecipeTune, taskIdOf } from '@engine/src'

/**
 * 配方表（AI 工坊的 RecipePanel；M7-context-ui）：把這個任務的預設配方、玩家調的、登記了的描述欄位整理成畫面的列。
 * 只整理顯示：筆數、字數、欄位怎麼夾、怎麼挑都是引擎的（countOf、charsOf、eachOf、fieldsOf）；這裡不寫範圍與預設。
 */
export interface RecipeFieldView { id: string; name: string; on: boolean; adult: boolean }
/** 一種描述（kind）的欄位；name 是引擎的中文名（DescriberInfo.name） */
export interface RecipeDescView { kind: string; name: string; fields: RecipeFieldView[] }
export interface RecipeRow {
  kind: string
  name: string
  /** 場景層的種類（地點、人、勢力） */
  scene: boolean
  item: RecipeItem
  count: { value: number; def: number; min: number; max: number; off: boolean; canOff: boolean }
  chars: { value: number; def: number }
  /** 一筆的上限（只有場景層） */
  each: { value: number; def: number } | null
  /** 場景層：照描述的 kind 列的欄位 */
  descs: RecipeDescView[]
  changed: boolean
}

/** 這個鍵的預設配方（鍵自己的，沒有就退回任務 id 的）。 */
export function defaultRecipe(defaults: Pick<PromptDefaults, 'tasks'>, key: string): RecipeItem[] {
  return defaults.tasks[key]?.recipe ?? defaults.tasks[taskIdOf(key)]?.recipe ?? []
}

export const tunesOf = (set: Promptset, key: string): Record<string, RecipeTune> => sanitizeRecipeTune(set.tasks[key]?.recipe)

const sceneRole = (kind: string): DescriberInfo['role'] | null => (isSceneKind(kind) ? SCENE_KIND_ROLE[kind] : null)

/** 這一類的描述（照 role 篩）與每一欄勾不勾：配方與玩家調的合起來沒寫 fields 是全部。 */
function descViews(item: RecipeItem, tune: RecipeTune | undefined, describers: readonly DescriberInfo[]): RecipeDescView[] {
  const role = sceneRole(item.kind)
  if (!role) return []
  const eff = fieldsOf(item, tune)
  return describers.filter((d) => d.role === role).map((d) => {
    const on = eff === undefined ? d.fields.map((f) => f.id) : eff[d.kind] ?? []
    return { kind: d.kind, name: d.name, fields: d.fields.map((f: DescField) => ({ id: f.id, name: f.name, on: on.includes(f.id), adult: f.adult === true })) }
  })
}

export function recipeRows(
  defaults: Pick<PromptDefaults, 'tasks'>, set: Promptset, key: string, describers: readonly DescriberInfo[], dataName: (kind: string) => string | undefined = () => undefined,
): RecipeRow[] {
  const tunes = tunesOf(set, key)
  return defaultRecipe(defaults, key).map((item): RecipeRow => {
    const tune = tunes[item.kind]
    const scene = isSceneKind(item.kind)
    const n = countOf(item, tune)
    return {
      kind: item.kind,
      name: scene ? SCENE_KIND_NAMES[item.kind as keyof typeof SCENE_KIND_NAMES] : dataName(item.kind) ?? item.kind,
      scene, item,
      count: { value: n, def: item.count[0], min: item.count[1], max: item.count[2], off: n === 0 && !!tune?.off, canOff: item.count[1] === 0 },
      chars: { value: charsOf(item, tune), def: item.chars },
      each: scene ? { value: eachOf(item, tune), def: item.each ?? item.chars } : null,
      descs: descViews(item, tune, describers),
      changed: tune !== undefined,
    }
  })
}

/**
 * 勾或不勾一個欄位之後的 fields（給 withRecipe）：有效的 fields 沒寫是全部，一改就要把這個角色的每一個描述 kind 都寫出來（沒列到的 kind 不送）。
 * 改完和全部勾一樣而且配方本來沒寫 fields 就回 undefined（不用寫）。欄位照登記的順序。
 */
export function toggledFields(
  item: RecipeItem, tune: RecipeTune | undefined, describers: readonly DescriberInfo[], descKind: string, fieldId: string, on: boolean,
): Record<string, string[]> | undefined {
  const role = sceneRole(item.kind)
  if (!role) return tune?.fields
  const mine = describers.filter((d) => d.role === role)
  const eff = fieldsOf(item, tune)
  const full: Record<string, string[]> = {}
  for (const d of mine) full[d.kind] = eff === undefined ? d.fields.map((f) => f.id) : [...(eff[d.kind] ?? [])]
  const d = mine.find((x) => x.kind === descKind)
  if (!d) return tune?.fields
  const set = new Set(full[descKind])
  if (on) set.add(fieldId)
  else set.delete(fieldId)
  full[descKind] = d.fields.map((f) => f.id).filter((id) => set.has(id))
  if (!item.fields && mine.every((x) => full[x.kind]!.length === x.fields.length)) return undefined
  return full
}
