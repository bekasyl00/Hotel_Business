<script setup>
import { useI18n } from "vue-i18n";
import { ref, watch, onMounted, onBeforeUnmount } from "vue";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { mapStyleUrl } from "@/shared/config";
import { hasCoordinates } from "@/shared/lib";

const { t, locale } = useI18n();
const props = defineProps({
  points: { type: Array, default: () => [] },
  selected: String,
  editable: Boolean,
  lat: { type: Number, default: 41.385 },
  lng: { type: Number, default: 69.061 },
  // Camera { lat, lng, zoom } read once at start, e.g. to restore the catalog map after Back.
  view: Object,
});
const emit = defineEmits(["select", "location", "view"]);
const element = ref();
// loading → ready, "partial" when some tiles failed, "failed" without WebGL or the style.
const state = ref("loading");
const has3d = ref(false),
  threeD = ref(false);
// Buildings, house numbers and street names are all drawn from this zoom.
const CLOSE_ZOOM = 17;
let map,
  styled = false,
  fitLater = false,
  markers = [];
const OVERVIEW = { padding: 70, maxZoom: 16 };

const shown = () =>
  (props.editable
    ? [
        {
          id: "location",
          name: t("staff.resortLocation"),
          label: t("staff.resortMarker"),
          lat: props.lat,
          lng: props.lng,
        },
      ]
    : props.points
  ).filter(hasCoordinates);
const bounds = (points) =>
  points.reduce((box, p) => box.extend([p.lng, p.lat]), new maplibregl.LngLatBounds());

function webgl() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

function camera() {
  const points = shown();
  const chosen = points.find((p) => p.id === props.selected) || (points.length === 1 && points[0]);
  if (!props.editable && hasCoordinates(props.view))
    return { center: [props.view.lng, props.view.lat], zoom: props.view.zoom };
  if (chosen) return { center: [chosen.lng, chosen.lat], zoom: CLOSE_ZOOM };
  if (points.length) return { bounds: bounds(points), fitBoundsOptions: OVERVIEW };
  // Points can arrive after the map, e.g. when a catalog link with ?map=1 is opened directly.
  fitLater = !props.editable;
  return { center: [props.lng, props.lat], zoom: 12 };
}

const nameLayers = () =>
  map
    .getStyle()
    .layers.filter((layer) => layer.type === "symbol" && JSON.stringify(layer.layout?.["text-field"] ?? "").includes('"name'));

// The liberty style shows Latin and Cyrillic names together; prefer the interface language.
function localize() {
  const order = { ru: ["name:ru"], kk: ["name:kk", "name:ru"], en: ["name:en", "name:latin"] }[locale.value] || [];
  const name = ["coalesce", ...order.map((key) => ["get", key]), ["get", "name"]];
  for (const layer of nameLayers()) map.setLayoutProperty(layer.id, "text-field", name);
}

function decorate() {
  localize();
  // Flat outlines at every close zoom read better in 2D than liberty's extrusions from z14.
  if (map.getLayer("building")) map.setLayerZoomRange("building", 13, 24);
  has3d.value = Boolean(map.getLayer("building-3d"));
  if (has3d.value) map.setLayoutProperty("building-3d", "visibility", threeD.value ? "visible" : "none");
  if (map.getSource("openmaptiles") && !map.getLayer("tynys-housenumber"))
    map.addLayer(
      {
        id: "tynys-housenumber",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "housenumber",
        minzoom: CLOSE_ZOOM,
        layout: {
          "text-field": ["get", "housenumber"],
          "text-font": ["Noto Sans Regular"],
          "text-size": 11,
        },
        paint: { "text-color": "#5d6158", "text-halo-color": "#ffffff", "text-halo-width": 1.2 },
      },
      // Above buildings but under named labels, so street and place names win label collisions.
      nameLayers()[0]?.id,
    );
}

function draw() {
  if (!map) return;
  // Rebuilt markers would drop keyboard focus, e.g. right after a marker is chosen.
  const focused = element.value.contains(document.activeElement) && document.activeElement.dataset.id;
  for (const marker of markers) marker.remove();
  markers = shown().map((p) => {
    const wrap = document.createElement("div");
    wrap.className = "price-marker-wrap";
    const node = document.createElement("button");
    node.type = "button";
    node.className = ["price-marker", p.id === props.selected && "selected", p.approximate && "approximate"]
      .filter(Boolean)
      .join(" ");
    node.textContent = p.approximate ? `≈ ${p.label}` : p.label;
    node.title = p.name;
    node.setAttribute(
      "aria-label",
      props.editable
        ? t("staff.resortLocation")
        : [p.name, p.label, p.approximate && t("common.map.approximateShort")].filter(Boolean).join(", "),
    );
    if (!props.editable) node.setAttribute("aria-pressed", String(p.id === props.selected));
    node.addEventListener("click", (event) => {
      // Keep the click on the marker from also counting as a click on the map below.
      event.stopPropagation();
      if (!props.editable) emit("select", p.id);
    });
    node.dataset.id = p.id;
    wrap.append(node);
    const marker = new maplibregl.Marker({
      element: wrap,
      anchor: "bottom",
      offset: [0, -6],
      draggable: props.editable,
    })
      .setLngLat([p.lng, p.lat])
      .addTo(map);
    if (props.editable) marker.on("dragend", () => place(marker.getLngLat()));
    if (focused === p.id) node.focus({ preventScroll: true });
    return marker;
  });
}

