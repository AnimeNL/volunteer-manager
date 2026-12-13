// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

import AddIcon from '@mui/icons-material/Add';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CenterFocusStrongOutlinedIcon from '@mui/icons-material/CenterFocusStrongOutlined';
import FitScreenOutlinedIcon from '@mui/icons-material/FitScreenOutlined';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import RemoveIcon from '@mui/icons-material/Remove';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';

import type { MapPoint, MapPolygon } from '@lib/map/MapPolygon';
import { getMapPolygonBounds } from '@lib/map/MapPolygon';

const kMinZoom = 1;
const kMaxZoom = 6;
const kClickThresholdPx = 5;

interface ViewportSize {
    height: number;
    width: number;
}

interface TransformState {
    tx: number;
    ty: number;
    zoom: number;
}

/**
 * Context passed to the SVG overlay renderer of `<MapViewport>`.
 */
export interface MapViewportOverlayContext {
    /**
     * Intrinsic height of the loaded map image, in pixels.
     */
    height: number;

    /**
     * Current CSS pixel scale factor (`baseScale * zoom`) for sizing screen-space controls.
     */
    scale: number;

    /**
     * Converts viewport client coordinates into clamped normalised `[0, 1]` map coordinates.
     */
    toNormalizedPoint: (clientX: number, clientY: number) => MapPoint;

    /**
     * Intrinsic width of the loaded map image, in pixels.
     */
    width: number;
}

/**
 * Props accepted by the `<MapViewport>` component.
 */
interface MapViewportProps {
    alt?: string;
    focusPolygons?: readonly MapPolygon[];
    height?: number | string | Record<string, number | string>;
    mapUrl: string;
    onMapClick?: (point: MapPoint) => void;
    overlay?: (context: MapViewportOverlayContext) => React.ReactNode;
}

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

function clampTransform(
    viewport: ViewportSize,
    image: ViewportSize,
    tx: number,
    ty: number,
    zoom: number): TransformState
{
    const clampedZoom = clamp(zoom, kMinZoom, kMaxZoom);
    const baseScale = Math.min(viewport.width / image.width, viewport.height / image.height);
    const scaledW = image.width * baseScale * clampedZoom;
    const scaledH = image.height * baseScale * clampedZoom;

    const clampedTx = scaledW <= viewport.width
        ? (viewport.width - scaledW) / 2
        : clamp(tx, viewport.width - scaledW, 0);
    const clampedTy = scaledH <= viewport.height
        ? (viewport.height - scaledH) / 2
        : clamp(ty, viewport.height - scaledH, 0);

    return { tx: clampedTx, ty: clampedTy, zoom: clampedZoom };
}

function computeFitTransform(
    viewport: ViewportSize,
    image: ViewportSize,
    focusPolygons?: readonly MapPolygon[]): TransformState
{
    const baseScale = Math.min(viewport.width / image.width, viewport.height / image.height);
    const bounds = focusPolygons?.length ? getMapPolygonBounds(focusPolygons) : undefined;
    if (!bounds)
        return clampTransform(viewport, image, 0, 0, 1);

    const boxW = Math.max((bounds.maxX - bounds.minX) * image.width, image.width * 0.14);
    const boxH = Math.max((bounds.maxY - bounds.minY) * image.height, image.height * 0.14);
    const desiredScale = Math.min(viewport.width / (boxW * 2.1), viewport.height / (boxH * 2.1));
    const zoom = clamp(desiredScale / baseScale, 1.15, 3.5);

    const effectiveScale = baseScale * zoom;
    const centerX = ((bounds.minX + bounds.maxX) / 2) * image.width;
    const centerY = ((bounds.minY + bounds.maxY) / 2) * image.height;

    return clampTransform(
        viewport, image,
        viewport.width / 2 - centerX * effectiveScale,
        viewport.height / 2 - centerY * effectiveScale,
        zoom);
}

/**
 * Reusable pan-and-zoom map viewport rendering a base floorplan image with an aligned SVG overlay.
 * Supports mouse drag, touch pan, pinch-to-zoom, wheel zoom, and optional auto-focus on polygons.
 */
