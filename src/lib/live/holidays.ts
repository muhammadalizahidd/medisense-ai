/**
 * Public holidays for Brisbane, reviewed by hand against
 * https://www.qld.gov.au/recreation/travel/holidays/public (updated 16 January 2026).
 * Plans don't book on these days. Add the next year before this list runs out.
 */
const holidays: Record<string, string> = {
  "2026-01-01": "New Year's Day",
  "2026-01-26": "Australia Day",
  "2026-04-03": "Good Friday",
  "2026-04-04": "Easter Saturday",
  "2026-04-05": "Easter Sunday",
  "2026-04-06": "Easter Monday",
  "2026-04-25": "Anzac Day",
  "2026-05-04": "Labour Day",
  "2026-08-12": "Royal Queensland Show",
  "2026-10-05": "King's Birthday",
  "2026-12-25": "Christmas Day",
  "2026-12-26": "Boxing Day",
  "2026-12-28": "Boxing Day holiday",
  "2027-01-01": "New Year's Day",
  "2027-01-26": "Australia Day",
  "2027-03-26": "Good Friday",
  "2027-03-27": "Easter Saturday",
  "2027-03-28": "Easter Sunday",
  "2027-03-29": "Easter Monday",
  "2027-04-26": "Anzac Day holiday",
  "2027-05-03": "Labour Day",
  "2027-08-11": "Royal Queensland Show",
  "2027-10-04": "King's Birthday",
  "2027-12-25": "Christmas Day",
  "2027-12-26": "Boxing Day",
  "2027-12-27": "Christmas Day holiday",
  "2027-12-28": "Boxing Day holiday",
  "2028-01-01": "New Year's Day",
  "2028-01-03": "New Year's Day holiday",
  "2028-01-26": "Australia Day",
  "2028-04-14": "Good Friday",
  "2028-04-15": "Easter Saturday",
  "2028-04-16": "Easter Sunday",
  "2028-04-17": "Easter Monday",
  "2028-04-25": "Anzac Day",
  "2028-05-01": "Labour Day",
  "2028-08-16": "Royal Queensland Show",
  "2028-10-02": "King's Birthday",
  "2028-12-25": "Christmas Day",
  "2028-12-26": "Boxing Day",
};

/** The holiday's name for a YYYY-MM-DD day, or null. */
export const publicHoliday = (day: string): string | null => holidays[day] ?? null;
