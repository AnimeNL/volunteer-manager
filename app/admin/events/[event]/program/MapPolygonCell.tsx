// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type React from 'react';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import IconButton from '@mui/material/IconButton';
import MapIcon from '@mui/icons-material/Map';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import UndoIcon from '@mui/icons-material/Undo';
import { useTheme } from '@mui/material/styles';

import type { MapPoint, MapPolygon } from '@lib/map/MapPolygon';
import type { MapViewportOverlayContext } from '@components/MapViewport';
import { MapViewport } from '@components/MapViewport';
import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { formatSvgPoints } from '@lib/map/MapPolygon';

import { updateProgramPolygon } from './ProgramActions';

/**
 * Context passed from `ProgramAreasPage` and `ProgramLocationsPage` into `<MapPolygonCell>`.
 */
interface MapPolygonCellContext {
    canEdit: boolean;
    eventSlug: string;
    kind: 'area' | 'location';
    mapUrl?: string;
    parentPolygons?: Record<number, MapPolygon>;
    siblingPolygons?: Record<number, MapPolygon>;
}

interface MapPolygonRow {
    areaId?: number;
    displayName?: string | null;
    id: number;
    name: string;
    polygon?: MapPolygon;
}

/**
 * Header component for the map polygon column in program area and location tables.
 */
export function MapPolygonHeader() {
    return (
        <Tooltip title="Map polygon">
            <MapIcon color="primary" fontSize="small" />
        </Tooltip>
    );
}

/**
 * DataTable cell rendering a map status icon button that opens a lightweight polygon editor dialog.
 */
