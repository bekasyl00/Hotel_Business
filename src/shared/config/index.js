export const isDemo = import.meta.env.VITE_DATA_MODE !== "api";
export const apiBase = import.meta.env.VITE_API_BASE || "/api";
export const appSurface = import.meta.env.VITE_APP_SURFACE || "combined";
export const isMobile =
  appSurface === "mobile" || appSurface === "mobile-staff";
export const isStaffApp = appSurface === "mobile-staff";
export const isStaffSurface = appSurface === "staff" || isStaffApp;
export const staffUrl = import.meta.env.VITE_STAFF_URL || "/staff/login";
export const publicUrl = import.meta.env.VITE_PUBLIC_URL || "/";
// Vector style; override with a self-hosted or keyed style before relying on it in production.
export const mapStyleUrl =
  import.meta.env.VITE_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/liberty";
