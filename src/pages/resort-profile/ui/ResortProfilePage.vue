<script setup>
import { useI18n } from "vue-i18n";
const { t } = useI18n();
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { PublicHeader } from "@/widgets/public-header";
import { CatalogShowcase, ResortChips } from "@/entities/resort";
import { AvailabilityCalendar } from "@/widgets/availability-calendar";
import {
  dateAfter,
  useAvailability,
  nightsBetween,
  customerNightPrice,
  CustomerNightPrice,
  customerQuote,
  quoteStay,
} from "@/entities/booking";
import { GeoMap, PublicImage, ShareLink } from "@/shared/ui";
import { request } from "@/shared/api";
import { isDemo } from "@/shared/config";
import {
  money,
  dateLabel,
  categoryNames,
  twoGisUrl,
  twoGisSearchUrl,
  twoGisRouteUrl,
  catalogMedia,
} from "@/shared/lib";
const route = useRoute(),
  router = useRouter();
const data = ref(null),
  loading = ref(true),
  error = ref(""),
  roomClass = ref(["standard", "comfort", "suite"].includes(route.query.class) ? route.query.class : "all");
const dates = reactive({
  start: String(route.query.start || dateAfter(7)),
  end: String(route.query.end || dateAfter(10)),
  guests: Number(route.query.guests) || 2,
});
const {
  roomIds,
  searching,
  searchError,
  checkDates,
  selectCalendarDates,
  invalidate: invalidateAvailability,
} = useAvailability(dates);
const available = roomIds;
// Chosen dates, guests and class stay in the URL, so Back from a room page and shared links keep them.
const profilePath = route.path;
watch([() => dates.start, () => dates.end, () => dates.guests, roomClass], () => {
  if (route.path !== profilePath) return;
  router
    .replace({
      query: {
        ...route.query,
        start: dates.start,
        end: dates.end,
        guests: String(dates.guests),
        class: roomClass.value === "all" ? undefined : roomClass.value,
      },
    })
    .catch(() => {});
});
const resort = computed(() => data.value?.resort);
const resortMedia = computed(() =>
  resort.value ? catalogMedia(resort.value, "resort", t("public.illustrativeResortImage")) : [],
);
const rooms = computed(() =>
  (data.value?.rooms || [])
    .filter(
      (room) =>
        room.status === "active" &&
        (roomClass.value === "all" || room.category === roomClass.value) &&
        (available.value === null || available.value.includes(room.id)),
    )
    .map((room) => ({
      ...room,
      displayPrice: customerQuote(resort.value, quoteStay(room, null, dates)),
      arrivalPrice: customerNightPrice(resort.value, room, null, dates),
    })),
);
const reviews = computed(() => data.value?.reviews || []);
const rating = computed(() =>
  reviews.value.length
    ? (
        reviews.value.reduce((sum, r) => sum + Number(r.rating), 0) /
        reviews.value.length
      ).toFixed(1)
    : null,
);
const point = computed(() =>
  resort.value
    ? [{ ...resort.value, label: resort.value.name, approximate: !resort.value.locationVerified }]
    : [],
);
// The map library is about 1 MB, so it starts only when the location section is about to be seen.
const locationSection = ref(null),
  mapNear = ref(false);
