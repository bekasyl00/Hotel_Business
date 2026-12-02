<script setup>
import { useI18n } from "vue-i18n";
import { computed, nextTick, reactive, ref } from "vue";
import { Modal, MediaEditor } from "@/shared/ui";
import { useEditor } from "@/shared/api/use-editor.js";
import { validatePricePeriods, placeLabel } from "@/entities/booking";
import { CatalogShowcase } from "@/entities/resort";
import { categoryNames, catalogMedia } from "@/shared/lib";
import { useUnsaved } from "@/shared/lib/use-unsaved.js";
const { t } = useI18n();
const props = defineProps({ item: Object, resortId: String, resort: Object });
const emit = defineEmits(["close", "saved", "conflict"]);
const mediaBusy = ref(false),
  active = ref(""),
  formEl = ref(null);
const form = reactive({
  media: [],
  amenities: [],
  resortId: props.resortId,
  number: "",
  category: "standard",
  title: t("staff.standard"),
  description: "",
  descriptionAfter: "",
  capacity: 2,
  area: 22,
  beds: t("staff.twinBeds"),
  price: 24000,
  status: "active",
  ...props.item,
  media: JSON.parse(JSON.stringify(props.item?.media || [])),
  pricePeriods: JSON.parse(JSON.stringify(props.item?.pricePeriods || [])),
  amenities: (props.item?.amenities || []).join("\n"),
});
const { busy, error, fields, conflict, save } = useEditor("rooms", props.item, emit);
const { dirty, confirmLeave } = useUnsaved(() => form);
const amenityList = computed(() =>
  form.amenities.split("\n").map((v) => v.trim()).filter(Boolean),
);
const previewMedia = computed(() =>
  catalogMedia(form, "room", t("public.illustrativeRoomImage")),
);
const fieldError = (...names) =>
  names.flatMap((name) => [].concat(fields.value[name] || [])).join(" ");
