// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.
//
// DO NOT EDIT:
//
// This file has been auto-generated from a database schema. Any changes will be overwritten.
// See scripts/ts-sql.build.mjs for more details.
//

import { Table } from 'ts-sql-query';

import type { DBConnection } from '../Connection';
import { createEncryptedColumnType } from '../ColumnCrypto';
import { UtcZonedDateTimeType } from '../TemporalTypeAdapter';

const kWeeztixTicketMetaNicknameType = createEncryptedColumnType({
    table: 'weeztix_tickets',
    column: 'weeztix_ticket_meta_nickname',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_WEEZTIX',
    typeName: 'EncryptedWeeztixTicketsWeeztixTicketMetaNickname',
});

const kWeeztixTicketMetaOrganisationType = createEncryptedColumnType({
    table: 'weeztix_tickets',
    column: 'weeztix_ticket_meta_organisation',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_WEEZTIX',
    typeName: 'EncryptedWeeztixTicketsWeeztixTicketMetaOrganisation',
});

const kWeeztixTicketNameType = createEncryptedColumnType({
    table: 'weeztix_tickets',
    column: 'weeztix_ticket_name',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_WEEZTIX',
    typeName: 'EncryptedWeeztixTicketsWeeztixTicketName',
    anonymizedLabel: '(anonymized)',
});

const kWeeztixTicketNicknameType = createEncryptedColumnType({
    table: 'weeztix_tickets',
    column: 'weeztix_ticket_nickname',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_WEEZTIX',
    typeName: 'EncryptedWeeztixTicketsWeeztixTicketNickname',
});

export class WeeztixTicketsTable extends Table<DBConnection, 'WeeztixTicketsTable'> {
    weeztixGuid = this.column('weeztix_guid', 'string');
    weeztixOrderGuid = this.column('weeztix_order_guid', 'string');
    weeztixEventGuid = this.column('weeztix_event_guid', 'string');
    weeztixTicketTypeGuid = this.column('weeztix_ticket_type_guid', 'string');
    weeztixTicketBarcode = this.column('weeztix_ticket_barcode', 'string');
    weeztixTicketMetaFunction = this.optionalColumnWithDefaultValue('weeztix_ticket_meta_function', 'string');
    weeztixTicketMetaNickname = this.optionalColumnWithDefaultValue('weeztix_ticket_meta_nickname', kWeeztixTicketMetaNicknameType);
    weeztixTicketMetaOrganisation = this.optionalColumnWithDefaultValue('weeztix_ticket_meta_organisation', kWeeztixTicketMetaOrganisationType);
    weeztixTicketName = this.optionalColumnWithDefaultValue('weeztix_ticket_name', kWeeztixTicketNameType);
    weeztixTicketNickname = this.optionalColumnWithDefaultValue('weeztix_ticket_nickname', kWeeztixTicketNicknameType);
    weeztixTicketPrice = this.column('weeztix_ticket_price', 'int');
    weeztixTicketCreated = this.column('weeztix_ticket_created', UtcZonedDateTimeType);
    weeztixTicketUpdated = this.column('weeztix_ticket_updated', UtcZonedDateTimeType);
    weeztixTicketDeleted = this.optionalColumnWithDefaultValue('weeztix_ticket_deleted', UtcZonedDateTimeType);

    constructor() {
        super('weeztix_tickets');
    }
}

export const tWeeztixTickets = new WeeztixTicketsTable();
