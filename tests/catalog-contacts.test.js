import test from "node:test";
import assert from "node:assert/strict";
import {
  whatsAppUrl,
  twoGisUrl,
  twoGisRouteUrl,
  twoGisPointUrl,
  parseMapView,
  formatMapView,
} from "../src/shared/lib/catalog-contacts.js";

test("public contact links accept international phones and exact HTTPS 2GIS hosts only", () => {
  assert.equal(whatsAppUrl("+77000000001"), "https://wa.me/77000000001");
  for (const value of ["", null, 77000000001, "123", "77000000001?text=bad"]) {
    assert.equal(whatsAppUrl(value), "");
  }
  for (const value of [
    "https://2gis.kz/almaty/firm/123",
    "https://2gis.com/?m=1,2",
    "https://www.2gis.kz/",
  ]) {
    assert.equal(twoGisUrl(value), value);
  }
  for (const value of [
    "",
    null,
    "https://2gis.kz.evil.test/",
    "http://2gis.kz/",
    "https://user@2gis.kz/",
    "https://2gis.kz:444/",
    "https://2gis.kz\\@evil.test/",
    "https://2gis.kz/\npath",
  ]) {
    assert.equal(twoGisUrl(value), "");
  }
});

test("demo catalog preserves both descriptions and optional contacts, including clearing", async () => {
  const { createDemoTransport } = await import("../src/app/providers/demo.js");
  const memory = () => {
    const rows = new Map();
    return {
      getItem: (key) => rows.get(key) || null,
      setItem: (key, value) => rows.set(key, value),
      removeItem: (key) => rows.delete(key),
    };
  };
  const api = createDemoTransport({
    storage: memory(),
    session: memory(),
    delay: 0,
  });
  await api("POST", "/auth/login", { accountId: "manager-altun" });
  const workspace = await api("GET", "/workspace");
  const original = workspace.resorts.find((item) => item.id === "altun");
  delete original.commissionPercent;
  delete original.accountId;
  const updated = await api("PATCH", "/resorts/altun", {
    ...original,
    descriptionAfter: "After the gallery",
    staffWhatsApp: "77000000001",
    twoGisUrl: "https://2gis.kz/almaty/firm/123",
  });
  delete updated.commissionPercent;
  delete updated.accountId;
  const visible = await api("GET", "/resorts/altun");
  assert.equal(visible.resort.descriptionAfter, "After the gallery");
  assert.equal(visible.resort.staffWhatsApp, "+77000000001");
  assert.deepEqual(visible.resort.media, original.media);
  await assert.rejects(
    api("PATCH", "/resorts/altun", {
      ...updated,
      twoGisUrl: "https://2gis.kz.evil.test/",
    }),
  );
  const cleared = await api("PATCH", "/resorts/altun", {
    ...updated,
    descriptionAfter: "",
    staffWhatsApp: "",
    twoGisUrl: "",
  });
  assert.equal(cleared.descriptionAfter, "");
  assert.equal(cleared.staffWhatsApp, "");
  assert.equal(cleared.description, original.description);
});

test("2GIS route and point links use checked coordinates only", () => {
  const kokterek = { lat: 41.3824, lng: 69.059 };
  assert.equal(twoGisRouteUrl(kokterek), "https://2gis.kz/directions/points/%7C69.059%2C41.3824");
  assert.equal(twoGisPointUrl(kokterek), "https://2gis.kz/geo/69.059%2C41.3824?m=69.059%2C41.3824%2F18");
  for (const point of [null, {}, { lat: "41", lng: "69" }, { lat: 91, lng: 0 }, { lat: 0, lng: NaN }]) {
    assert.equal(twoGisRouteUrl(point), "");
    assert.equal(twoGisPointUrl(point), "");
  }
});

test("catalog map camera survives the URL round trip and rejects junk", () => {
  const view = parseMapView(formatMapView({ lat: 41.382412345, lng: 69.059, zoom: 16.5 }));
  assert.deepEqual(view, { lat: 41.38241, lng: 69.059, zoom: 16.5 });
  for (const value of [undefined, "", "41,69", "41,69,abc", "95,69,10", "41,69,30", "41,69,-1"]) {
    assert.equal(parseMapView(value), null, String(value));
  }
});

test("demo catalog keeps a confirmed point until the marker moves", async () => {
  const { createDemoTransport } = await import("../src/app/providers/demo.js");
  const memory = () => {
    const rows = new Map();
    return {
      getItem: (key) => rows.get(key) || null,
      setItem: (key, value) => rows.set(key, value),
      removeItem: (key) => rows.delete(key),
    };
  };
  const api = createDemoTransport({ storage: memory(), session: memory(), delay: 0 });
  await api("POST", "/auth/login", { accountId: "manager-altun" });
  const original = (await api("GET", "/workspace")).resorts.find((item) => item.id === "altun");
  delete original.commissionPercent;
  delete original.accountId;
  assert.equal(Boolean(original.locationVerified), false, "demo points start approximate");
  const confirmed = await api("PATCH", "/resorts/altun", { ...original, locationVerified: true });
  assert.equal(confirmed.locationVerified, true);
  const { locationVerified, ...rest } = confirmed;
  delete rest.commissionPercent;
  delete rest.accountId;
  const renamed = await api("PATCH", "/resorts/altun", { ...rest, name: "Altyn Bulak" });
  assert.equal(renamed.locationVerified, true, "other edits keep the check");
  delete renamed.commissionPercent;
  delete renamed.accountId;
  delete renamed.locationVerified;
  const moved = await api("PATCH", "/resorts/altun", { ...renamed, lat: renamed.lat + 0.001 });
  assert.equal(moved.locationVerified, false, "a moved point needs a new check");
  assert.equal((await api("GET", "/resorts/altun")).resort.locationVerified, false);
});

test("demo booking references look like the server's and stay stable for stored bookings", async () => {
  const { demoReference } = await import("../src/app/providers/demo.js");
  const id = "cafb4807-5b32-493c-986c-8c5c3572c389";
  assert.equal(demoReference(id), demoReference(id));
  for (const value of [demoReference(id), demoReference()])
    assert.match(value, /^TYNYS-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$/);
});
