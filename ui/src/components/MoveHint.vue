<script setup lang="ts">
import Hint from './Hint.vue'
/** 「怎麼移動」的「?」：城市移動頁與街區面板共用同一份說明（0lk-E）。 */
</script>

<template>
  <Hint title="怎麼移動" data-move-hint>
    <p data-move-taxi>浮空計程車：只去搭車上過或下過的車站（只在站上走過不算）。車資只收帳戶，不收現金晶片，照距離與目的地物價算；出發與抵達各擲一次事件。</p>
    <p data-move-drive>自己開車：不付錢，時間看車。到「區域」頁選一塊街區，右欄有「自己開車」。</p>
    <p data-move-walk data-walk-note>走路：關掉地圖，在街區圖上走到出口那一格，就是隔壁的街區；城市地圖沒有「走過去」（城是連續的，沒有選單式的旅行）。線別卡上灰色虛線是兩個站之間要走過去的路。</p>
    <p data-move-train>地鐵、輕軌、巴士、渡輪：走到街區圖上的車站，按 E 選這條線的一站。</p>
  </Hint>
</template>
