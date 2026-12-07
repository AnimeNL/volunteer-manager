// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Regular expression verifying that a phone number is in valid E.164 format (7–15 digits,
 * rejecting embedded trunk zeroes after common prefix-free country codes such as +31, +32, +44,
 * and +49).
 */
export const kE164PhoneNumberRegex = /^\+(?!(?:1|3[1-3]|4[1349])0)[1-9]\d{6,14}$/;
