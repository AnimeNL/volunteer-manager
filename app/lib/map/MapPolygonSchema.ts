// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { z } from 'zod/v4';

import type { MapPolygon } from './MapPolygon';

import { kMaxPolygonVertices, kMinPolygonVertices } from './MapPolygon';

/**
 * Zod schema validating a normalised map polygon payload.
 */
export const kMapPolygonSchema = z.array(
    z.tuple([ z.number().min(0).max(1), z.number().min(0).max(1) ]),
).min(kMinPolygonVertices).max(kMaxPolygonVertices);

/**
 * Rounds a normalised coordinate to four decimal places for compact JSON persistence.
 */
function roundCoordinate(value: number): number {
    return Math.round(Math.max(0, Math.min(1, value)) * 10_000) / 10_000;
}

/**
 * Parses a JSON-encoded polygon column from the database, returning `undefined` when unset or
 * invalid.
 */
export function parseMapPolygon(raw: string | null | undefined): MapPolygon | undefined {
    if (!raw)
        return undefined;

    try {
        const parsed = kMapPolygonSchema.safeParse(JSON.parse(raw));
        return parsed.success ? parsed.data : undefined;
    } catch {
        return undefined;
    }
}

/**
 * Serializes a polygon into compact JSON for database storage, returning `null` when empty or
 * invalid.
 */
export function serializeMapPolygon(polygon: MapPolygon | null | undefined): string | null {
    if (!polygon)
        return null;

    const normalized = polygon.map(([ x, y ]) => [ roundCoordinate(x), roundCoordinate(y) ]);
    const parsed = kMapPolygonSchema.safeParse(normalized);
    return parsed.success ? JSON.stringify(parsed.data) : null;
}
