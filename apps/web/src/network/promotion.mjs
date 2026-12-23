export function referralUrl(path, origin) {
  if (!path) return null;
  try {
    const url = new URL(path, origin);
    if (
      url.origin !== origin ||
      url.username ||
      url.password ||
      !/^\/api\/v1\/public\/referrals\/[^/]+$/.test(url.pathname) ||
      url.search ||
      url.hash
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}

export function trafficGrowth(recent, previous) {
  if (previous === 0) return recent === 0 ? 0 : null;
  return (recent - previous) / previous;
}
