// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.
//
// DO NOT EDIT:
//
// This file has been auto-generated from a database schema. Any changes will be overwritten.
// See scripts/ts-sql.build.mjs for more details.
//

import { EnumType } from 'ts-sql-query';
import { Table } from 'ts-sql-query/Table';

import type { DBConnection } from '../Connection';
import { UtcZonedDateTimeType } from '../TemporalTypeAdapter';

export const kPaymentResponsible = {
    Self: 'Self',
    'J-POP': 'J-POP',
    Other: 'Other',
} as const;

const kPaymentResponsibleType = EnumType.of('PaymentResponsible', Object.values(kPaymentResponsible));

export type PaymentResponsible = keyof typeof kPaymentResponsible;

export class HotelsPaymentsTable extends Table<DBConnection, 'HotelsPaymentsTable'> {
    eventId = this.primaryKey('event_id', 'int');
    paymentName = this.primaryKey('payment_name', 'string');
    paymentAmount = this.column('payment_amount', 'int');
    paymentResponsible = this.column('payment_responsible', kPaymentResponsibleType);
    paymentConfirmed = this.optionalColumnWithDefaultValue('payment_confirmed', UtcZonedDateTimeType);

    constructor() {
        super('hotels_payments');
    }
}

export const tHotelsPayments = new HotelsPaymentsTable();
