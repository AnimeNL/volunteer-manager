// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { SelectElement, TextFieldElement } from '@proxy/react-hook-form-mui';

import Alert from '@mui/material/Alert';
import ApiIcon from '@mui/icons-material/Api';
import CategoryIcon from '@mui/icons-material/Category';
import EventIcon from '@mui/icons-material/Event';
import Grid from '@mui/material/Grid';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import PlayCircleOutlinedIcon from '@mui/icons-material/PlayCircleOutlined';
import ReportOutlinedIcon from '@mui/icons-material/ReportOutlined';
import SettingsSuggestIcon from '@mui/icons-material/SettingsSuggest';
import StopCircleOutlinedIcon from '@mui/icons-material/StopCircleOutlined';
import Typography from '@mui/material/Typography';

import type { EventAvailabilityStatus } from '@lib/database';
import { ActionBar } from '@app/admin/components/ActionBar';
import { type BooleanSelectOption, BooleanSelectElement } from '@components/BooleanSelectElement';
import { ChangeImageQuickAction } from './ChangeImageQuickAction';
import { ChangeMapQuickAction } from './ChangeMapQuickAction';
import { ChangeSlugQuickAction } from './ChangeSlugQuickAction';
import { EventSettingsForm } from './EventSettingsForm';
import { FormGridSection } from '@app/admin/components/FormGridSection';
import { QuickActionButton } from '@app/admin/components/QuickActionButton';
import { Section } from '@app/admin/components/Section';
import { SectionIntroduction } from '@app/admin/components/SectionIntroduction';
import { createGenerateMetadataFn } from '@app/admin/lib/generatePageMetadata';
import { requireAuthenticationWithEvent } from '@lib/auth';
import db, { tEvents, tStorage } from '@lib/database';

import { kEventAvailabilityStatus } from '@lib/database';

import * as actions from '../SettingsActions';

/**
 * Options that can be presented to the senior in regards to the event availability status.
 */
const kAvailabilityStatusOptions = [
    {
        id: kEventAvailabilityStatus.Unavailable,
        label: 'Volunteers cannot indicate their availability'
    },
    {
        id: kEventAvailabilityStatus.Available,
        label: 'Volunteers can indicate their availability'
    },
    {
        id: kEventAvailabilityStatus.Locked,
        label: 'Volunteers can see their availability, but not change it'
    },
] satisfies { id: EventAvailabilityStatus; label: string }[];

/**
 * Options that can be presented regarding publishing event timing information.
 */
const kEventTimingPublishedOptions = [
    { id: false, label: 'Date announcement is still pending…' },
    { id: true, label: 'Event dates have been announced' },

] satisfies BooleanSelectOption[];

/**
 * Options that can be presented regarding availability of the Volunteer Manager's services.
 */
const kServiceStatusOptions = [
    { id: false, label: 'Disabled for this event' },
    { id: true, label: 'Enabled for this event' },

] satisfies BooleanSelectOption[];

/**
 * Page through which the primary configuration associated with a particular event can be adjusted.
 */
