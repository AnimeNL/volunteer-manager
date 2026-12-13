// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { TextFieldElement } from '@app/components/proxy/react-hook-form-mui';

import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';

import type { ServerAction } from '@lib/serverAction';
import type { Ticket } from '@lib/tickets/Types';
import { FormGrid } from '@components/FormGrid';
import { FreeSoloAutocompleteElement } from '@app/admin/components/FreeSoloAutocompleteElement';
import { Section } from '@app/admin/components/Section';
import { TicketQrAction } from './TicketQrAction';

/**
 * Props accepted by the `<TicketDetailsSection>` component.
 */
interface TicketDetailsSectionProps {
    /**
     * Server Action invoked when submitting changes. When omitted, all fields are rendered
     * read-only.
     */
    action?: ServerAction<any>;

    /**
     * Initial values for the `<FormGrid>` when `action` is provided.
     */
    defaultValues?: {
        holder?: string;
        nickname?: string;
        function: string;
        organisation: string;
    };

    /**
     * Whether holder and nickname fields are editable (associate tickets) vs read-only with
     * optional function/organisation overrides (volunteer tickets).
     */
    editableIdentity?: boolean;

    /**
     * Placeholder displayed in the `function` field when empty (e.g. derived volunteer role).
     */
    functionPlaceholder?: string;

    /**
     * Optional introductory content (such as a `<SectionIntroduction>` or `<Alert>`) rendered
     * above the ticket fields.
     */
    intro?: React.ReactNode;

    /**
     * Known role names suggested in the `function` autocomplete.
     */
    knownRoles?: string[];

    /**
     * Known team names suggested in the `organisation` autocomplete.
     */
    knownTeams?: string[];

    /**
     * Placeholder displayed in the `organisation` field when empty (e.g. derived department).
     */
    organisationPlaceholder?: string;

    /**
     * Title displayed in the QR code dialog when `showQr` is enabled.
     */
    qrTitle: string;

    /**
     * Whether the QR code header action should be shown (when a barcode is available).
     * @default true
     */
    showQr?: boolean;

    /**
     * Ticket whose details are displayed.
     */
    ticket: Pick<Ticket, 'barcode' | 'function' | 'holder' | 'nickname' | 'organisation'>;
}

/**
 * Shared `<Section>` presenting a ticket's holder, nickname, function, and organisation fields,
 * supporting read-only display, full editing (associate tickets), and function/organisation
 * overrides (volunteer tickets).
 */
export function TicketDetailsSection(props: TicketDetailsSectionProps) {
    const {
        action,
        defaultValues,
        editableIdentity,
        functionPlaceholder,
        intro,
        knownRoles = [],
        knownTeams = [],
        organisationPlaceholder,
        qrTitle,
        showQr = true,
        ticket,
    } = props;

    const readOnlyHolder = (
        <TextField label="Ticket holder" value={ticket.holder ?? ''} fullWidth size="small"
                   slotProps={{ input: { readOnly: true } }} />
    );

    const readOnlyNickname = (
        <TextField label="Nickname" value={ticket.nickname ?? ''} fullWidth size="small"
                   slotProps={{ input: { readOnly: true } }} />
    );

    return (
        <Section icon={ <ConfirmationNumberOutlinedIcon /> } title="Ticket"
                 headerAction={
                     showQr && !!ticket.barcode &&
                     <TicketQrAction barcode={ticket.barcode} title={qrTitle} />
                 }>
            {intro}
            { !!action ? (
                <FormGrid action={action} defaultValues={defaultValues}>
                    <Grid size={{ xs: 12, md: 6 }}>
                        { editableIdentity ? (
                            <TextFieldElement name="holder" label="Ticket holder" required
                                              fullWidth size="small" />
                        ) : readOnlyHolder }
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
                        { editableIdentity ? (
                            <TextFieldElement name="nickname" label="Nickname"
                                              fullWidth size="small" />
                        ) : readOnlyNickname }
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
                        <FreeSoloAutocompleteElement
                            name="function"
                            label="Function"
                            options={knownRoles}
                            placeholder={functionPlaceholder}
                            required={editableIdentity} />
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
                        <FreeSoloAutocompleteElement
                            name="organisation"
                            label="Organisation"
                            options={knownTeams}
                            placeholder={organisationPlaceholder}
                            required={editableIdentity} />
                    </Grid>
                </FormGrid>
            ) : (
                <Grid container spacing={2}>
                    <Grid size={{ xs: 12, md: 6 }}>
                        {readOnlyHolder}
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
                        {readOnlyNickname}
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
                        <TextField label="Function" value={ticket.function ?? ''}
                                   fullWidth size="small"
                                   slotProps={{ input: { readOnly: true } }} />
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
                        <TextField label="Organisation" value={ticket.organisation ?? ''}
                                   fullWidth size="small"
                                   slotProps={{ input: { readOnly: true } }} />
                    </Grid>
                </Grid>
            ) }
        </Section>
    );
}
