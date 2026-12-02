import { createI18n } from "vue-i18n";
import ruCommon from "./locales/ru/common.json" with { type: "json" };
import ruAuth from "./locales/ru/auth.json" with { type: "json" };
import ruPublic from "./locales/ru/public.json" with { type: "json" };
import ruStaff from "./locales/ru/staff.json" with { type: "json" };
import ruDocuments from "./locales/ru/documents.json" with { type: "json" };

export const languages = [
  { value: "ru", label: "Русский" },
  { value: "kk", label: "Қазақша" },
  { value: "en", label: "English" },
];
const key = "tynys:locale:v1";
const valid = (value) => languages.some((language) => language.value === value);
export function initialLocale() {
  try {
    const saved = globalThis.localStorage?.getItem(key);
    if (valid(saved)) return saved;
  } catch {}
  return "ru";
}
export const i18n = createI18n({
  legacy: false,
  locale: "ru",
  fallbackLocale: "ru",
  messages: {
    ru: {
      common: ruCommon,
      auth: ruAuth,
      public: ruPublic,
      staff: ruStaff,
      documents: ruDocuments,
    },
  },
});
// Only Russian (the fallback) ships in the entry chunk; other languages load when chosen.
const bundles = {
  kk: () =>
    Promise.all([
      import("./locales/kk/common.json", { with: { type: "json" } }),
      import("./locales/kk/auth.json", { with: { type: "json" } }),
      import("./locales/kk/public.json", { with: { type: "json" } }),
      import("./locales/kk/staff.json", { with: { type: "json" } }),
      import("./locales/kk/documents.json", { with: { type: "json" } }),
    ]),
  en: () =>
    Promise.all([
      import("./locales/en/common.json", { with: { type: "json" } }),
      import("./locales/en/auth.json", { with: { type: "json" } }),
      import("./locales/en/public.json", { with: { type: "json" } }),
      import("./locales/en/staff.json", { with: { type: "json" } }),
      import("./locales/en/documents.json", { with: { type: "json" } }),
    ]),
};
export async function loadLocale(value) {
  if (!valid(value) || i18n.global.availableLocales.includes(value)) return;
  const [common, auth, publicMessages, staff, documents] = (
    await bundles[value]()
  ).map((module) => module.default);
  i18n.global.setLocaleMessage(value, {
    common,
    auth,
    public: publicMessages,
    staff,
    documents,
  });
}
export const t = (...args) => i18n.global.t(...args);
export const getLocale = () => i18n.global.locale.value;
export const localeTag = () =>
  ({ ru: "ru-KZ", kk: "kk-KZ", en: "en-GB" })[getLocale()];
export async function setLocale(value) {
  if (!valid(value)) return false;
  await loadLocale(value);
  i18n.global.locale.value = value;
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {}
  syncDocumentLanguage();
  return true;
}
export function syncDocumentLanguage() {
  if (typeof document === "undefined") return;
  document.documentElement.lang = getLocale();
  document.title = t("common.appName");
}