export function MapViewport(props: MapViewportProps) {
    const { alt = 'Festival map', focusPolygons, height = 420, mapUrl, onMapClick, overlay } =
        props;

    const containerRef = useRef<HTMLDivElement | null>(null);
    const imageRef = useRef<HTMLImageElement | null>(null);

    const [ viewport, setViewport ] = useState<ViewportSize>({ height: 0, width: 0 });
    const [ imageSize, setImageSize ] = useState<ViewportSize | undefined>();
    const [ transform, setTransform ] = useState<TransformState>({ tx: 0, ty: 0, zoom: 1 });

    const transformRef = useRef(transform);
    transformRef.current = transform;

    const pointersRef = useRef(new Map<number, { x: number; y: number }>());
    const dragRef = useRef<{
        moved: boolean;
        startX: number;
        startY: number;
        wasInteractive: boolean;
    } | null>(null);
    const pinchRef = useRef<{ distance: number; midX: number; midY: number } | null>(null);
    const hasInitialFitRef = useRef(false);

    useEffect(() => {
        const element = containerRef.current;
        if (!element)
            return;

        const update = () => {
            setViewport({ height: element.clientHeight, width: element.clientWidth });
        };

        update();
        const observer = new ResizeObserver(update);
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const img = imageRef.current;
        if (img?.complete && img.naturalWidth > 0 && img.naturalHeight > 0)
            setImageSize({ height: img.naturalHeight, width: img.naturalWidth });
    }, []);

    useEffect(() => {
        if (!imageSize || !viewport.width || !viewport.height)
            return;

        if (!hasInitialFitRef.current) {
            hasInitialFitRef.current = true;
            setTransform(computeFitTransform(viewport, imageSize, focusPolygons));
        } else {
            setTransform(prev => clampTransform(viewport, imageSize, prev.tx, prev.ty, prev.zoom));
        }
    }, [ focusPolygons, imageSize, viewport ]);

    const zoomAround = useCallback((factor: number, clientX?: number, clientY?: number) => {
        if (!imageSize || !viewport.width || !viewport.height)
            return;

        const rect = containerRef.current?.getBoundingClientRect();
        const pivotX = clientX !== undefined && rect ? clientX - rect.left : viewport.width / 2;
        const pivotY = clientY !== undefined && rect ? clientY - rect.top : viewport.height / 2;

        setTransform(prev => {
            const nextZoom = clamp(prev.zoom * factor, kMinZoom, kMaxZoom);
            const ratio = nextZoom / prev.zoom;
            return clampTransform(
                viewport, imageSize,
                pivotX - (pivotX - prev.tx) * ratio,
                pivotY - (pivotY - prev.ty) * ratio,
                nextZoom);
        });
    }, [ imageSize, viewport ]);

    useEffect(() => {
        const element = containerRef.current;
        if (!element)
            return;

        const handleWheel = (event: WheelEvent) => {
            event.preventDefault();
            zoomAround(event.deltaY < 0 ? 1.2 : 1 / 1.2, event.clientX, event.clientY);
        };

        element.addEventListener('wheel', handleWheel, { passive: false });
        return () => element.removeEventListener('wheel', handleWheel);
    }, [ zoomAround ]);

    const baseScale = imageSize && viewport.width && viewport.height
        ? Math.min(viewport.width / imageSize.width, viewport.height / imageSize.height)
        : 1;
    const effectiveScale = baseScale * transform.zoom;

    const toNormalizedPoint = useCallback((clientX: number, clientY: number): MapPoint => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect || !imageSize || !viewport.width || !viewport.height)
            return [ 0, 0 ];

        const current = transformRef.current;
        const scale = Math.min(
            viewport.width / imageSize.width,
            viewport.height / imageSize.height) * current.zoom;

        const x = (clientX - rect.left - current.tx) / (imageSize.width * scale);
        const y = (clientY - rect.top - current.ty) / (imageSize.height * scale);
        return [ clamp(x, 0, 1), clamp(y, 0, 1) ];
    }, [ imageSize, viewport ]);

    const handlePointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
        if (event.button === 2)
            return;

        const target = event.target as HTMLElement | null;
        if (target?.closest('[data-map-control]'))
            return;

        const wasInteractive = Boolean(target?.closest('[data-map-interactive]'));
        if (wasInteractive)
            return;

        event.currentTarget.setPointerCapture(event.pointerId);
        pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

        if (pointersRef.current.size === 1) {
            dragRef.current = {
                moved: false,
                startX: event.clientX,
                startY: event.clientY,
                wasInteractive: false,
            };
            pinchRef.current = null;
        } else if (pointersRef.current.size === 2) {
            const [ first, second ] = [ ...pointersRef.current.values() ];
            pinchRef.current = {
                distance: Math.hypot(second.x - first.x, second.y - first.y),
                midX: (first.x + second.x) / 2,
                midY: (first.y + second.y) / 2,
            };
            dragRef.current = null;
        }
    }, []);

    const handlePointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
        const previous = pointersRef.current.get(event.pointerId);
        if (!previous || !imageSize || !viewport.width || !viewport.height)
            return;

        const dx = event.clientX - previous.x;
        const dy = event.clientY - previous.y;
        pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

        if (pointersRef.current.size === 2 && pinchRef.current) {
            const [ first, second ] = [ ...pointersRef.current.values() ];
            const distance = Math.hypot(second.x - first.x, second.y - first.y);
            const midX = (first.x + second.x) / 2;
            const midY = (first.y + second.y) / 2;
            const rect = containerRef.current?.getBoundingClientRect();

            if (pinchRef.current.distance > 0 && rect) {
                const factor = distance / pinchRef.current.distance;
                const panX = midX - pinchRef.current.midX;
                const panY = midY - pinchRef.current.midY;
                const pivotX = midX - rect.left;
                const pivotY = midY - rect.top;

                setTransform(prev => {
                    const nextZoom = clamp(prev.zoom * factor, kMinZoom, kMaxZoom);
                    const ratio = nextZoom / prev.zoom;
                    return clampTransform(
                        viewport, imageSize,
                        pivotX - (pivotX - prev.tx) * ratio + panX,
                        pivotY - (pivotY - prev.ty) * ratio + panY,
                        nextZoom);
                });
            }

            pinchRef.current = { distance, midX, midY };
            return;
        }

        if (dragRef.current) {
            const dist = Math.hypot(
                event.clientX - dragRef.current.startX,
                event.clientY - dragRef.current.startY);
            if (dist >= kClickThresholdPx)
                dragRef.current.moved = true;

            if (dragRef.current.moved) {
                setTransform(prev =>
                    clampTransform(viewport, imageSize, prev.tx + dx, prev.ty + dy, prev.zoom));
            }
        }
    }, [ imageSize, viewport ]);

    const handlePointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
        const wasClick = dragRef.current && !dragRef.current.moved &&
            !dragRef.current.wasInteractive && pointersRef.current.size === 1;

        pointersRef.current.delete(event.pointerId);
        if (pointersRef.current.size < 2)
            pinchRef.current = null;
        if (pointersRef.current.size === 0)
            dragRef.current = null;

        if (wasClick && onMapClick)
            onMapClick(toNormalizedPoint(event.clientX, event.clientY));
    }, [ onMapClick, toNormalizedPoint ]);

    const handleFit = useCallback(() => {
        if (imageSize && viewport.width && viewport.height)
            setTransform(computeFitTransform(viewport, imageSize));
    }, [ imageSize, viewport ]);

    const handleFocus = useCallback(() => {
        if (imageSize && viewport.width && viewport.height && focusPolygons?.length)
            setTransform(computeFitTransform(viewport, imageSize, focusPolygons));
    }, [ focusPolygons, imageSize, viewport ]);

    const hasFocus = Boolean(focusPolygons?.length);

    return (
        <Box
            ref={containerRef}
            onPointerCancel={handlePointerUp}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onTouchStart={event => event.stopPropagation()}
            sx={{
                bgcolor: 'action.hover',
                borderRadius: 1.5,
                cursor: onMapClick ? 'crosshair' : 'grab',
                height,
                overflow: 'hidden',
                position: 'relative',
                touchAction: 'none',
                userSelect: 'none',
                width: '100%',
                '&:active': {
                    cursor: onMapClick ? 'crosshair' : 'grabbing',
                },
            }}>
            <Box
                sx={{
                    left: 0,
                    position: 'absolute',
                    top: 0,
                    transform:
                        `translate3d(${transform.tx}px, ${transform.ty}px, 0) ` +
                        `scale(${effectiveScale})`,
                    transformOrigin: '0 0',
                    visibility: imageSize ? 'visible' : 'hidden',
                }}>
                <Box
                    component="img"
                    ref={imageRef}
                    src={mapUrl}
                    alt={alt}
                    draggable={false}
                    onLoad={event => setImageSize({
                        height: event.currentTarget.naturalHeight,
                        width: event.currentTarget.naturalWidth,
                    })}
                    sx={{ display: 'block', pointerEvents: 'none' }} />
                { !!imageSize && !!overlay &&
                    <Box
                        component="svg"
                        viewBox={`0 0 ${imageSize.width} ${imageSize.height}`}
                        sx={{
                            height: imageSize.height,
                            left: 0,
                            overflow: 'visible',
                            position: 'absolute',
                            top: 0,
                            width: imageSize.width,
                        }}>
                        { overlay({
                            height: imageSize.height,
                            scale: effectiveScale,
                            toNormalizedPoint,
                            width: imageSize.width,
                        }) }
                    </Box> }
            </Box>

            <Stack
                data-map-control="true"
                spacing={0.5}
                sx={{ bottom: 12, position: 'absolute', right: 12 }}>
                <Paper elevation={2} sx={{ borderRadius: 2, overflow: 'hidden' }}>
                    <Stack>
                        <Tooltip title="Zoom in" placement="left">
                            <IconButton size="small" aria-label="Zoom in"
                                        onClick={() => zoomAround(1.35)}>
                                <AddIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                        <Tooltip title="Zoom out" placement="left">
                            <IconButton size="small" aria-label="Zoom out"
                                        onClick={() => zoomAround(1 / 1.35)}>
                                <RemoveIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                        <Tooltip title="Fit whole map" placement="left">
                            <IconButton size="small" aria-label="Fit whole map"
                                        onClick={handleFit}>
                                <FitScreenOutlinedIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                    </Stack>
                </Paper>
            </Stack>

            { hasFocus &&
                <Box data-map-control="true" sx={{ bottom: 12, left: 12, position: 'absolute' }}>
                    <Button
                        size="small"
                        variant="contained"
                        color="secondary"
                        startIcon={ <CenterFocusStrongOutlinedIcon fontSize="small" /> }
                        onClick={handleFocus}
                        sx={{ borderRadius: 9999, textTransform: 'none' }}>
                        Focus
                    </Button>
                </Box> }
        </Box>
    );
}
