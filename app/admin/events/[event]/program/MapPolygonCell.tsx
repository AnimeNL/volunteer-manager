// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type React from 'react';
import { useRef, useState } from 'react';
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
import { MapViewport, useMapViewportOverlay } from '@components/MapViewport';
import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { formatSvgPoints } from '@lib/map/MapPolygon';

import { kMaxPolygonVertices, kMinPolygonVertices } from '@lib/map/MapPolygon';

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
 * Dialog editing or inspecting the map polygon for a single area or location row. Mounted only
 * while open so unopened DataTable cells stay lightweight and draft state starts clean on open.
 */
function MapPolygonEditorDialog(props: {
    context: MapPolygonCellContext & { mapUrl: string };
    entityName: string;
    initialPolygon?: MapPolygon;
    onClose: () => void;
    onSaved: (polygon: MapPolygon | undefined) => void;
    row: MapPolygonRow;
}) {
    const { context, entityName, initialPolygon, onClose, onSaved, row } = props;
    const router = useRouter();
    const theme = useTheme();

    const parentPolygon = context.kind === 'location' && row.areaId !== undefined
        ? context.parentPolygons?.[row.areaId] : undefined;

    const [ draft, setDraft ] = useState<MapPoint[]>(() =>
        initialPolygon ? [ ...initialPolygon ] : []);
    const [ error, setError ] = useState<string | undefined>();
    const [ saving, setSaving ] = useState(false);

    const [ initialFocus ] = useState<readonly MapPolygon[] | undefined>(() => {
        if (initialPolygon && initialPolygon.length >= kMinPolygonVertices)
            return [ initialPolygon ];
        return parentPolygon ? [ parentPolygon ] : undefined;
    });

    const dragIndexRef = useRef<number | null>(null);

    const siblingList = Object.entries(context.siblingPolygons ?? {})
        .filter(([ id ]) => Number(id) !== row.id)
        .map(([ id, polygon ]) => ({ id, polygon }));

    const hasValidPolygon = draft.length >= kMinPolygonVertices;
    const canSave = draft.length === 0 || hasValidPolygon;

    function handleAddVertex(point: MapPoint) {
        if (context.canEdit)
            setDraft(prev => prev.length < kMaxPolygonVertices ? [ ...prev, point ] : prev);
    }

    function handleHandlePointerDown(index: number, event: React.PointerEvent<SVGCircleElement>) {
        if (!context.canEdit || event.button !== 0)
            return;

        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        dragIndexRef.current = index;
    }

    function handleHandlePointerMove(
        event: React.PointerEvent<SVGCircleElement>,
        toNormalized: (clientX: number, clientY: number) => MapPoint)
    {
        const index = dragIndexRef.current;
        if (index === null)
            return;

        event.stopPropagation();
        const nextPoint = toNormalized(event.clientX, event.clientY);
        setDraft(prev => prev.map((pt, i) => i === index ? nextPoint : pt));
    }

    function handleHandlePointerUp(event: React.PointerEvent<SVGCircleElement>) {
        if (dragIndexRef.current !== null) {
            event.stopPropagation();
            dragIndexRef.current = null;
        }
    }

    function handleDeleteVertex(index: number, event: React.MouseEvent<SVGCircleElement>) {
        event.preventDefault();
        event.stopPropagation();
        if (!context.canEdit)
            return;

        dragIndexRef.current = null;
        setDraft(prev => prev.filter((_, i) => i !== index));
    }

    function updateDraft(updater: (prev: MapPoint[]) => MapPoint[]) {
        dragIndexRef.current = null;
        setDraft(updater);
    }

    async function handleSave() {
        if (saving || !canSave)
            return;

        setError(undefined);
        setSaving(true);

        const payloadPolygon = hasValidPolygon ? draft : null;

        let response;
        try {
            response = await updateProgramPolygon(context.eventSlug, {
                entityName, id: row.id, kind: context.kind, polygon: payloadPolygon,
            });
        } catch {
            setError('Unable to save the map polygon.');
            setSaving(false);
            return;
        }

        if (response.success) {
            onSaved(payloadPolygon ?? undefined);
            onClose();
            router.refresh();
        } else {
            setError(response.error ?? 'Unable to save the map polygon.');
        }

        setSaving(false);
    }

    const palette = (theme.vars || theme).palette;
    const vertexLabel = hasValidPolygon
        ? `${draft.length} vertices`
        : (draft.length > 0
            ? `${draft.length} of ${kMinPolygonVertices} vertices minimum`
            : 'No polygon');

    return (
        <ResponsiveDialog
            open onClose={() => !saving && onClose()} maxWidth="lg"
            title={`Map polygon — ${entityName}`} closeLabel="Cancel"
            additionalButtons={
                context.canEdit &&
                    <Button variant="contained" size="small" disabled={!canSave}
                            loading={saving} onClick={handleSave}>
                        Save
                    </Button>
            }>
            { !!error && <Alert severity="error">{error}</Alert> }
            <Stack direction="row" spacing={1}
                   sx={{ alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
                <Chip size="small" label={vertexLabel}
                      color={hasValidPolygon ? 'primary' : 'default'} />
                { context.canEdit &&
                    <Stack direction="row" spacing={1}>
                        <Button size="small" variant="outlined"
                                startIcon={ <UndoIcon fontSize="small" /> }
                                disabled={draft.length === 0 || saving}
                                onClick={() => updateDraft(prev => prev.slice(0, -1))}>
                            Undo
                        </Button>
                        <Button size="small" variant="outlined" color="error"
                                startIcon={ <DeleteOutlinedIcon fontSize="small" /> }
                                disabled={draft.length === 0 || saving}
                                onClick={() => updateDraft(() => [])}>
                            Clear
                        </Button>
                    </Stack> }
            </Stack>
            <MapViewport
                mapUrl={context.mapUrl} focusPolygons={initialFocus} height={420}
                onMapClick={context.canEdit ? handleAddVertex : undefined}>
                <MapPolygonEditorOverlay
                    canEdit={context.canEdit}
                    draft={draft}
                    hasValidPolygon={hasValidPolygon}
                    onDeleteVertex={handleDeleteVertex}
                    onHandlePointerDown={handleHandlePointerDown}
                    onHandlePointerMove={handleHandlePointerMove}
                    onHandlePointerUp={handleHandlePointerUp}
                    palette={palette}
                    parentPolygon={parentPolygon}
                    siblingList={siblingList} />
            </MapViewport>
            { context.canEdit &&
                <Typography variant="caption" color="text.secondary">
                    Click the map to add vertices, drag handles to adjust, or right-click a handle
                    to remove it. Drag empty space to pan and scroll to zoom.
                </Typography> }
        </ResponsiveDialog>
    );
}

function MapPolygonEditorOverlay(props: {
    canEdit: boolean;
    draft: MapPolygon;
    hasValidPolygon: boolean;
    onDeleteVertex: (index: number, event: React.MouseEvent<SVGCircleElement>) => void;
    onHandlePointerDown: (index: number, event: React.PointerEvent<SVGCircleElement>) => void;
    onHandlePointerMove: (
        event: React.PointerEvent<SVGCircleElement>,
        toNormalized: (clientX: number, clientY: number) => MapPoint) => void;
    onHandlePointerUp: (event: React.PointerEvent<SVGCircleElement>) => void;
    palette: { background: { paper: string }; primary: { main: string }; text: { disabled: string } };
    parentPolygon?: MapPolygon;
    siblingList: readonly { id: string; polygon: MapPolygon }[];
}) {
    const {
        canEdit, draft, hasValidPolygon, onDeleteVertex, onHandlePointerDown, onHandlePointerMove,
        onHandlePointerUp, palette, parentPolygon, siblingList,
    } = props;

    const { height, scale, toNormalizedPoint, width } = useMapViewportOverlay();
    const handleRadius = 7 / Math.max(scale, 0.1);

    return (
        <>
            { siblingList.map(sibling => (
                <polygon
                    key={sibling.id}
                    points={formatSvgPoints(sibling.polygon, width, height)}
                    fill={palette.text.disabled} fillOpacity={0.08}
                    stroke={palette.text.disabled} strokeWidth={1}
                    vectorEffect="non-scaling-stroke" />
            )) }
            { !!parentPolygon &&
                <polygon
                    points={formatSvgPoints(parentPolygon, width, height)}
                    fill="none" stroke={palette.primary.main}
                    strokeDasharray="6 4" strokeOpacity={0.6} strokeWidth={1.5}
                    vectorEffect="non-scaling-stroke" /> }
            { draft.length >= 2 &&
                <polygon
                    points={formatSvgPoints(draft, width, height)}
                    fill={palette.primary.main}
                    fillOpacity={hasValidPolygon ? 0.22 : 0}
                    stroke={palette.primary.main} strokeLinejoin="round"
                    strokeWidth={2.5} vectorEffect="non-scaling-stroke" /> }
            { canEdit && draft.map(([ x, y ], index) => (
                <circle
                    key={index} data-map-interactive="true"
                    cx={x * width} cy={y * height} r={handleRadius}
                    fill={palette.background.paper} stroke={palette.primary.main}
                    strokeWidth={2.5} vectorEffect="non-scaling-stroke"
                    style={{ cursor: 'move' }}
                    onContextMenu={e => onDeleteVertex(index, e)}
                    onPointerDown={e => onHandlePointerDown(index, e)}
                    onPointerMove={e => onHandlePointerMove(e, toNormalizedPoint)}
                    onPointerUp={onHandlePointerUp}
                    onPointerCancel={onHandlePointerUp} />
            )) }
        </>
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

    const [ open, setOpen ] = useState(false);
    const [ overridePolygon, setOverridePolygon ] =
        useState<{ forRow: MapPolygon | undefined; value: MapPolygon | undefined } | undefined>();

    if (!context?.mapUrl) {
        return (
            <Tooltip title="Upload a festival map in Event Settings first">
                <MapOutlinedIcon color="disabled" fontSize="small" />
            </Tooltip>
        );
    }

    const currentPolygon = overridePolygon && overridePolygon.forRow === row.polygon
        ? overridePolygon.value : row.polygon;
    const entityName = row.displayName || row.name;
    const isMapped = Boolean(currentPolygon?.length);

    return (
        <>
            <Tooltip title={isMapped ? 'Edit map polygon' : 'Set map polygon'}>
                <IconButton size="small" onClick={() => setOpen(true)}
                            aria-label={`Edit map for ${entityName}`}>
                    { isMapped && <MapIcon color="success" fontSize="small" /> }
                    { !isMapped && <MapOutlinedIcon color="action" fontSize="small" /> }
                </IconButton>
            </Tooltip>
            { open &&
                <MapPolygonEditorDialog
                    context={{ ...context, mapUrl: context.mapUrl }}
                    entityName={entityName}
                    initialPolygon={currentPolygon}
                    onClose={() => setOpen(false)}
                    onSaved={value => setOverridePolygon({ forRow: row.polygon, value })}
                    row={row} /> }
        </>
    );
}
