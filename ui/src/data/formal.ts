import type { WorldPack } from '@engine/src'
import { RULES_PACK } from '@engine/data'
import base from '@engine/packs/base/pack.json'

/**
 * 正式基本世界（UI-formal-load；dev/work/AUDIT-base-kinds.md 4.2）：engine/packs/base/pack.json，
 * 由 tools/import/build_all.py 從設計書轉出來（約 3.5 MB、4700 筆），規則包疊在它下面。
 * 引擎讀的是普通的世界包（role base）；介面只負責把它交給 Game 的 content。
 * 檔案很大，型別用 unknown 轉一次：不讓 TypeScript 去推整份 JSON 的型別。
 *
 * 開局住哪、站在哪由引擎決定（M7-small-16，dev/adr/0072）：建角提交時 home 功能照出身的 residence 換家、把人放到那一處的街區。
 * 原本介面接的 formalStartFeature 拿掉了。
 */
export const FORMAL_BASE = base as unknown as WorldPack
/** 正式世界的內建包（照疊的順序）：規則包、正式基本世界 */
export const FORMAL_CONTENT: WorldPack[] = [RULES_PACK, FORMAL_BASE]
