import { ref } from "vue";
import { request } from "./index.js";
export function useEditor(resource, item, emit) {
  const busy = ref(false),
    error = ref(""),
    fields = ref({}),
    conflict = ref(false);
  async function save(payload) {
    if (busy.value) return;
    busy.value = true;
    error.value = "";
    fields.value = {};
    conflict.value = false;
    try {
      const result = await request(
        item?.id ? "PATCH" : "POST",
        `/${resource}${item?.id ? "/" + item.id : ""}`,
        { ...payload, ...(item?.id ? { version: item.version } : {}) },
      );
      emit("saved", result);
      return result;
    } catch (e) {
      error.value = e.message;
      fields.value = e.fields || {};
      // Only a stale version is a conflict; other 409s (duplicate number, archived resort) keep their message.
      conflict.value = e.code === "version_conflict";
    } finally {
      busy.value = false;
    }
  }
  return { busy, error, fields, conflict, save };
}
