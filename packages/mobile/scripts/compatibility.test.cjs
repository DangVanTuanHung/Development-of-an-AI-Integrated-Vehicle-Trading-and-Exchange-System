const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

function load(file, context = {}) {
  const filename = path.join(__dirname, file);
  const source = fs.readFileSync(filename, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const module = { exports: {} };
  vm.runInNewContext(outputText, { exports: module.exports, URL, ...context }, { filename });
  return module.exports;
}

function config(env, development) {
  return load("../src/config.ts", {
    __DEV__: development,
    process: { env },
    require: () => ({ expoConfig: { hostUri: "192.168.1.10:8081" } }),
  });
}

test("uses the laptop API on the LAN in local development", () => {
  const value = config({}, true);
  assert.equal(value.webOrigin, "http://192.168.1.10:5173");
  assert.equal(value.apiBase, "http://192.168.1.10:8080/api/v1");
});

test("uses the configured deployment for API requests when running Expo locally", () => {
  const value = config({ EXPO_PUBLIC_WEB_URL: "https://motionx.example" }, true);
  assert.equal(value.apiBase, "https://motionx.example/api/v1");
  assert.equal(value.webDestination("/deals"), "https://motionx.example/deals");
  assert.throws(() => value.webDestination("//other.example/deals"));
});

test("release origins reject plaintext HTTP and URLs containing credentials", () => {
  assert.throws(() => config({ EXPO_PUBLIC_API_URL: "http://example.test/api/v1" }, false));
  assert.throws(() => config({ EXPO_PUBLIC_API_URL: "https://user:pass@example.test/api/v1" }, false));
});

test("recommendations respect the vehicle budget and do not compare mileage across vehicle families", () => {
  const { recommendFromFacts } = load("../../shared-code/src/utils/comparisonInsights.ts");
  const items = [
    { publicId: "a", categoryId: 1, price: 100, mileageKm: 10 },
    { publicId: "b", categoryId: 2, price: 200, mileageKm: 5 },
  ];
  assert.equal(recommendFromFacts(items, 150, "PRICE").publicId, "a");
  assert.equal(recommendFromFacts(items, undefined, "MILEAGE").publicId, null);
});
