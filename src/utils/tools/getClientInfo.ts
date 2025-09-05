import {UAParser} from 'ua-parser-js';
import axios from 'axios';

const ipCache = new Map<string, { data: GeoInfo; timestamp: number }>();
const CACHE_TTL_MS = 60 * 60 * 1000;

interface GeoInfo {
  city?: string;
  region?: string;
  country?: string;
  loc?: string;
  timezone?: string;
  org?: string;
  isLocal?: boolean;
  error?: string;
}

interface DeviceInfo {
  type: string;
  vendor?: string;
  model?: string;
}

interface BrowserInfo {
  name?: string;
  version?: string;
  major?: string;
}

interface OSInfo {
  name?: string;
  version?: string;
}

interface GeoOutput {
  city?: string;
  region?: string;
  country?: string;
  loc?: string;
  timezone?: string;
  isp?: string;
  isLocal?: boolean;
  error?: string;
}

interface ClientInfo {
  ip: string;
  ipType: 'IPv4' | 'IPv6';
  userAgent: string;
  device: DeviceInfo;
  browser: BrowserInfo;
  os: OSInfo;
  geo: GeoOutput;
  timestamp: string;
}

// -----------------------------
// Geo Lookup with Caching
// -----------------------------
async function getGeoInfo(ip: string): Promise<GeoInfo> {
  if (['127.0.0.1', '::1'].includes(ip)) return { isLocal: true };

  const cached = ipCache.get(ip);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    const res = await axios.get(`https://ipapi.co/${ip}/json`);
    const data = res.data;

    const geo: GeoInfo = {
      city: data.city,
      region: data.region,
      country: data.country_name,
      loc: data.latitude && data.longitude ? `${data.latitude},${data.longitude}` : undefined,
      timezone: data.timezone,
      org: data.org,
    };

    ipCache.set(ip, { data: geo, timestamp: Date.now() });
    return geo;
  } catch {
    return { error: 'Geo lookup failed' };
  }
}

// -----------------------------
// Client Info Utility
// -----------------------------
export async function getClientInfo(req: {
  headers: Record<string, string | undefined>;
  socket?: { remoteAddress?: string };
}): Promise<ClientInfo> {
  const ua = req.headers['user-agent'] || '';
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || '';

  const parsed = new UAParser(ua).getResult();
  const geoInfo = await getGeoInfo(ip);

  return {
    ip,
    ipType: ip.includes(':') ? 'IPv6' : 'IPv4',
    userAgent: ua,
    device: {
      type: parsed.device?.type || 'desktop',
      vendor: parsed.device?.vendor,
      model: parsed.device?.model,
    },
    browser: {
      name: parsed.browser?.name,
      version: parsed.browser?.version,
      major: parsed.browser?.major,
    },
    os: {
      name: parsed.os?.name,
      version: parsed.os?.version,
    },
    geo: {
      city: geoInfo.city,
      region: geoInfo.region,
      country: geoInfo.country,
      loc: geoInfo.loc,
      timezone: geoInfo.timezone,
      isp: geoInfo.org,
      ...(geoInfo.isLocal && { isLocal: true }),
      ...(geoInfo.error && { error: geoInfo.error }),
    },
    timestamp: new Date().toISOString(),
  };
}
