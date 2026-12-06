export type DeliveryPricing = {
  pricePerKm: number;
  minimumFee: number;
  maximumDistanceKm: number;
};

export function isValidCoordinates(latitude: number, longitude: number): boolean {
  return Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 && latitude <= 90 &&
    longitude >= -180 && longitude <= 180;
}

export function calculateDeliveryFee(distanceKm: number, pricing: DeliveryPricing): number | null {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) {
    throw new Error("Distance must be a non-negative number.");
  }
  if (
    !Number.isFinite(pricing.pricePerKm) || pricing.pricePerKm < 0 ||
    !Number.isFinite(pricing.minimumFee) || pricing.minimumFee < 0 ||
    !Number.isFinite(pricing.maximumDistanceKm) || pricing.maximumDistanceKm <= 0
  ) {
    throw new Error("Delivery pricing settings are invalid.");
  }
  if (distanceKm > pricing.maximumDistanceKm) return null;
  const distanceInMicroKm = Math.round(distanceKm * 1000000);
  const priceInHundredths = Math.round(pricing.pricePerKm * 100);
  const feeNumerator = distanceInMicroKm * priceInHundredths;
  if (!Number.isSafeInteger(feeNumerator)) throw new Error("Calculated delivery fee is outside the supported range.");
  const perDistanceFee = Math.ceil(feeNumerator / 100000000);
  if (!Number.isSafeInteger(perDistanceFee)) throw new Error("Calculated delivery fee is outside the supported range.");
  return Math.max(pricing.minimumFee, perDistanceFee);
}
