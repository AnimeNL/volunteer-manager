// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Chip from '@mui/material/Chip';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import Stack from '@mui/material/Stack';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import Typography from '@mui/material/Typography';

import { ExpandableDetailCard } from '../components/ExpandableDetailCard';
import { ExpandableScheduleRow } from '../components/ExpandableScheduleRow';
import { StatusIcon } from '../components/ScheduleRowPrimitives';

/**
 * Serializable feedback entry submitted by the signed-in volunteer, including the team's response
 * when one has been recorded.
 */
export interface FeedbackEntry {
    fullDate: string;
    id: number;
    response?: {
        author?: string;
        date?: string;
        text: string;
    };
    shortDate: string;
    text: string;
    year: string;
}

/**
 * Props accepted by `<FeedbackRow>`.
 */
interface FeedbackRowProps {
    entry: FeedbackEntry;
}

/**
 * Renders a single volunteer feedback entry inside `<GroupedExpandableFeed>`, sharing the
 * expandable row and sunken detail card primitives with the Duty Book.
 */
export function FeedbackRow(props: FeedbackRowProps) {
    const { entry } = props;
    const { response } = entry;

    const leading = response
        ? (
            <StatusIcon
                icon={ <TaskAltOutlinedIcon fontSize="inherit" /> }
                title="Replied"
                tone="success" />
        )
        : (
            <StatusIcon
                icon={ <ScheduleOutlinedIcon fontSize="inherit" /> }
                title="Awaiting reply"
                tone="disabled" />
        );

    const statusChip = (
        <Chip
            color={response ? 'secondary' : 'default'}
            label={response ? 'Replied' : 'Awaiting reply'}
            size="small" />
    );

    return (
        <ExpandableScheduleRow
            highlightOnExpand={false}
            leading={leading}
            queryValue={`${entry.id}`}
            title={entry.text}
            trailing={entry.shortDate}>
            <ExpandableDetailCard
                header={
                    <Typography color="textSecondary" variant="caption">
                        Submitted {entry.fullDate}
                    </Typography>
                }
                headerAction={statusChip}
                spacing={1}>
                <Typography sx={{ whiteSpace: 'pre-line' }} variant="body2">
                    {entry.text}
                </Typography>

                { !!response &&
                    <Stack
                        spacing={0.5}
                        sx={{
                            bgcolor: 'secondary.main',
                            borderRadius: 1,
                            color: 'secondary.contrastText',
                            p: 1.25,
                        }}
                        useFlexGap>
                        <Stack
                            direction="row"
                            spacing={0.75}
                            sx={{ alignItems: 'center', typography: 'caption' }}
                            useFlexGap>
                            <TaskAltOutlinedIcon fontSize="inherit" sx={{ flexShrink: 0 }} />
                            <Typography color="inherit" variant="subtitle2">
                                {response.author ?? 'AnimeCon team'}
                            </Typography>
                            { !!response.date &&
                                <>
                                    <Typography color="inherit" sx={{ opacity: 0.7 }} variant="caption">
                                        ·
                                    </Typography>
                                    <Typography color="inherit" sx={{ opacity: 0.8 }} variant="caption">
                                        {response.date}
                                    </Typography>
                                </> }
                        </Stack>
                        <Typography color="inherit" sx={{ whiteSpace: 'pre-line' }} variant="body2">
                            {response.text}
                        </Typography>
                    </Stack> }

                { !response &&
                    <Stack
                        direction="row"
                        spacing={0.75}
                        sx={{
                            alignItems: 'center',
                            color: 'text.secondary',
                            pt: 0.25,
                            typography: 'caption',
                        }}
                        useFlexGap>
                        <ScheduleOutlinedIcon fontSize="inherit" sx={{ flexShrink: 0 }} />
                        <Typography color="inherit" sx={{ fontStyle: 'italic' }} variant="caption">
                            We’ve received your feedback and will respond as soon as possible.
                        </Typography>
                    </Stack> }
            </ExpandableDetailCard>
        </ExpandableScheduleRow>
    );
}
