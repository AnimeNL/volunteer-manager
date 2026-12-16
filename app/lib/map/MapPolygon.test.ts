// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { collectMapPolygons, formatSvgPoints, getMapPolygonBounds } from './MapPolygon';
import { parseMapPolygon, serializeMapPolygon } from './MapPolygonSchema';

describe('MapPolygon', () => {
    it('round-trips valid polygons and rounds coordinates to 4 decimal places', () => {
        const serialized = serializeMapPolygon([
            [ 0.123456, 0.2 ],
            [ 0.88888, 0.2 ],
            [ 0.5, 0.90001 ],
        ]);

        expect(serialized).toBe('[[0.1235,0.2],[0.8889,0.2],[0.5,0.9]]');
        expect(parseMapPolygon(serialized)).toEqual([
            [ 0.1235, 0.2 ],
            [ 0.8889, 0.2 ],
            [ 0.5, 0.9 ],
        ]);
    });

    it('rejects malformed, out-of-range, or degenerate polygons', () => {
        expect(parseMapPolygon(undefined)).toBeUndefined();
        expect(parseMapPolygon('not-json')).toBeUndefined();
        expect(parseMapPolygon('[[0.1,0.1],[0.2,0.2]]')).toBeUndefined();
        expect(parseMapPolygon('[[-0.1,0.1],[0.2,0.2],[0.3,0.3]]')).toBeUndefined();
        expect(parseMapPolygon('[[0.1,1.5],[0.2,0.2],[0.3,0.3]]')).toBeUndefined();
        expect(serializeMapPolygon([ [ 0.1, 0.1 ], [ 0.2, 0.2 ] ])).toBeNull();
        expect(serializeMapPolygon(null)).toBeNull();
    });

    it('computes combined bounding boxes across multiple polygons', () => {
        expect(getMapPolygonBounds([])).toBeUndefined();
        expect(getMapPolygonBounds([
            [ [ 0.1, 0.2 ], [ 0.4, 0.2 ], [ 0.4, 0.5 ] ],
            [ [ 0.6, 0.1 ], [ 0.9, 0.3 ], [ 0.7, 0.8 ] ],
        ])).toEqual({
            minX: 0.1,
            minY: 0.1,
            maxX: 0.9,
            maxY: 0.8,
        });
    });

    it('collects polygons by entity id and formats SVG points', () => {
        const triangle: [ number, number ][] = [ [ 0, 0 ], [ 0.5, 0.25 ], [ 1, 1 ] ];
        expect(collectMapPolygons(undefined)).toEqual({});
        expect(collectMapPolygons([
            { id: 1 },
            { id: 2, polygon: triangle },
        ])).toEqual({ 2: triangle });
        expect(formatSvgPoints(triangle, 200, 100)).toBe('0.0,0.0 100.0,25.0 200.0,100.0');
    });
});
