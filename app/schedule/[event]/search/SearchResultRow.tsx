// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';

import type { ButtonBaseTypeMap, ExtendButtonBase } from '@mui/material/ButtonBase';
import type SvgIcon from '@mui/material/SvgIcon';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import BookOutlinedIcon from '@mui/icons-material/BookOutlined';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import FeedbackOutlinedIcon from '@mui/icons-material/FeedbackOutlined';
import HotelOutlinedIcon from '@mui/icons-material/HotelOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import LocalHospitalOutlinedIcon from '@mui/icons-material/LocalHospitalOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import NotListedLocationOutlinedIcon from '@mui/icons-material/NotListedLocationOutlined';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { SearchResultItem, SearchShortcutIcon } from './searchTypes';
import { Avatar } from '@components/Avatar';
import { HiddenStatusIcon, StatusIcon, scheduleRowStripeVariants } from '../components/ScheduleRowPrimitives';
import { IconBadge } from '../components/IconBadge';
import { KnowledgeBaseIcon } from '@components/KnowledgeBaseIcon';
import { TeamDot } from '../components/TeamDot';
import { mixColor } from '../lib/scheduleStyles';
import { normalizeString } from '@lib/StringScore';

/**
 * Returns the DOM element ID for the option at `index` inside `listboxId`.
 */
export function getSearchOptionId(listboxId: string, index: number): string {
    return `${listboxId}-option-${index}`;
}

const kShortcutIconMap: Record<SearchShortcutIcon, typeof SvgIcon> = {
    'duty-book': BookOutlinedIcon,
    'feedback': FeedbackOutlinedIcon,
    'first-aid': LocalHospitalOutlinedIcon,
    'help-requests': NotListedLocationOutlinedIcon,
    'hotel': HotelOutlinedIcon,
    'scanner': QrCodeScannerIcon,
    'schedule': AccessTimeIcon,
    'security': ShieldOutlinedIcon,
    'ticket': ConfirmationNumberOutlinedIcon,
};

function SearchLeadingVisual(props: { item: SearchResultItem }) {
    const { item } = props;

    switch (item.type) {
        case 'volunteer':
            return (
                <Avatar
                    size="small"
                    src={item.avatar}
                    sx={{ fontSize: '0.75rem', height: 32, width: 32 }}>
                    {item.label}
                </Avatar>
            );

        case 'team':
            return (
                <IconBadge size="sm">
                    <TeamDot color={item.teamColour} size={10} />
                </IconBadge>
            );

        case 'vendor': {
            const vendorIcon = item.icon === 'first-aid'
                ? <LocalHospitalOutlinedIcon fontSize="small" />
                : <ShieldOutlinedIcon fontSize="small" />;
            return (
                <IconBadge size="sm">
                    {vendorIcon}
                </IconBadge>
            );
        }

        case 'shift':
            return (
                <ShiftLeadingContainer>
                    <IconBadge size="sm">
                        <AccessTimeIcon fontSize="small" />
                    </IconBadge>
                    <ShiftTeamBadge>
                        <TeamDot color={item.teamColour} size={8} />
                    </ShiftTeamBadge>
                </ShiftLeadingContainer>
            );

        case 'activity':
            return (
                <IconBadge size="sm">
                    <EventNoteOutlinedIcon fontSize="small" />
                </IconBadge>
            );

        case 'location':
            return (
                <IconBadge size="sm">
                    <PlaceOutlinedIcon fontSize="small" />
                </IconBadge>
            );

        case 'area':
            return (
                <IconBadge size="sm">
                    <MapOutlinedIcon fontSize="small" />
                </IconBadge>
            );

        case 'knowledge':
            return (
                <IconBadge size="sm">
                    { !!item.icon && <KnowledgeBaseIcon fontSize="small" variant={item.icon} /> }
                    { !item.icon && <InfoOutlinedIcon fontSize="small" /> }
                </IconBadge>
            );

        case 'duty-book':
            return (
                <ShiftLeadingContainer>
                    <IconBadge size="sm">
                        <BookOutlinedIcon fontSize="small" />
                    </IconBadge>
                    { !!item.teamColour &&
                        <ShiftTeamBadge>
                            <TeamDot color={item.teamColour} size={8} />
                        </ShiftTeamBadge> }
                </ShiftLeadingContainer>
            );

        case 'shortcut': {
            const Icon = item.icon && item.icon in kShortcutIconMap
                ? kShortcutIconMap[item.icon as SearchShortcutIcon]
                : InfoOutlinedIcon;
            return (
                <IconBadge size="sm" tone="muted">
                    <Icon fontSize="small" />
                </IconBadge>
            );
        }
    }
}

const kWhitespacePattern = /\s+/;

/**
 * Pre-normalized search query metadata shared across rendered search rows to avoid re-normalizing
 * and re-splitting per row.
 */
export interface HighlightQuery {
    normalized: string;
    rawLength: number;
    tokens: readonly string[];
}

