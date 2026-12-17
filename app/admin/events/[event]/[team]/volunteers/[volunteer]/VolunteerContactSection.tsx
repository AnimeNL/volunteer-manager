// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { CachedEvent, CachedTeam } from '@lib/cache';
import { CommunicationCell } from '../CommunicationCell';
import { ContactSection } from '@app/admin/components/ContactSection';
import { processVolunteerCommunication } from '../dataSource';
import db, { tUsers, tUsersCommunication, tUsersEvents } from '@lib/database';

import { sendCommunicationToVolunteer } from '../VolunteerActions';

/**
 * Props accepted by the <VolunteerContactSection> component.
 */
interface VolunteerContactSectionProps {
    /**
     * Event the communication would be in scope of.
     */
    event: CachedEvent;

    /**
     * Team the communication would be in scope of.
     */
    team: CachedTeam;

    /**
     * Identity of the user whom to send a communication to.
     */
    user: {
        id: number;
        name: string;
    };
}

/**
 * Component through which contact can be conveniently established with a particular volunteer.
 */
export async function VolunteerContactSection(props: VolunteerContactSectionProps) {
    return (
        <ContactSection
            action={ <ContactVolunteerAction {...props} /> }
            name={props.user.name} />
    );
}

/**
 * Action that gathers the necessary data in order to communicate with the volunteer, and, once all
 * data is available, displays a button through which contact can be established.
 */
async function ContactVolunteerAction(props: VolunteerContactSectionProps) {
    const { event, team } = props;
    const usersCommunicationJoin = tUsersCommunication.forUseInLeftJoin();

    const volunteer = await db.selectFrom(tUsersEvents)
        .innerJoin(tUsers)
            .on(tUsers.userId.equals(tUsersEvents.userId))
        .leftJoin(usersCommunicationJoin)
            .on(usersCommunicationJoin.userId.equals(tUsersEvents.userId))
                .and(usersCommunicationJoin.communicationEventId.equals(tUsersEvents.eventId))
                .and(usersCommunicationJoin.communicationTeamId.equals(tUsersEvents.teamId))
        .where(tUsersEvents.eventId.equals(event.id))
            .and(tUsersEvents.teamId.equals(team.id))
            .and(tUsersEvents.userId.equals(props.user.id))
            .and(tUsersEvents.registrationStatus.in([ 'Accepted', 'Cancelled' ]))
        .select({
            id: tUsers.userId,
            firstName: tUsers.displayName.valueWhenNull(tUsers.firstName),
            language: tUsers.language,

            communication: db.aggregateAsArray({
                promptId: usersCommunicationJoin.communicationPromptId,
                date: usersCommunicationJoin.communicationDate,
            }),
        })
        .groupByNonAggregatedColumns()
        .executeSelectNoneOrOne();

    if (!volunteer)
        return null;

    const communication = processVolunteerCommunication(volunteer.communication);

    return (
        <CommunicationCell
            row={{ ...volunteer, communication }}
            context={{
                action: sendCommunicationToVolunteer.bind(null, event.id, team.id),
                color: 'inherit',
                eventId: event.id,
                eventName: event.shortName,
                teamId: team.id,
            }} />
    );
}
