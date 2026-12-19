// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Static English month and weekday names used by `formatDate()`, avoiding per-call `Intl` overhead.
 */
const kMonthsShort = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
const kMonthsLong = [
    'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
    'October', 'November', 'December',
];
const kWeekdaysShort = [ 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun' ];
const kWeekdaysLong = [
    'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
];

/**
 * Regular expression using which we parse the format passed to the `format` function. It combines
 * the original expression with the one used in the _advancedFormat_ plugin, as we support both.
 *
 * @see https://github.com/iamkun/dayjs/blob/dev/src/constant.js
 * @see https://github.com/iamkun/dayjs/blob/dev/src/plugin/advancedFormat/index.js
 */
const kFormatRegexp =
    /\[([^\]]+)]|YYYY|YY|MMMM|MMM|MM|M|Do|DD|D|dddd|ddd|HH|H|hh|h|mm|m|ss|s|A|a/g;

/**
 * Returns the given `value` as a number witn an ordinal. I.e. "1" -> "1st", "4" -> "4th", etc.
 * @see https://stackoverflow.com/a/31615643
 */
function withOrdinal(number: number): string {
    const suffices = [ 'th', 'st', 'nd', 'rd' ];
    const value = number % 100;

    return value + (suffices[ (value - 20) % 10 ] || suffices[value] || suffices[0]);
}

/**
 * Zero-pads a two-digit temporal component (month, day, hour, minute, or second).
 */
function pad2(value: number): string {
    return value < 10 ? `0${value}` : `${value}`;
}

/**
 * Structural subset of Temporal date/time fields accessed by `formatDate()`.
 */
interface FormattableTemporal {
    year?: number;
    month?: number;
    day?: number;
    dayOfWeek?: number;
    hour?: number;
    minute?: number;
    second?: number;
}

/**
 * Formats a single formatting token against `dt`.
 */
function formatToken(dt: FormattableTemporal, token: string, format: string): string {
    switch (token) {
        case 'YY':
            return pad2((dt.year ?? 1970) % 100);
        case 'YYYY':
            return `${dt.year ?? 1970}`;

        case 'M':
            return `${dt.month ?? 1}`;
        case 'MM':
            return pad2(dt.month ?? 1);
        case 'MMM':
            return kMonthsShort[(dt.month ?? 1) - 1];
        case 'MMMM':
            return kMonthsLong[(dt.month ?? 1) - 1];

        case 'D':
            return `${dt.day ?? 1}`;
        case 'DD':
            return pad2(dt.day ?? 1);
        case 'Do':  // advancedFormat plugin
            return withOrdinal(dt.day ?? 1);
        case 'ddd':
            return kWeekdaysShort[(dt.dayOfWeek ?? 4) - 1];
        case 'dddd':
            return kWeekdaysLong[(dt.dayOfWeek ?? 4) - 1];

        case 'H':
            return `${dt.hour ?? 0}`;
        case 'HH':
            return pad2(dt.hour ?? 0);
        case 'h':
            return `${((dt.hour ?? 0) % 12) || 12}`;
        case 'hh':
            return pad2(((dt.hour ?? 0) % 12) || 12);

        case 'm':
            return `${dt.minute ?? 0}`;
        case 'mm':
            return pad2(dt.minute ?? 0);

        case 's':
            return `${dt.second ?? 0}`;
        case 'ss':
            return pad2(dt.second ?? 0);

        case 'A':
            return (dt.hour ?? 0) < 12 ? 'AM' : 'PM';
        case 'a':
            return (dt.hour ?? 0) < 12 ? 'am' : 'pm';

        default:
            throw new Error(`Invalid formatting parameter received (f=${format}, v=${token})`);
    }
}

/**
 * Maximum number of compiled format strings retained in `kFormatCache`.
 */
const kMaxCachedFormats = 128;

/**
 * Segment of a pre-parsed `formatDate()` format string: either a literal or a token.
 */
type FormatPart = { literal: string } | { token: string };

/**
 * Bounded cache mapping format strings to their compiled token/literal segments.
 */