let mapObserver;
watch(locationSection, (section) => {
  mapObserver?.disconnect();
  if (!section || mapNear.value) return;
  mapObserver = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      mapNear.value = true;
      mapObserver.disconnect();
    },
    { rootMargin: "400px" },
  );
  mapObserver.observe(section);
});
onBeforeUnmount(() => mapObserver?.disconnect());
let generation = 0;
async function load() {
  const run = ++generation;
  invalidateAvailability();
  loading.value = true;
  error.value = "";
  data.value = null;
  try {
    const result = await request(
      "GET",
      `/resorts/${encodeURIComponent(route.params.id)}`,
    );
    if (run === generation) data.value = result;
  } catch (e) {
    if (run === generation)
      error.value =
        e.status === 404
          ? t("public.thisResortWasNotFoundOrIsNoLongerPublished")
          : e.message;
  } finally {
    if (run === generation) loading.value = false;
  }
}
// The room page checks availability itself, so the chosen dates always travel with the link.
const roomLink = (room) => ({ path: `/rooms/${room.id}`, query: { ...dates } });
watch(() => route.params.id, load, { immediate: true });
</script>
<template>
  <div class="public-site">
    <PublicHeader />
    <main id="public-main" class="profile-main">
      <RouterLink class="profile-back" to="/">{{
        t("public.allResorts")
      }}</RouterLink>
      <div v-if="loading" class="profile-feedback" role="status">
        {{ t("public.loadingResort") }}
      </div>
      <div v-else-if="error" class="profile-feedback" role="alert">
        <h1>{{ t("public.unableToOpenResort") }}</h1>
        <p>{{ error }}</p>
        <button class="secondary" @click="load">{{ t("public.retry") }}</button>
      </div>
      <template v-else-if="resort">
        <CatalogShowcase
          :title="resort.name"
          :subtitle="`${resort.city} · ${resort.address}`"
          :description="resort.description"
          :description-fallback="t('public.aResortDescriptionWillBeAddedSoon')"
          :description-heading="t('public.aboutTheResort')"
          :description-after="resort.descriptionAfter"
          :media="resortMedia"
          :amenities="resort.amenities"
          :whats-app="resort.staffWhatsApp"
          :two-gis="resort.twoGisUrl"
        >
          <template #eyebrow>
            <ResortChips :category="resort.category" :resort-class="resort.resortClass" />
          </template>
          <template #aside>
            <div class="resort-heading-actions">
              <a v-if="rating" class="profile-rating" href="#reviews">
                <strong>★ {{ rating }}</strong>
                <span>{{ t("public.reviews") }} {{ reviews.length }}</span>
              </a>
              <a v-else class="small" href="#reviews">{{ t("public.noReviewsYet") }}</a>
              <ShareLink :path="`/resorts/${resort.id}`" :title="resort.name" />
            </div>
          </template>
        </CatalogShowcase>
        <nav
          class="profile-section-nav"
          :aria-label="t('public.resortPageSections')"
        >
          <a href="#about">{{ t("public.aboutTheResort") }}</a
          ><a href="#rooms">{{ t("public.roomsAndDates") }}</a
          ><a href="#reviews">{{ t("public.reviewsInResortProfilePage") }}</a
          ><a href="#location">{{ t("public.onTheMapInResortProfilePage") }}</a>
        </nav>
        <div class="profile-columns">
          <div class="profile-content">
            <section class="profile-section">
              <dl class="checkin-facts">
                <div>
                  <dt>{{ t("public.checkin") }}</dt>
                  <dd>
                    {{ resort.checkInTime || "14:00" }}
                  </dd>
                </div>
                <div v-if="resort.checkOutTime">
                  <dt>{{ t("public.checkout") }}</dt>
                  <dd>{{ resort.checkOutTime }}</dd>
                </div>
              </dl>
            </section>
            <section id="rooms" class="profile-section">
              <div class="section-title-row">
                <div>
                  <h2>{{ t("public.chooseDatesAndARoom") }}</h2>
                </div>
                <label
                  ><span class="sr-only">{{ t("public.roomCategory") }}</span
                  ><select v-model="roomClass">
                    <option value="all">{{ t("public.allRooms") }}</option>
                    <option value="standard">{{ t("public.standard") }}</option>
                    <option value="comfort">{{ t("public.comfort") }}</option>
                    <option value="suite">{{ t("public.suite") }}</option>
                  </select></label
                >
              </div>
              <div :class="{ 'stay-date-panel': roomClass !== 'all' }">
              <AvailabilityCalendar
                :resort-id="resort.id"
                :category="roomClass"
                :guests="dates.guests"
                :time-zone="resort.timeZone"
                :start="dates.start"
                :end="dates.end"
                @select="selectCalendarDates"
              />
              <form class="stay-date-form" @submit.prevent="checkDates">
                <label
                  >{{ t("public.checkin")
                  }}<input
                    v-model="dates.start"
                    type="date"
                    :min="dateAfter()"
                    required /></label
                ><label
                  >{{ t("public.checkout")
                  }}<input
                    v-model="dates.end"
                    type="date"
                    :min="dates.start"
                    required /></label
                ><label
                  >{{ t("public.guests")
                  }}<input
                    v-model.number="dates.guests"
                    type="number"
                    min="1"
                    max="4"
                    required /></label
                ><button class="primary" :disabled="searching">
                  {{ searching ? t("public.checking") : t("public.findRooms") }}
                </button>
              </form>
              </div>
              <p v-if="searchError" class="form-error" role="alert">
                {{ searchError }}
              </p>
              <p class="field-help" role="status">
                {{
                  available === null
                    ? t("public.chooseDatesToCheckAvailableRooms")
                    : t("public.availableForYourDatesNights", [
                        rooms.length,
                        nightsBetween(dates.start, dates.end),
                      ])
                }}
              </p>
              <div v-if="!rooms.length" class="profile-feedback">
                <h3>
                  {{
                    available === null
                      ? t("public.roomsAreNotPublishedYet")
                      : t("public.noRoomsAvailableForTheseDates")
                  }}
                </h3>
                <p>
                  {{
                    available === null
                      ? t("public.returnToTheCatalogueToChooseAnotherResort")
                      : t("public.changeTheDatesGuestCountOrCategory")
                  }}
                </p>
              </div>
              <article
                v-for="room in rooms"
                :key="room.id"
                class="profile-room-card"
              >
                <RouterLink :to="roomLink(room)"
                  ><PublicImage
                    :src="
                      catalogMedia(room, 'room', t('public.illustrativeRoomImage')).find((m) => m.kind === 'image')?.url ||
                      '/assets/room.jpg'
                    "
                    :alt="
                      room.media?.length
                        ? room.title
                        : t('public.illustrativeRoomImage')
                    "
                    loading="lazy"
                /></RouterLink>
                <div>
                  <span class="eyebrow"
                    >{{ categoryNames[room.category] }} · №
                    {{ room.number }}</span
                  ><RouterLink :to="roomLink(room)"
                    ><h3>{{ room.title }}</h3></RouterLink
                  >
                  <p class="small muted">
                    {{ t("public.upTo") }} {{ room.capacity }}
                    {{ t("public.guestsInResortProfilePage") }} {{ room.area }}
                    {{ t("public.m") }} {{ room.beds }}
                    ·
                    {{
                      t("public.calendar.bookedPlaces", {
                        guests: Math.min(dates.guests, room.capacity),
                        capacity: room.capacity,
                      })
                    }}
                  </p>
                  <p class="room-description-preview">
                    {{
                      room.description ||
                      t("public.roomDetailsAmenitiesAndRatesAreOnTheRoomPage")
                    }}
                  </p>
                  <div class="profile-room-footer">
                    <CustomerNightPrice :price="room.arrivalPrice" /><RouterLink
                      class="secondary button-link"
                      :to="roomLink(room)"
                      >{{ t("public.chooseRoom") }}</RouterLink
                    >
                  </div>
                  <p v-if="room.displayPrice" class="field-help">
                    {{
                      t("common.pricing.selectedStayTotal", {
                        nights: room.displayPrice.nights,
                        total: money(room.displayPrice.total),
                      })
                    }}
                  </p>
                </div>
              </article>
            </section>
            <section id="reviews" class="profile-section">
              <div class="section-title-row">
                <h2>{{ t("public.guestReviews") }}</h2>
                <span v-if="rating" class="rating">★ {{ rating }}</span>
              </div>
              <p class="field-help">
                {{
                  t("public.leaveAReviewInMyBookingsAfterYourStayIsComplete")
                }}
              </p>
              <div v-if="!reviews.length" class="profile-feedback">
                <h3>{{ t("public.thisPlaceHasNoReviewsYet") }}</h3>
                <p>
                  {{ t("public.shareYourExperienceAndPhotosAfterYourStay") }}
                </p>
              </div>
              <article
                v-for="review in reviews"
                :key="review.id"
                class="public-review"
              >
                <div class="review-heading">
                  <strong>{{ t("public.resortGuest") }}</strong
                  ><span class="rating"
                    >{{ "★".repeat(review.rating)
                    }}<span class="sr-only">
                      {{ review.rating }} {{ t("public.outOf5") }}</span
                    ></span
                  >
                </div>
                <p class="small muted">
                  {{ dateLabel(review.createdAt)
                  }}<span v-if="review.verifiedStay">
                    {{ t("public.verifiedStay") }}</span
                  >
                </p>
                <p class="review-text">{{ review.text }}</p>
                <div v-if="review.photos?.length" class="review-photos">
                  <a
                    v-for="photo in review.photos"
                    :key="photo"
                    :href="photo"
                    target="_blank"
                    rel="noopener noreferrer"
                    :aria-label="t('public.openReviewPhoto')"
                    ><img
                      :src="photo"
                      :alt="t('public.guestReviewPhoto')"
                      loading="lazy"
                  /></a>
                </div>
                <div v-if="review.reply" class="review-reply">
                  <strong>{{ t("public.resortResponse") }}</strong>
                  <p>{{ review.reply }}</p>
                </div>
              </article>
            </section>
            <section id="location" ref="locationSection" class="profile-section resort-location">
              <h2>{{ t("public.location") }}</h2>
              <p class="resort-location-address">{{ resort.address }}</p>
              <p v-if="!resort.locationVerified" class="field-help map-approximate">
                {{ t("common.map.approximate") }}
              </p>
              <div class="profile-contact-links">
                <a
                  v-if="twoGisRouteUrl(resort)"
                  :href="twoGisRouteUrl(resort)"
                  class="primary button-link"
                  target="_blank"
                  rel="noopener noreferrer"
                >{{ t("common.map.route") }}</a>
                <a
                  :href="twoGisUrl(resort.twoGisUrl) || twoGisSearchUrl(resort)"
                  class="secondary button-link"
                  target="_blank"
                  rel="noopener noreferrer"
                >{{ t(twoGisUrl(resort.twoGisUrl) ? "common.catalogContent.openTwoGis" : "public.findTwoGis") }}</a>
              </div>
              <div class="profile-location">
                <GeoMap v-if="mapNear" :points="point" :selected="resort.id" :lat="resort.lat" :lng="resort.lng" />
              </div>
            </section>
          </div>
          <aside class="profile-aside">
            <div class="stay-summary">
              <span class="eyebrow">{{ t("public.aPeacefulBreak") }}</span>
              <h2>{{ t("public.startWithYourPlace") }}</h2>
              <p>
                {{
                  t(
                    "public.chooseDatesAndSendARequestTheManagerWillConfirmYourRoom",
                  )
                }}
              </p>
              <a class="primary button-link" href="#rooms">{{
                t("public.chooseARoom")
              }}</a>
              <div class="policy-summary">
                <h3>{{ t("public.cancellationPolicy") }}</h3>
                <p>
                  {{ t("public.beforeCheckinAt") }}
                  {{ resort.checkInTime || "14:00" }}:
                </p>
                <ul>
                  <li>{{ t("public.48HoursOrMore100Refund") }}</li>
                  <li>{{ t("public.24To48Hours70Refund") }}</li>
                  <li>{{ t("public.lessThan24HoursNoRefund") }}</li>
                </ul>
                <p v-if="isDemo" class="small muted">
                  {{
                    t("public.paymentsAndRefundsCurrentlyWorkInDemoModeOnly")
                  }}
                </p>
                <p v-else class="small muted">
                  {{ t("public.refundOnlineAmountOnly") }}
                </p>
              </div>
            </div>
          </aside>
        </div>
        <p class="public-data-note">
          {{ t("public.pricesAndLocationsAreIllustrativePhotosMayBeExamples") }}
        </p>
      </template>
    </main>
  </div>
</template>
