// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import {
    type DefaultTypeAdapter,
    InstantsType,
    type TypeAdapterValueFromDBContext,
    type TypeAdapterValueToDBContext,
} from 'ts-sql-query';

/**
 * Custom `ts-sql-query` data type for `DATETIME` and `TIMESTAMP` columns stored in UTC and
 * represented in TypeScript as `Temporal.ZonedDateTime` instances in the `'UTC'` time zone.
 */
export abstract class UtcZonedDateTimeType
    extends InstantsType<Temporal.ZonedDateTime, 'ZonedDateTime'>
{
    static override readonly type = 'ZonedDateTime';

    static override transformValueFromDB(
        value: unknown,
        context: TypeAdapterValueFromDBContext,
        next: DefaultTypeAdapter,
    ): unknown {
        const instant = next.transformValueFromDB(value, context);
        if (instant instanceof Temporal.Instant)
            return instant.toZonedDateTimeISO('UTC');

        return instant;
    }

    static override transformValueToDB(
        value: unknown,
        context: TypeAdapterValueToDBContext,
        next: DefaultTypeAdapter,
    ): unknown {
        if (value === null || value === undefined)
            return next.transformValueToDB(value, context);

        if (!(value instanceof Temporal.ZonedDateTime)) {
            throw new Error(
                `Unexpected value received by UtcZonedDateTimeType::toDB: ${typeof value}`);
        }

        return next.transformValueToDB(value.toInstant(), context);
    }
}
