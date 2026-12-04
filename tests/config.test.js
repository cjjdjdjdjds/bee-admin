import { test } from "node:test";
import assert from "node:assert/strict";
import { readConfig, ConfigurationError } from "../server/config.js";

const runtime = {
  NODE_ENV: "production",
  DATABASE_URL: "libsql://database.example.invalid",
  DATABASE_AUTH_TOKEN: "test-db-token",
  VK_TOKEN: "test-vk-token",
};

test("production config defaults to live, accepts host PORT and legacy layero variables", () => {
  const config = readConfig({
    NODE_ENV: "production",
    URL: runtime.DATABASE_URL,
    TOKEN: runtime.DATABASE_AUTH_TOKEN,
    VK_TOKEN: runtime.VK_TOKEN,
    VK_ID: "12345",
    PORT: "8080",
  });
  assert.equal(config.demo, false);
  assert.equal(config.port, 8080);
  assert.equal(config.databaseUrl, runtime.DATABASE_URL);
  assert.equal(config.databaseAuthToken, runtime.DATABASE_AUTH_TOKEN);
  assert.equal(config.vkGroupId, "12345");
});

test("new config names override aliases and values are trimmed", () => {
  const config = readConfig({
    ...runtime,
    DATABASE_URL: ` ${runtime.DATABASE_URL} `,
    URL: "https://old.example.invalid",
    TOKEN: "old-token",
  });
  assert.equal(config.databaseUrl, runtime.DATABASE_URL);
  assert.equal(config.databaseAuthToken, runtime.DATABASE_AUTH_TOKEN);
});

test("configuration errors are explicit and never include credentials", () => {
  for (const env of [
    { ...runtime, DEMO_MODE: "enabled" },
    { ...runtime, DATABASE_URL: "" },
    { ...runtime, DATABASE_AUTH_TOKEN: "" },
    { ...runtime, VK_TOKEN: "" },
    { ...runtime, PORT: "invalid" },
    { ...runtime, PORT: "0" },
    { ...runtime, TRUST_PROXY_HOPS: "8" },
    { ...runtime, DATABASE_URL: "wrong:secret-value" },
  ]) {
    assert.throws(
      () => readConfig(env),
      (error) => {
        assert.ok(error instanceof ConfigurationError);
        assert.equal(error.code, "INVALID_CONFIGURATION");
        assert.ok(!error.message.includes("test-db-token"));
        assert.ok(!error.message.includes("test-vk-token"));
        assert.ok(!error.message.includes("secret-value"));
        return true;
      },
    );
  }
});

test("local demo remains explicit and cannot bypass production protection", () => {
  assert.equal(
    readConfig({ DEMO_MODE: "true", NODE_ENV: "development" }).demo,
    true,
  );
  const production = readConfig({ ...runtime, DEMO_MODE: "true" });
  assert.equal(production.demo, false);
  assert.equal(production.productionDemoIgnored, true);
});
