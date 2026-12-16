// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

const response = await fetch('http://127.0.0.1:3000/statusz');
if (!response.ok) {
    console.error(`Health check failed: ${response.statusText}`);
    process.exitCode = 1;  // failure

} else {
    const responseText = await response.text();
    if (!responseText.includes('Next.js version')) {
        console.error('Expected statusz marker not found in the response.');
        process.exitCode = 1;  // failure

    } else {
        process.exitCode = 0;  // success
    }
}
