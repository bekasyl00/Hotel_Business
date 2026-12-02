<script setup>
import { useI18n } from "vue-i18n";
const { t } = useI18n();
import {
  computed,
  onMounted,
  onBeforeUnmount,
  ref,
  watch,
  nextTick,
} from "vue";
import { useRoute, useRouter } from "vue-router";
import { useResortStore, ResortMapCard } from "@/entities/resort";
import { PublicHeader } from "@/widgets/public-header";
import { GeoMap, PublicImage } from "@/shared/ui";
import { catalogMedia, money, parseMapView, formatMapView } from "@/shared/lib";
import { customerNightPrice, propertyToday } from "@/entities/booking";
const catalog = useResortStore(),
  route = useRoute(),
  router = useRouter();
const text = (value, fallback) => (value ? String(value) : fallback);
const query = ref(text(route.query.q, "")),
  resortClass = ref(text(route.query.class, "all")),
  sort = ref(text(route.query.sort, "recommended")),
  category = ref(text(route.query.category, "all")),
  selected = ref(text(route.query.resort, null)),
  loading = ref(true),
  error = ref("");
const mapOpen = ref(route.query.map === "1"),
  mapDialog = ref(null),
  mapView = ref(parseMapView(route.query.at));
let mapTrigger, previousOverflow;
// Watchers also see the next route while this page unmounts; only the catalog route owns this state.
const catalogPath = route.path;
// The header categories and logo change the query from outside this page.
watch(
  () => route.query,
  (next) => {
    if (route.path !== catalogPath) return;
    category.value = text(next.category, "all");
    query.value = text(next.q, "");
    resortClass.value = text(next.class, "all");
    sort.value = text(next.sort, "recommended");
  },
);
// Filters, the open map and its camera live in the URL, so Back from a resort page restores them.
watch([query, resortClass, sort, category, selected, mapOpen, mapView], () => {
  if (route.path !== catalogPath) return;
  router
    .replace({
      query: {
        ...route.query,
        category: category.value === "all" ? undefined : category.value,
        q: query.value || undefined,
        class: resortClass.value === "all" ? undefined : resortClass.value,
        sort: sort.value === "recommended" ? undefined : sort.value,
        resort: selected.value || undefined,
        map: mapOpen.value ? "1" : undefined,
        at: mapOpen.value && mapView.value ? formatMapView(mapView.value) : undefined,
      },
    })
    // Safari rate-limits history updates during long map sessions; the URL is only a convenience.
    .catch(() => {});
});
function showMap(id = selected.value) {
  selected.value = id;
  // A fresh camera focuses the chosen resort or shows them all.
  mapView.value = null;
  mapTrigger = document.activeElement;
  mapOpen.value = true;
}
watch(
  mapOpen,
  async (open, wasOpen) => {
    if (open) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      await nextTick();
      if (mapOpen.value) mapDialog.value?.showModal();
    } else if (wasOpen) {
      document.body.style.overflow = previousOverflow || "";
      await nextTick();
      if (mapTrigger?.isConnected) mapTrigger.focus();
    }
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  if (mapOpen.value) document.body.style.overflow = previousOverflow || "";
});
const cover = (resort) =>
  catalogMedia(resort, "resort", t("public.illustrativeResortImage"))
    .find((entry) => entry.kind === "image");
