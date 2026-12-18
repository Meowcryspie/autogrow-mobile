import type { ControllerModel } from '../types/telemetry';
import { CONTROLLER_MODELS } from '../data/farmsSeed';

export interface ParsedQrControllerPayload {
  ok: boolean;
  serial?: string;
  model?: ControllerModel;
  intelliLinkId?: string;
  usbPort?: string;
  error?: string;
}

export interface ParsedQrGatewayPayload {
  ok: boolean;
  gatewayId?: string;
  name?: string;
  hardwareUid?: string;
  mdnsHost?: string;
  lanUrl?: string;
  cloudUrl?: string;
  setupApSsid?: string;
  setupApPassword?: string;
  error?: string;
}

function normalizeGatewayHostOrUrl(rawValue: string | undefined, defaultPort = 8080): {
  url?: string;
  host?: string;
} {
  if (!rawValue) return {};
  const trimmed = rawValue.trim().replace(/\/+$/, '');
  if (!trimmed) return {};
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  const match = /^(https?):\/\/(\[[^\]]+\]|[^/:?#]+)(?::(\d+))?/i.exec(withScheme);
  if (!match) return {};
  const proto = match[1].toLowerCase();
  const host = match[2];
  const port = match[3] || (proto === 'http' ? String(defaultPort) : '');
  const portPart = port ? `:${port}` : '';
  return {
    url: `${proto}://${host}${portPart}`,
    host,
  };
}

export function buildGatewayQrPayload(opts: {
  gatewayId: string;
  hardwareUid?: string;
  mdnsHost?: string;
  lanUrl?: string;
  cloudUrl?: string;
  setupApSsid?: string;
  setupApPassword?: string;
}): string {
  const parts: string[] = ['AG-GW', `id=${opts.gatewayId.trim()}`];
  if (opts.hardwareUid) parts.push(`uid=${opts.hardwareUid.trim()}`);
  if (opts.mdnsHost) parts.push(`mdns=${opts.mdnsHost.trim()}`);
  if (opts.lanUrl) parts.push(`lan=${opts.lanUrl.trim().replace(/\/+$/, '')}`);
  if (opts.cloudUrl) parts.push(`cloud=${opts.cloudUrl.trim().replace(/\/+$/, '')}`);
  if (opts.setupApSsid) parts.push(`ap=${opts.setupApSsid.trim()}`);
  if (opts.setupApPassword) parts.push(`pw=${opts.setupApPassword.trim()}`);
  return parts.join('|');
}

export function parseGatewayQrPayload(raw: string): ParsedQrGatewayPayload {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Empty IntelliLink QR payload.' };
  }

  // Reject controller-only stickers so users get a clear message if scanning the wrong label.
  if (trimmed.toUpperCase().startsWith('AG-QR|')) {
    return {
      ok: false,
      error: 'That is a Controller sticker (AG-QR). Scan the IntelliLink Gateway sticker (AG-GW) instead.',
    };
  }

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const rawId = String(obj.id || obj.gateway_id || obj.gatewayId || obj.gw || '').trim();
      const uid = obj.uid || obj.hardware_uid || obj.hardwareUid;
      const mdnsInfo = normalizeGatewayHostOrUrl(
        typeof obj.mdns === 'string'
          ? obj.mdns
          : typeof obj.mdns_url === 'string'
            ? obj.mdns_url
            : typeof obj.mdnsHost === 'string'
              ? obj.mdnsHost
              : undefined
      );
      const lanInfo = normalizeGatewayHostOrUrl(
        typeof obj.lan === 'string'
          ? obj.lan
          : typeof obj.lan_url === 'string'
            ? obj.lan_url
            : typeof obj.lanUrl === 'string'
              ? obj.lanUrl
              : typeof obj.url === 'string'
                ? obj.url
                : undefined
      );
      const cloudRaw = typeof obj.cloud === 'string'
        ? obj.cloud
        : typeof obj.cloud_url === 'string'
          ? obj.cloud_url
          : undefined;
      const derivedId = rawId || mdnsInfo.host?.replace(/\.local$/i, '') || '';
      if (!derivedId) {
        return { ok: false, error: 'Gateway QR JSON missing "id" or "mdns" field.' };
      }
      return {
        ok: true,
        gatewayId: derivedId,
        name: typeof obj.name === 'string' ? obj.name.trim() : undefined,
        hardwareUid: typeof uid === 'string' ? uid.trim() : undefined,
        mdnsHost: mdnsInfo.host,
        lanUrl: lanInfo.url || mdnsInfo.url,
        cloudUrl: cloudRaw ? cloudRaw.trim().replace(/\/+$/, '') : undefined,
        setupApSsid:
          typeof obj.ap === 'string'
            ? obj.ap.trim()
            : typeof obj.setupApSsid === 'string'
              ? obj.setupApSsid.trim()
              : undefined,
        setupApPassword:
          typeof obj.pw === 'string'
            ? obj.pw.trim()
            : typeof obj.setupApPassword === 'string'
              ? obj.setupApPassword.trim()
              : undefined,
      };
    } catch {
      return { ok: false, error: 'Malformed JSON in IntelliLink QR code.' };
    }
  }

  if (trimmed.includes('=')) {
    const tokens = trimmed.split(/[|;&,]/);
    const kv: Record<string, string> = {};
    for (const t of tokens) {
      const idx = t.indexOf('=');
      if (idx > 0) {
        kv[t.slice(0, idx).trim().toLowerCase()] = t.slice(idx + 1).trim();
      }
    }
    const rawId = kv.id || kv.gw || kv.gateway || kv.gateway_id || '';
    const mdnsInfo = normalizeGatewayHostOrUrl(kv.mdns || kv.host || kv.mdns_url);
    const lanInfo = normalizeGatewayHostOrUrl(kv.lan || kv.lan_url || kv.url || kv.ip);
    const gatewayId = rawId || mdnsInfo.host?.replace(/\.local$/i, '') || '';
    if (!gatewayId || gatewayId.length < 3) {
      return { ok: false, error: 'Gateway QR missing valid id= (e.g. id=intellilink-qcil0321061).' };
    }
    const cloudInfo = kv.cloud || kv.cloud_url ? normalizeGatewayHostOrUrl(kv.cloud || kv.cloud_url, 8090) : {};
    return {
      ok: true,
      gatewayId,
      name: kv.name || undefined,
      hardwareUid: kv.uid || kv.hardware_uid || kv.hw || undefined,
      mdnsHost:
        mdnsInfo.host ||
        (gatewayId.toLowerCase().startsWith('intellilink-') ? `${gatewayId.toLowerCase()}.local` : undefined),
      lanUrl:
        lanInfo.url ||
        mdnsInfo.url ||
        (gatewayId.toLowerCase().startsWith('intellilink-')
          ? `http://${gatewayId.toLowerCase()}.local:8080`
          : undefined),
      cloudUrl: cloudInfo.url,
      setupApSsid: kv.ap || kv.setup_ap || kv.ssid || undefined,
      setupApPassword: kv.pw || kv.pass || kv.password || undefined,
    };
  }

  const isDirectEndpoint =
    /^https?:\/\//i.test(trimmed) ||
    /^\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?$/.test(trimmed) ||
    /^[A-Za-z0-9.-]+\.local(?::\d+)?$/i.test(trimmed) ||
    /^[A-Za-z0-9.-]+:\d{2,5}$/.test(trimmed);

  if (isDirectEndpoint) {
    const urlInfo = normalizeGatewayHostOrUrl(trimmed);
    if (!urlInfo.url || !urlInfo.host) {
      return { ok: false, error: 'Invalid IntelliLink IP or URL payload.' };
    }
    const derivedId = urlInfo.host.toLowerCase().endsWith('.local')
      ? urlInfo.host.replace(/\.local$/i, '')
      : `IL-${urlInfo.host.replace(/[^A-Za-z0-9]+/g, '-').toUpperCase()}`;
    return {
      ok: true,
      gatewayId: derivedId,
      mdnsHost: urlInfo.host.toLowerCase().endsWith('.local') ? urlInfo.host : undefined,
      lanUrl: urlInfo.url,
    };
  }

  if (/^[A-Za-z0-9._-]{3,48}$/.test(trimmed)) {
    const lower = trimmed.toLowerCase();
    const isPiHost = lower.startsWith('intellilink-');
    return {
      ok: true,
      gatewayId: isPiHost ? lower : trimmed.toUpperCase(),
      mdnsHost: isPiHost ? `${lower}.local` : undefined,
      lanUrl: isPiHost ? `http://${lower}.local:8080` : undefined,
    };
  }

  return {
    ok: false,
    error: 'Unrecognized input. Enter Pi IP (e.g. 10.60.23.236), AG-GW|id=..., or Gateway ID.',
  };
}

