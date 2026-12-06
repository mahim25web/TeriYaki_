export class RoutingError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(
    code: string,
    status: number,
    message: string
  ) {
    super(message);
    this.name = "RoutingError";
    this.code = code;
    this.status = status;
  }
}

export type RoadRoute = { distanceMeters: number; durationSeconds: number };
type Coordinates = { latitude: number; longitude: number };

export async function requestOsrmRoute(
  origin: Coordinates,
  destination: Coordinates,
  baseUrl = "https://router.project-osrm.org",
  fetcher: typeof fetch = fetch,
  timeoutMs = 7000
): Promise<RoadRoute> {
  const coordinates = [
    `${origin.longitude},${origin.latitude}`,
    `${destination.longitude},${destination.latitude}`,
  ].join(";");
  const url = `${baseUrl.replace(/\/+$/, "")}/route/v1/driving/${coordinates}?overview=false`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let response: Response;
    try {
      response = await fetcher(url, { signal: controller.signal, cache: "no-store" });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new RoutingError("OSRM_TIMEOUT", 503, "Route calculation timed out. Please try again.");
      }
      throw new RoutingError("OSRM_UNAVAILABLE", 503, "Route service is temporarily unavailable. Please try again.");
    }
    if (!response.ok) {
      throw new RoutingError("OSRM_UNAVAILABLE", 503, "Route service is temporarily unavailable. Please try again.");
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === "AbortError")) {
        throw new RoutingError("OSRM_TIMEOUT", 503, "Route calculation timed out. Please try again.");
      }
      throw new RoutingError("OSRM_INVALID_RESPONSE", 502, "Route service returned an invalid response. Please try again.");
    }
    if (!payload || typeof payload !== "object") {
      throw new RoutingError("OSRM_INVALID_RESPONSE", 502, "Route service returned an invalid response. Please try again.");
    }
    const result = payload as { code?: unknown; routes?: unknown };
    if (result.code !== "Ok" || !Array.isArray(result.routes) || result.routes.length === 0) {
      throw new RoutingError("NO_ROUTE_FOUND", 422, "No driving route was found for this location.");
    }
    const route = result.routes[0] as { distance?: unknown; duration?: unknown };
    if (
      typeof route.distance !== "number" || !Number.isFinite(route.distance) || route.distance < 0 ||
      typeof route.duration !== "number" || !Number.isFinite(route.duration) || route.duration < 0
    ) {
      throw new RoutingError("OSRM_INVALID_RESPONSE", 502, "Route service returned invalid route details. Please try again.");
    }
    return { distanceMeters: route.distance, durationSeconds: route.duration };
  } finally {
    clearTimeout(timeout);
  }
}
