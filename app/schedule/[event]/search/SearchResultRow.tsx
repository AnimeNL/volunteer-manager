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
import { HiddenStatusIcon, LimitedStatusIcon, scheduleRowStripeVariants } from '../components/ScheduleRowPrimitives';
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

const kSimpleIconMap = {
    activity: EventNoteOutlinedIcon,
    area: MapOutlinedIcon,
    location: PlaceOutlinedIcon,
};

function TeamBadgedIcon(props: {
    icon: React.ReactNode;
    teamColour?: string;
    teamColourDark?: string;
}) {
    return (
        <ShiftLeadingContainer>
            <IconBadge size="sm">{props.icon}</IconBadge>
            { !!props.teamColour &&
                <ShiftTeamBadge>
                    <TeamDot colour={props.teamColour} colourDark={props.teamColourDark} size={8} />
                </ShiftTeamBadge> }
        </ShiftLeadingContainer>
    );
}

function SearchLeadingVisual(props: { item: SearchResultItem }) {
    const { item } = props;

    if (item.type === 'volunteer') {
        return (
            <Avatar
                size="small"
                src={item.avatar}
                sx={{ flexShrink: 0, fontSize: '0.75rem', height: 32, width: 32 }}>
                {item.label}
            </Avatar>
        );
    }

    if (item.type === 'shift' || item.type === 'duty-book') {
        return (
            <TeamBadgedIcon
                icon={item.type === 'shift'
                    ? <AccessTimeIcon fontSize="small" />
                    : <BookOutlinedIcon fontSize="small" />}
                teamColour={item.teamColour}
                teamColourDark={item.teamColourDark} />
        );
    }

    let icon: React.ReactNode;
    let tone: 'muted' | undefined;
    if (item.type === 'team') {
        icon = <TeamDot colour={item.teamColour} colourDark={item.teamColourDark} size={10} />;
    } else if (item.type === 'vendor') {
        icon = item.icon === 'first-aid'
            ? <LocalHospitalOutlinedIcon fontSize="small" />
            : <ShieldOutlinedIcon fontSize="small" />;
    } else if (item.type === 'knowledge') {
        icon = item.icon
            ? <KnowledgeBaseIcon fontSize="small" variant={item.icon} />
            : <InfoOutlinedIcon fontSize="small" />;
    } else if (item.type === 'shortcut') {
        const Icon = item.icon && item.icon in kShortcutIconMap
            ? kShortcutIconMap[item.icon as SearchShortcutIcon]
            : InfoOutlinedIcon;
        icon = <Icon fontSize="small" />;
        tone = 'muted';
    } else {
        const Icon = kSimpleIconMap[item.type];
        icon = <Icon fontSize="small" />;
    }

    return <IconBadge size="sm" tone={tone}>{icon}</IconBadge>;
}

const kWhitespacePattern = /\s+/;

/**
 * Pre-normalised search query metadata shared across rendered search rows to avoid re-normalising
 * and re-splitting per row.
 */
interface HighlightQuery {
    normalized: string;
    rawLength: number;
    tokens: readonly string[];
}

/**
 * Pre-computes normalised text and highlight tokens for `rawQuery`, or `undefined` when empty.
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
    const highlightSubtitle = item.matchSource === 'answer' || item.matchSource === 'subtitle';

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
            <SearchLeadingVisual item={item} />
            <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
                    <Typography noWrap variant="subtitle2">
                        <HighlightedText highlightQuery={highlightQuery} text={item.label} />
                    </Typography>
                    { !!item.hidden && <HiddenStatusIcon /> }
                    { !!item.limited && <LimitedStatusIcon /> }
                </Stack>
                <Typography
                    color={active ? 'inherit' : 'textSecondary'}
                    noWrap
                    sx={active ? { opacity: 0.85 } : undefined}
                    variant="body2">
                    { highlightSubtitle &&
                        <HighlightedText highlightQuery={highlightQuery} text={item.subtitle} /> }
                    { !highlightSubtitle && item.subtitle }
                </Typography>
            </Box>
            <ChevronRightIcon
                fontSize="small"
                sx={{ color: active ? 'inherit' : 'text.disabled', flexShrink: 0 }} />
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
        '--search-row-surface': palette.m3.dock,
        alignItems: 'center',
        borderRadius: theme.shape.borderRadius,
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
                    '--search-row-surface': palette.secondary.main,
                    backgroundColor: palette.secondary.main,
                    color: palette.secondary.contrastText,
                    '&:hover': {
                        '--search-row-surface':
                            mixColor(palette.secondary.main, 88, palette.secondary.contrastText),
                        backgroundColor:
                            mixColor(palette.secondary.main, 88, palette.secondary.contrastText),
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
    flexShrink: 0,
    position: 'relative',
});

const ShiftTeamBadge = styled(Box)(({ theme }) => ({
    backgroundColor: `var(--search-row-surface, ${(theme.vars || theme).palette.m3.dock})`,
    borderRadius: '50%',
    bottom: -2,
    display: 'inline-flex',
    padding: 2,
    position: 'absolute',
    right: -2,
}));
