<script setup>
import { useI18n } from "vue-i18n";
import { twoGisRouteUrl } from "@/shared/lib";
defineProps({ resort: { type: Object, required: true } });
const { t } = useI18n();
</script>
<template>
  <h3>{{ resort.name }}</h3>
  <p>{{ resort.city }} · {{ resort.address }}</p>
  <p v-if="!resort.locationVerified" class="map-approximate">{{ t("common.map.approximate") }}</p>
  <div class="map-selection-actions">
    <RouterLink class="primary button-link" :to="`/resorts/${resort.id}`">{{
      t("common.map.openResort")
    }}</RouterLink>
    <a
      v-if="twoGisRouteUrl(resort)"
      :href="twoGisRouteUrl(resort)"
      target="_blank"
      rel="noopener noreferrer"
      class="secondary button-link"
      >{{ t("common.map.route") }}</a
    >
  </div>
</template>
