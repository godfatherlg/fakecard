/**
 * Local study-day boundaries, folded around a configurable hour.
 *
 * Anki's default is 4:00 AM: reviews done at 1 AM still belong to the previous
 * day, so a late-night session does not consume the next day's new-card and
 * review quotas. Everything that talks about "today" (review logs, daily
 * limits, stats, streaks, bury) goes through these helpers.
 */
export const DEFAULT_DAY_START_HOUR = 4;

/** Keep a stored/hand-edited rollover hour inside 0..23, integer. */
export function clampDayStartHour(value: unknown): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return DEFAULT_DAY_START_HOUR;
    return Math.min(23, Math.max(0, Math.floor(parsed)));
}

function pad(value: number): string {
    return value < 10 ? `0${value}` : String(value);
}

function formatDay(date: Date): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Local midnight of the calendar day that labels the study day containing
 * `date`. Before the rollover hour this is the previous calendar day.
 */
export function studyDayStart(
    date: Date,
    dayStartHour = DEFAULT_DAY_START_HOUR,
): Date {
    const hour = clampDayStartHour(dayStartHour);
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    if (date.getHours() < hour) day.setDate(day.getDate() - 1);
    return day;
}

/** YYYY-MM-DD label of the study day containing `date`. */
export function studyDayKey(
    date: Date,
    dayStartHour = DEFAULT_DAY_START_HOUR,
): string {
    return formatDay(studyDayStart(date, dayStartHour));
}

/** Study-day key `offset` calendar days from the study day containing `date`. */
export function offsetStudyDayKey(
    date: Date,
    offset: number,
    dayStartHour = DEFAULT_DAY_START_HOUR,
): string {
    const day = studyDayStart(date, dayStartHour);
    day.setDate(day.getDate() + offset);
    return formatDay(day);
}

/** The last `count` study-day keys ending with `date`'s study day, oldest first. */
export function recentStudyDayKeys(
    date: Date,
    count: number,
    dayStartHour = DEFAULT_DAY_START_HOUR,
): string[] {
    const keys: string[] = [];
    for (let offset = count - 1; offset >= 0; offset--) {
        keys.push(offsetStudyDayKey(date, -offset, dayStartHour));
    }
    return keys;
}

/** The instant (local time) when the next study day starts after `date`. */
export function nextStudyDayStart(
    date: Date,
    dayStartHour = DEFAULT_DAY_START_HOUR,
): Date {
    const hour = clampDayStartHour(dayStartHour);
    const day = studyDayStart(date, hour);
    return new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, hour, 0, 0, 0);
}

/** Milliseconds until the next rollover; always positive. */
export function msUntilNextStudyDay(
    date: Date,
    dayStartHour = DEFAULT_DAY_START_HOUR,
): number {
    return Math.max(0, nextStudyDayStart(date, dayStartHour).getTime() - date.getTime());
}
