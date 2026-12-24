// Canvas needs resolved colors when Chart.js draws a tooltip.
export function tooltipColor(token: 'body' | 'bg' | 'text' | 'border') {
    return () =>
        getComputedStyle(document.documentElement)
            .getPropertyValue('--tooltip-' + token)
            .trim();
}

// Canvas gradients use the same six-digit theme colour as the signed amount.
export function lossColor() {
    return getComputedStyle(document.documentElement).getPropertyValue('--text-loss').trim();
}
