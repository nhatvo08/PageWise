export function calendarLabel(value: string, locale: "vi" | "en") {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(?:\d{2})?(Z)?)?$/.exec(value);
  if (!match) return value;
  const [, year, month, day, hour, minute, utc] = match;
  const date = new Date(Date.UTC(+year,+month-1,+day));
  return date.toLocaleDateString(locale, { timeZone: "UTC", weekday: "short", year: "numeric", month: "short", day: "numeric" })
    + (hour ? " · " + hour + ":" + minute + (utc ? " UTC" : "") : "");
}

function encode(value: string) {
  return value.replace(/([\\,;])/g, "\\$1").replace(/\r\n?|\n/g, "\\n");
}

// Preserve the untouched lines, including alarms, recurrence rules and time zones.
export function updateCalendarEvent(code: string, index: number, field: "SUMMARY" | "LOCATION" | "DESCRIPTION", value: string) {
  let i = -1;
  return code.replace(/^BEGIN:VEVENT[ \t]*\r?\n[\s\S]*?^END:VEVENT[ \t]*(?=\r?$)/gim, block => {
    if (!/^(SUMMARY|DTSTART)[;:]/im.test(block) || ++i !== index) return block;
    const newline = block.includes("\r\n") ? "\r\n" : "\n";
    const start = block.search(/^BEGIN:VALARM/im);
    const head = start < 0 ? block : block.slice(0,start);
    const tail = block.slice(head.length);
    const re = new RegExp("^(" + field + "(?:;[^:\\r\\n]*)?:).*?(?:\\r?\\n[ \\t].*)*(?=\\r?$)", "im");
    if (re.test(head)) return head.replace(re, (_, key) => key + encode(value)) + tail;
    return head.replace(/^BEGIN:VEVENT[ \t]*\r?\n/i, line => line + field + ":" + encode(value) + newline) + tail;
  });
}

export function addCalendarEvent(code: string, date: string, title: string, uid: string, now: Date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !title.trim()) return code;
  const newline = code.includes("\r\n") ? "\r\n" : "\n";
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  return code.replace(/^END:VCALENDAR/im, end => [
    "BEGIN:VEVENT", "UID:" + uid + "@pagewise", "DTSTAMP:" + stamp,
    "DTSTART;VALUE=DATE:" + date.replaceAll("-", ""), "SUMMARY:" + encode(title.trim()),
    "END:VEVENT", end,
  ].join(newline));
}
