import type { NetrunView } from '@engine/src/features/netrun'
import type { DeepView } from '@engine/src/features/deep'
import type { ReefView, WreckView } from '@engine/src/features/wreck'
import type { ColonyView } from '@engine/src/features/colony'

/**
 * 人在牆外的哪個地方（0il ②）：沉船帶、深海的海域、暗礁的通路、群落與渡口。
 * 這幾件事開著的時候，引擎記的「所在」（區、街區、設施）還是走進網內之前站的那個接入點（例：內海鯨落的老攤），
 * 狀態列、日誌的地點與主畫面的地圖抬頭照它寫就會說成人還在老攤。這裡只把引擎的檢視（netrunView、deepView、wreckView、reefView、colonyView）
 * 排成一個地名，沒有規則：在哪一件事、叫什麼名字都是引擎給的。
 * 其餘的網內（一般子網、迷宮館、簾後館、委託的內海面）人的所在本來就是引擎記的那一處，不在這裡處理，回 null。
 */
export interface NetPlace {
  /** 狀態列的藥丸（區那一格）：深海、沉船帶、暗礁、牆外 */
  district: string
  /** 地名：海域、船與層、群落的名字 */
  block: string
  /** 這件事的畫面：網內的一趟是子網頁，其餘（過礁、三選一、群落）是牆外的頁 */
  page: '/subnet' | '/outside'
}

export interface NetPlaceInput {
  net: Pick<NetrunView, 'region' | 'layer'> | null
  outside: 'reef' | 'deep' | 'colony' | null
  deep: Pick<DeepView, 'sea' | 'layer'>
  wreck: Pick<WreckView, 'ship' | 'layer'> | null
  reef: Pick<ReefView, 'passage'>
  colony: Pick<ColonyView, 'name' | 'wall' | 'deep'> | null
}

const join = (...parts: Array<string | null | undefined>): string => parts.filter((p): p is string => !!p).join('・')

export function netPlaceOf(i: NetPlaceInput): NetPlace | null {
  if (i.net) {
    if (i.net.region.id === 'deep') return { district: '深海', block: join(i.deep.sea?.name, i.net.layer.name), page: '/subnet' }
    if (i.net.region.id === 'wreck') return { district: '沉船帶', block: join(i.wreck?.ship, i.net.layer.name), page: '/subnet' }
    return null
  }
  if (i.outside === 'reef') return { district: '暗礁', block: i.reef.passage?.back ? '回程' : '通路', page: '/outside' }
  if (i.outside === 'deep') return { district: '深海', block: i.deep.sea?.name ?? '海流', page: '/outside' }
  if (i.outside === 'colony' && i.colony) return { district: i.colony.deep ? '深海' : '牆外', block: i.colony.name, page: '/outside' }
  return null
}

/** 主畫面在網內時說的一句（右欄「地點」與地圖位置；去哪一頁做事是 page） */
export function netPlaceNote(p: NetPlace): string {
  return p.page === '/subnet'
    ? `你的意識在${p.district}・${p.block}：地圖、閘門與節點的事都在子網那一頁做，這裡的街區圖與出口是現實的，現在動不了。`
    : `你在${p.district}・${p.block}：這一段在牆外的頁面上走，主畫面的街區圖與出口是現實的，現在動不了。`
}
