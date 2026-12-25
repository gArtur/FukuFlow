import type { ReactNode } from 'react';

const shapes = {
    eye: (
        <>
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
        </>
    ),
    eyeOff: (
        <>
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
            <path d="M1 1l22 22M14.12 14.12a3 3 0 1 1-4.24-4.24" />
        </>
    ),
    wallet: (
        <>
            <rect x="3" y="5" width="18" height="15" rx="2" />
            <path d="M3 9h18M21 12h-5a2 2 0 0 0 0 4h5" />
        </>
    ),
    chartPie: (
        <>
            <path d="M11 3a9 9 0 1 0 10 10H11z" />
            <path d="M14 2v8h8a9 9 0 0 0-8-8z" />
        </>
    ),
    userRound: (
        <>
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
        </>
    ),
    shieldCheck: (
        <>
            <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z" />
            <path d="m9 12 2 2 4-4" />
        </>
    ),
    circleCheck: (
        <>
            <circle cx="12" cy="12" r="9" />
            <path d="m8 12 3 3 5-6" />
        </>
    ),
    fileSpreadsheet: (
        <>
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6" />
            <path d="M8 12h8v6H8zM8 15h8M12 12v6" />
        </>
    ),
    fileUp: (
        <>
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M12 18v-7m-3 3 3-3 3 3" />
        </>
    ),
    triangleAlert: (
        <>
            <path d="M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3z" />
            <path d="M12 9v4m0 4h.01" />
        </>
    ),
    close: <path d="m6 6 12 12M18 6 6 18" />,
    circle: <circle cx="12" cy="12" r="8" />,
    check: <path d="m5 12 4 4L19 6" />,
    plus: <path d="M12 5v14M5 12h14" />,
} satisfies Record<string, ReactNode>;

interface IconProps {
    name: keyof typeof shapes;
    size?: number;
    className?: string;
}

export default function Icon({ name, size = 20, className }: IconProps) {
    return (
        <svg
            aria-hidden="true"
            focusable="false"
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={className}
        >
            {shapes[name]}
        </svg>
    );
}
