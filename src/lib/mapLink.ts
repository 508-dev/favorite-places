export function getMapLinkBrand(url: string) {
  if (/^https:\/\/([a-z0-9-]+\.)*amap\.com\//i.test(url)) {
    return { name: "Amap", icon: "/icons/map-pin.svg" };
  }
  return { name: "Google Maps", icon: "/icons/google-maps.svg" };
}