function close() {
  if (!busy.value && !mediaBusy.value && confirmLeave()) emit("close");
}
async function edit(block) {
  active.value = block;
  await nextTick();
  const group = formEl.value?.querySelector(`[data-block="${block}"]`);
  group?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  group?.querySelector("input,textarea,select")?.focus({ preventScroll: true });
}
async function saveRoom() {
  error.value = validatePricePeriods(form.pricePeriods);
  if (error.value || mediaBusy.value) return;
  await save({ ...form, amenities: amenityList.value });
  // The workspace refreshes its stale copy so reopening the editor loads the current version.
  if (conflict.value) emit("conflict");
  await nextTick();
  if (error.value)
    formEl.value?.querySelector(".form-error")?.scrollIntoView({ block: "center", behavior: "smooth" });
}
</script>
<template>
  <Modal
    :title="item ? t('staff.editRoom') : t('staff.addRoom')"
    wide
    :busy="busy || mediaBusy"
    @close="close"
    ><form ref="formEl" class="editor-form visual-editor" @submit.prevent="saveRoom">
      <div class="visual-editor-layout">
        <section class="visual-editor-preview" :aria-label="t('staff.preview.title')">
          <p class="visual-editor-preview-label">
            <strong>{{ t("staff.preview.title") }}</strong> · {{ t("staff.preview.hint") }}
          </p>
          <div class="profile-main">
            <CatalogShowcase
              :title="form.title"
              :subtitle="`${t('public.upTo')} ${form.capacity} ${t('public.guestsInResortProfilePage')} ${form.area} ${t('public.m')} ${form.beds}`"
              :description="form.description"
              :description-fallback="t('public.aRoomDescriptionWillBeAddedSoonKeyDetailsAndAvailableRates')"
              :description-heading="t('public.aboutThisRoom')"
              :description-after="form.descriptionAfter"
              :media="previewMedia"
              fallback="/assets/room.jpg"
              :amenities="amenityList"
              :whats-app="resort?.staffWhatsApp"
              :two-gis="resort?.twoGisUrl"
              :editable="['title', 'description', 'media', 'amenities']"
              :active="active"
              @edit="edit"
            >
              <template #eyebrow>
                <span class="eyebrow">{{ resort?.name }} · {{ categoryNames[form.category] }} · № {{ form.number }}</span>
              </template>
              <template #aside>
                <span class="profile-class">{{ categoryNames[form.category] }}</span>
              </template>
            </CatalogShowcase>
          </div>
        </section>
        <div class="visual-editor-fields">
          <h3>{{ t("staff.preview.groups.content") }}</h3>
          <fieldset data-block="title" :class="['editor-group', { active: active === 'title' }]">
            <legend>{{ t("staff.preview.groups.title") }}</legend>
            <label
              >{{ t("staff.name") }}<input v-model="form.title" required maxlength="80" :aria-invalid="!!fieldError('title')" />
              <small v-if="fieldError('title')" class="form-error">{{ fieldError("title") }}</small>
            </label>
          </fieldset>
          <fieldset data-block="description" :class="['editor-group', { active: active === 'description' }]">
            <legend>{{ t("staff.preview.groups.description") }}</legend>
            <label>
              {{ t("common.catalogContent.descriptionBefore") }}
              <textarea v-model="form.description" rows="4" maxlength="5000"></textarea>
              <small v-if="fieldError('description')" class="form-error">{{ fieldError("description") }}</small>
            </label>
            <label>
              {{ t("common.catalogContent.descriptionAfter") }}
              <textarea v-model="form.descriptionAfter" rows="3" maxlength="5000"></textarea>
              <small>{{ t("common.catalogContent.descriptionAfterHelp") }}</small>
              <small v-if="fieldError('descriptionAfter')" class="form-error">{{ fieldError("descriptionAfter") }}</small>
            </label>
          </fieldset>
          <fieldset data-block="media" :class="['editor-group', { active: active === 'media' }]">
            <legend>{{ t("staff.preview.groups.media") }}</legend>
            <MediaEditor v-model="form.media" :resort-id="resortId" @busy="mediaBusy = $event" />
            <small v-if="fieldError('media')" class="form-error">{{ fieldError("media") }}</small>
          </fieldset>
          <fieldset data-block="amenities" :class="['editor-group', { active: active === 'amenities' }]">
            <legend>{{ t("staff.preview.groups.amenities") }}</legend>
            <label
              >{{ t("staff.amenitiesLines") }}<textarea v-model="form.amenities" maxlength="1500" rows="3"></textarea>
              <small v-if="fieldError('amenities')" class="form-error">{{ fieldError("amenities") }}</small>
            </label>
            <p class="field-help">{{ t("staff.preview.roomContactsHint") }}</p>
          </fieldset>

          <h3>{{ t("staff.preview.groups.operations") }}</h3>
          <fieldset data-block="operations" class="editor-group">
            <legend>{{ t("staff.preview.groups.placesAndCapacity") }}</legend>
            <p class="field-help">{{ t("staff.physicalRoomHint") }}</p>
            <div class="form-grid">
              <label
                >{{ t("staff.roomNumber") }}<input v-model="form.number" required maxlength="20" :placeholder="t('staff.roomNumberPlaceholder')" />
                <small v-if="fieldError('number')" class="form-error">{{ fieldError("number") }}</small></label
              ><label
                >{{ t("staff.category")
                }}<select v-model="form.category" @change="form.title = categoryNames[form.category]">
                  <option v-for="(title, key) in categoryNames" :key="key" :value="key">{{ title }}</option>
                </select></label
              ><label
                >{{ t("staff.capacity") }}<input v-model.number="form.capacity" type="number" min="1" max="4" required />
                <small v-if="fieldError('capacity')" class="form-error">{{ fieldError("capacity") }}</small></label
              ><label
                >{{ t("staff.areaSquareMetres") }}<input v-model.number="form.area" type="number" min="5" max="500" step="1" required />
                <small v-if="fieldError('area')" class="form-error">{{ fieldError("area") }}</small></label
              ><label class="span-2"
                >{{ t("staff.beds") }}<input v-model="form.beds" required maxlength="120" />
                <small v-if="fieldError('beds')" class="form-error">{{ fieldError("beds") }}</small></label
              ><label
                >{{ t("staff.status")
                }}<select v-model="form.status">
                  <option value="active">{{ t("staff.active") }}</option>
                  <option value="maintenance">{{ t("staff.maintenance") }}</option>
                </select></label
              >
            </div>
            <p v-if="form.number && form.capacity >= 1" class="field-help">
              {{ t("staff.board.places") }}:
              {{
                Array.from(
                  { length: Math.min(4, Math.max(1, Number(form.capacity) || 1)) },
                  (_, i) => `${form.number}${placeLabel(i + 1)}`,
                ).join(", ")
              }}
            </p>
          </fieldset>
          <fieldset class="editor-group pricing-fields">
            <legend>{{ t("staff.preview.groups.tariffs") }}</legend>
            <label
              >{{ t("staff.nightlyPriceKzt") }}<input v-model.number="form.price" type="number" min="0" max="10000000" step="1" required />
              <small v-if="fieldError('price')" class="form-error">{{ fieldError("price") }}</small></label
            >
            <p class="field-help">{{ t("common.pricing.periodHint") }}</p>
            <div v-for="(period, index) in form.pricePeriods" :key="index" class="price-period-row">
              <label>{{ t("common.pricing.label") }}<input v-model="period.label" maxlength="80" required /></label>
              <label>{{ t("common.pricing.start") }}<input v-model="period.start" type="date" required /></label>
              <label>{{ t("common.pricing.end") }}<input v-model="period.end" type="date" :min="period.start" required /></label>
              <label
                >{{ t("staff.nightlyPriceKzt") }}<input v-model.number="period.price" type="number" min="0" max="10000000" step="1" required
              /></label>
              <button type="button" class="secondary" :disabled="busy" @click="form.pricePeriods.splice(index, 1)">
                {{ t("common.pricing.remove") }}
              </button>
            </div>
            <small v-if="fieldError('pricePeriods')" class="form-error">{{ fieldError("pricePeriods") }}</small>
            <button
              type="button"
              class="secondary"
              :disabled="busy || form.pricePeriods.length >= 60"
              @click="form.pricePeriods.push({ label: '', start: '', end: '', price: form.price })"
            >
              {{ t("common.pricing.add") }}
            </button>
          </fieldset>
        </div>
      </div>
      <p v-if="error" role="alert" class="form-error">
        {{ conflict ? t("staff.preview.state.conflict") : error }}
      </p>
      <div class="form-actions visual-editor-actions">
        <span class="visual-editor-state" role="status">{{
          t(
            busy
              ? "staff.preview.state.saving"
              : error
                ? "staff.preview.state.error"
                : dirty
                  ? "staff.preview.state.dirty"
                  : "staff.preview.state.clean",
          )
        }}</span>
        <button type="button" class="secondary" @click="close" :disabled="busy || mediaBusy">
          {{ t("staff.cancel") }}</button
        ><button class="primary" :disabled="busy || mediaBusy || conflict">
          {{ busy ? t("staff.saving") : t("staff.saveRoom") }}
        </button>
      </div>
    </form></Modal
  >
</template>
