<script setup>
import { computed } from "vue";
defineOptions({ inheritAttrs: false });
const props = defineProps({ src: String });
// Bundled illustrations have AVIF/WebP siblings (scripts/optimize-images.sh); uploads are served as stored.
const stem = computed(() => (/^\/assets\/(catalog\/)?[\w-]+\.jpg$/.test(props.src || "") ? props.src.slice(0, -4) : ""));
</script>
<template>
  <picture v-if="stem"
    ><source type="image/avif" :srcset="`${stem}.avif`" /><source type="image/webp" :srcset="`${stem}.webp`" /><img
      :src="src"
      v-bind="$attrs"
  /></picture>
  <img v-else :src="src" v-bind="$attrs" />
</template>
