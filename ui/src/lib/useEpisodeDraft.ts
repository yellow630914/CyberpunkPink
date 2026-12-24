import { computed, ref, watch } from 'vue'
import type { ChannelRole, ChannelTier, EpisodeInput, EpisodeMaterial, EpisodePreview, ShowOption } from '@engine/src/features/channel'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'

/**
 * 開一集的草稿（中欄的狀態與送出）：選的節目、成人檔、上鏡的人、放進去的料、帶哪些編制、業配、加開的選項。
 * 全部問引擎：節目開不開得出來與原因（showOptions）、放不放得進去（fitReason）、算式與四個評價的機率與結果（episodePreview）、能不能開拍（preview.ok）；
 * 這裡只管「現在選了什麼」與「送出」；不擲骰、不自己算機率或評價。
 */
export function useEpisodeDraft() {
  const e = useEngine()
  const ui = useUi()
  const showId = ref('')
  const tier = ref<ChannelTier>('all')
  const host = ref('')
  const materials = ref<string[]>([])
  /** null 是照引擎的預設（有製作而且有空就帶著）；有值是玩家自己選的 */
  const staff = ref<ChannelRole[] | null>(null)
  const plug = ref('')
  const options = ref<string[]>([])
  /** 剛開完的一集（結果的卡片）：報告的 id */
  const aired = ref<string | null>(null)
  /** 點開要放料的那一格（-1 是沒有）：素材庫的清單跟著開 */
  const picking = ref(-1)

  const hosts = computed(() => e.channel.hosts())
  const hostId = computed(() => host.value || hosts.value.find((h) => h.me)?.id || hosts.value[0]?.id || '')
  /** 引擎給幾張就幾張；要路數而這個人沒有的（公演、獨家）不給看 */
  const shows = computed<ShowOption[]>(() => e.channel.shows(hostId.value).filter((s) => !s.hidden))
  const current = computed<ShowOption | null>(() => shows.value.find((s) => s.id === showId.value) ?? null)
  watch(shows, (list) => {
    if (list.length && !list.some((s) => s.id === showId.value)) { showId.value = (list.find((s) => s.can) ?? list[0]!).id; materials.value = []; prune() }
  }, { immediate: true })

  const library = computed<EpisodeMaterial[] | null>(() => e.channel.library())
  const input = computed<EpisodeInput>(() => ({
    show: showId.value, tier: tier.value, ...(hostId.value ? { host: hostId.value } : {}), materials: materials.value,
    ...(staff.value ? { staff: staff.value } : {}), ...(plug.value ? { plug: plug.value } : {}), options: options.value,
  }))
  const preview = computed<EpisodePreview>(() => e.channel.preview(input.value))
  /** 現在放在格子裡的料（引擎的 library 認得的；用完了的會消失） */
  const placed = computed(() => materials.value.flatMap((ref) => { const m = library.value?.find((x) => x.ref === ref); return m ? [m] : [] }))
  /** 一件料放不放得進這個節目（引擎的 fitReason）；放得進是 null */
  const fit = (m: EpisodeMaterial): string | null => e.channel.fit(showId.value, tier.value, m)

  /** 換了節目、檔次或上鏡的人：現在這一集不列的加開選項拿掉（畫面上沒有按鈕可以自己拿掉它） */
  function prune(): void {
    if (!options.value.length) return
    const listed = new Set(preview.value.options.map((o) => o.id))
    options.value = options.value.filter((id) => listed.has(id))
  }

  function pickShow(id: string): void {
    showId.value = id
    materials.value = []
    picking.value = -1
    prune()
  }
  function setTier(t: ChannelTier): void {
    const why = current.value?.tiers.find((x) => x.id === t)?.why
    const can = current.value?.tiers.find((x) => x.id === t)?.can
    if (t !== 'all' && can === false && why) { ui.toast(why, 'warn'); return }
    tier.value = t
    // 換了成人檔，放不進的料拿掉（成人檔另收的類型不同）
    materials.value = materials.value.filter((ref) => { const m = library.value?.find((x) => x.ref === ref); return m ? e.channel.fit(showId.value, t, m) === null : false })
    prune()
  }
  function setHost(id: string): void { host.value = id; prune() }
  /** 放進一格或拿出來；放不進去回傳引擎的原因，不放 */
  function toggle(m: EpisodeMaterial): string | null {
    const i = materials.value.indexOf(m.ref)
    if (i >= 0) { materials.value.splice(i, 1); return null }
    const why = fit(m)
    if (why) { ui.toast(why, 'warn'); return why }
    const max = current.value?.materials[1] ?? 3
    if (materials.value.length >= max) { const msg = `「${current.value?.name ?? ''}」最多放 ${max} 件料。`; ui.toast(msg, 'warn'); return msg }
    materials.value.push(m.ref)
    return null
  }
  function toggleStaff(role: ChannelRole): void {
    const base = staff.value ?? preview.value.brought.map((b) => b.role)
    staff.value = base.includes(role) ? base.filter((r) => r !== role) : [...base, role]
  }
  function toggleOption(id: string): void {
    options.value = options.value.includes(id) ? options.value.filter((o) => o !== id) : [...options.value, id]
  }
  function setPlug(faction: string): void { plug.value = plug.value === faction ? '' : faction }

  /** 開拍：被引擎擋下的原因用 toast 說；成功之後記下那一份報告 */
  async function air(): Promise<string | null> {
    const why = preview.value.block
    if (why) { ui.toast(why, 'warn'); return why }
    const r = await e.channel.air(input.value)
    if (r.status !== 'applied') { const msg = r.reason ?? '現在開不了這一集。'; ui.toast(msg, 'warn'); return msg }
    aired.value = e.channel.lastEpisode()?.id ?? null
    materials.value = []
    options.value = []
    return null
  }

  return { showId, tier, host, hostId, hosts, materials, staff, plug, options, aired, picking, shows, current, library, input, preview, placed, fit, pickShow, setTier, setHost, toggle, toggleStaff, toggleOption, setPlug, air }
}
