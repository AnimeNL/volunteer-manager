// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type React from 'react';
import {
    createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState,
} from 'react';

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

import type { MapPoint, MapPolygon } from '@lib/map';
import { getMapPolygonBounds } from '@lib/map';

const kMinZoom = 1;
const kMaxZoom = 6;
const kClickThresholdPx = 5;
const kDoubleTapDelayMs = 300;
const kDoubleTapDistancePx = 28;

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

const MapViewportOverlayReactContext = createContext<MapViewportOverlayContext | null>(null);

/**
 * Returns the active `<MapViewport>` overlay metrics and coordinate converter.
 */
export function useMapViewportOverlay(): MapViewportOverlayContext {
    const context = useContext(MapViewportOverlayReactContext);
    if (!context)
        throw new Error('useMapViewportOverlay must be used within a <MapViewport> overlay');

    return context;
}

/**
 * Props accepted by the `<MapViewport>` component.
 */
interface MapViewportProps {
    alt?: string;
    /**
     * Border radius applied to the map viewport surface. Defaults to `1.5`.
     */
    borderRadius?: number | string | Record<string, number | string>;
    children?: React.ReactNode;
    /**
     * Bottom offset applied to the zoom controls and Focus pill. Defaults to `12`.
     */
    controlsBottomOffset?: number | string | Record<string, number | string>;
    /**
     * Identifier for the active focus target. Changing this on the same `mapUrl` smoothly
     * re-fits the camera to `focusPolygons`.
     */
    focusKey?: string;
    focusPolygons?: readonly MapPolygon[];
    height?: number | string | Record<string, number | string>;
    mapUrl: string;
    onMapClick?: (point: MapPoint) => void;
}

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

function getBaseScale(viewport: ViewportSize, image: ViewportSize): number {
    return Math.min(viewport.width / image.width, viewport.height / image.height);
}

function clampTransform(
    viewport: ViewportSize, image: ViewportSize, tx: number, ty: number, zoom: number,
): TransformState {
    const clampedZoom = clamp(zoom, kMinZoom, kMaxZoom);
    const scale = getBaseScale(viewport, image) * clampedZoom;
    const scaledW = image.width * scale;
    const scaledH = image.height * scale;

    return {
        tx: scaledW <= viewport.width
            ? (viewport.width - scaledW) / 2
            : clamp(tx, viewport.width - scaledW, 0),
        ty: scaledH <= viewport.height
            ? (viewport.height - scaledH) / 2
            : clamp(ty, viewport.height - scaledH, 0),
        zoom: clampedZoom,
    };
}

function applyZoom(
    viewport: ViewportSize, image: ViewportSize, prev: TransformState,
    factor: number, pivotX: number, pivotY: number, panX = 0, panY = 0,
): TransformState {
    const nextZoom = clamp(prev.zoom * factor, kMinZoom, kMaxZoom);
    const ratio = nextZoom / prev.zoom;
    return clampTransform(
        viewport, image,
        pivotX - (pivotX - prev.tx) * ratio + panX,
        pivotY - (pivotY - prev.ty) * ratio + panY,
        nextZoom);
}

