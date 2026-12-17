// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.
//
// DO NOT EDIT:
//
// This file has been auto-generated from a database schema. Any changes will be overwritten.
// See scripts/ts-sql.build.mjs for more details.
//

import { Table } from 'ts-sql-query/Table';

import type { DBConnection } from '../Connection';
import { createEncryptedColumnAdapter } from '../ColumnCrypto';
import { TemporalTypeAdapter } from '../TemporalTypeAdapter';

const kWeeztixTicketMetaNicknameAdapter = createEncryptedColumnAdapter({
    table: 'weeztix_tickets',
    column: 'weeztix_ticket_meta_nickname',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_WEEZTIX',
    typeName: 'EncryptedWeeztixTicketsWeeztixTicketMetaNickname',
});

const kWeeztixTicketMetaOrganisationAdapter = createEncryptedColumnAdapter({
    table: 'weeztix_tickets',
    column: 'weeztix_ticket_meta_organisation',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_WEEZTIX',
    typeName: 'EncryptedWeeztixTicketsWeeztixTicketMetaOrganisation',
});

const kWeeztixTicketNameAdapter = createEncryptedColumnAdapter({
    table: 'weeztix_tickets',
    column: 'weeztix_ticket_name',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_WEEZTIX',
    typeName: 'EncryptedWeeztixTicketsWeeztixTicketName',
    anonymizedLabel: '(anonymized)',
});

const kWeeztixTicketNicknameAdapter = createEncryptedColumnAdapter({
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
    weeztixTicketMetaNickname = this.optionalColumnWithDefaultValue<string>('weeztix_ticket_meta_nickname', 'custom', 'EncryptedWeeztixTicketsWeeztixTicketMetaNickname', kWeeztixTicketMetaNicknameAdapter);
    weeztixTicketMetaOrganisation = this.optionalColumnWithDefaultValue<string>('weeztix_ticket_meta_organisation', 'custom', 'EncryptedWeeztixTicketsWeeztixTicketMetaOrganisation', kWeeztixTicketMetaOrganisationAdapter);
    weeztixTicketName = this.optionalColumnWithDefaultValue<string>('weeztix_ticket_name', 'custom', 'EncryptedWeeztixTicketsWeeztixTicketName', kWeeztixTicketNameAdapter);
    weeztixTicketNickname = this.optionalColumnWithDefaultValue<string>('weeztix_ticket_nickname', 'custom', 'EncryptedWeeztixTicketsWeeztixTicketNickname', kWeeztixTicketNicknameAdapter);
    weeztixTicketPrice = this.column('weeztix_ticket_price', 'int');
    weeztixTicketCreated = this.column<Temporal.ZonedDateTime>('weeztix_ticket_created', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    weeztixTicketUpdated = this.column<Temporal.ZonedDateTime>('weeztix_ticket_updated', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    weeztixTicketDeleted = this.optionalColumnWithDefaultValue<Temporal.ZonedDateTime>('weeztix_ticket_deleted', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);

    constructor() {
        super('weeztix_tickets');
    }
}

export const tWeeztixTickets = new WeeztixTicketsTable();
