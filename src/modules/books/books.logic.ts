/** দুই coordinate-এর দূরত্ব মিটারে (haversine)। */
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

/** Library বই return দিতে হয়, Onindo বইয়ে return নেই — তোমার সিদ্ধান্ত। */
export function requiresReturn(type: string): boolean {
  return type === "LIBRARY";
}