/**
 * Pre-computes normalized text and highlight tokens for `rawQuery`, or `undefined` when empty.
 */
export function prepareHighlightQuery(rawQuery: string): HighlightQuery | undefined {
    const trimmed = rawQuery.trim();
    if (!trimmed.length)
        return undefined;

    const normalized = normalizeString(trimmed);
    return {
        normalized,
        rawLength: trimmed.length,
        tokens: normalized.split(kWhitespacePattern).filter(token => token.length >= 2),
    };
}

function HighlightedText(props: { highlightQuery?: HighlightQuery; text: string }) {
    const { highlightQuery, text } = props;
    if (!highlightQuery)
        return text;

    const normalizedText = normalizeString(text);
    let matchStart = normalizedText.indexOf(highlightQuery.normalized);
    let matchLength = matchStart !== -1 ? highlightQuery.rawLength : 0;

    if (matchStart === -1) {
        for (const token of highlightQuery.tokens) {
            const index = normalizedText.indexOf(token);
            if (index !== -1 && token.length > matchLength) {
                matchStart = index;
                matchLength = token.length;
            }
        }
    }

    if (matchStart === -1 || matchLength === 0 || matchStart + matchLength > text.length)
        return text;

    return (
        <>
            {text.slice(0, matchStart)}
            <MatchHighlight>{text.slice(matchStart, matchStart + matchLength)}</MatchHighlight>
            {text.slice(matchStart + matchLength)}
        </>
    );
}

/**
 * Props accepted by `<SearchResultRow>`.
 */
interface SearchResultRowProps {
    active: boolean;
    highlightQuery?: HighlightQuery;
    id: string;
    item: SearchResultItem;
    onHover: () => void;
    onSelect: (href: string) => void;
}

/**
 * Single ranked search result option rendered inside `<SearchOverlay>`.
 */
export function SearchResultRow(props: SearchResultRowProps) {
    const { active, highlightQuery, id, item, onHover, onSelect } = props;
    const isAnswerMatch = item.matchSource === 'answer';

    return (
        <RowButton
            active={active}
            aria-selected={active}
            component={Link}
            href={item.href}
            id={id}
            isHidden={!!item.hidden}
            onClick={() => onSelect(item.href)}
            onMouseDown={event => event.preventDefault()}
            onMouseEnter={onHover}
            role="option">
            <Box sx={{ flexShrink: 0 }}>
                <SearchLeadingVisual item={item} />
            </Box>
            <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
                    <Typography noWrap sx={{ lineHeight: 1.3 }} variant="subtitle2">
                        <HighlightedText highlightQuery={highlightQuery} text={item.label} />
                    </Typography>
                    { !!item.hidden && <HiddenStatusIcon /> }
                    { !!item.limited &&
                        <StatusIcon
                            icon={ <LockOutlinedIcon fontSize="inherit" /> }
                            title="Access is limited"
                            tone="warning" /> }
                </Stack>
                <Typography color="textSecondary" noWrap sx={{ lineHeight: 1.35 }} variant="body2">
                    { isAnswerMatch &&
                        <HighlightedText highlightQuery={highlightQuery} text={item.subtitle} /> }
                    { !isAnswerMatch && item.subtitle }
                </Typography>
            </Box>
            <ChevronRightIcon fontSize="small" sx={{ color: 'text.disabled', flexShrink: 0 }} />
        </RowButton>
    );
}

interface RowButtonProps {
    active: boolean;
    isHidden: boolean;
}

const isRowButtonProp = (prop: PropertyKey) => prop !== 'active' && prop !== 'isHidden';

const RowButton = styled(ButtonBase, {
    shouldForwardProp: isRowButtonProp,
})<RowButtonProps>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        color: palette.text.primary,
        display: 'flex',
        gap: theme.spacing(1.5),
        padding: theme.spacing(1.25, 1.5),
        textAlign: 'left',
        textDecoration: 'none',
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),
        width: '100%',

        '&:hover': {
            backgroundColor: palette.action.hover,
        },

        variants: [
            {
                props: { active: true },
                style: {
                    backgroundColor: mixColor(palette.primary.main, 14),
                    '&:hover': {
                        backgroundColor: mixColor(palette.primary.main, 18),
                    },
                },
            },
            ...scheduleRowStripeVariants(theme),
        ],
    };
}) as ExtendButtonBase<ButtonBaseTypeMap<RowButtonProps>>;

const MatchHighlight = styled('span')(({ theme }) => ({
    color: (theme.vars || theme).palette.primary.main,
    fontWeight: 700,
}));

const ShiftLeadingContainer = styled(Box)({
    display: 'inline-flex',
    position: 'relative',
});

const ShiftTeamBadge = styled(Box)(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.m3.dock,
    borderRadius: '50%',
    bottom: -2,
    display: 'inline-flex',
    padding: 2,
    position: 'absolute',
    right: -2,
}));