/**
 * Parses hardware QR payloads printed on Autogrow/IntelliLink controller labels,
 * supporting either pipe-delimited key=value strings, JSON QR payloads, or bare serials.
 */
export function parseControllerQrPayload(raw: string): ParsedQrControllerPayload {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste or scan a QR code payload first.' };
  }

  // JSON format: {"serial":"ID-7104-NZ","model":"IntelliDose Controller","pi":"IL-PI-01","port":"USB-1"}
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, string>;
      const serial = (parsed.serial || parsed.id || '').trim().toUpperCase();
      if (serial.length < 3) {
        return { ok: false, error: 'QR JSON is missing a valid controller serial.' };
      }
      const matchedModel = CONTROLLER_MODELS.find(
        (m) => m.toLowerCase() === String(parsed.model || '').toLowerCase()
      );
      return {
        ok: true,
        serial,
        model: matchedModel,
        intelliLinkId: parsed.pi || parsed.gateway || parsed.intelliLinkId,
        usbPort: parsed.port || parsed.usbPort,
      };
    } catch {
      return { ok: false, error: 'Malformed JSON QR payload.' };
    }
  }

  // Pipe / delimiter format: AG-QR|serial=ID-8820-NZ|model=IntelliDose Controller|pi=IL-PI-01|port=USB-2
  if (trimmed.includes('=')) {
    const tokens = trimmed.split(/[|;&,]/);
    const kv: Record<string, string> = {};
    for (const t of tokens) {
      const idx = t.indexOf('=');
      if (idx > 0) {
        kv[t.slice(0, idx).trim().toLowerCase()] = t.slice(idx + 1).trim();
      }
    }
    const serial = (kv.serial || kv.sn || kv.id || '').toUpperCase();
    if (serial.length < 3) {
      return { ok: false, error: 'QR code must contain serial=<ID>.' };
    }
    const matchedModel = CONTROLLER_MODELS.find(
      (m) => m.toLowerCase().includes((kv.model || '').toLowerCase()) && kv.model
    );
    return {
      ok: true,
      serial,
      model: matchedModel,
      intelliLinkId: kv.pi || kv.gateway || kv.il,
      usbPort: kv.port || kv.usb,
    };
  }

  // Fallback bare serial code e.g. "ID-8820-NZ"
  if (/^[A-Za-z0-9_-]{3,24}$/.test(trimmed)) {
    return { ok: true, serial: trimmed.toUpperCase() };
  }

  return { ok: false, error: 'Unrecognized QR format. Example: AG-QR|serial=ID-8820-NZ|pi=IL-PI-01|port=USB-2' };
}

