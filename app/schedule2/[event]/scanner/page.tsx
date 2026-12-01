// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner';

import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { QrScanner } from './QrScanner';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { readSetting } from '@lib/Settings';
import { requireScheduleAccess } from '../lib/getScheduleAccess';

/**
 * QR code scanner page for the schedule portal.
 */
export default async function ScheduleScannerPage(props: PageProps<'/schedule2/[event]/scanner'>) {
    const { event: eventSlug } = await props.params;
    const [ { event }, scannerEnabled ] = await Promise.all([
        requireScheduleAccess(eventSlug),
        readSetting('schedule-enable-scanner'),
    ]);

    if (!scannerEnabled)
        notFound();

    return (
        <Page
            header={
                <Header
                    description="Scan QR codes using your device's camera."
                    icon={ <QrCodeScannerIcon /> }
                    title="Scanner" />
            }>
            <Card>
                <CardContent>
                    <QrScanner eventSlug={event.slug} />
                </CardContent>
            </Card>
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Scanner', { event: 'event' });
