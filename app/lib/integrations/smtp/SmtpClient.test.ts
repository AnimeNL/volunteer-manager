// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type SMTPTransport from 'nodemailer/lib/smtp-transport';
import { SmtpClientMock } from './SmtpClientMock';
import { SmtpMessage } from './SmtpMessage';

describe('SmtpClient', () => {
    it('is able to build messages using markdown', async () => {
        const message = await new SmtpMessage().asyncSetMarkdown('**Hello** world!');
        expect(message.options).toEqual({
            // Defaults:
            disableFileAccess: true,
            disableUrlAccess: true,
            headers: [],

            // Configuration:
            html: '<p><strong>Hello</strong> world!</p>',
            text: '**Hello** world!',
        });
    });

    it('is able to catch exceptions that occur when sending a message', async () => {
        const message = new SmtpMessage()
            .setTo('user@example.com')
            .setSubject('This is a test')
            .setText('Hello, world!');

        const client = new SmtpClientMock();
        client.mock.setShouldFailOnce(true);

        expect(client.loggedInitialisations).toHaveLength(0);
        expect(client.loggedExceptions).toHaveLength(0);
        expect(client.loggedFinalisations).toHaveLength(0);

        let info: SMTPTransport.SentMessageInfo | undefined = undefined;
        try {
            info = await client.sendMessage({ sender: 'My Name', message });
        } catch (error: any) {
            expect(error.message).toEqual('nodemailer-mock failure');
        }

        expect(info).toBeUndefined();

        expect(client.loggedInitialisations).toHaveLength(1);
        expect(client.loggedExceptions).toHaveLength(1);
        expect(client.loggedFinalisations).toHaveLength(1);
    });
});
