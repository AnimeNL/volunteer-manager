// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { KnowledgeBaseCategorySummary } from './knowledgeData';
import { IconBadge } from '../components/IconBadge';
import { KnowledgeBaseIcon } from '@components/KnowledgeBaseIcon';
import { KnowledgeCategoryTile } from './KnowledgeCategoryTile';
import { StatusIcon } from '../components/ScheduleRowPrimitives';
import { getSchedulePath } from '../lib/navigationTypes';
import { pluralize } from '../lib/format';

/**
 * Props accepted by the <KnowledgeCategoryGrid> component.
 */
interface KnowledgeCategoryGridProps {
    /**
     * Ordered list of visible Knowledge Base categories to display.
     */
    categories: KnowledgeBaseCategorySummary[];

    /**
     * Slug of the active event used to build category destination URLs.
     */
    eventSlug: string;
}

/**
 * Renders the Knowledge Base categories in a responsive Material Design 3 Bento Grid (2 columns on
 * desktop/tablet, 1 column on mobile) using MUI's `<Grid>`.
 */
export function KnowledgeCategoryGrid(props: KnowledgeCategoryGridProps) {
    const { categories, eventSlug } = props;

    return (
        <Grid container spacing={1.25}>
            { categories.map(category =>
                <Grid key={category.id} size={{ xs: 12, sm: 6 }}>
                    <KnowledgeCategoryTile
                        href={getSchedulePath(eventSlug, `/knowledge/${category.id}`)}
                        surface="card">
                        <Box aria-hidden="true" data-watermark="">
                            <KnowledgeBaseIcon
                                fontSize="inherit"
                                variant={category.icon} />
                        </Box>
                        <Stack spacing={1.25} sx={{
                            height: '100%',
                            justifyContent: 'space-between',
                            minWidth: 0,
                            position: 'relative',
                            width: '100%',
                            zIndex: 1,
                        }}>
                            <Stack direction="row" spacing={1} sx={{
                                alignItems: 'center',
                                justifyContent: 'space-between',
                            }}>
                                <IconBadge size="sm">
                                    <KnowledgeBaseIcon fontSize="small" variant={category.icon} />
                                </IconBadge>
                                <Stack direction="row" spacing={0.75} sx={{
                                    alignItems: 'center',
                                    flexShrink: 0,
                                }}>
                                    { category.limited &&
                                        <StatusIcon
                                            icon={ <LockOutlinedIcon fontSize="inherit" /> }
                                            title="Access is limited"
                                            tone="warning" /> }
                                    <Typography
                                        color="textSecondary"
                                        sx={{ fontVariantNumeric: 'tabular-nums' }}
                                        variant="caption">
                                        {pluralize(category.questionCount, 'question')}
                                    </Typography>
                                </Stack>
                            </Stack>

                            <Box sx={{ minWidth: 0 }}>
                                <Stack direction="row" spacing={0.5} sx={{
                                    alignItems: 'center',
                                    minWidth: 0,
                                }}>
                                    <Typography noWrap sx={{ lineHeight: 1.25 }} variant="subtitle2">
                                        {category.title}
                                    </Typography>
                                    <ArrowForwardIcon data-arrow="" fontSize="inherit" />
                                </Stack>
                                { !!category.description &&
                                    <Typography
                                        color="textSecondary"
                                        sx={{
                                            WebkitBoxOrient: 'vertical',
                                            WebkitLineClamp: 2,
                                            display: '-webkit-box',
                                            lineHeight: 1.35,
                                            mt: 0.25,
                                            overflow: 'hidden',
                                        }}
                                        variant="body2">
                                        {category.description}
                                    </Typography> }
                            </Box>
                        </Stack>
                    </KnowledgeCategoryTile>
                </Grid> ) }
        </Grid>
    );
}
