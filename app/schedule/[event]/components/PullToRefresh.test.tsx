// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { act, render } from '@testing-library/react';

import { ThemeProvider, createTheme } from '@mui/material/styles';

import { PullToRefresh } from './PullToRefresh';
import { computeM3ColorScheme } from '../lib/m3ColorScheme';
import { mockRouter } from '@lib/test/nextMocks';

import { kDefaultThemeColor } from '../Constants';

const mockRefresh = mockRouter.refresh;

function createTestTheme() {
    const scheme = computeM3ColorScheme(kDefaultThemeColor);
    return createTheme({
        palette: {
            m3: scheme.light,
        } as never,
    });
}

function renderInsideSheet(overflowY: string = 'auto') {
    const originalGetComputedStyle = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudoElt) => {
        const computed = originalGetComputedStyle(element, pseudoElt);
        if ((element as HTMLElement).dataset?.testid === 'sheet') {
            return { ...computed, overflowY } as CSSStyleDeclaration;
        }
        if ((element as HTMLElement).dataset?.touchAction === 'none') {
            return { ...computed, touchAction: 'none' } as CSSStyleDeclaration;
        }
        return computed;
    });

    const result = render(
        <ThemeProvider theme={createTestTheme()}>
            <div data-testid="sheet">
                <PullToRefresh />
                <div data-testid="content">Schedule content</div>
            </div>
        </ThemeProvider>,
    );

    return {
        ...result,
        sheet: result.getByTestId('sheet'),
    };
}

function dispatchTouch(
    element: HTMLElement,
    type: 'touchstart' | 'touchmove' | 'touchend',
    points: { clientX: number; clientY: number }[] = [],
) {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'touches', { value: points });
    element.dispatchEvent(event);
    return event;
}

describe('PullToRefresh', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        mockRefresh.mockReset();
        Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    it('triggers router.refresh() when pulled past the threshold at scrollTop === 0', () => {
        const { sheet } = renderInsideSheet('auto');

        act(() => {
            dispatchTouch(sheet, 'touchstart', [ { clientX: 100, clientY: 50 } ]);
            dispatchTouch(sheet, 'touchmove', [ { clientX: 100, clientY: 260 } ]);
        });

        expect(sheet.firstElementChild?.getAttribute('aria-hidden')).toBe('false');

        act(() => {
            dispatchTouch(sheet, 'touchend');
            vi.runAllTimers();
        });

        expect(mockRefresh).toHaveBeenCalledTimes(1);
    });

    it('does not trigger router.refresh() when pull distance is below the threshold', () => {
        const { sheet } = renderInsideSheet('auto');

        act(() => {
            dispatchTouch(sheet, 'touchstart', [ { clientX: 100, clientY: 50 } ]);
            dispatchTouch(sheet, 'touchmove', [ { clientX: 100, clientY: 100 } ]);
            dispatchTouch(sheet, 'touchend');
            vi.runAllTimers();
        });

        expect(mockRefresh).not.toHaveBeenCalled();
    });

    it('ignores horizontal swipes', () => {
        const { sheet } = renderInsideSheet('auto');

        act(() => {
            dispatchTouch(sheet, 'touchstart', [ { clientX: 100, clientY: 50 } ]);
            dispatchTouch(sheet, 'touchmove', [ { clientX: 160, clientY: 70 } ]);
            dispatchTouch(sheet, 'touchmove', [ { clientX: 160, clientY: 300 } ]);
            dispatchTouch(sheet, 'touchend');
            vi.runAllTimers();
        });

        expect(mockRefresh).not.toHaveBeenCalled();
    });

    it('does not trigger when the sheet is already scrolled down', () => {
        const { sheet } = renderInsideSheet('auto');
        Object.defineProperty(sheet, 'scrollTop', { configurable: true, value: 40 });

        act(() => {
            dispatchTouch(sheet, 'touchstart', [ { clientX: 100, clientY: 50 } ]);
            dispatchTouch(sheet, 'touchmove', [ { clientX: 100, clientY: 300 } ]);
            dispatchTouch(sheet, 'touchend');
            vi.runAllTimers();
        });

        expect(mockRefresh).not.toHaveBeenCalled();
    });

    it('does not trigger on desktop where the sheet is not a scroll container', () => {
        const { sheet } = renderInsideSheet('visible');

        act(() => {
            dispatchTouch(sheet, 'touchstart', [ { clientX: 100, clientY: 50 } ]);
            dispatchTouch(sheet, 'touchmove', [ { clientX: 100, clientY: 300 } ]);
            dispatchTouch(sheet, 'touchend');
            vi.runAllTimers();
        });

        expect(mockRefresh).not.toHaveBeenCalled();
    });

    it('keeps preventing default when pulling back above startY and waits for all fingers to lift', () => {
        const { sheet } = renderInsideSheet('auto');

        let moveBackEvent: Event | undefined;
        act(() => {
            dispatchTouch(sheet, 'touchstart', [ { clientX: 100, clientY: 100 } ]);
            dispatchTouch(sheet, 'touchmove', [ { clientX: 100, clientY: 300 } ]);
            moveBackEvent = dispatchTouch(sheet, 'touchmove', [ { clientX: 100, clientY: 80 } ]);
            dispatchTouch(sheet, 'touchmove', [ { clientX: 100, clientY: 320 } ]);
            // Lifting one finger while a second remains should not refresh yet.
            dispatchTouch(sheet, 'touchend', [ { clientX: 120, clientY: 320 } ]);
        });

        expect(moveBackEvent?.defaultPrevented).toBe(true);
        expect(mockRefresh).not.toHaveBeenCalled();

        act(() => {
            dispatchTouch(sheet, 'touchend', []);
            vi.runAllTimers();
        });

        expect(mockRefresh).toHaveBeenCalledTimes(1);
    });

    it('does not trigger when pulling inside a touch-action: none surface', () => {
        const { sheet } = renderInsideSheet('auto');

        const mapSurface = document.createElement('div');
        mapSurface.dataset.touchAction = 'none';
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        svg.appendChild(polygon);
        mapSurface.appendChild(svg);
        sheet.appendChild(mapSurface);

        act(() => {
            dispatchTouch(polygon as unknown as HTMLElement, 'touchstart',
                [ { clientX: 100, clientY: 50 } ]);
            dispatchTouch(polygon as unknown as HTMLElement, 'touchmove',
                [ { clientX: 100, clientY: 300 } ]);
            dispatchTouch(polygon as unknown as HTMLElement, 'touchend');
            vi.runAllTimers();
        });

        expect(mockRefresh).not.toHaveBeenCalled();
    });
});
