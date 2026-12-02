import { h } from "vue";
import { createRouter, createWebHistory } from "vue-router";
import { useSessionStore } from "@/entities/session";
import {
  appSurface,
  staffUrl,
  publicUrl,
  isMobile,
  isStaffApp,
  isDemo,
} from "@/shared/config";
import { useGuestAccountStore } from "@/entities/guest-account";
import { t } from "@/shared/i18n";
import { routes } from "#surface-routes";
import { routeLoadFailed } from "./route-errors.js";
const router = createRouter({
  history: createWebHistory(),
  scrollBehavior(to, from, savedPosition) {
    if (!savedPosition) return to.path !== from.path ? { top: 0 } : undefined;
    // Back to a list: wait (briefly) until the page is tall enough to restore the same position.
    return new Promise((resolve) => {
      const started = Date.now();
      const tick = () =>
        document.documentElement.scrollHeight >= savedPosition.top + innerHeight || Date.now() - started > 3000
          ? resolve(savedPosition)
          : requestAnimationFrame(tick);
      tick();
    });
  },
  routes: [
    ...routes,
    {
      path: "/:pathMatch(.*)*",
      component: {
        render: () =>
          h("main", { class: "work-empty" }, [
            h("h1", t("common.notFound")),
            h(
              "a",
              {
                href: isStaffApp
                  ? "/staff/overview"
                  : isMobile
                    ? "/"
                    : publicUrl,
              },
              t("common.home"),
            ),
          ]),
      },
    },
  ],
});
router.beforeEach(async (to) => {
  if (
    !isStaffApp &&
    (to.meta.guest ||
      /^\/bookings(\/|$)/.test(to.path) ||
      /^\/profile(\/|$)/.test(to.path) ||
      (isMobile && !isDemo && /^\/receipts(\/|$)/.test(to.path)))
  ) {
    const guest = useGuestAccountStore();
    try {
      await guest.restore();
    } catch {
      routeLoadFailed.value = true;
      return false;
    }
    if (!guest.authenticated)
      return { path: "/account/login", query: { next: to.fullPath } };
  }
  if (
    appSurface === "public" &&
    to.path.startsWith("/staff") &&
    /^https?:\/\//.test(staffUrl)
  ) {
    window.location.assign(staffUrl);
    return false;
  }
  if (!to.meta.staff) return;
  const session = useSessionStore();
  try {
    await session.restore();
  } catch {
    return Object.keys(to.query || {}).length
      ? { path: "/staff/login", query: { next: to.fullPath } }
      : "/staff/login";
  }
  if (!session.user)
    return Object.keys(to.query || {}).length
      ? { path: "/staff/login", query: { next: to.fullPath } }
      : "/staff/login";
  if (
    session.isAccountant &&
    ![
      "/staff/accounting",
      "/staff/bookings",
      "/staff/analytics",
      "/staff/profile",
      ...(isStaffApp ? ["/staff/more"] : []),
    ].includes(to.path)
  )
    return "/staff/accounting";
  if (to.meta.admin && !session.isAdmin) return "/staff/bookings";
  if (to.meta.documents && !["admin", "manager"].includes(session.user.role))
    return "/staff/bookings";
  if (to.meta.accounting && !session.isAdmin && !session.isAccountant)
    return "/staff/bookings";
});
router.onError(() => {
  routeLoadFailed.value = true;
});
if (typeof window !== "undefined")
  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    routeLoadFailed.value = true;
  });
export default router;
