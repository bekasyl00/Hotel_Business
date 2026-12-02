import { computed, onBeforeUnmount, onMounted } from "vue";
import { onBeforeRouteLeave, onBeforeRouteUpdate } from "vue-router";
import { t } from "../i18n/index.js";

// Guards a form against losing edits: compares a JSON snapshot with the initial one.
export function useUnsaved(snapshot) {
  const initial = JSON.stringify(snapshot());
  const dirty = computed(() => JSON.stringify(snapshot()) !== initial);
  const confirmLeave = () =>
    !dirty.value || window.confirm(t("common.unsaved.discard"));
  const beforeUnload = (event) => {
    if (!dirty.value) return;
    event.preventDefault();
    event.returnValue = "";
  };
  onMounted(() => window.addEventListener("beforeunload", beforeUnload));
  onBeforeUnmount(() => window.removeEventListener("beforeunload", beforeUnload));
  onBeforeRouteLeave(confirmLeave);
  // Workspace sections share one /staff/:section record, so a section switch is an update.
  onBeforeRouteUpdate(confirmLeave);
  return { dirty, confirmLeave };
}