export default async function EventSettingsConfigurationPage(
    props: PageProps<'/admin/events/[event]/settings/configuration'>)
{
    const { access, event } = await requireAuthenticationWithEvent(props, 'event.settings');

    const featuresFn = actions.updateEventFeatures.bind(null, event.slug);
    const identityFn = actions.updateEventIdentity.bind(null, event.slug);
    const integrationsFn = actions.updateEventIntegrations.bind(null, event.slug);

    const storageJoin = tStorage.forUseInLeftJoin();

    const defaultValues = await db.selectFrom(tEvents)
        .leftJoin(storageJoin)
            .on(storageJoin.fileId.equals(tEvents.eventIdentityId))
        .where(tEvents.eventId.equals(event.id))
        .select({
            event: {
                endTime: db.dateTimeAsString(tEvents.eventEndTime),
                eventTimingPublished: tEvents.eventTimingPublished,
                location: tEvents.eventLocation,
                name: tEvents.eventName,
                shortName: tEvents.eventShortName,
                slug: tEvents.eventSlug,
                startTime: db.dateTimeAsString(tEvents.eventStartTime),
                timezone: tEvents.eventTimezone,
            },
            features: {
                availabilityStatus: tEvents.eventAvailabilityStatus,
                hotelEnabled: tEvents.hotelEnabled,
                knowledgeEnabled: tEvents.knowledgeEnabled,
                refundEnabled: tEvents.refundEnabled,
                trainingEnabled: tEvents.trainingEnabled,
                availabilityBuildUp: tEvents.availabilityBuildUp,
                availabilityTearDown: tEvents.availabilityTearDown,
            },
            integrations: {
                anplanFestivalId: tEvents.eventFestivalId,
                anplanHotelRoomForm: tEvents.eventHotelRoomForm,
            },
            identityHash: storageJoin.fileHash,
        })
        .executeSelectOne();

    const anonymizeRefundsFn = access.can('root')
        ? actions.anonymizeRefundRequests.bind(null, event.slug)
        : undefined!;

    const anonymizeTicketsFn = access.can('root')
        ? actions.anonymizeVisitorTickets.bind(null, event.slug)
        : undefined!;

    const changeImageAction = actions.changeEventImage.bind(null, event.slug);
    const changeMapAction = actions.changeEventMap.bind(null, event.slug);
    const changeSlugAction = actions.changeEventSlug.bind(null, event.slug);
    const publishAction = actions.publishEvent.bind(null, event.slug);

    return (
        <>
            <Section icon={ <SettingsSuggestIcon color="primary" /> } title="Configuration"
                     breadcrumbs={[
                        { label: event.shortName, href: `/admin/events/${event.slug}` },
                        { label: 'Settings', href: `/admin/events/${event.slug}/settings` },
                        { label: 'Configuration' },
                     ]}>
                <SectionIntroduction>
                    Configuration regarding {event.shortName}'s dates, facilities and identity.
                </SectionIntroduction>
            </Section>
            <Section noHeader tabs>
                { !event.published &&
                    <Alert variant="outlined" severity="warning">
                        {event.shortName} has been suspended. Senior privileges have been revoked
                        and public references have been removed.
                    </Alert> }
                { !!event.published &&
                    <Alert variant="outlined" severity="success">
                        {event.shortName} is live. Senior privileges have been granted and public
                        references to the event remain available.
                    </Alert> }
                <ActionBar>
                    <QuickActionButton
                        action={publishAction}
                        color={ event.published ? 'error' : 'success' }
                        icon={ event.published ? <StopCircleOutlinedIcon />
                                               : <PlayCircleOutlinedIcon /> }
                        label={ event.published ? 'Suspend event' : 'Publish event' }
                        submitColor={ event.published ? 'error' : 'success' }
                        submitLabel={ event.published ? 'Suspend' : 'Publish' }
                        title={`Do you want to ${event.published ? 'suspend' : 'publish'} this event?`}
                        description={ event.published
                            ? 'Suspending this event will remove it from our websites, and any ' +
                              'automatic privileges granted to Senior and Staff volunteers will ' +
                              'be revoked.'
                            : 'Publishing this event will make it available on our websites, ' +
                              'and privileges automatically granted to Senior and Staff ' +
                              'volunteers will be activated.' } />
                    <ChangeImageQuickAction action={changeImageAction}
                                            imageHash={defaultValues.identityHash} />
                    <ChangeMapQuickAction action={changeMapAction} mapUrl={event.mapUrl} />
                    <ChangeSlugQuickAction action={changeSlugAction} slug={event.slug} />
                </ActionBar>
            </Section>
            <FormGridSection icon={ <EventIcon /> } title="Event" action={identityFn}
                             defaultValues={defaultValues.event}>
                <Grid size={{ xs: 12 }}>
                    <Typography variant="body2">
                        Basic information about the name and timing of the event.
                    </Typography>
                </Grid>
                <EventSettingsForm />
                <Grid size={{ xs: 12 }}>
                    <BooleanSelectElement name="eventTimingPublished" label="Publish event timing"
                                          fullWidth size="small"
                                          options={kEventTimingPublishedOptions} />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <TextFieldElement name="location" label="Location" fullWidth size="small" />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <TextFieldElement name="timezone" label="Timezone" fullWidth size="small" />
                </Grid>
            </FormGridSection>
            <FormGridSection icon={ <CategoryIcon /> } title="Features" action={featuresFn}
                             defaultValues={defaultValues.features}>
                <Grid size={{ xs: 12 }}>
                    <Typography variant="body2">
                        Functionality that the Volunteer Manager should make available for this
                        event.
                    </Typography>
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <SelectElement name="availabilityStatus" label="Availability status"
                                   fullWidth size="small" options={kAvailabilityStatusOptions} />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <BooleanSelectElement name="hotelEnabled" label="Hotel management"
                                          fullWidth size="small" options={kServiceStatusOptions} />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <BooleanSelectElement name="knowledgeEnabled" label="Knowledge base"
                                          fullWidth size="small" options={kServiceStatusOptions} />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <BooleanSelectElement name="refundEnabled" label="Refund management"
                                          fullWidth size="small" options={kServiceStatusOptions} />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <BooleanSelectElement name="trainingEnabled" label="Training management"
                                          fullWidth size="small" options={kServiceStatusOptions} />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <BooleanSelectElement name="availabilityBuildUp"
                                          label="Solicit build-up availability"
                                          fullWidth size="small" options={kServiceStatusOptions} />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <BooleanSelectElement name="availabilityTearDown"
                                          label="Solicit tear-down availability"
                                          fullWidth size="small" options={kServiceStatusOptions} />
                </Grid>
            </FormGridSection>
            <FormGridSection icon={ <ApiIcon />} title="AnPlan"
                             action={integrationsFn}
                             defaultValues={defaultValues.integrations}>
                <Grid size={{ xs: 12 }}>
                    <Typography variant="body2">
                        Integration with AnPlan to power functionality for the event.
                    </Typography>
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <TextFieldElement name="anplanFestivalId" label="AnPlan Festival ID"
                                      type="number" fullWidth size="small" />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <TextFieldElement name="anplanHotelRoomForm" label="Hotel room form URL"
                                      fullWidth size="small" />
                </Grid>
            </FormGridSection>
            { (!!anonymizeRefundsFn || !!anonymizeTicketsFn) &&
                <Section icon={ <ReportOutlinedIcon color="error" /> } title="Danger zone">
                    <SectionIntroduction>
                        These actions may permanently affect this event. Use with caution.
                    </SectionIntroduction>
                    { anonymizeRefundsFn &&
                        <QuickActionButton
                            action={anonymizeRefundsFn}
                            color="error"
                            icon={ <LinkOffIcon /> }
                            label="Anonymize refund requests…"
                            submitColor="error"
                            submitLabel="Anonymize"
                            title="Anonymize refund requests"
                            description={
                                'Anonymizing refund requests will permanently and irrevocably ' +
                                'remove all bank account details provided by volunteers from our ' +
                                "system, in compliance with the GDPR. Don't proceed with " +
                                'anonymization until all refunds been processed.'
                            } /> }
                    { anonymizeTicketsFn &&
                        <QuickActionButton
                            action={anonymizeTicketsFn}
                            color="error"
                            icon={ <LinkOffIcon /> }
                            label="Anonymize visitor tickets…"
                            submitColor="error"
                            submitLabel="Anonymize"
                            title="Anonymize visitor tickets"
                            description={
                                'Anonymizing visitor tickets will permanently and irrevocably ' +
                                'remove all personally identifiable information from such tickets ' +
                                "from our system, in compliance with the GDPR. Don't proceed " +
                                'with anonymization until the festival has concluded.'
                            } /> }
                </Section> }
        </>
    );
}

export const generateMetadata =
    createGenerateMetadataFn('Configuration', 'Settings', { event: 'event' });