function place({ lat, lng }) {
  emit("location", { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
}

function init() {
  state.value = "loading";
  styled = false;
  if (!webgl()) {
    state.value = "failed";
    return;
  }
  map = new maplibregl.Map({
    container: element.value,
    style: mapStyleUrl,
    ...camera(),
    attributionControl: { compact: true },
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    maxPitch: 60,
  });
  map.touchZoomRotate.disableRotation();
  map.on("style.load", () => {
    styled = true;
    decorate();
  });
  map.on("load", () => {
    if (state.value === "loading") state.value = "ready";
  });
  map.on("error", () => {
    if (!map) return;
    // Without the style nothing can be drawn; later errors only leave some tiles empty.
    if (styled) state.value = "partial";
    else {
      teardown();
      state.value = "failed";
    }
  });
  map.on("moveend", () => {
    const center = map.getCenter();
    emit("view", { lat: center.lat, lng: center.lng, zoom: map.getZoom() });
  });
  if (props.editable) map.on("click", (event) => place(event.lngLat));
  draw();
}

function teardown() {
  const current = map;
  map = null;
  markers = [];
  current?.remove();
}

function retry() {
  teardown();
  init();
}

function reset() {
  const points = props.points.filter(hasCoordinates);
  if (!map || !points.length) return;
  if (points.length === 1) map.easeTo({ center: [points[0].lng, points[0].lat], zoom: CLOSE_ZOOM });
  else map.fitBounds(bounds(points), OVERVIEW);
}

function toggle3d() {
  threeD.value = !threeD.value;
  map.setLayoutProperty("building-3d", "visibility", threeD.value ? "visible" : "none");
  map.easeTo({
    pitch: threeD.value ? 55 : 0,
    bearing: threeD.value ? map.getBearing() : 0,
    zoom: threeD.value ? Math.max(map.getZoom(), 16) : map.getZoom(),
  });
  for (const handler of [map.dragRotate, map.touchPitch]) {
    if (threeD.value) handler.enable();
    else handler.disable();
  }
  if (threeD.value) map.touchZoomRotate.enableRotation();
  else map.touchZoomRotate.disableRotation();
}

let observer;
onMounted(() => {
  init();
  // MapLibre ignores the first size report, which a map started inside a closed dialog needs.
  observer = new ResizeObserver(() => map?.resize());
  observer.observe(element.value);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  teardown();
});
watch(locale, () => {
  if (map && styled) localize();
  draw();
});
watch(
  () => [props.points, props.selected, props.lat, props.lng],
  () => {
    draw();
    if (!fitLater || !map || !shown().length) return;
    fitLater = false;
    const next = camera();
    if (next.bounds) map.fitBounds(next.bounds, { ...next.fitBoundsOptions, animate: false });
    else map.jumpTo(next);
  },
  { deep: true },
);
watch(
  () => props.selected,
  () => {
    const point = props.points.find((p) => p.id === props.selected);
    if (map && !props.editable && hasCoordinates(point))
      map.easeTo({ center: [point.lng, point.lat], zoom: Math.max(map.getZoom(), CLOSE_ZOOM) });
  },
);
watch(
  () => [props.lat, props.lng],
  () => {
    if (map && props.editable && hasCoordinates(props) && !map.getBounds().contains([props.lng, props.lat]))
      map.easeTo({ center: [props.lng, props.lat] });
  },
);
defineExpose({ reset });
</script>
<template>
  <div class="geo-wrap">
    <div
      ref="element"
      class="geo-map"
      role="region"
      :aria-label="editable ? t('staff.chooseMapLocation') : t('staff.resortMap')"
    ></div>
    <div v-if="state === 'failed'" class="geo-fallback" role="status">
      <p>{{ t("common.map.unavailable") }}</p>
      <button type="button" class="secondary" @click="retry">{{ t("common.map.retry") }}</button>
      <slot name="fallback" />
    </div>
    <template v-else>
      <div v-if="state !== 'ready'" class="geo-notice" role="status">
        {{ state === "partial" ? t("staff.mapPartialError") : t("staff.loadingMap") }}
      </div>
      <div class="geo-controls">
        <button type="button" :aria-label="t('staff.zoomIn')" :title="t('staff.zoomIn')" @click="map?.zoomIn()">
          +
        </button>
        <button type="button" :aria-label="t('staff.zoomOut')" :title="t('staff.zoomOut')" @click="map?.zoomOut()">
          −
        </button>
        <button
          v-if="!editable"
          type="button"
          :aria-label="t('staff.showAllResorts')"
          :title="t('staff.showAllResorts')"
          @click="reset"
        >
          ◎
        </button>
        <button
          v-if="has3d"
          type="button"
          class="geo-3d"
          :aria-pressed="threeD"
          :aria-label="t('common.map.toggle3d')"
          :title="t('common.map.toggle3d')"
          @click="toggle3d"
        >
          3D
        </button>
      </div>
      <div v-if="editable" class="geo-tip">{{ t("staff.placeMapMarker") }}</div>
    </template>
  </div>
</template>
