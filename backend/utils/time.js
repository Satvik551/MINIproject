const DAYS_OF_WEEK = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY'
];

/**
 * Converts HH:MM (24-hour) string into minutes since midnight.
 */
function timeToMinutes(timeStr) {
  if (typeof timeStr !== 'string' || !/^\d{2}:\d{2}$/.test(timeStr.trim())) {
    throw new Error(`Invalid time format "${timeStr}". Expected HH:MM (24-hour).`);
  }
  const [hoursStr, minutesStr] = timeStr.trim().split(':');
  const hours = Number(hoursStr);
  const minutes = Number(minutesStr);

  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    throw new Error(`Out-of-range time value "${timeStr}".`);
  }

  return hours * 60 + minutes;
}

/**
 * Validates and normalizes YYYY-MM-DD date strings.
 */
function normalizeDateString(dateInput) {
  if (typeof dateInput !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    throw new Error(`Invalid bookingDate "${dateInput}". Expected YYYY-MM-DD.`);
  }
  const trimmed = dateInput.trim();
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  const [year, month, day] = trimmed.split('-').map(Number);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date "${dateInput}".`);
  }
  return trimmed;
}

/**
 * Returns uppercase day name (e.g., MONDAY) for a YYYY-MM-DD string in local calendar time.
 */
function getDayOfWeek(dateStr) {
  const normalized = normalizeDateString(dateStr);
  const [year, month, day] = normalized.split('-').map(Number);
  const dateObj = new Date(year, month - 1, day);
  return DAYS_OF_WEEK[dateObj.getDay()];
}

/**
 * Constructs a Date object representing the booking start date-time in local time.
 */
function buildDateTime(dateStr, timeStr) {
  const normalized = normalizeDateString(dateStr);
  timeToMinutes(timeStr);
  const [year, month, day] = normalized.split('-').map(Number);
  const [hours, minutes] = timeStr.trim().split(':').map(Number);
  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

/**
 * Validates [startTime, endTime) and returns minute boundaries.
 */
function parseTimeInterval(startTime, endTime) {
  const startMinute = timeToMinutes(startTime);
  const endMinute = timeToMinutes(endTime);
  if (endMinute <= startMinute) {
    throw new Error(`endTime (${endTime}) must be after startTime (${startTime}).`);
  }
  return {
    startTime: startTime.trim(),
    endTime: endTime.trim(),
    startMinute,
    endMinute
  };
}

module.exports = {
  DAYS_OF_WEEK,
  timeToMinutes,
  normalizeDateString,
  getDayOfWeek,
  buildDateTime,
  parseTimeInterval
};
