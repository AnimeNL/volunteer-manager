// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { kTemporalZonedDateTime } from './ZodHelpers';

describe('ZodHelpers', () => {
    it('can correctly validate the Temporal.ZonedDateTime type', () => {
        expect(
            kTemporalZonedDateTime.parse('1995-12-07T03:24:30+02:00[Africa/Cairo]').toString())
                .toEqual('1995-12-07T01:24:30+00:00[UTC]');
        expect(
            kTemporalZonedDateTime.parse('1995-12-07T03:24:30+02:00[Africa/Cairo][u-ca=islamic]')
                .toString())
                .toEqual('1995-12-07T01:24:30+00:00[UTC]');
        expect(
            kTemporalZonedDateTime.parse('1995-12-07T01:24:30Z').toString())
                .toEqual('1995-12-07T01:24:30+00:00[UTC]');
        expect(
            kTemporalZonedDateTime.parse('1995-12-07T03:24:30+02:00').toString())
                .toEqual('1995-12-07T01:24:30+00:00[UTC]');

        expect(() => kTemporalZonedDateTime.parse('1995-12-07T03:24:30')).toThrow();
        expect(() => kTemporalZonedDateTime.parse('1995-12-07 03:24:30')).toThrow();
        expect(() => kTemporalZonedDateTime.parse('')).toThrow();
    });
});
