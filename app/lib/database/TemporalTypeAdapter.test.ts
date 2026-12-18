// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type {
    DefaultTypeAdapter,
    TypeAdapterValueFromDBContext,
    TypeAdapterValueToDBContext,
} from 'ts-sql-query';

import { UtcZonedDateTimeType } from './TemporalTypeAdapter';
import { formatDate } from '@lib/Temporal';

describe('UtcZonedDateTimeType', () => {
    const kFromContext = {} as TypeAdapterValueFromDBContext;
    const kToContext = {} as TypeAdapterValueToDBContext;

    const kNext: DefaultTypeAdapter = {
        transformValueFromDB(value: unknown): unknown {
            if (typeof value === 'string')
                return Temporal.Instant.from(`${value.replace(' ', 'T')}Z`);
            if (value instanceof Date)
                return Temporal.Instant.fromEpochMilliseconds(value.getTime());
            return value;
        },
        transformValueToDB(value: unknown): unknown {
            if (value instanceof Temporal.Instant) {
                const utc = value.toZonedDateTimeISO('UTC');
                return `${utc.toPlainDate()} ${utc.toPlainTime()}`;
            }
            return value;
        },
        transformPlaceholder(placeholder: string): string {
            return placeholder;
        },
        transformProjection(sql: string): string {
            return sql;
        },
    };

    it('should always represent instants in UTC as Temporal.ZonedDateTime', () => {
        expect(UtcZonedDateTimeType.transformValueFromDB(null, kFromContext, kNext)).toBeNull();
        expect(
            UtcZonedDateTimeType.transformValueFromDB(undefined, kFromContext, kNext)
        ).toBeUndefined();

        const fromString = UtcZonedDateTimeType.transformValueFromDB(
            '2024-01-03 23:59:59', kFromContext, kNext);
        expect(fromString).toBeInstanceOf(Temporal.ZonedDateTime);
        expect((fromString as Temporal.ZonedDateTime).timeZoneId).toBe('UTC');
        expect(formatDate(fromString as Temporal.ZonedDateTime, 'YYYY-MM-DD[T]HH:mm:ss[Z]'))
            .toBe('2024-01-03T23:59:59Z');

        const fromDate = UtcZonedDateTimeType.transformValueFromDB(
            new Date('2024-01-03T23:59:59Z'), kFromContext, kNext);
        expect(fromDate).toBeInstanceOf(Temporal.ZonedDateTime);
        expect((fromDate as Temporal.ZonedDateTime).timeZoneId).toBe('UTC');
        expect(formatDate(fromDate as Temporal.ZonedDateTime, 'YYYY-MM-DD[T]HH:mm:ss[Z]'))
            .toBe('2024-01-03T23:59:59Z');
    });

    it('should reject non-ZonedDateTime values and convert any time zone to UTC on write', () => {
        expect(UtcZonedDateTimeType.transformValueToDB(null, kToContext, kNext)).toBeNull();
        expect(
            UtcZonedDateTimeType.transformValueToDB(undefined, kToContext, kNext)
        ).toBeUndefined();

        expect(() => UtcZonedDateTimeType.transformValueToDB('2024-01-03', kToContext, kNext))
            .toThrow();

        const ny = Temporal.ZonedDateTime.from('2024-01-03T23:59:59-05:00[America/New_York]');
        expect(UtcZonedDateTimeType.transformValueToDB(ny, kToContext, kNext))
            .toBe('2024-01-04 04:59:59');

        const tokyo = Temporal.ZonedDateTime.from('2024-01-03T00:59:59+09:00[Asia/Tokyo]');
        expect(UtcZonedDateTimeType.transformValueToDB(tokyo, kToContext, kNext))
            .toBe('2024-01-02 15:59:59');
    });
});
