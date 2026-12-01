export const SERVICE_START_MINUTES = 7 * 60; // 07:00
export const SERVICE_END_MINUTES = 20 * 60; // 20:00
export const TRAVEL_MARGIN_MINUTES = 30;

export const OUTSIDE_HOURS_MESSAGE =
  'Nos prestataires interviennent de 07h00 à 20h00. Planifiez votre intervention pour demain.';

export const ALL_SERVICE_TIME_SLOTS: string[] = (() => {
  const slots: string[] = [];
  for (let m = SERVICE_START_MINUTES; m <= SERVICE_END_MINUTES; m += 30) {
    slots.push(formatMinutesHHMM(m));
  }
  return slots;
})();

export function toLocalDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatMinutesHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function parseHHMMToMinutes(hhmm: string): number {
  const parts = hhmm.split(':');
  if (parts.length !== 2) return SERVICE_START_MINUTES;
  const hh = Number(parts[0]);
  const mm = Number(parts[1]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return SERVICE_START_MINUTES;
  return hh * 60 + mm;
}

export interface SmartSchedulingState {
  todayStr: string;
  tomorrowStr: string;
  nowMinutes: number;
  isImmediateAllowed: boolean;
  minAllowedDate: string;
  defaultDate: string;
  immediateTime: string;
  restrictionMessage: string | null;
}

export function getSmartSchedulingState(now: Date = new Date()): SmartSchedulingState {
  const todayStr = toLocalDateString(now);
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tomorrowStr = toLocalDateString(tomorrow);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const immediateWithMargin = nowMinutes + TRAVEL_MARGIN_MINUTES;

  // Immediate order is allowed strictly during 07:00 - 20:00 AND when now + 30 min <= 20:00
  const isImmediateAllowed =
    nowMinutes >= SERVICE_START_MINUTES && immediateWithMargin <= SERVICE_END_MINUTES;

  const minAllowedDate = isImmediateAllowed ? todayStr : tomorrowStr;
  const defaultDate = minAllowedDate;
  const immediateTime = formatMinutesHHMM(
    Math.min(SERVICE_END_MINUTES, Math.max(SERVICE_START_MINUTES, immediateWithMargin))
  );

  return {
    todayStr,
    tomorrowStr,
    nowMinutes,
    isImmediateAllowed,
    minAllowedDate,
    defaultDate,
    immediateTime,
    restrictionMessage: isImmediateAllowed ? null : OUTSIDE_HOURS_MESSAGE
  };
}

export function getSelectableSlotsForDate(dateStr: string, now: Date = new Date()): string[] {
  const state = getSmartSchedulingState(now);
  if (!dateStr || dateStr < state.minAllowedDate) {
    return [];
  }
  if (dateStr === state.todayStr) {
    return ALL_SERVICE_TIME_SLOTS.filter((slot) => {
      const slotMinutes = parseHHMMToMinutes(slot);
      return (
        slotMinutes >= state.nowMinutes &&
        slotMinutes + TRAVEL_MARGIN_MINUTES <= SERVICE_END_MINUTES
      );
    });
  }
  return ALL_SERVICE_TIME_SLOTS;
}

export function computeFinalInterventionSchedule(params: {
  mode: 'now' | 'later';
  selectedDate: string;
  selectedSlot: string;
  now?: Date;
}): {
  scheduledDate: string;
  scheduledTime: string;
  scheduledAt: string;
} {
  const now = params.now || new Date();
  const state = getSmartSchedulingState(now);

  if (params.mode === 'now' && state.isImmediateAllowed) {
    const scheduledDate = state.todayStr;
    const scheduledTime = state.immediateTime;
    return {
      scheduledDate,
      scheduledTime,
      scheduledAt: formatScheduledAtLabel(scheduledDate, scheduledTime, now)
    };
  }

  const safeDate =
    params.selectedDate && params.selectedDate >= state.minAllowedDate
      ? params.selectedDate
      : state.defaultDate;

  const availableSlots = getSelectableSlotsForDate(safeDate, now);
  const chosenSlot = availableSlots.includes(params.selectedSlot)
    ? params.selectedSlot
    : availableSlots[0] || '07:00';

  const requestedMinutes = parseHHMMToMinutes(chosenSlot);
  const finalMinutes = Math.min(
    SERVICE_END_MINUTES,
    Math.max(SERVICE_START_MINUTES, requestedMinutes + TRAVEL_MARGIN_MINUTES)
  );
  const scheduledTime = formatMinutesHHMM(finalMinutes);

  return {
    scheduledDate: safeDate,
    scheduledTime,
    scheduledAt: formatScheduledAtLabel(safeDate, scheduledTime, now)
  };
}

export function formatScheduledAtLabel(
  scheduledDate: string,
  scheduledTime: string,
  referenceNow: Date = new Date()
): string {
  const todayStr = toLocalDateString(referenceNow);
  const tomorrow = new Date(
    referenceNow.getFullYear(),
    referenceNow.getMonth(),
    referenceNow.getDate() + 1
  );
  const tomorrowStr = toLocalDateString(tomorrow);
  const formattedTime = scheduledTime.replace(':', 'h');

  if (scheduledDate === todayStr) {
    return `Aujourd’hui à ${formattedTime}`;
  }
  if (scheduledDate === tomorrowStr) {
    return `Demain à ${formattedTime}`;
  }

  const [y, m, d] = scheduledDate.split('-').map(Number);
  if (y && m && d) {
    const dt = new Date(y, m - 1, d);
    const dayStr = dt.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short'
    });
    return `${dayStr} à ${formattedTime}`;
  }
  return `${scheduledDate} · ${formattedTime}`;
}
