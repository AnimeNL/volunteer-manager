// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Card from '@mui/material/Card';
import { useTheme } from '@mui/material/styles';

import type { MapPolygon } from '@lib/map/MapPolygon';
import { MapViewport, useMapViewportOverlay } from '@components/MapViewport';
import { formatSvgPoints } from '@lib/map/MapPolygon';

/**
 * Props accepted by the `<ScheduleMapViewer>` component.
 */
interface ScheduleMapViewerProps {
    alt: string;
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
    const { alt, mapUrl, parentPolygon, polygons } = props;
    const theme = useTheme();
    const palette = (theme.vars || theme).palette;

    const focusPolygons = polygons.length > 0
        ? polygons
        : (parentPolygon ? [ parentPolygon ] : undefined);

    return (
        <Card sx={{ overflow: 'hidden' }}>
            <MapViewport
                alt={alt}
                focusPolygons={focusPolygons}
                height={{ xs: 'calc(100dvh - 210px)', md: 580 }}
                mapUrl={mapUrl}>
                <ScheduleMapOverlay
                    parentPolygon={parentPolygon}
                    polygons={polygons}
                    strokeColor={palette.primary.main} />
            </MapViewport>
        </Card>
    );
}
