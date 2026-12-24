// Canvas needs resolved colors when Chart.js draws a tooltip.
export function tooltipColor(token: 'body' | 'bg' | 'text' | 'border') {
    return () =>
        getComputedStyle(document.documentElement)
            .getPropertyValue('--tooltip-' + token)
            .trim();
}
