// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Card from '@mui/material/Card';

import type { MapPolygon } from '@lib/map';
import { MapViewport, useMapViewportOverlay } from '@components/MapViewport';
import { formatSvgPoints } from '@lib/map';

import { kMobileNavigationClearance } from '../Constants';

/**
 * Props accepted by the `<ScheduleMapViewer>` component.
 */
interface ScheduleMapViewerProps {
    alt: string;
    focusKey: string;
    mapUrl: string;
    parentPolygon?: MapPolygon;
    polygons: readonly MapPolygon[];
}

function ScheduleMapOverlay(props: {
    parentPolygon?: MapPolygon;
    polygons: readonly MapPolygon[];
    strokeColor: string;
}) {
    const { parentPolygon, polygons, strokeColor } = props;
    const { height, width } = useMapViewportOverlay();

    return (
        <>
            { !!parentPolygon &&
                <polygon
                    points={formatSvgPoints(parentPolygon, width, height)}
                    fill="none"
                    stroke={strokeColor}
                    strokeDasharray="6 4"
                    strokeOpacity={0.45}
                    strokeWidth={1.5}
                    vectorEffect="non-scaling-stroke" /> }
            { polygons.map((polygon, index) => (
                <polygon
                    key={index}
                    points={formatSvgPoints(polygon, width, height)}
                    fill={strokeColor}
                    fillOpacity={0.22}
                    stroke={strokeColor}
                    strokeLinejoin="round"
                    strokeWidth={2.5}
                    vectorEffect="non-scaling-stroke" />
            )) }
        </>
    );
}

/**
 * Schedule portal map viewer wrapping `<MapViewport>` with subtle M3 tonal polygon highlights.
 */
export function ScheduleMapViewer(props: ScheduleMapViewerProps) {
    const { alt, focusKey, mapUrl, parentPolygon, polygons } = props;

    const focusPolygons = polygons.length > 0
        ? polygons
        : (parentPolygon ? [ parentPolygon ] : undefined);

    return (
        <Card sx={{
            borderRadius: { xs: 0, md: 1 },
            inset: { xs: 0, md: 'auto' },
            overflow: 'hidden',
            position: { xs: 'absolute', md: 'static' },
        }}>
            <MapViewport
                alt={alt}
                borderRadius={{ xs: 0, md: 1 }}
                controlsBottomOffset={{ xs: kMobileNavigationClearance, md: 12 }}
                focusKey={focusKey}
                focusPolygons={focusPolygons}
                height={{ xs: '100%', md: 580 }}
                mapUrl={mapUrl}>
                <ScheduleMapOverlay
                    parentPolygon={parentPolygon}
                    polygons={polygons}
                    strokeColor="var(--mui-palette-primary-main)" />
            </MapViewport>
        </Card>
    );
}
