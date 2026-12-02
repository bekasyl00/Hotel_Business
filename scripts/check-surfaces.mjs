import assert from "node:assert/strict";
import { readBuiltPages } from "./package-web.mjs";

const site = await readBuiltPages("dist/site");
const staff = await readBuiltPages("dist/staff");
const includes = (entries, name) => entries.includes(name);
for (const name of [
  "workspace",
  "analytics",
  "staff-guest",
  "login",
  "accounting",
]) {
  assert.equal(
    includes(site, name),
    false,
    `Public build includes staff page: ${name}`,
  );
  assert.equal(includes(staff, name), true, `Staff build misses: ${name}`);
}
for (const name of [
  "catalog",
  "resort-profile",
  "room-profile",
  "guest-auth",
  "guest-profile",
]) {
  assert.equal(includes(site, name), true, `Public build misses: ${name}`);
  assert.equal(
    includes(staff, name),
    false,
    `Staff build includes public page: ${name}`,
  );
}
console.log("Public/staff build boundaries verified.");
