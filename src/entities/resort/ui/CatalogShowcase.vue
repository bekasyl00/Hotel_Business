<script setup>
// One rendering of public catalog content: profile pages and the staff preview share it, so the preview matches what guests see.
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { MediaGallery } from "@/shared/ui";
import { whatsAppUrl, twoGisUrl } from "@/shared/lib";
const { t } = useI18n();
const props = defineProps({
  title: String,
  subtitle: String,
  description: String,
  descriptionFallback: String,
  descriptionHeading: String,
  descriptionAfter: String,
  media: { type: Array, default: () => [] },
  fallback: String,
  amenities: { type: Array, default: () => [] },
  whatsApp: String,
  twoGis: String,
  // Block names the viewer may edit: title, description, media, amenities, contacts.
  editable: { type: Array, default: () => [] },
  active: String,
});
const emit = defineEmits(["edit"]);
const whatsApp = computed(() => whatsAppUrl(props.whatsApp));
const twoGis = computed(() => twoGisUrl(props.twoGis));
const can = (block) => props.editable.includes(block);
const block = (name) =>
  can(name) && ["catalog-block", { active: props.active === name }];
function pick(name, event) {
  if (!can(name) || event.target.closest("button,a,video,input")) return;
  event.stopPropagation();
  emit("edit", name);
}
</script>
<template>
  <header :class="['profile-heading', block('title')]" @click="pick('title', $event)">
    <div>
      <slot name="eyebrow" />
      <h1>{{ title || (can("title") ? t("staff.preview.untitled") : "") }}</h1>
      <p v-if="subtitle">{{ subtitle }}</p>
      <div
        v-if="whatsApp || twoGis || can('contacts')"
        :class="['profile-contact-links', block('contacts')]"
        @click="pick('contacts', $event)"
      >
        <template v-if="editable.length">
          <span v-if="whatsApp" class="secondary button-link">{{ t("common.catalogContent.contactStaff") }}</span>
          <span v-if="twoGis" class="secondary button-link">{{ t("common.catalogContent.openTwoGis") }}</span>
          <span v-if="!whatsApp && !twoGis" class="field-help">{{ t("staff.preview.noContacts") }}</span>
        </template>
        <template v-else>
          <a v-if="whatsApp" :href="whatsApp" target="_blank" rel="noopener noreferrer" class="secondary button-link">{{ t("common.catalogContent.contactStaff") }}</a>
          <a v-if="twoGis" :href="twoGis" target="_blank" rel="noopener noreferrer" class="secondary button-link">{{ t("common.catalogContent.openTwoGis") }}</a>
        </template>
        <button v-if="can('contacts')" type="button" class="showcase-edit" @click="emit('edit', 'contacts')">{{ t("staff.preview.edit.contacts") }}</button>
      </div>
    </div>
    <slot name="aside" />
    <button v-if="can('title')" type="button" class="showcase-edit" @click="emit('edit', 'title')">{{ t("staff.preview.edit.title") }}</button>
  </header>
  <section
    id="about"
    :class="['profile-section', 'profile-introduction', block('description')]"
    @click="pick('description', $event)"
  >
    <h2>{{ descriptionHeading }}</h2>
    <p class="profile-description">{{ description || descriptionFallback }}</p>
    <button v-if="can('description')" type="button" class="showcase-edit" @click="emit('edit', 'description')">{{ t("staff.preview.edit.description") }}</button>
  </section>
  <div :class="block('media')" @click.capture="pick('media', $event)">
    <MediaGallery :media="media" :title="title" :fallback="fallback" />
    <button v-if="can('media')" type="button" class="showcase-edit" @click.stop="emit('edit', 'media')">{{ t("staff.preview.edit.media") }}</button>
  </div>
  <section
    v-if="descriptionAfter || can('description')"
    :class="['profile-section', 'profile-introduction', block('description')]"
    @click="pick('description', $event)"
  >
    <h2>{{ t("common.catalogContent.moreAboutStay") }}</h2>
    <p class="profile-description">{{ descriptionAfter || t("staff.preview.noDescriptionAfter") }}</p>
  </section>
  <section
    v-if="amenities.length || can('amenities')"
    :class="['profile-section', block('amenities')]"
    @click="pick('amenities', $event)"
  >
    <ul v-if="amenities.length" class="amenity-tags">
      <li v-for="item in amenities" :key="item">✓ {{ item }}</li>
    </ul>
    <p v-else class="field-help">{{ t("staff.preview.noAmenities") }}</p>
    <button v-if="can('amenities')" type="button" class="showcase-edit" @click="emit('edit', 'amenities')">{{ t("staff.preview.edit.amenities") }}</button>
  </section>
</template>