const kFormatCache = new Map<string, FormatPart[]>();

/**
 * Compiles `format` into an array of literal and token segments, caching up to `kMaxCachedFormats`
 * distinct format strings.
 */
function getCompiledFormat(format: string): FormatPart[] {
    const cached = kFormatCache.get(format);
    if (cached)
        return cached;

    const parts: FormatPart[] = [];
    let lastIndex = 0;

    for (const match of format.matchAll(kFormatRegexp)) {
        if (match.index > lastIndex)
            parts.push({ literal: format.slice(lastIndex, match.index) });

        if (match[1] !== undefined)
            parts.push({ literal: match[1] });
        else
            parts.push({ token: match[0] });

        lastIndex = match.index + match[0].length;
    }

    if (lastIndex < format.length)
        parts.push({ literal: format.slice(lastIndex) });

    if (kFormatCache.size < kMaxCachedFormats)
        kFormatCache.set(format, parts);

    return parts;
}

/**
 * Formats the given `dateTime` to a string according to the indicated `format`. The implementation
 * of this formatter follows the basic formatting rules of the DayJS library.
 *
 * `Instant`, `PlainDate`, `PlainDateTime` and `PlainTime` will be interpret as if they were in UTC,
 * whereas `ZonedDateTime` will maintain its associated timezone.
 *
 * Format | Output                | Description
 * -------|-----------------------|--------------------------------------
 * YY     | 18                    | Two-digit year
 * YYYY   | 2018                  | Four-digit year
 * M      | 1 - 12                | The month, beginning at 1
 * MM     | 01 - 12               | The month, 2-digits
 * MMM    | Jan - Dec             | The abbreviated month name
 * MMMM   | January - December    | The full month name
 * D      | 1 - 31                | The day of the month
 * DD     | 01 - 31               | The day of the month, 2-digits
 * Do     | 1st 2nd ... 31st      | Day of Month with ordinal
 * ddd    | Sun - Sat             | The short name of the day of the week
 * dddd   | Sunday - Saturday     | The name of the day of the week
 * H      | 0 - 23                | The hour
 * HH     | 00 - 23               | The hour, 2-digits
 * h      | 1 - 12                | The hour, 12-hour clock
 * hh     | 01 - 12               | The hour, 12-hour clock, 2-digits
 * m      | 0 - 59                | The minute
 * mm     | 00 - 59               | The minute, 2-digits
 * s      | 0 - 59                | The second
 * ss     | 00 - 59               | The second, 2-digits
 * A      | AM PM                 | Meridiem, in capitals
 * a      | am pm                 | Meridiem, in lowercase
 *
 * @see https://day.js.org/docs/en/display/format
 * @see https://day.js.org/docs/en/plugin/advanced-format
 */
export function formatDate(
    dateTime: Temporal.Instant | Temporal.PlainDate | Temporal.PlainDateTime | Temporal.PlainTime |
              Temporal.ZonedDateTime,
    format: string): string;
export function formatDate(dateTime: any, format: string): string {
    let dt: FormattableTemporal;

    if (dateTime instanceof Temporal.Instant) {
        dt = dateTime.toZonedDateTimeISO('UTC');
    } else if (dateTime instanceof Temporal.ZonedDateTime ||
               dateTime instanceof Temporal.PlainDate ||
               dateTime instanceof Temporal.PlainDateTime ||
               dateTime instanceof Temporal.PlainTime) {
        dt = dateTime;
    } else {
        throw new Error(`Invalid value passed for DateTime (t=${typeof dateTime}, v=${dateTime})`);
    }

    const parts = getCompiledFormat(format);

    let result = '';
    for (let i = 0; i < parts.length; ++i) {
        const part = parts[i];
        result += 'literal' in part ? part.literal : formatToken(dt, part.token, format);
    }

    return result;
}

/**
 * The units that will be considered for the difference, in order. Each unit must be a valid
 * member of the `Temporal.Duration` type, mapped to `[longName, compactSuffix]`.
 */
