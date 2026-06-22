import assert from "node:assert/strict";
import test from "node:test";

import createClient, { ApitweetError } from "../index.mjs";
import { apiPath } from "../src/request.js";

test("createClient requires an API key for real requests", async () => {
  const client = createClient("");
  await assert.rejects(
    () => client.about("elonmusk"),
    (error) => {
      assert.ok(error instanceof ApitweetError);
      assert.match(error.message, /Missing API key/);
      return true;
    },
  );
});

test("search validates query input", async () => {
  const client = createClient("test-key");
  await assert.rejects(
    () => client.search({ count: 10 }),
    (error) => {
      assert.ok(error instanceof ApitweetError);
      assert.match(error.message, /requires a query/);
      return true;
    },
  );
});

test("apiPath prefixes /api for twitter routes", () => {
  assert.equal(apiPath("/twitter/users"), "/api/twitter/users");
  assert.equal(apiPath("twitter/users"), "/api/twitter/users");
  assert.equal(apiPath("/api/twitter/users"), "/api/twitter/users");
});

test("write actions require a cookie", async () => {
  const client = createClient("test-key");
  await assert.rejects(
    () => client.tweet.create({ text: "hello" }),
    (error) => {
      assert.ok(error instanceof ApitweetError);
      assert.match(error.message, /cookie is required/);
      return true;
    },
  );
});

test("module can be required as a factory function", async () => {
  const { createRequire } = await import("node:module");
  const require = createRequire(import.meta.url);
  const requiredClient = require("../index.js");

  assert.equal(typeof requiredClient, "function");
  assert.equal(typeof requiredClient("abc").search, "function");
});
