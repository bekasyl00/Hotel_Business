export function whatsAppUrl(value) {
  return typeof value === "string" && /^\+?[1-9][0-9]{7,14}$/.test(value)
    ? `https://wa.me/${value.replace(/^\+/, "")}`
    : "";
}

export function twoGisUrl(value) {
  if (typeof value !== "string" || /[\x00-\x1f\\]/.test(value)) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      ["2gis.kz", "2gis.com", "www.2gis.kz", "www.2gis.com"].includes(
        url.hostname,
      ) &&
      !url.username &&
      !url.password &&
      (!url.port || url.port === "443")
      ? value
      : "";
  } catch {
    return "";
  }
}

export function twoGisSearchUrl(resort) {
  const query = [resort.name, resort.city].filter(Boolean).join(" ");
  return query ? `https://2gis.kz/shymkent/search/${encodeURIComponent(query)}` : "";
}

export const hasCoordinates = (point) =>
  Number.isFinite(point?.lat) &&
  Number.isFinite(point?.lng) &&
  Math.abs(point.lat) <= 90 &&
  Math.abs(point.lng) <= 180;

// 2GIS opens its route planner with the point as the destination and the guest's location as the start.
export const twoGisRouteUrl = (point) =>
  hasCoordinates(point)
    ? `https://2gis.kz/directions/points/%7C${point.lng}%2C${point.lat}`
    : "";

// Lets a manager compare the marker with 2GIS buildings at close zoom.
export function twoGisPointUrl(point) {
  if (!hasCoordinates(point)) return "";
  const at = `${point.lng}%2C${point.lat}`;
  return `https://2gis.kz/geo/${at}?m=${at}%2F18`;
}

// Catalog map camera in the URL ("lat,lng,zoom"), so Back from a resort page restores it.
export function parseMapView(value) {
  const [lat, lng, zoom] = String(value ?? "").split(",").map(Number);
  return hasCoordinates({ lat, lng }) && zoom >= 0 && zoom <= 22 ? { lat, lng, zoom } : null;
}
export const formatMapView = ({ lat, lng, zoom }) =>
  `${lat.toFixed(5)},${lng.toFixed(5)},${zoom.toFixed(2)}`;