const kDurationUnits: { [K in keyof Temporal.DurationLikeObject]?: [ string, string ] } = {
    'years': [ 'year', 'y' ],
    'months': [ 'month', 'mo' ],
    'weeks': [ 'week', 'w' ],
    'days': [ 'day', 'd' ],
    'hours': [ 'hour', 'h' ],
    'minutes': [ 'minute', 'm' ],
    'seconds': [ 'second', 's' ],
};

/**
 * Options accepted by `formatDuration()`.
 */
interface FormatDurationOptions {
    /**
     * Whether to use compact unit suffixes (e.g. "7h ago" instead of "7 hours ago").
     */
    compact?: boolean;

    /**
     * Whether the "in " prefix for future durations should be omitted.
     */
    noPrefix?: boolean;
}

/**
 * Formats the given `duration`. The duration will be rounded to the largest unit, and will either
 * be prefixed or suffixed based on whether it happened in the past, or will happen in the future.
 *
 * @example 1 year ago, in 2 years (compact: 1y ago, in 2y)
 * @example 1 month ago, in 11 months (compact: 1mo ago, in 11mo)
 * @example 1 week ago, in 3 weeks (compact: 1w ago, in 3w)
 * @example 1 day ago, in 6 days (compact: 1d ago, in 6d)
 * @example 1 hour ago, in 21 hours (compact: 1h ago, in 21h)
 * @example 1 minute ago, in 51 minutes (compact: 1m ago, in 51m)
 * @example 1 second ago, in 30 seconds (compact: 1s ago, in 30s)
 * @example now
 */
export function formatDuration(
    duration: Temporal.Duration,
    options?: boolean | FormatDurationOptions): string
{
    if (duration.blank)
        return 'now';

    const compact = typeof options === 'object' && !!options.compact;
    const noPrefix = typeof options === 'boolean' ? options : !!options?.noPrefix;

    const prefix = noPrefix ? '' : (duration.sign > 0 ? 'in ' : '');
    const suffix = duration.sign < 0 ? ' ago' : '';

    for (const [ unit, [ longName, shortName ] ] of Object.entries(kDurationUnits)) {
        if (!duration[unit as keyof Temporal.Duration])
            continue;

        // TODO: Figure out how to properly balance the dates, i.e. P1Y350D should be displayed as
        // "in 2 years" as opposed to "in 1 year". However, the current Temporal polyfill doesn't
        // seem to support the optional `relativeTo` property.
        const value = duration.abs()[unit as keyof Temporal.Duration];

        if (compact)
            return `${prefix}${value}${shortName}${suffix}`;

        const plural = value !== 1 ? 's' : '';
        return `${prefix}${value} ${longName}${plural}${suffix}`;
    }

    return 'now';  // fallback for millisecond, microsecond and nanosecond differences
}

/**
 * Returns whether `zdt` happens after `reference`.
 */
export function isAfter(pd: Temporal.PlainDate, reference: Temporal.PlainDate): boolean;
export function isAfter(zdt: Temporal.ZonedDateTime, reference: Temporal.ZonedDateTime): boolean;
export function isAfter<T>(input: T, reference: T): boolean {
    if (input instanceof Temporal.PlainDate)
        return Temporal.PlainDate.compare(input, reference as any) > 0;
    if (input instanceof Temporal.ZonedDateTime)
        return Temporal.ZonedDateTime.compare(input, reference as any) > 0;
    throw new Error(`Invalid type given to isAfter(): ${typeof input}`);
}

/**
 * Returns whether `zdt` happens before `reference`.
 */
export function isBefore(pd: Temporal.PlainDate, reference: Temporal.PlainDate): boolean;
export function isBefore(zdt: Temporal.ZonedDateTime, reference: Temporal.ZonedDateTime): boolean;
export function isBefore<T>(input: T, reference: T): boolean {
    if (input instanceof Temporal.PlainDate)
        return Temporal.PlainDate.compare(input, reference as any) < 0;
    if (input instanceof Temporal.ZonedDateTime)
        return Temporal.ZonedDateTime.compare(input, reference as any) < 0;
    throw new Error(`Invalid type given to isBefore(): ${typeof input}`);
}
