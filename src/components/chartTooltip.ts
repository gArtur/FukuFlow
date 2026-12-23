export function chartTooltipColors(theme: string) {
    const isHighContrast = theme === 'high-contrast'; // Tooltip colors
    const tooltipBg = theme === 'light' ? '#ffffff' : isHighContrast ? '#000000' : '#1a1a22';
    const tooltipText = theme === 'light' ? '#111827' : isHighContrast ? '#ffffff' : '#fff';
    const tooltipBorder =
        theme === 'light'
            ? 'rgba(0,0,0,0.1)'
            : isHighContrast
              ? '#ffffff'
              : 'rgba(255,255,255,0.1)';

    return { tooltipBg, tooltipBorder, tooltipText };
}
