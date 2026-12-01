// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Image from 'next/image';
import { Suspense } from 'react';
import { forbidden } from 'next/navigation';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { ScheduleAccessContext } from '../lib/getScheduleAccess';
import { BannerHeading, BannerScrim, BannerSubtitle } from '../components/EventBannerChrome';
import { Markdown } from '@components/Markdown';
import { Page } from '../components/Page';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { getPersonalisedAdvice } from '../lib/data/adviceData';
import { readSettings } from '@lib/Settings';
import { requireScheduleAccess } from '../lib/getScheduleAccess';

import { kSheetBorderRadiusPx } from '../Constants';

/**
 * Full-bleed hero banner rendered flush at the top of the content sheet on both mobile and desktop,
 * fading seamlessly into the `m3.sheet` surface.
 */
function AdviceHero() {
    return (
        <Box sx={{
            aspectRatio: { xs: '22 / 9', md: 'auto' },
            borderRadius: `${kSheetBorderRadiusPx}px ${kSheetBorderRadiusPx}px 0 0`,
            flexShrink: 0,
            height: { md: 300 },
            mb: { md: 1.5 },
            mx: { md: -1.5 },
            mt: { md: -1.5 },
            overflow: 'hidden',
            position: 'relative',
        }}>
            <Box component="img" alt="" aria-hidden="true"
                 src="/images/theme/del-a-rie-advies-personalised.jpg"
                 sx={{ display: 'block', height: '100%', objectFit: 'cover', width: '100%' }} />
            <BannerScrim aria-hidden="true" surface="sheet" />
            <Stack spacing={0.25} sx={{
                bottom: 0,
                left: 0,
                pointerEvents: 'none',
                position: 'absolute',
                px: { xs: 2, md: 2.5 },
                py: 1.5,
                right: 0,
            }}>
                <BannerHeading surface="sheet" variant="h6">
                    Del a Rie Advies
                </BannerHeading>
                <BannerSubtitle surface="sheet" variant="body2">
                    Bespoke, world-class advice you definitely asked for
                </BannerSubtitle>
            </Stack>
        </Box>
    );
}

/**
 * Loading state displayed inside the advice card while a personalised response is being generated.
 */
function AdviceLoadingState() {
    return (
        <CardContent>
            <Stack spacing={2} sx={{ alignItems: 'center', py: 2 }}>
                <Image src="/images/advice.png" alt="Del a Rie Advies"
                       height={100} width={137} />
                <Typography variant="body2" color="textSecondary"
                            sx={{ maxWidth: 400, textAlign: 'center', textWrap: 'balance' }}>
                    We&apos;ve received your request for personal advice, and one of our advisors
                    is already crafting a personalised plan just for you! Sit tight — we&apos;ll be
                    sending it your way shortly!
                </Typography>
                <LinearProgress color="primary" sx={{ maxWidth: 320, width: '100%' }} />
            </Stack>
        </CardContent>
    );
}

/**
 * Streams the volunteer's personalised Del a Rie Advies GenAI response into the card.
 */
async function AdviceContent(props: {
    context: ScheduleAccessContext;
    timeLimitMinutes: number;
}) {
    const { currentTime, event, user } = props.context;
    const result = await getPersonalisedAdvice({
        currentTime,
        event,
        timeLimitMinutes: props.timeLimitMinutes,
        user,
    });

    if (!result.success) {
        return (
            <CardContent>
                <Typography variant="body2" color="textSecondary">
                    Our advisors are temporarily out to lunch — please try again in a moment.
                </Typography>
            </CardContent>
        );
    }

    return (
        <CardContent>
            <Markdown content={result.advice} variant="body2" />
            <Typography variant="body2" color="textSecondary" sx={{ pt: 2, textAlign: 'end' }}>
                — with love, Del a Rie Advies
            </Typography>
        </CardContent>
    );
}

/**
 * Personalised Del a Rie Advies page for the schedule portal.
 */
export default async function ScheduleAdvicePage(props: PageProps<'/schedule2/[event]/advice'>) {
    const { event: eventSlug } = await props.params;
    const [ context, settings ] = await Promise.all([
        requireScheduleAccess(eventSlug),
        readSettings([
            'schedule-del-a-rie-advies',
            'schedule-del-a-rie-advies-genai',
            'schedule-del-a-rie-advies-time-limit',
        ]),
    ]);

    if (!settings['schedule-del-a-rie-advies'] || !settings['schedule-del-a-rie-advies-genai'])
        forbidden();

    return (
        <Page banner={ <AdviceHero /> }>
            <Card>
                <Suspense fallback={ <AdviceLoadingState /> }>
                    <AdviceContent
                        context={context}
                        timeLimitMinutes={settings['schedule-del-a-rie-advies-time-limit'] ?? 5} />
                </Suspense>
            </Card>
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Del a Rie Advies', { event: 'event' });
