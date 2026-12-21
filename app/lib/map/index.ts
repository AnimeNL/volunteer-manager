// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

export type { MapPoint, MapPolygon } from './MapPolygon';

export { collectMapPolygons, formatSvgPoints, getMapPolygonBounds, kMaxPolygonVertices,
    kMinPolygonVertices } from './MapPolygon';
export { kMapPolygonSchema, parseMapPolygon, serializeMapPolygon } from './MapPolygonSchema';
