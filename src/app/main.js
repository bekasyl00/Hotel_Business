import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";
import router from "./router.js";
import { configureTransport, createHttpTransport } from "@/shared/api";
import { isDemo, apiBase, isMobile, isStaffApp } from "@/shared/config";
import { i18n, setLocale, initialLocale } from "@/shared/i18n";
// Self-hosted variable Manrope: no third-party request, unicode-range loads only the scripts on screen.
import "@fontsource-variable/manrope";
import "./styles/catalog.css";
import "./styles/workspace.css";
import "./styles/public-profiles.css";
import "./styles/visual-theme.css";
if (isDemo) {
  const { createDemoTransport } = await import("./providers/demo.js");
  configureTransport(createDemoTransport());
} else if (isMobile) {
  const { createMobileTransport } = await import("./providers/mobile.js");
  configureTransport(
    createMobileTransport(apiBase, isStaffApp ? "staff" : "guest"),
  );
} else configureTransport(createHttpTransport(apiBase));
if (isMobile) {
  document.documentElement.classList.add("mobile-app");
  if (isStaffApp) document.documentElement.classList.add("mobile-staff-app");
  await import("./styles/mobile.css");
  const { isNative, clearReceiptCache } = await import("@/shared/native");
  if (isNative()) await clearReceiptCache();
}
await import("./styles/compact-mobile.css");
const app = createApp(App);
app.use(i18n);
// A saved language that fails to load (e.g. offline after an update) must not block the app.
await setLocale(initialLocale()).catch(() => setLocale("ru"));
app.use(createPinia());
app.use(router);
app.mount("#app");
