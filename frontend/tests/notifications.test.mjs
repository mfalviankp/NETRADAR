import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";

const api = "http://127.0.0.1:8000";
const socketUrl = "ws://127.0.0.1:8000/api/anomalies/ws";
const pair = (warning, critical) => ({ warning, critical });
const settings = {
  schema_version: 1,
  monitoring: { traffic_interval_seconds: 1, wifi_interval_seconds: 5, latency_interval_seconds: 10 },
  anomaly: {
    internet_latency: pair(100, 200),
    gateway_latency: pair(20, 50),
    internet_jitter: pair(30, 60),
    packet_loss: pair(5, 20),
    wifi_signal: pair(-75, -85),
    adaptive_enabled: true,
    warning_z_score: 3,
    critical_z_score: 5,
  },
  notifications: { desktop_enabled: true, warning_enabled: false, critical_enabled: true },
  storage: { retention_days: 30 },
  appearance: { theme: "dark" },
};

const emptyBaseline = {
  sample_count: 0, minimum_samples: 30, ready: false,
  mean_mbps: null, std_mbps: null, z_score: null, warning_mbps: null, critical_mbps: null,
};
const emptyFreshness = { age_seconds: null, fresh: false };
const snapshot = (engine_id, events) => ({
  engine_id,
  status: "monitoring",
  timestamp: new Date().toISOString(),
  network_generation: 0,
  wifi_connected: true,
  freshness: { wifi: emptyFreshness, traffic: emptyFreshness, latency: emptyFreshness },
  baseline: { upload: emptyBaseline, download: emptyBaseline },
  summary: { active: 0, critical: 0, warnings: 0, acknowledged: 0, recovered: 0, total_events: events.length },
  traffic_history: { download: [], upload: [] },
  active_alerts: [],
  events,
});
const event = (id, severity = "critical", kind = "opened") => ({
  id, alert_id: id, key: "fixture",
  kind, title: id, severity, message: "Synthetic test alert",
  value: null, unit: "", timestamp: new Date().toISOString(),
});

test("browser delivers only new alerts allowed by persisted settings", { timeout: 45_000 }, async (t) => {
  const frontend = await preview({
    configFile: false,
    preview: { host: "127.0.0.1", port: 0, strictPort: true },
  });
  t.after(() => frontend.close());
  const origin = "http://127.0.0.1:" + frontend.httpServer.address().port;
  const browser = await chromium.launch({ channel: process.env.NETRADAR_BROWSER_CHANNEL || undefined });
  t.after(() => browser.close());
  const context = await browser.newContext();
  const page = await context.newPage();
  await context.grantPermissions(["notifications"], { origin });
  await context.route(api + "/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    await route.fulfill(pathname === "/api/settings"
      ? { status: 200, json: settings, headers: { "Access-Control-Allow-Origin": origin } }
      : { status: 503, json: {} });
  });
  let connectAnomalies;
  const anomalySocket = new Promise((resolve) => { connectAnomalies = resolve; });
  await page.routeWebSocket("ws://127.0.0.1:8000/**", (socket) => {
    if (socket.url() === socketUrl) connectAnomalies(socket);
    else void socket.close();
  });

  // Forward to the browser's real constructor using only the ephemeral profile.
  await page.addInitScript(() => {
    const NativeNotification = window.Notification;
    window.testNotifications = [];
    window.shownNotifications = [];
    window.Notification = class extends NativeNotification {
      constructor(title, options) {
        super(title, options);
        window.testNotifications.push({ title: this.title, body: this.body });
        this.addEventListener("show", () => {
          window.shownNotifications.push(this.title);
          this.close();
        }, { once: true });
      }
    };
  });
  await page.goto(origin + "/#anomalies");
  const section = page.locator("#anomalies");
  await section.getByText("Browser Notifications", { exact: true }).waitFor();
  const socket = await anomalySocket;
  const send = async (engine, events, visibleTitle) => {
    socket.send(JSON.stringify({ type: "anomaly_snapshot", data: snapshot(engine, events) }));
    await section.getByText(visibleTitle, { exact: true }).last().waitFor();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  };
  const notifications = () => page.evaluate(() => window.testNotifications);

  const retained = event("Retained critical");
  await send("engine-1", [retained], retained.title);
  await section.getByText("Enabled", { exact: true }).first().waitFor();
  assert.deepEqual(await notifications(), []);

  const warning = event("New muted warning", "warning");
  await send("engine-1", [warning, retained], warning.title);
  assert.deepEqual(await notifications(), []);

  const critical = event("New critical escalation", "critical", "escalated");
  await send("engine-1", [critical, warning, retained], critical.title);
  assert.deepEqual(await notifications(), [{
    title: "NETRADAR - CRITICAL",
    body: "New critical escalation: Synthetic test alert",
  }]);

  await page.waitForFunction(() => window.shownNotifications.includes("NETRADAR - CRITICAL"), null, { timeout: 5000 });

  const recovered = event("Recovered event", "info", "recovered");
  await send("engine-1", [recovered, critical, warning, retained], recovered.title);
  assert.equal((await notifications()).length, 1);

  const restarted = event("Retained after engine restart");
  await send("engine-2", [restarted], restarted.title);
  assert.equal((await notifications()).length, 1);

  await context.clearPermissions();
  assert.equal(await page.evaluate(() => Notification.permission), "default");
  const withoutPermission = event("Critical without browser permission");
  await send("engine-2", [withoutPermission, restarted], withoutPermission.title);
  assert.equal((await notifications()).length, 1);
});
