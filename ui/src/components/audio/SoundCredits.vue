<script setup lang="ts">
import { computed } from 'vue'
import Hint from '../Hint.vue'
import { useAudio } from '../../stores/audio'
import { isWebUrl } from '../../audio/view'

/** 製作名單：照素材的授權欄，同一個授權、作者、網址併成一列（引擎的 manifest.credits）。 */
const a = useAudio()
const manifest = computed(() => a.manifest())
const credits = computed(() => manifest.value.credits)
const nameOf = (slot: string): string => { const s = manifest.value.slots.find((x) => x.id === slot); return s?.asset?.name ?? s?.label ?? slot }
</script>

<template>
  <div data-snd-credits>
    <p class="snd-grp">製作名單<Hint>從素材的授權欄產生：使用了別人的聲音時，這裡會列出授權、作者與用在哪幾槽。內建的合成音是遊戲自己做的，不列出。你自己換上的檔案不在這裡。</Hint></p>
    <div v-if="credits.length === 0" class="snd-note" data-snd-credits-none>目前沒有需要列名的素材（內建的聲音都是遊戲自己合成的）。</div>
    <div v-for="(c, i) in credits" :key="i" class="snd-row" data-snd-credit>
      <span class="snd-nm">{{ c.license }}<span v-if="c.author" class="snd-sub">　{{ c.author }}</span></span>
      <span class="snd-sub">
        <a v-if="c.url && isWebUrl(c.url)" :href="c.url" target="_blank" rel="noopener noreferrer">{{ c.url }}</a>
        <template v-else-if="c.url">{{ c.url }}</template>
      </span>
      <span class="snd-sub snd-wide">{{ c.slots.map(nameOf).join('、') }}</span>
    </div>
  </div>
</template>
