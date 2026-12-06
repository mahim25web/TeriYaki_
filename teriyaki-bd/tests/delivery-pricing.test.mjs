import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateDeliveryFee,
  isValidCoordinates,
} from "../lib/delivery-pricing.ts";
import { requestOsrmRoute } from "../lib/osrm-routing.ts";

const standardPricing = { pricePerKm: 15, minimumFee: 30, maximumDistanceKm: 15 };

test("charges the minimum fee for a 1 KM route", () => {
  assert.equal(calculateDeliveryFee(1, standardPricing), 30);
});

test("calculates a 5 KM fee with ceiling", () => {
  assert.equal(calculateDeliveryFee(4.1, { ...standardPricing, minimumFee: 0 }), 62);
  assert.equal(calculateDeliveryFee(5, standardPricing), 75);
});

test("allows a route exactly at the maximum distance", () => {
  assert.equal(calculateDeliveryFee(15, standardPricing), 225);
});

test("rejects a route beyond the maximum distance", () => {
  assert.equal(calculateDeliveryFee(15.001, standardPricing), null);
});

test("validates coordinate bounds and finite values", () => {
  assert.equal(isValidCoordinates(23.8103, 90.4125), true);
  assert.equal(isValidCoordinates(-90, 180), true);
  assert.equal(isValidCoordinates(90.001, 0), false);
  assert.equal(isValidCoordinates(0, -180.001), false);
  assert.equal(isValidCoordinates(Number.NaN, 0), false);
});

test("requests OSRM with longitude,latitude order and parses route details", async () => {
  const fetcher = async url => {
    assert.match(url, /driving\/90\.4125,23\.8103;90\.42,23\.82\?overview=false$/);
    return Response.json({ code: "Ok", routes: [{ distance: 4250, duration: 720 }] });
  };
  assert.deepEqual(
    await requestOsrmRoute(
      { latitude: 23.8103, longitude: 90.4125 },
      { latitude: 23.82, longitude: 90.42 },
      "https://osrm.test/",
      fetcher
    ),
    { distanceMeters: 4250, durationSeconds: 720 }
  );
});

test("handles OSRM unavailable, no-route, and invalid responses explicitly", async () => {
  const unavailable = async () => new Response("", { status: 503 });
  const noRoute = async () => Response.json({ code: "NoRoute", routes: [] });
  const invalid = async () => Response.json({ code: "Ok", routes: [{ distance: -1, duration: 10 }] });
  const point = { latitude: 23.8, longitude: 90.4 };
  await assert.rejects(requestOsrmRoute(point, point, "https://osrm.test", unavailable), { code: "OSRM_UNAVAILABLE" });
  await assert.rejects(requestOsrmRoute(point, point, "https://osrm.test", noRoute), { code: "NO_ROUTE_FOUND" });
  await assert.rejects(requestOsrmRoute(point, point, "https://osrm.test", invalid), { code: "OSRM_INVALID_RESPONSE" });
});

test("times out an unresponsive routing service", async () => {
  const fetcher = (_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
  });
  const point = { latitude: 23.8, longitude: 90.4 };
  await assert.rejects(requestOsrmRoute(point, point, "https://osrm.test", fetcher, 5), { code: "OSRM_TIMEOUT" });
});
