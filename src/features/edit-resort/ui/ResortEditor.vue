<script setup>
import { useI18n } from "vue-i18n";
import { computed, nextTick, reactive, ref, watch } from "vue";
import { Modal, GeoMap, MediaEditor } from "@/shared/ui";
import { useEditor } from "@/shared/api/use-editor.js";
import { useSessionStore } from "@/entities/session";
import { CatalogShowcase, ResortChips } from "@/entities/resort";
import { catalogMedia, twoGisPointUrl } from "@/shared/lib";
import { useUnsaved } from "@/shared/lib/use-unsaved.js";
const session = useSessionStore();
const { t } = useI18n();
const props = defineProps({
  item: Object,
  accounts: { type: Array, default: () => [] },
});
const emit = defineEmits(["close", "saved", "conflict"]);
const mediaBusy = ref(false),
  active = ref("title"),
  formEl = ref(null);
const form = reactive({
  media: [],
  amenities: [],
  name: "",
  category: "wellness",
  resortClass: "standard",
  checkInTime: "14:00",
  timeZone: "Asia/Almaty",
  commissionPercent: null,
  accountId: session.user?.id || "",
  city: t("staff.saryagash"),
  address: "",
  subtitle: "",
  description: "",
  descriptionAfter: "",
  staffWhatsApp: "",
  twoGisUrl: "",
  feature: t("staff.rest"),
  lat: 41.385,
  lng: 69.061,
  locationVerified: false,
  status: "draft",
  ...props.item,
  media: JSON.parse(JSON.stringify(props.item?.media || [])),
  amenities: (props.item?.amenities || []).join("\n"),
});
const { busy, error, fields, conflict, save } = useEditor("resorts", props.item, emit);
// A moved marker has to be checked again before guests see it as exact.
watch(
  () => [form.lat, form.lng],
  () => (form.locationVerified = false),
);
const { dirty, confirmLeave } = useUnsaved(() => form);
const amenityList = computed(() =>
  form.amenities.split("\n").map((v) => v.trim()).filter(Boolean),
);
const previewMedia = computed(() =>
  catalogMedia(form, "resort", t("public.illustrativeResortImage")),
);
const owners = computed(() =>
  props.accounts.filter(
    (a) =>
      ["admin", "manager"].includes(a.role) &&
      (a.status === "active" || a.id === String(form.accountId)),
  ),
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
let revealingInvalid = false;
function revealInvalid(event) {
  const block = event.target.closest("[data-block]")?.dataset.block;
  if (!block || active.value === block || revealingInvalid) return;
  event.preventDefault();
  revealingInvalid = true;
  active.value = block;
  nextTick(() => {
    event.target.reportValidity();
    revealingInvalid = false;
  });
}
async function submit() {
  if (mediaBusy.value) return;
  const payload = { ...form, amenities: amenityList.value };
  if (!session.isAdmin) {
    delete payload.commissionPercent;
    delete payload.accountId;
  } else if (payload.commissionPercent === "") payload.commissionPercent = null;
  await save(payload);
  // The workspace refreshes its stale copy so reopening the editor loads the current version.
  if (conflict.value) emit("conflict");
  await nextTick();
  const invalidGroup = formEl.value?.querySelector("[data-block] .form-error")?.closest("[data-block]");
  if (invalidGroup) active.value = invalidGroup.dataset.block;
  await nextTick();
  if (error.value)
    formEl.value?.querySelector(".form-error")?.scrollIntoView({ block: "center", behavior: "smooth" });
}
</script>
<template>
  <Modal
    :title="item ? t('staff.resortSettings') : t('staff.newResort')"
    wide
    :busy="busy || mediaBusy"
    @close="close"
    ><form ref="formEl" class="editor-form visual-editor resort-editor" @submit.prevent="submit" @invalid.capture="revealInvalid">
      <div class="visual-editor-layout">
        <section class="visual-editor-preview" :aria-label="t('staff.preview.title')">
          <p class="visual-editor-preview-label">
            <strong>{{ t("staff.preview.title") }}</strong> · {{ t("staff.preview.hint") }}
          </p>
          <div class="profile-main">
            <CatalogShowcase
              :title="form.name"
              :subtitle="`${form.city} · ${form.address}`"
              :description="form.description"
              :description-fallback="t('public.aResortDescriptionWillBeAddedSoon')"
              :description-heading="t('public.aboutTheResort')"
              :description-after="form.descriptionAfter"
              :media="previewMedia"
              :amenities="amenityList"
              :whats-app="form.staffWhatsApp"
              :two-gis="form.twoGisUrl"
              :editable="['title', 'description', 'media', 'amenities', 'contacts']"
              :active="active"
              @edit="edit"
            >
              <template #eyebrow>
                <ResortChips :category="form.category" :resort-class="form.resortClass" />
              </template>
            </CatalogShowcase>
          </div>
        </section>
        <div class="visual-editor-fields">
          <div class="resort-editor-sections" role="group" :aria-label="t('staff.preview.groups.content')">
            <button
              v-for="block in ['title', 'description', 'media', 'amenities', 'contacts', 'operations']"
              :key="block"
              type="button"
              :aria-pressed="active === block"
              @click="active = block"
            >{{ t(`staff.preview.groups.${block}`) }}</button>
          </div>
          <fieldset v-show="active === 'title'" data-block="title" class="editor-group">
            <legend>{{ t("staff.preview.groups.title") }}</legend>
            <div class="form-grid">
              <label class="span-2"
                >{{ t("staff.name") }}<input v-model="form.name" required maxlength="100" :placeholder="t('staff.resortNamePlaceholder')" />
                <small v-if="fieldError('name')" class="form-error">{{ fieldError("name") }}</small></label
              ><label
                >{{ t("staff.category")
                }}<select v-model="form.category">
                  <option value="wellness">{{ t("staff.wellness") }}</option>
                  <option value="family">{{ t("staff.family") }}</option>
                  <option value="premium">{{ t("staff.premium") }}</option>
                  <option value="nature">{{ t("staff.nature") }}</option>
                </select></label
              ><label
                >{{ t("staff.resortClass")
                }}<select v-model="form.resortClass">
                  <option value="standard">{{ t("staff.standard") }}</option>
                  <option value="comfort">{{ t("staff.comfort") }}</option>
                  <option value="premium">{{ t("staff.premium") }}</option>
                </select></label
              >
            </div>
          </fieldset>
          <fieldset v-show="active === 'description'" data-block="description" class="editor-group">
            <legend>{{ t("staff.preview.groups.description") }}</legend>
            <label
              >{{ t("staff.shortDescription") }}<input v-model="form.subtitle" maxlength="160" :placeholder="t('staff.subtitlePlaceholder')" />
              <small v-if="fieldError('subtitle')" class="form-error">{{ fieldError("subtitle") }}</small></label
            >
            <label
              >{{ t("staff.mainService") }}<input v-model="form.feature" maxlength="80" required />
              <small v-if="fieldError('feature')" class="form-error">{{ fieldError("feature") }}</small></label
            >
            <label
              >{{ t("common.catalogContent.descriptionBefore") }}<textarea v-model="form.description" rows="3" maxlength="3000"></textarea>
              <small v-if="fieldError('description')" class="form-error">{{ fieldError("description") }}</small></label
            >
            <label>
              {{ t("common.catalogContent.descriptionAfter") }}
              <textarea v-model="form.descriptionAfter" rows="3" maxlength="5000"></textarea>
              <small>{{ t("common.catalogContent.descriptionAfterHelp") }}</small>
              <small v-if="fieldError('descriptionAfter')" class="form-error">{{ fieldError("descriptionAfter") }}</small>
            </label>
          </fieldset>
          <fieldset v-show="active === 'media'" data-block="media" class="editor-group">
            <legend>{{ t("staff.preview.groups.media") }}</legend>
            <MediaEditor v-model="form.media" :resort-id="item?.id" @busy="mediaBusy = $event" />
            <small v-if="fieldError('media')" class="form-error">{{ fieldError("media") }}</small>
          </fieldset>
          <fieldset v-show="active === 'amenities'" data-block="amenities" class="editor-group">
            <legend>{{ t("staff.preview.groups.amenities") }}</legend>
            <label
              >{{ t("staff.amenitiesLines") }}<textarea v-model="form.amenities" maxlength="1500" rows="3"></textarea>
              <small v-if="fieldError('amenities')" class="form-error">{{ fieldError("amenities") }}</small>
            </label>
          </fieldset>
          <fieldset v-show="active === 'contacts'" data-block="contacts" class="editor-group">
            <legend>{{ t("staff.preview.groups.contacts") }}</legend>
            <div class="form-grid">
              <label
                >{{ t("staff.city") }}<input v-model="form.city" required maxlength="80" />
                <small v-if="fieldError('city')" class="form-error">{{ fieldError("city") }}</small></label
              ><label
                >{{ t("staff.address") }}<input v-model="form.address" required maxlength="200" :placeholder="t('staff.addressPlaceholder')" />
                <small v-if="fieldError('address')" class="form-error">{{ fieldError("address") }}</small></label
              >
            </div>
            <GeoMap editable :lat="Number(form.lat)" :lng="Number(form.lng)" @location="Object.assign(form, $event)" />
            <div class="form-grid">
              <label
                >{{ t("staff.latitude") }}<input v-model.number="form.lat" type="number" step="any" min="-90" max="90" required
              /></label>
              <label
                >{{ t("staff.longitude") }}<input v-model.number="form.lng" type="number" step="any" min="-180" max="180" required
              /></label>
            </div>
            <small v-if="fieldError('lat', 'lng')" class="form-error">{{ fieldError("lat", "lng") }}</small>
            <label class="consent"
              ><input v-model="form.locationVerified" type="checkbox" />{{ t("staff.map.verified") }}</label
            >
            <p class="field-help">
              {{ t("staff.map.verifiedHelp") }}
              <a v-if="twoGisPointUrl(form)" :href="twoGisPointUrl(form)" target="_blank" rel="noopener noreferrer">{{
                t("staff.map.checkTwoGis")
              }}</a>
            </p>
            <small v-if="fieldError('locationVerified')" class="form-error">{{ fieldError("locationVerified") }}</small>
            <label
              >{{ t("common.catalogContent.twoGisUrl") }}
              <input v-model="form.twoGisUrl" type="url" maxlength="1000" placeholder="https://2gis.kz/…" />
              <small v-if="fieldError('twoGisUrl')" class="form-error">{{ fieldError("twoGisUrl") }}</small>
            </label>
            <label
              >{{ t("common.catalogContent.staffWhatsApp") }}
              <input v-model="form.staffWhatsApp" type="tel" inputmode="tel" maxlength="16" pattern="[+]?[1-9][0-9]{7,14}" placeholder="+77770000000" />
              <small>{{ t("common.catalogContent.optionalPublicContact") }}</small>
              <small v-if="fieldError('staffWhatsApp')" class="form-error">{{ fieldError("staffWhatsApp") }}</small>
            </label>
          </fieldset>

          <fieldset v-show="active === 'operations'" data-block="operations" class="editor-group">
            <legend>{{ t("staff.basicInformation") }}</legend>
            <div class="form-grid">
              <label v-if="session.isAdmin" class="span-2"
                >{{ t("staff.directory.owner") }}
                <select v-model="form.accountId" required>
                  <option v-for="a in owners" :key="a.id" :value="a.id">{{ a.name }} · {{ a.login }}</option>
                </select>
                <small>{{ t("staff.directory.ownerHelp") }}</small>
                <small v-if="fieldError('accountId')" class="form-error">{{ fieldError("accountId") }}</small>
              </label>
              <label v-if="session.isAdmin">
                {{ t("common.checkout.commissionPercent") }}
                <input v-model="form.commissionPercent" type="number" min="0" max="100" step="0.01" />
                <small>{{ t("common.checkout.commissionHelp") }}</small>
                <small v-if="fieldError('commissionPercent')" class="form-error">{{ fieldError("commissionPercent") }}</small>
              </label>
              <label
                >{{ t("staff.checkInTime") }}<input v-model="form.checkInTime" type="time" required />
                <small v-if="fieldError('checkInTime')" class="form-error">{{ fieldError("checkInTime") }}</small></label
              >
              <label
                >{{ t("staff.timeZone")
                }}<select v-model="form.timeZone">
                  <option value="Asia/Almaty">{{ t("staff.kazakhstanTimeZone") }}</option>
                </select></label
              >
              <label
                >{{ t("staff.visibility")
                }}<select v-model="form.status">
                  <option value="draft">{{ t("staff.draft") }}</option>
                  <option value="published">{{ t("staff.published") }}</option>
                </select>
                <small v-if="fieldError('status')" class="form-error">{{ fieldError("status") }}</small></label
              >
            </div>
            <p class="field-help">{{ t("staff.publishHint") }}</p>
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
        <button class="secondary" type="button" :disabled="busy || mediaBusy" @click="close">
          {{ t("staff.cancel") }}</button
        ><button class="primary" :disabled="busy || mediaBusy || conflict">
          {{ busy ? t("staff.saving") : t("staff.saveResort") }}
        </button>
      </div>
    </form></Modal
  >
</template>