function computeFitTransform(
    viewport: ViewportSize, image: ViewportSize, focusPolygons?: readonly MapPolygon[],
): TransformState {
    const baseScale = getBaseScale(viewport, image);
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

function getPinchState(pointers: Map<number, { x: number; y: number }>) {
    const [ first, second ] = [ ...pointers.values() ];
    return {
        distance: Math.hypot(second.x - first.x, second.y - first.y),
        midX: (first.x + second.x) / 2,
        midY: (first.y + second.y) / 2,
    };
}

/**
 * Reusable pan-and-zoom map viewport rendering a base floorplan image with an aligned SVG overlay.
 * Supports mouse drag, touch pan, pinch-to-zoom, wheel zoom, and optional auto-focus on polygons.
 */
export function MapViewport(props: MapViewportProps) {
    const {
        alt = 'Festival map',
        borderRadius = 1.5,
        children,
        controlsBottomOffset = 12,
        focusKey,
        focusPolygons,
        height = 420,
        mapUrl,
        onMapClick,
    } = props;

    const containerRef = useRef<HTMLDivElement | null>(null);
    const imageRef = useRef<HTMLImageElement | null>(null);

    const [ viewport, setViewport ] = useState<ViewportSize>({ height: 0, width: 0 });
    const [ loadedImage, setLoadedImage ] = useState<ViewportSize & { url: string } | undefined>();
    const [ transform, setTransform ] = useState<TransformState>({ tx: 0, ty: 0, zoom: 1 });
    const [ animateTransform, setAnimateTransform ] = useState(false);

    const imageSize = loadedImage?.url === mapUrl ? loadedImage : undefined;
    const isReady = Boolean(imageSize && viewport.width && viewport.height);

    const transformRef = useRef(transform);
    const focusPolygonsRef = useRef(focusPolygons);

    useLayoutEffect(() => {
        transformRef.current = transform;
        focusPolygonsRef.current = focusPolygons;
    });

    const fittedRef = useRef<{ focusKey?: string; mapUrl?: string }>({});
    const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
    const gestureRef = useRef<{
        drag: { moved: boolean; startX: number; startY: number } | null;
        pinch: { distance: number; midX: number; midY: number } | null;
        pointers: Map<number, { x: number; y: number }>;
    }>({ drag: null, pinch: null, pointers: new Map() });

    useEffect(() => {
        const element = containerRef.current;
        if (!element)
            return;

        const update = () => setViewport(prev =>
            prev.height === element.clientHeight && prev.width === element.clientWidth
                ? prev : { height: element.clientHeight, width: element.clientWidth });

        update();
        const observer = new ResizeObserver(update);
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const img = imageRef.current;
        if (img?.complete && img.naturalWidth > 0 && img.naturalHeight > 0)
            setLoadedImage({ height: img.naturalHeight, url: mapUrl, width: img.naturalWidth });
    }, [ mapUrl ]);

    useEffect(() => {
        if (!imageSize || !viewport.width || !viewport.height)
            return;

        if (fittedRef.current.mapUrl !== mapUrl) {
            fittedRef.current = { focusKey, mapUrl };
            setAnimateTransform(false);
            setTransform(computeFitTransform(viewport, imageSize, focusPolygonsRef.current));
        } else if (fittedRef.current.focusKey !== focusKey) {
            fittedRef.current = { focusKey, mapUrl };
            setAnimateTransform(true);
            setTransform(computeFitTransform(viewport, imageSize, focusPolygonsRef.current));
        } else {
            setAnimateTransform(false);
            setTransform(prev => clampTransform(viewport, imageSize, prev.tx, prev.ty, prev.zoom));
        }
    }, [ focusKey, imageSize, mapUrl, viewport ]);

    const zoomAround = useCallback((
        factor: number,
        options?: { animate?: boolean; clientX?: number; clientY?: number },
    ) => {
        if (!imageSize || !viewport.width || !viewport.height)
            return;

        const rect = containerRef.current?.getBoundingClientRect();
        const pivotX = options?.clientX !== undefined && rect
            ? options.clientX - rect.left
            : viewport.width / 2;
        const pivotY = options?.clientY !== undefined && rect
            ? options.clientY - rect.top
            : viewport.height / 2;

        setAnimateTransform(Boolean(options?.animate));
        setTransform(prev => applyZoom(viewport, imageSize, prev, factor, pivotX, pivotY));
    }, [ imageSize, viewport ]);

    useEffect(() => {
        const element = containerRef.current;
        if (!element)
            return;

        const handleWheel = (event: WheelEvent) => {
            event.preventDefault();
            zoomAround(event.deltaY < 0 ? 1.2 : 1 / 1.2, {
                clientX: event.clientX,
                clientY: event.clientY,
            });
        };

        element.addEventListener('wheel', handleWheel, { passive: false });
        return () => element.removeEventListener('wheel', handleWheel);
    }, [ zoomAround ]);

    const effectiveScale = (isReady ? getBaseScale(viewport, imageSize!) : 1) * transform.zoom;

    const toNormalizedPoint = (clientX: number, clientY: number): MapPoint => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect || !imageSize || !viewport.width || !viewport.height)
            return [ 0, 0 ];

        const current = transformRef.current;
        const scale = getBaseScale(viewport, imageSize) * current.zoom;
        const x = (clientX - rect.left - current.tx) / (imageSize.width * scale);
        const y = (clientY - rect.top - current.ty) / (imageSize.height * scale);
        return [ clamp(x, 0, 1), clamp(y, 0, 1) ];
    };

    function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
        const target = event.target as Element | null;
        if (event.button !== 0 || target?.closest('[data-map-control], [data-map-interactive]'))
            return;

        const gesture = gestureRef.current;
        event.currentTarget.setPointerCapture(event.pointerId);
        gesture.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

        if (gesture.pointers.size === 1) {
            gesture.drag = { moved: false, startX: event.clientX, startY: event.clientY };
            gesture.pinch = null;
        } else if (gesture.pointers.size === 2) {
            gesture.pinch = getPinchState(gesture.pointers);
            gesture.drag = null;
            lastTapRef.current = null;
        }
    }

    function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
        const gesture = gestureRef.current;
        const previous = gesture.pointers.get(event.pointerId);
        if (!previous || !isReady || !imageSize)
            return;

        const dx = event.clientX - previous.x;
        const dy = event.clientY - previous.y;
        gesture.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

        if (gesture.pointers.size === 2 && gesture.pinch) {
            const nextPinch = getPinchState(gesture.pointers);
            const rect = containerRef.current?.getBoundingClientRect();

            if (gesture.pinch.distance > 0 && rect) {
                const factor = nextPinch.distance / gesture.pinch.distance;
                const panX = nextPinch.midX - gesture.pinch.midX;
                const panY = nextPinch.midY - gesture.pinch.midY;
                const pivotX = nextPinch.midX - rect.left;
                const pivotY = nextPinch.midY - rect.top;

                setAnimateTransform(false);
                setTransform(prev =>
                    applyZoom(viewport, imageSize, prev, factor, pivotX, pivotY, panX, panY));
            }

            gesture.pinch = nextPinch;
            return;
        }

        if (!gesture.drag)
            return;

        const dist = Math.hypot(
            event.clientX - gesture.drag.startX, event.clientY - gesture.drag.startY);
        if (dist >= kClickThresholdPx) {
            gesture.drag.moved = true;
            lastTapRef.current = null;
        }

        if (gesture.drag.moved) {
            setAnimateTransform(false);
            setTransform(prev =>
                clampTransform(viewport, imageSize, prev.tx + dx, prev.ty + dy, prev.zoom));
        }
    }

    function handlePointerEnd(event: React.PointerEvent<HTMLDivElement>) {
        const gesture = gestureRef.current;
        const wasClick = event.type !== 'pointercancel' &&
            Boolean(gesture.drag && !gesture.drag.moved) &&
            gesture.pointers.size === 1;

        if (event.type === 'pointercancel')
            lastTapRef.current = null;

        gesture.pointers.delete(event.pointerId);
        if (gesture.pointers.size < 2)
            gesture.pinch = null;
        if (gesture.pointers.size === 0)
            gesture.drag = null;

        if (!wasClick)
            return;

        if (onMapClick) {
            onMapClick(toNormalizedPoint(event.clientX, event.clientY));
            return;
        }

        if (!isReady || !imageSize)
            return;

        const now = event.timeStamp;
        const lastTap = lastTapRef.current;
        if (lastTap && now - lastTap.time <= kDoubleTapDelayMs &&
            Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) <= kDoubleTapDistancePx)
        {
            lastTapRef.current = null;
            const fitZoom = computeFitTransform(viewport, imageSize, focusPolygonsRef.current).zoom;
            if (transformRef.current.zoom >= Math.max(2.5, fitZoom * 1.35) ||
                transformRef.current.zoom >= kMaxZoom - 0.1)
            {
                fitTo(focusPolygonsRef.current, { animate: true });
            } else {
                zoomAround(2, { animate: true, clientX: event.clientX, clientY: event.clientY });
            }
            return;
        }

        lastTapRef.current = { time: now, x: event.clientX, y: event.clientY };
    }

    function fitTo(polygons?: readonly MapPolygon[], options?: { animate?: boolean }) {
        if (isReady && imageSize) {
            setAnimateTransform(Boolean(options?.animate));
            setTransform(computeFitTransform(viewport, imageSize, polygons));
        }
    }

    const canZoomIn = transform.zoom < kMaxZoom - 0.01;
    const canZoomOut = transform.zoom > kMinZoom + 0.01;

    return (
        <Box
            ref={containerRef}
            onPointerCancel={handlePointerEnd}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            sx={{
                bgcolor: 'action.hover',
                borderRadius,
                cursor: onMapClick ? 'crosshair' : 'grab',
                height,
                overflow: 'hidden',
                position: 'relative',
                touchAction: 'none',
                userSelect: 'none',
                width: '100%',
                '&:active': { cursor: onMapClick ? 'crosshair' : 'grabbing' },
            }}>
            <Box sx={{
                left: 0,
                position: 'absolute',
                top: 0,
                transform: `translate3d(${transform.tx}px, ${transform.ty}px, 0) ` +
                    `scale(${effectiveScale})`,
                transformOrigin: '0 0',
                transition: animateTransform
                    ? 'transform 200ms cubic-bezier(0.2, 0, 0, 1)'
                    : 'none',
                visibility: imageSize ? 'visible' : 'hidden',
                '@media (prefers-reduced-motion: reduce)': {
                    transition: 'none',
                },
            }}>
                <Box
                    component="img" ref={imageRef} src={mapUrl} alt={alt} draggable={false}
                    onLoad={event => setLoadedImage({
                        height: event.currentTarget.naturalHeight,
                        url: mapUrl,
                        width: event.currentTarget.naturalWidth,
                    })}
                    sx={{ display: 'block', pointerEvents: 'none' }} />
                { !!imageSize && !!children &&
                    <Box component="svg" viewBox={`0 0 ${imageSize.width} ${imageSize.height}`}
                         sx={{
                             height: imageSize.height,
                             left: 0,
                             overflow: 'visible',
                             position: 'absolute',
                             top: 0,
                             width: imageSize.width,
                         }}>
                        <MapViewportOverlayReactContext value={{
                            height: imageSize.height,
                            scale: effectiveScale,
                            toNormalizedPoint,
                            width: imageSize.width,
                        }}>
                            {children}
                        </MapViewportOverlayReactContext>
                    </Box> }
            </Box>

            <Paper data-map-control="true" elevation={2} sx={{
                borderRadius: 2,
                bottom: controlsBottomOffset,
                overflow: 'hidden',
                position: 'absolute',
                right: 12,
            }}>
                <Stack>
                    <Tooltip title="Zoom in" placement="left">
                        <Box component="span" sx={{ display: 'inline-flex' }}>
                            <IconButton
                                aria-label="Zoom in"
                                disabled={!canZoomIn}
                                onClick={() => zoomAround(1.35, { animate: true })}
                                size="small"
                                sx={{ height: { xs: 44, md: 34 }, width: { xs: 44, md: 34 } }}>
                                <AddIcon fontSize="small" />
                            </IconButton>
                        </Box>
                    </Tooltip>
                    <Tooltip title="Zoom out" placement="left">
                        <Box component="span" sx={{ display: 'inline-flex' }}>
                            <IconButton
                                aria-label="Zoom out"
                                disabled={!canZoomOut}
                                onClick={() => zoomAround(1 / 1.35, { animate: true })}
                                size="small"
                                sx={{ height: { xs: 44, md: 34 }, width: { xs: 44, md: 34 } }}>
                                <RemoveIcon fontSize="small" />
                            </IconButton>
                        </Box>
                    </Tooltip>
                    <Tooltip title="Fit whole map" placement="left">
                        <IconButton
                            aria-label="Fit whole map"
                            onClick={() => fitTo(undefined, { animate: true })}
                            size="small"
                            sx={{ height: { xs: 44, md: 34 }, width: { xs: 44, md: 34 } }}>
                            <FitScreenOutlinedIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                </Stack>
            </Paper>

            { !!focusPolygons?.length &&
                <Box data-map-control="true" sx={{
                    bottom: controlsBottomOffset,
                    left: 12,
                    position: 'absolute',
                }}>
                    <Button
                        color="secondary"
                        onClick={() => fitTo(focusPolygons, { animate: true })}
                        size="small"
                        startIcon={ <CenterFocusStrongOutlinedIcon fontSize="small" /> }
                        sx={{
                            borderRadius: 9999,
                            minHeight: { xs: 44, md: 32 },
                            px: { xs: 2, md: 1.5 },
                            textTransform: 'none',
                        }}
                        variant="contained">
                        Focus
                    </Button>
                </Box> }
        </Box>
    );
}
