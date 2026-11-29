<script setup>
import { computed, ref, watch, onBeforeUnmount } from "vue";
import { useI18n } from "vue-i18n";
import { request } from "@/shared/api";
import { isDemo } from "@/shared/config";
import { DocumentFiles } from "@/shared/ui";
const props = defineProps({
  bookingId: { type: String, required: true },
  completed: Boolean,
  revision: { type: Number, default: 0 },
  manage: Boolean,
  blocked: Boolean,
});
const emit = defineEmits(["busy", "saved"]);
const { t } = useI18n();
const documents = ref([]),
  error = ref(""),
  loading = ref(false),
  busy = ref(false),
  notice = ref("");
const changed = ref({});
const showWithdrawn = ref(false);
const withdrawn = computed(() =>
  documents.value.filter((doc) => doc.state === "voided"),
);
const visibleDocuments = computed(() =>
  showWithdrawn.value
    ? documents.value
    : documents.value.filter((doc) => doc.state !== "voided"),
);
let generation = 0;
function saveAttachment(doc, form) {
  const data = new FormData(form);
  const file = data.get("file");
  if (!file?.name) data.delete("file");
  else if (!file.size || file.size > 4_000_000) {
    error.value = t("common.staffDocuments.fileLimit");
    return;
  }
  data.set("version", String(doc.version));
  const replace = doc.state === "released";
  return mutate(
    `/accounting/documents/${encodeURIComponent(doc.id)}/${replace ? "replace" : "attachment"}`,
    data,
    replace,
    doc.id,
  );
}
async function load() {
  const run = ++generation,
    id = props.bookingId;
  documents.value = [];
  changed.value = {};
  showWithdrawn.value = false;
  error.value = "";
  loading.value = true;
  try {
    if (!isDemo) {
      const result = await request(
        "GET",
        `/bookings/${encodeURIComponent(id)}/documents`,
      );
      if (run === generation) documents.value = result;
    }
  } catch (e) {
    if (run === generation) error.value = e.message;
  } finally {
    if (run === generation) loading.value = false;
  }
}
async function mutate(path, body, released = false, previousId = null) {
  if (busy.value || props.blocked || !props.manage) return;
  const run = generation;
  busy.value = true;
  emit("busy", true);
  error.value = "";
  notice.value = "";
  try {
    const saved = await request("POST", path, body);
    if (run !== generation) return;
    const index = documents.value.findIndex(
      (doc) => doc.id === (previousId || saved.id),
    );
    if (index < 0) documents.value.unshift(saved);
    else documents.value[index] = saved;
    delete changed.value[previousId || saved.id];
    notice.value = t(
      released ? "common.staffDocuments.sent" : "common.staffDocuments.saved",
    );
    emit("saved");
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
    emit("busy", false);
  }
}
function create(kind) {
  return mutate("/accounting/documents", { bookingId: props.bookingId, kind });
}
function action(doc, name) {
  if (
    name === "void" &&
    !window.confirm(t("common.staffDocuments.confirmVoid"))
  )
    return;
  return mutate(
    `/accounting/documents/${encodeURIComponent(doc.id)}/${name}`,
    { version: doc.version },
    name === "release",
  );
}
watch(() => [props.bookingId, props.revision, props.completed], load, {
  immediate: true,
});
onBeforeUnmount(() => {
  generation++;
  emit("busy", false);
});
</script>
<template>
  <section class="booking-documents" :aria-busy="loading || busy">
    <h3>{{ t("common.accounting.documents") }}</h3>
    <p>{{ t("common.accounting.staffDocumentsHint") }}</p>
    <p v-if="isDemo" class="field-help">
      {{ t("common.accounting.demoHint") }}
    </p>
    <template v-else>
      <p v-if="!completed" class="document-prerequisite">
        {{ t("common.staffDocuments.checkoutRequired") }}
      </p>
      <p v-else class="field-help">
        {{ t("common.staffDocuments.releaseRequirements") }}
      </p>
      <p v-if="blocked" class="document-prerequisite">
        {{ t("common.staffDocuments.saveGuestsFirst") }}
      </p>
      <div v-if="manage" class="document-actions">
        <button
          v-for="kind in ['act', 'invoice', 'cash_order', 'custom']"
          :key="kind"
          class="secondary"
          :disabled="busy || loading || blocked"
          @click="create(kind)"
        >
          {{
            t("common.staffDocuments.prepareKind", {
              kind: t(`common.accounting.kinds.${kind}`),
            })
          }}
        </button>
      </div>
      <p v-if="loading" role="status">
        {{ t("common.staffDocuments.loading") }}
      </p>
      <p v-if="error" role="alert" class="form-error">{{ error }}</p>
      <p v-if="notice" role="status" class="document-notice">{{ notice }}</p>
      <p v-if="!loading && !error && !documents.length">
        {{ t("common.accounting.staffDocumentsEmpty") }}
      </p>
      <button
        v-if="withdrawn.length"
        type="button"
        class="text-button"
        :aria-expanded="showWithdrawn"
        @click="showWithdrawn = !showWithdrawn"
      >
        {{
          t("common.staffDocuments.withdrawnFiles", { count: withdrawn.length })
        }}
      </button>
      <article
        v-for="doc in visibleDocuments"
        :key="`${doc.id}-${doc.version}`"
      >
        <header>
          <h4>
            {{ doc.title || t(`common.accounting.kinds.${doc.kind}`) }} ·
            {{ doc.number }}
          </h4>
          <span :class="['document-state', doc.state]">{{
            t(
              doc.state === "draft"
                ? "common.staffDocuments.notSent"
                : `common.accounting.states.${doc.state}`,
            )
          }}</span>
        </header>
        <p v-if="doc.kind !== 'custom' && doc.state === 'draft'">
          {{ t("common.staffDocuments.reviewTemplate") }}
        </p>
        <DocumentFiles
          v-if="
            doc.kind !== 'custom' &&
            (!doc.attachmentName || doc.state === 'draft')
          "
          :path="`/bookings/${bookingId}/documents/${doc.id}`"
          :number="doc.number"
        />
        <DocumentFiles
          v-if="doc.attachmentName"
          :path="`/bookings/${bookingId}/documents/${doc.id}`"
          :number="doc.number"
          :attachment="doc.attachmentName"
        />
        <form
          v-if="manage && doc.state !== 'voided'"
          class="editor-form"
          @input="changed[doc.id] = true"
          @submit.prevent="saveAttachment(doc, $event.currentTarget)"
        >
          <label
            >{{ t("common.staffDocuments.fileTitle") }}
            <input
              name="title"
              maxlength="160"
              :defaultValue.prop="doc.title"
              :placeholder="t(`common.accounting.kinds.${doc.kind}`)"
            />
          </label>
          <label
            >{{ t("common.staffDocuments.attachFile") }}
            <input name="file" type="file" @change="changed[doc.id] = true" />
          </label>
          <button
            class="secondary"
            :disabled="
              busy || blocked || (!changed[doc.id] && doc.state !== 'released')
            "
          >
            {{
              t(
                doc.state === "released"
                  ? "common.staffDocuments.replaceFile"
                  : "common.staffDocuments.saveFile",
              )
            }}
          </button>
        </form>
        <p v-if="doc.kind === 'cash_order'" class="field-help">
          {{ t("common.staffDocuments.cashDraft") }}
        </p>
        <div v-if="manage" class="document-actions">
          <button
            v-if="doc.state === 'draft' && doc.kind !== 'custom'"
            class="secondary"
            :disabled="busy || blocked"
            @click="action(doc, 'refresh')"
          >
            {{ t("common.accounting.refresh") }}
          </button>
          <button
            v-if="doc.state === 'draft' && doc.kind !== 'cash_order'"
            class="primary"
            :disabled="
              busy ||
              blocked ||
              !completed ||
              changed[doc.id] ||
              (doc.kind === 'custom' && !doc.attachmentName)
            "
            @click="action(doc, 'release')"
          >
            {{ t("common.accounting.release") }}
          </button>
          <button
            v-if="doc.state !== 'voided'"
            class="text-button danger"
            :disabled="busy || blocked"
            @click="action(doc, 'void')"
          >
            {{ t("common.staffDocuments.deleteFile") }}
          </button>
        </div>
      </article>
    </template>
  </section>
</template>
<style scoped>
.booking-documents {
  border-top: 1px solid #dde5dc;
  margin-top: 24px;
  padding-top: 16px;
}
article {
  border: 1px solid #dde5dc;
  border-radius: 12px;
  padding: 16px;
  margin-top: 12px;
}
header,
.document-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
header {
  justify-content: space-between;
}
h4 {
  margin: 0;
}
p {
  color: var(--muted);
}
.document-actions {
  margin-top: 12px;
}
.document-actions button {
  min-height: 44px;
  padding: 10px 14px;
  font-size: 0.875rem;
}
.document-state {
  border-radius: 20px;
  background: #f1f3ed;
  padding: 6px 10px;
  font-size: 0.8rem;
}
.document-state.released {
  background: #e3f4e9;
  color: #245e4e;
}
.document-prerequisite {
  padding: 12px;
  background: #fff6e7;
  border-radius: 10px;
}
.document-notice {
  color: #245e4e;
}
</style>
