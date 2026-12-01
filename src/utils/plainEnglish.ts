import type { SensorType } from '../types/telemetry';

export interface PlainMetricVerdict {
  plainTitle: string;
  meaning: string;
  verdict: string;
  isWarning: boolean;
}

/**
 * Translates technical CEA telemetry metrics into everyday language and live status verdicts
 * so non-specialists immediately know what they are reading and whether action is needed.
 */
export function getPlainMetricVerdict(
  type: SensorType,
  value: number,
  bounds?: { low?: number; high?: number }
): PlainMetricVerdict {
  switch (type) {
    case 'ec': {
      const low = bounds?.low ?? 1.2;
      const high = bounds?.high ?? 2.8;
      const isLow = value > 0 && value < low;
      const isHigh = value > high;
      return {
        plainTitle: 'Plant Food (EC)',
        meaning: 'How strong the nutrient mix is in water',
        verdict:
          value === 0
            ? 'Dry Packhouse Sensor'
            : isLow
              ? 'Too Weak · Needs Food'
              : isHigh
                ? 'Too Strong · Dilute Water'
                : 'Balanced · Healthy Food',
        isWarning: isLow || isHigh,
      };
    }
    case 'ph': {
      const low = bounds?.low ?? 5.4;
      const high = bounds?.high ?? 6.3;
      const isLow = value < low;
      const isHigh = value > high;
      return {
        plainTitle: 'Water Balance (pH)',
        meaning: 'Lets roots absorb nutrients without block',
        verdict: isLow
          ? 'Too Acidic · Pause Acid'
          : isHigh
            ? 'Too Alkaline · Needs Acid'
            : 'Healthy Balance (Roots Happy)',
        isWarning: isLow || isHigh,
      };
    }
    case 'vpd': {
      const isLow = value < 0.6;
      const isHigh = value > 1.5;
      return {
        plainTitle: 'Leaf Drink Rate (VPD)',
        meaning: 'How easily plants pull water through leaves',
        verdict: isLow
          ? 'Too Humid · Slow Drinking'
          : isHigh
            ? 'Too Dry · Leaf Stress'
            : 'Good Leaf Pull',
        isWarning: isLow || isHigh,
      };
    }
    case 'vwc': {
      const isLow = value > 0 && value < 50;
      const isHigh = value > 85;
      return {
        plainTitle: 'Root Wetness (VWC)',
        meaning: 'Water saturation inside grow slab or pot',
        verdict:
          value === 0
            ? 'No Root Zone Slab'
            : isLow
              ? 'Roots Drying · Run Water'
              : isHigh
                ? 'Very Wet · Skip Next Watering'
                : 'Balanced Wetness',
        isWarning: isLow || isHigh,
      };
    }
    case 'temp': {
      const isWarm = value > 26;
      return {
        plainTitle: 'Water Temperature',
        meaning: 'Cool water holds more oxygen for healthy roots',
        verdict: isWarm ? 'Warm · Less Oxygen' : 'Cool · Good Root Oxygen',
        isWarning: isWarm,
      };
    }
    case 'co2': {
      return {
        plainTitle: 'Air CO2 Fuel',
        meaning: 'Carbon dioxide in air for faster leaf growth',
        verdict: value > 600 ? 'Enriched · Fast Growth' : 'Normal Ambient Air',
        isWarning: false,
      };
    }
    case 'par':
    default: {
      return {
        plainTitle: 'Light Energy (PAR)',
        meaning: 'Usable grow light intensity hitting leaves',
        verdict: value > 200 ? 'Strong Grow Light' : 'Low / Dusk Light',
        isWarning: false,
      };
    }
  }
}