export function MapPolygonCell(props: {
    context?: MapPolygonCellContext;
    row: MapPolygonRow;
}) {
    const { context, row } = props;
    const router = useRouter();
    const theme = useTheme();

    const [ overridePolygon, setOverridePolygon ] =
        useState<{ forRow: MapPolygon | undefined; value: MapPolygon | undefined } | undefined>();
    const [ open, setOpen ] = useState(false);
    const [ draft, setDraft ] = useState<MapPoint[]>([]);
    const [ initialFocus, setInitialFocus ] = useState<readonly MapPolygon[] | undefined>();
    const [ error, setError ] = useState<string | undefined>();
    const [ saving, setSaving ] = useState(false);

    const dragIndexRef = useRef<number | null>(null);
    const toNormalizedRef = useRef<MapViewportOverlayContext['toNormalizedPoint'] | null>(null);

    const currentPolygon = overridePolygon && overridePolygon.forRow === row.polygon
        ? overridePolygon.value
        : row.polygon;
    const entityName = row.displayName || row.name;

    const parentPolygon = context?.kind === 'location' && row.areaId !== undefined
        ? context.parentPolygons?.[row.areaId]
        : undefined;

    const siblingList = useMemo(() => {
        if (!context?.siblingPolygons)
            return [];

        return Object.entries(context.siblingPolygons)
            .filter(([ id ]) => Number(id) !== row.id)
            .map(([ id, polygon ]) => ({ id, polygon }));
    }, [ context?.siblingPolygons, row.id ]);

    const handleOpen = useCallback(() => {
        const startPoints = currentPolygon ? [ ...currentPolygon ] : [];
        const focusTarget = startPoints.length >= 3
            ? [ startPoints ]
            : (parentPolygon ? [ parentPolygon ] : undefined);

        setDraft(startPoints);
        setInitialFocus(focusTarget);
        setError(undefined);
        setOpen(true);
    }, [ currentPolygon, parentPolygon ]);

    const handleClose = useCallback(() => {
        if (!saving)
            setOpen(false);
    }, [ saving ]);

    const handleAddVertex = useCallback((point: MapPoint) => {
        if (!context?.canEdit)
            return;

        setDraft(prev => prev.length < 64 ? [ ...prev, point ] : prev);
    }, [ context?.canEdit ]);

    const handleHandlePointerDown = useCallback(
        (index: number, event: React.PointerEvent<SVGCircleElement>) => {
            if (!context?.canEdit || event.button === 2)
                return;

            event.stopPropagation();
            event.currentTarget.setPointerCapture(event.pointerId);
            dragIndexRef.current = index;
        }, [ context?.canEdit ]);

    const handleHandlePointerMove = useCallback((event: React.PointerEvent<SVGCircleElement>) => {
        const index = dragIndexRef.current;
        const toNormalized = toNormalizedRef.current;
        if (index === null || !toNormalized)
            return;

        event.stopPropagation();
        const nextPoint = toNormalized(event.clientX, event.clientY);
        setDraft(prev => prev.map((pt, i) => i === index ? nextPoint : pt));
    }, []);

    const handleHandlePointerUp = useCallback((event: React.PointerEvent<SVGCircleElement>) => {
        if (dragIndexRef.current !== null) {
            event.stopPropagation();
            dragIndexRef.current = null;
        }
    }, []);

    const handleDeleteVertex = useCallback(
        (index: number, event: React.MouseEvent<SVGCircleElement>) => {
            event.preventDefault();
            event.stopPropagation();
            if (!context?.canEdit)
                return;

            setDraft(prev => prev.filter((_, i) => i !== index));
        }, [ context?.canEdit ]);

    const handleSave = useCallback(async () => {
        if (!context || saving || (draft.length > 0 && draft.length < 3))
            return;

        setError(undefined);
        setSaving(true);

        try {
            const payloadPolygon = draft.length >= 3 ? draft : null;
            const response = await updateProgramPolygon(context.eventSlug, {
                entityName,
                id: row.id,
                kind: context.kind,
                polygon: payloadPolygon,
            });

            if (response.success) {
                setOverridePolygon({ forRow: row.polygon, value: payloadPolygon ?? undefined });
                setOpen(false);
                router.refresh();
            } else {
                setError(response.error ?? 'Unable to save the map polygon.');
            }
        } catch {
            setError('Unable to save the map polygon.');
        } finally {
            setSaving(false);
        }
    }, [ context, draft, entityName, row.id, row.polygon, router, saving ]);

    if (!context?.mapUrl) {
        return (
            <Tooltip title="Upload a festival map in Event Settings first">
                <MapOutlinedIcon color="disabled" fontSize="small" />
            </Tooltip>
        );
    }

    const canSave = draft.length === 0 || draft.length >= 3;
    const isMapped = Boolean(currentPolygon?.length);
    const palette = (theme.vars || theme).palette;
    const vertexLabel = draft.length >= 3
        ? `${draft.length} vertices`
        : (draft.length > 0 ? `${draft.length} pts (need at least 3)` : 'No polygon');

    return (
        <>
            <Tooltip title={isMapped ? 'Edit map polygon' : 'Set map polygon'}>
                <IconButton
                    size="small"
                    onClick={handleOpen}
                    aria-label={`Edit map for ${entityName}`}>
                    { isMapped && <MapIcon color="success" fontSize="small" /> }
                    { !isMapped && <MapOutlinedIcon color="action" fontSize="small" /> }
                </IconButton>
            </Tooltip>
            { open &&
                <ResponsiveDialog
                    open={open}
                    onClose={handleClose}
                    maxWidth="lg"
                    title={`Map polygon — ${entityName}`}
                    closeLabel="Cancel"
                    additionalButtons={
                        context.canEdit &&
                            <Button
                                variant="contained"
                                size="small"
                                disabled={!canSave}
                                loading={saving}
                                onClick={handleSave}>
                                Save
                            </Button>
                    }>
                    { !!error && <Alert severity="error">{error}</Alert> }
                    <Stack direction="row" spacing={1} sx={{
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                    }}>
                        <Chip
                            size="small"
                            label={vertexLabel}
                            color={draft.length >= 3 ? 'primary' : 'default'} />
                        { context.canEdit &&
                            <Stack direction="row" spacing={1}>
                                <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={ <UndoIcon fontSize="small" /> }
                                    disabled={draft.length === 0 || saving}
                                    onClick={() => setDraft(prev => prev.slice(0, -1))}>
                                    Undo
                                </Button>
                                <Button
                                    size="small"
                                    variant="outlined"
                                    color="error"
                                    startIcon={ <DeleteOutlinedIcon fontSize="small" /> }
                                    disabled={draft.length === 0 || saving}
                                    onClick={() => setDraft([])}>
                                    Clear
                                </Button>
                            </Stack> }
                    </Stack>
                    <MapViewport
                        mapUrl={context.mapUrl}
                        focusPolygons={initialFocus}
                        height={420}
                        onMapClick={context.canEdit ? handleAddVertex : undefined}
                        overlay={({ height, scale, toNormalizedPoint, width }) => {
                            toNormalizedRef.current = toNormalizedPoint;
                            const handleRadius = 7 / Math.max(scale, 0.1);

                            return (
                                <>
                                    { siblingList.map(sibling => (
                                        <polygon
                                            key={sibling.id}
                                            points={formatSvgPoints(sibling.polygon, width, height)}
                                            fill="rgba(0, 0, 0, 0.04)"
                                            stroke={palette.text.disabled}
                                            strokeWidth={1}
                                            vectorEffect="non-scaling-stroke" />
                                    )) }
                                    { !!parentPolygon &&
                                        <polygon
                                            points={formatSvgPoints(parentPolygon, width, height)}
                                            fill="none"
                                            stroke={palette.primary.main}
                                            strokeDasharray="6 4"
                                            strokeOpacity={0.6}
                                            strokeWidth={1.5}
                                            vectorEffect="non-scaling-stroke" /> }
                                    { draft.length >= 2 &&
                                        <polygon
                                            points={formatSvgPoints(draft, width, height)}
                                            fill={palette.primary.main}
                                            fillOpacity={draft.length >= 3 ? 0.22 : 0}
                                            stroke={palette.primary.main}
                                            strokeLinejoin="round"
                                            strokeWidth={2.5}
                                            vectorEffect="non-scaling-stroke" /> }
                                    { context.canEdit && draft.map(([ x, y ], index) => (
                                        <circle
                                            key={index}
                                            data-map-interactive="true"
                                            cx={x * width}
                                            cy={y * height}
                                            r={handleRadius}
                                            fill={palette.background.paper}
                                            stroke={palette.primary.main}
                                            strokeWidth={2.5}
                                            vectorEffect="non-scaling-stroke"
                                            style={{ cursor: 'move' }}
                                            onContextMenu={event => handleDeleteVertex(index, event)}
                                            onPointerDown={
                                                event => handleHandlePointerDown(index, event)
                                            }
                                            onPointerMove={handleHandlePointerMove}
                                            onPointerUp={handleHandlePointerUp}
                                            onPointerCancel={handleHandlePointerUp} />
                                    )) }
                                </>
                            );
                        }} />
                    { context.canEdit &&
                        <Typography variant="caption" color="text.secondary">
                            Click the map to add vertices, drag handles to adjust, or right-click a
                            handle to remove it. Drag empty space to pan and scroll to zoom.
                        </Typography> }
                </ResponsiveDialog> }
        </>
    );
}
