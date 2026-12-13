// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { z } from 'zod/v4';

/**
 * Normalised `[x, y]` coordinate pair on a festival map, each in `[0, 1]`.
 */
export type MapPoint = [ number, number ];

/**
 * Closed polygon represented as an ordered list of normalised map vertices.
 */
export type MapPolygon = MapPoint[];

/**
 * Bounding box covering one or more normalised map polygons.
 */
interface MapPolygonBounds {
    readonly maxX: number;
    readonly maxY: number;
    readonly minX: number;
    readonly minY: number;
}

/**
 * Minimum and maximum vertex counts accepted for a valid map polygon.
 */
export const kMinPolygonVertices = 3;
export const kMaxPolygonVertices = 64;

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

/**
 * Computes the combined axis-aligned bounding box of `polygons`, or `undefined` when none contain
 * vertices.
 */
export function getMapPolygonBounds(
    polygons: readonly MapPolygon[]): MapPolygonBounds | undefined
{
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    for (const polygon of polygons) {
        for (const [ x, y ] of polygon) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
        }
    }

    if (!Number.isFinite(minX))
        return undefined;

    return { maxX, maxY, minX, minY };
}

/**
 * Collects defined map polygons from an iterable of identified entities into a lookup record.
 */
export function collectMapPolygons(
    entities: Iterable<{ id: number; polygon?: MapPolygon }> | undefined,
): Record<number, MapPolygon> {
    const result: Record<number, MapPolygon> = {};
    if (!entities)
        return result;

    for (const entity of entities) {
        if (entity.polygon)
            result[entity.id] = entity.polygon;
    }

    return result;
}

/**
 * Formats a normalised polygon into an SVG `points` attribute string for an image of `width` ×
 * `height` pixels.
 */
export function formatSvgPoints(polygon: MapPolygon, width: number, height: number): string {
    return polygon
        .map(([ x, y ]) => `${(x * width).toFixed(1)},${(y * height).toFixed(1)}`)
        .join(' ');
}