export function calculateHarvestMetrics(input: {
  totalKg: number;
  areaSqM: number;
  cycleDays: number;
  gradeAKg?: number;
  gradeAPercent?: number;
}) {
  const safeKg = Math.max(0, Number.isFinite(input.totalKg) ? input.totalKg : 0);
  const safeArea = Math.max(1, Number.isFinite(input.areaSqM) ? input.areaSqM : 1);
  const safeDays = Math.max(1, Number.isFinite(input.cycleDays) ? input.cycleDays : 1);

  const yieldDensity = Number((safeKg / safeArea).toFixed(1));
  const dailyRateKg = Number((safeKg / safeDays).toFixed(1));

  let gradeAPct = 95;
  if (typeof input.gradeAKg === 'number' && Number.isFinite(input.gradeAKg) && safeKg > 0) {
    gradeAPct = Number(Math.min(100, Math.max(0, (input.gradeAKg / safeKg) * 100)).toFixed(1));
  } else if (typeof input.gradeAPercent === 'number' && Number.isFinite(input.gradeAPercent)) {
    gradeAPct = Number(Math.min(100, Math.max(0, input.gradeAPercent)).toFixed(1));
  }

  return {
    totalKg: Math.round(safeKg),
    areaSqM: Math.round(safeArea),
    cycleDays: Math.round(safeDays),
    yieldDensity,
    dailyRateKg,
    gradeAPercent: gradeAPct,
  };
}
