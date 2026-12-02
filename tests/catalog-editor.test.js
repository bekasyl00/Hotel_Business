import test from "node:test";
import assert from "node:assert/strict";
import * as Vue from "vue";
import { createRouter, createMemoryHistory, RouterView } from "vue-router";
import { useUnsaved } from "../src/shared/lib/use-unsaved.js";
import { useEditor } from "../src/shared/api/use-editor.js";
import { configureTransport, ApiError } from "../src/shared/api/index.js";

// Smallest renderer that lets real components and the real router run in Node.
function memoryRenderer() {
  const node = (type) => ({ type, props: {}, children: [], parent: null });
  return Vue.createRenderer({
    createElement: node,
    createText: node,
    createComment: node,
    insert(child, parent) {
      child.parent = parent;
      parent.children.push(child);
    },
    remove(child) {
      if (child.parent) child.parent.children = child.parent.children.filter((c) => c !== child);
    },
    parentNode: (child) => child.parent,
    nextSibling: () => null,
    setText() {},
    setElementText() {},
    patchProp() {},
  });
}

test("catalog editor guard asks before a staff section switch and only when edits exist", async () => {
  const previous = globalThis.window;
  let answer = false,
    asked = 0;
  globalThis.window = { addEventListener() {}, removeEventListener() {}, confirm: () => (asked++, answer) };
  const form = Vue.reactive({ title: "Стандарт" });
  const Page = { setup: () => (useUnsaved(() => form), () => Vue.h("div")) };
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/staff/:section", component: Page }] });
  await router.push("/staff/rooms");
  memoryRenderer().createApp({ render: () => Vue.h(RouterView) }).use(router).mount({ type: "root", children: [] });
  await router.isReady();
  try {
    await router.push("/staff/overview");
    assert.equal(asked, 0, "clean form leaves without a prompt");
    await router.push("/staff/rooms");
    form.title = "Стандарт у сада";
    await router.push("/staff/overview");
    assert.equal(asked, 1);
    assert.equal(router.currentRoute.value.params.section, "rooms", "cancel keeps the editor");
    answer = true;
    await router.push("/staff/overview");
    assert.equal(router.currentRoute.value.params.section, "overview", "confirmed discard leaves");
  } finally {
    globalThis.window = previous;
  }
});

test("editor save exposes server field errors and version conflicts without emitting saved", async () => {
  const emitted = [];
  const sent = [];
  let failure = new ApiError("Проверьте заполнение полей.", 422, { twoGisUrl: ["Укажите HTTPS-ссылку на 2gis.kz или 2gis.com."] });
  configureTransport(async (method, path, body) => {
    sent.push({ method, path, body });
    if (failure) throw failure;
    return { id: "r1", version: 4 };
  });
  const editor = useEditor("resorts", { id: "r1", version: 3 }, (...event) => emitted.push(event));
  await editor.save({ name: "Тест" });
  assert.deepEqual(editor.fields.value, { twoGisUrl: ["Укажите HTTPS-ссылку на 2gis.kz или 2gis.com."] });
  assert.equal(editor.conflict.value, false);
  failure = new ApiError("Конфликт данных: номер уже занят.", 409);
  await editor.save({ name: "Тест" });
  assert.equal(editor.conflict.value, false, "a duplicate number is not a stale version");
  assert.equal(editor.error.value, "Конфликт данных: номер уже занят.");
  failure = new ApiError("Запись уже изменена.", 409, {}, "version_conflict");
  await editor.save({ name: "Тест" });
  assert.equal(editor.conflict.value, true);
  assert.deepEqual(editor.fields.value, {});
  failure = null;
  await editor.save({ name: "Тест" });
  assert.equal(editor.error.value, "");
  assert.deepEqual(emitted, [["saved", { id: "r1", version: 4 }]]);
  assert.deepEqual(sent.map((r) => [r.method, r.path, r.body.version]), [
    ["PATCH", "/resorts/r1", 3],
    ["PATCH", "/resorts/r1", 3],
    ["PATCH", "/resorts/r1", 3],
    ["PATCH", "/resorts/r1", 3],
  ]);
});