const filtered = computed(() => {
  let items = catalog.resorts
    .filter(
      (r) =>
        (category.value === "all" || r.category === category.value) &&
        (resortClass.value === "all" || r.resortClass === resortClass.value) &&
        `${r.name} ${r.city} ${r.address}`
          .toLocaleLowerCase()
          .includes(query.value.toLocaleLowerCase()),
    )
    .map((r) => {
      const rooms = catalog.rooms.filter(
        (x) => x.resortId === r.id && x.status === "active",
      );
      const today = propertyToday(r.timeZone || "Asia/Almaty");
      const prices = rooms
        .map(
          (room) =>
            customerNightPrice(r, room, null, { start: today, guests: 1 })
              ?.price,
        )
        .filter((price) => price != null);
      return {
        ...r,
        price: prices.length ? Math.min(...prices) : null,
        roomCount: rooms.length,
      };
    });
  if (sort.value === "price")
    items.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  if (sort.value === "rating")
    items.sort((a, b) => (b.reviewRating ?? 0) - (a.reviewRating ?? 0));
  return items;
});
const points = computed(() =>
  filtered.value.map((r) => ({
    ...r,
    label: r.price === null ? r.name : t("public.from", [money(r.price)]),
    approximate: !r.locationVerified,
  })),
);
const chosen = computed(() =>
  filtered.value.find((r) => r.id === selected.value),
);
async function load() {
  loading.value = true;
  error.value = "";
  try {
    await catalog.loadPublic();
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}
function reset() {
  query.value = "";
  resortClass.value = "all";
  category.value = "all";
}
const storageChanged = (e) => {
  if (e.key === "tynys:workspace:v2") load();
};
onMounted(() => {
  load();
  window.addEventListener("storage", storageChanged);
});
onBeforeUnmount(() => window.removeEventListener("storage", storageChanged));
</script>
<template>
  <div class="public-site discovery-page">
    <PublicHeader />
    <main id="public-main">
      <section class="discovery-search" :aria-label="t('public.findAResort')">
        <div>
          <span class="eyebrow discovery-intro">{{
            t("public.yourBreakStartsWithAPlace")
          }}</span>
          <h1>
            <span class="discovery-desktop-title">{{
              t("public.findYourResort")
            }}</span
            ><span class="discovery-mobile-title">{{
              t("public.findAResort")
            }}</span>
          </h1>
          <p class="discovery-intro">
            {{ t("public.chooseAPlaceSelectDatesAndARoomOnItsResortPage") }}
          </p>
        </div>
        <label class="discovery-search-input"
          ><span class="sr-only">{{ t("public.cityOrResort") }}</span
          ><span aria-hidden="true">⌕</span
          ><input
            v-model="query"
            type="search"
            enterkeyhint="search"
            :placeholder="t('public.cityResortOrAddress')"
        /></label>
      </section>
      <div class="discovery-layout catalogue-grid-layout">
        <section class="discovery-results" :aria-label="t('public.resortList')">
          <div class="results-heading">
            <strong>{{
              loading && !catalog.resorts.length
                ? t("public.loading")
                : t("public.resorts", [filtered.length])
            }}</strong>
          </div>
          <div class="discovery-filters">
            <label
              ><span class="sr-only">{{ t("public.resortClass") }}</span
              ><select v-model="resortClass">
                <option value="all">{{ t("public.allClasses") }}</option>
                <option value="standard">{{ t("public.standard") }}</option>
                <option value="comfort">{{ t("public.comfort") }}</option>
                <option value="premium">{{ t("public.premium") }}</option>
              </select></label
            >
            <label
              ><span class="sr-only">{{ t("public.sortBy") }}</span
              ><select v-model="sort">
                <option value="recommended">
                  {{ t("public.recommended") }}
                </option>
                <option value="price">
                  {{ t("public.lowestPriceFirst") }}
                </option>
                <option value="rating">{{ t("public.highestRated") }}</option>
              </select></label
            >
          </div>
          <div v-if="error" class="profile-feedback" role="alert">
            <p>{{ error }}</p>
            <button class="secondary" @click="load">
              {{ t("public.retry") }}
            </button>
          </div>
          <div
            v-else-if="loading && !catalog.resorts.length"
            class="catalogue-cards"
            role="status"
            :aria-label="t('public.loadingResortsAndRooms')"
          >
            <div v-for="n in 3" :key="n" class="discovery-card skeleton-card" aria-hidden="true">
              <div class="discovery-card-image skeleton"></div>
              <div class="discovery-card-content">
                <span class="skeleton skeleton-line wide"></span>
                <span class="skeleton skeleton-line"></span>
                <span class="skeleton skeleton-line short"></span>
              </div>
            </div>
          </div>
          <div v-else-if="!filtered.length" class="profile-feedback">
            <h2>{{ t("public.nothingFound") }}</h2>
            <p>{{ t("public.tryAnotherNameOrCategory") }}</p>
            <button class="secondary" @click="reset">
              {{ t("public.resetFilters") }}
            </button>
          </div>
          <div class="catalogue-cards">
            <article
              v-for="(r, index) in filtered"
              :key="r.id"
              :class="['discovery-card', { selected: selected === r.id }]"
            >
              <RouterLink :to="`/resorts/${r.id}`" class="discovery-card-image"
                ><PublicImage
                  :src="cover(r)?.url || '/assets/resort.jpg'"
                  :alt="cover(r)?.alt || r.name"
                  :loading="index ? 'lazy' : 'eager'"
                  :fetchpriority="index ? 'auto' : 'high'"
                  width="640"
                  height="360"
                /></RouterLink
              >
              <div class="discovery-card-content">
                <div class="card-title-row">
                  <RouterLink :to="`/resorts/${r.id}`"
                    ><h2>{{ r.name }}</h2></RouterLink
                  ><span v-if="r.reviewCount" class="rating"
                    >★ {{ r.reviewRating }}</span
                  >
                </div>
                <p class="small muted">{{ r.city }} · {{ r.address }}</p>
                <p class="discovery-summary">
                  {{ r.subtitle || r.description }}
                </p>
                <div class="discovery-meta">
                  <span>{{
                    {
                      standard: t("public.standard"),
                      comfort: t("public.comfort"),
                      premium: t("public.premium"),
                    }[r.resortClass] || t("public.standard")
                  }}</span
                  ><span
                    >{{ t("public.checkinFrom") }}
                    {{ r.checkInTime || "14:00" }}</span
                  >
                </div>
                <div class="discovery-card-bottom">
                  <strong
                    >{{
                      r.price === null
                        ? t("public.roomsToBeConfirmed")
                        : t("public.from", [money(r.price)])
                    }}<small v-if="r.price !== null">
                      {{ t("common.pricing.nightToday") }}</small
                    ></strong
                  ><button
                    type="button"
                    class="catalog-card-map"
                    :aria-label="t('public.showOnTheMap', [r.name])"
                    aria-haspopup="dialog"
                    @click="showMap(r.id)"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
                      stroke="currentColor" stroke-width="1.6" stroke-linecap="round"
                      stroke-linejoin="round" aria-hidden="true" focusable="false">
                      <path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 0 1 14 0Z" />
                      <circle cx="12" cy="10" r="2.25" />
                    </svg>
                    {{ t("public.onTheMap") }}
                  </button>
                </div>
              </div>
            </article>
          </div>
          <p class="public-data-note">
            {{
              t(
                "public.thisCatalogueContainsDemoPropertiesApproximateLocationsAndIllustrativePhotosAvailabilityIs",
              )
            }}
          </p>
        </section>
      </div>
      <button
        class="floating-map-button"
        type="button"
        aria-haspopup="dialog"
        :aria-expanded="mapOpen"
        @click="showMap()"
      >
        <span aria-hidden="true">⌖</span>{{ t("public.openMap") }}
      </button>
      <Teleport to="body"
        ><dialog
          v-if="mapOpen"
          ref="mapDialog"
          class="floating-map-dialog"
          aria-labelledby="catalogue-map-title"
          @cancel.prevent="mapOpen = false"
        >
          <header>
            <div>
              <h2 id="catalogue-map-title">{{ t("public.searchMap") }}</h2>
              <p>{{ t("public.resorts", [filtered.length]) }}</p>
            </div>
            <button
              class="icon-button"
              type="button"
              :aria-label="t('public.closeMap')"
              @click="mapOpen = false"
            >
              ×
            </button>
          </header>
          <section
            class="floating-map-canvas"
            :aria-label="t('public.searchMap')"
          >
            <GeoMap
              :points="points"
              :selected="selected"
              :view="mapView"
              @select="selected = $event"
              @view="mapView = $event"
            >
              <template #fallback>
                <ul class="geo-fallback-list">
                  <li v-for="r in filtered" :key="r.id">
                    <ResortMapCard :resort="r" />
                  </li>
                </ul>
              </template>
            </GeoMap>
            <div v-if="chosen" class="map-selection">
              <button
                class="icon-button"
                :aria-label="t('public.closeMapCard')"
                @click="selected = null"
              >
                ×</button
              >
              <ResortMapCard :resort="chosen" />
            </div>
            <div v-else class="discovery-map-label">
              {{ t("public.selectAResortOnTheMap") }}
            </div>
          </section>
        </dialog></Teleport
      >
    </main>
  </div>
</template>

<style scoped>
.catalog-card-map {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  gap: 8px;
  min-height: 44px;
  padding: 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--green-dark);
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
}
@media (hover: hover) {
  .catalog-card-map:hover {
    background: #e8ebde;
  }
}
</style>
