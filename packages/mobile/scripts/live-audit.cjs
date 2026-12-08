// Uses an isolated local QA account and never sends offers/messages to real users.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const base = process.env.MOTIONX_WEB_URL || "http://127.0.0.1:5173";
const folder = path.resolve(__dirname, "../../..", "node_modules/.cache/mobile-audit");
fs.mkdirSync(folder, { recursive: true });
const accountFile = path.join(folder, "account.json");
let token;
async function api(endpoint, options = {}) {
  const response = await fetch(base + "/api/v1" + endpoint, { ...options, headers: { Accept: "application/json", ...(options.form ? {} : { "Content-Type": "application/json" }), ...(token ? { Authorization: "Bearer " + token } : {}), ...options.headers }, body: options.form || (options.body ? JSON.stringify(options.body) : undefined), signal: AbortSignal.timeout(125000) });
  const value = await response.json();
  assert.ok(response.ok, endpoint + ": HTTP " + response.status + " " + JSON.stringify(value).slice(0, 180));
  return value;
}
(async () => {
  let account;
  if (fs.existsSync(accountFile)) account = JSON.parse(fs.readFileSync(accountFile, "utf8"));
  else {
    account = { username: "mobileqa_" + Date.now(), password: crypto.randomBytes(24).toString("hex") };
    await api("/auth/register", { method: "POST", body: { ...account, email: account.username + "@example.invalid", firstName: "Mobile", lastName: "QA" } });
    fs.writeFileSync(accountFile, JSON.stringify(account));
  }
  const session = await api("/auth/login/enhanced", { method: "POST", body: { usernameOrEmail: account.username, password: account.password } });
  token = session.token;
  const profile = await api("/auth/profile");
  fs.writeFileSync(path.join(folder, "session.json"), JSON.stringify({ token, userId: profile.userId }));
  const endpoints = ["/marketplace/categories", "/marketplace/brands", "/marketplace/models", "/marketplace/listings", "/marketplace/seller/listings", "/marketplace/favorites", "/marketplace/conversations", "/marketplace/viewing-requests", "/marketplace/exchanges", "/marketplace/offers/mine", "/marketplace/transactions/mine", "/marketplace/reports/mine", "/products", "/favorites", "/support/tickets/mine", "/notifications", "/orders", "/payments/history", "/users/" + profile.userId + "/addresses"];
  const report = [];
  for (const endpoint of endpoints) {
    await api(endpoint);
    report.push({ endpoint, status: 200 });
    console.log("PASS " + endpoint);
  }
  const categories = await api("/marketplace/categories");
  const category = categories.find(item => item.slug === "xe-may-dien") || categories[0];
  const imagePath = path.resolve(__dirname, "../../web/public/images/vehicle-categories-motionx/xe-may-dien.webp");
  const image = new Blob([fs.readFileSync(imagePath)], { type: "image/webp" });
  const visionForm = new FormData(); visionForm.append("files", image, "vehicle.webp");
  const vision = await api("/marketplace/advisor/analyze-media", { method: "POST", form: visionForm });
  report.push({ endpoint: "/marketplace/advisor/analyze-media", status: 200, visionAvailable: vision.visionAvailable, hasTitle: !!vision.title });
  console.log("PASS live media upload to recognition API; visionAvailable=" + vision.visionAvailable);
  let listing;
  try {
    listing = await api("/marketplace/listings", { method: "POST", body: { categoryId: category.id, title: "Mobile QA upload verification", description: "Tin nháp kiểm tra chức năng tải ảnh mobile, không đăng công khai.", listingType: "SALE", condition: "USED", price: 10000000, province: "QA", negotiable: false, exchangeAllowed: false } });
    const imageForm = new FormData(); imageForm.append("file", image, "vehicle.webp");
    const uploaded = await api("/marketplace/listings/" + listing.publicId + "/images", { method: "POST", form: imageForm });
    const detail = await api("/marketplace/listings/" + listing.publicId);
    assert.ok(detail.images.includes(uploaded.url));
    report.push({ endpoint: "/marketplace/listings/:id/images", status: 201, persisted: true });
    console.log("PASS create draft, upload image, and read persisted image");
  } finally {
    if (listing) await api("/marketplace/listings/" + listing.publicId + "/withdraw", { method: "POST" });
  }
  fs.writeFileSync(path.join(folder, "report.json"), JSON.stringify(report, null, 2));
  console.log("PASS local QA draft withdrawn; no real user conversations or offers changed");
})().catch(error => { console.error(error); process.exitCode = 1; });
