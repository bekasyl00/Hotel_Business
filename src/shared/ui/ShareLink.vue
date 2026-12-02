<script setup>
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { publicUrl } from "@/shared/config";
import { isNative, shareNativeLink } from "@/shared/native";
const props = defineProps({ path: { type: String, required: true }, title: String });
const { t } = useI18n();
const status = ref("");
// Native apps run on capacitor://localhost, so links point at the public site when it is configured.
const base = /^https?:\/\//.test(publicUrl) ? publicUrl : globalThis.location?.origin;
const url = () => new URL(props.path, base).href;
async function share() {
  status.value = "";
  try {
    if (isNative()) return await shareNativeLink(url(), props.title);
    if (navigator.share) return await navigator.share({ title: props.title, url: url() });
    await navigator.clipboard.writeText(url());
    status.value = t("common.share.copied");
  } catch (error) {
    // Closing the share sheet is not a failure.
    if (error?.name !== "AbortError" && !/cancel/i.test(error?.message || "")) status.value = t("common.share.failed");
  }
}
</script>
<template>
  <span class="share-link"
    ><button type="button" class="secondary" @click="share">{{ t("common.share.action") }}</button
    ><span v-if="status" class="small" role="status">{{ status }}</span></span
  >
</template>
