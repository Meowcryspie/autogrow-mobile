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
