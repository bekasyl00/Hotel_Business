<script setup>
import { useI18n } from "vue-i18n";
const { t } = useI18n();
defineProps({ category: String, resortClass: String });
const categories = { wellness: "public.wellness", family: "public.forFamilies", premium: "public.premium", nature: "public.inNature" };
const classes = { standard: "public.standard", comfort: "public.comfort", premium: "public.premium" };
</script>
<template>
  <div class="profile-chips">
    <span>{{ t(categories[category] || "public.resort") }}</span
    ><span>{{ t("public.class") }} {{ t(classes[resortClass] || "public.standard") }}</span>
  </div>
</template>
