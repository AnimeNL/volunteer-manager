// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { ReactNode } from 'react';
import Link from '@app/LinkProxy';

import type { ButtonBaseTypeMap, ExtendButtonBase } from '@mui/material/ButtonBase';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { BannerHeading, BannerSubtitle } from '../components/EventBannerChrome';
import { mixColor } from '../lib/scheduleStyles';
import { useActivityRippleKey } from '../components/InteractiveSurface';

import { kPillBorderRadius } from '../Constants';

/**
 * Props accepted by the `<NardoAdvice>` component.
 */
interface NardoAdviceProps {
    /**
     * Piece of Del a Rie Advies to display inside the banner.
     */
    children: ReactNode;

    /**
     * Optional destination URL navigated to when the banner is activated. When omitted, the banner
     * renders as a static, non-interactive card.
     */
    href?: string;
}

/**
 * Full-bleed banner card displaying a rotating piece of Del a Rie Advies on the schedule overview,
 * matching the visual grammar of the event banner.
 */
export function NardoAdvice(props: NardoAdviceProps) {
    const { children, href } = props;
    const rippleKey = useActivityRippleKey();

    const content = (
        <>
            <BannerArtwork
                alt=""
                aria-hidden="true"
                src="/images/theme/del-a-rie-advies.jpg" />
            <AdviceScrim aria-hidden="true" />
            <AdBadge variant="caption">
                Ad
            </AdBadge>
            <BannerContentRow direction="row" spacing={1.5}>
                <Stack spacing={0.25} sx={{ flex: '1 1 auto', minWidth: 0 }}>
                    <BannerHeading surface="dark" variant="body2" sx={{ fontWeight: 500 }}>
                        {children}
                    </BannerHeading>
                    <BannerSubtitle surface="dark" variant="caption">
                        — Del a Rie Advies
                    </BannerSubtitle>
                </Stack>
                { !!href &&
                    <BannerChevron aria-hidden="true" fontSize="small" /> }
            </BannerContentRow>
        </>
    );

    if (href) {
        return (
            <Card>
                <BannerButton key={rippleKey} component={Link} href={href}>
                    {content}
                </BannerButton>
            </Card>
        );
    }

    return (
        <StaticBannerCard>
            {content}
        </StaticBannerCard>
    );
}

const BannerArtwork = styled('img')(({ theme }) => ({
    height: '100%',
    inset: 0,
    objectFit: 'cover',
    objectPosition: 'center 68%',
    position: 'absolute',
    transition: theme.transitions.create('transform', {
        duration: theme.transitions.duration.standard,
        easing: theme.transitions.easing.easeOut,
    }),
    width: '100%',
    '@media (prefers-reduced-motion: reduce)': {
        transition: 'none',
    },
}));

const AdviceScrim = styled('div')(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        background:
            `linear-gradient(180deg, transparent 30%, ` +
            `${mixColor(palette.common.black, 42)} 66%, ` +
            `${mixColor(palette.common.black, 72)} 100%)`,
        borderRadius: theme.shape.borderRadius,
        inset: 0,
        pointerEvents: 'none',
        position: 'absolute',

        ...theme.applyStyles('dark', {
            boxShadow: `inset 0 0 0 1px ${mixColor(palette.common.white, 10)}`,
        }),
    };
});

const AdBadge = styled(Typography)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backdropFilter: 'blur(6px)',
        backgroundColor: mixColor(palette.common.black, 68),
        borderRadius: kPillBorderRadius,
        color: palette.common.white,
        fontWeight: 600,
        letterSpacing: '0.06em',
        lineHeight: 1.4,
        paddingLeft: theme.spacing(1),
        paddingRight: theme.spacing(1),
        pointerEvents: 'none',
        position: 'absolute',
        right: theme.spacing(1.25),
        textTransform: 'uppercase',
        top: theme.spacing(1.25),
    };
});

const BannerContentRow = styled(Stack)(({ theme }) => ({
    alignItems: 'flex-end',
    paddingBottom: theme.spacing(1.5),
    paddingLeft: theme.spacing(2),
    paddingRight: theme.spacing(2),
    paddingTop: theme.spacing(6),
    pointerEvents: 'none',
    position: 'relative',
    width: '100%',
}));

const BannerChevron = styled(ChevronRightIcon)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        color: mixColor(palette.common.white, 82),
        flexShrink: 0,
        transition: theme.transitions.create('transform', {
            duration: theme.transitions.duration.shorter,
        }),
        '@media (prefers-reduced-motion: reduce)': {
            transition: 'none',
        },
    };
});

const BannerButton = styled(ButtonBase)(({ theme }) => ({
    alignItems: 'flex-end',
    display: 'flex',
    minHeight: 148,
    overflow: 'hidden',
    position: 'relative',
    textAlign: 'left',
    textDecoration: 'none',
    width: '100%',

    [theme.breakpoints.up('md')]: {
        minHeight: 200,
    },

    '&:hover img': {
        transform: 'scale(1.035)',
    },

    '&:hover svg': {
        transform: 'translateX(2px)',
    },

    '@media (prefers-reduced-motion: reduce)': {
        '&:hover img, &:hover svg': {
            transform: 'none',
        },
    },
})) as ExtendButtonBase<ButtonBaseTypeMap>;

const StaticBannerCard = styled(Card)(({ theme }) => ({
    alignItems: 'flex-end',
    display: 'flex',
    minHeight: 148,
    overflow: 'hidden',
    position: 'relative',

    [theme.breakpoints.up('md')]: {
        minHeight: 200,
    },
}));
