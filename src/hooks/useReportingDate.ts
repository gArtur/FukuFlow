import { useEffect, useState } from 'react';
import { reportDate } from '../utils/dateUtils';

/** Refresh local calendar calculations at midnight, including after a suspended tab wakes. */
export function useReportingDate() {
    const [today, setToday] = useState(reportDate);
    useEffect(() => {
        let timer: ReturnType<typeof setTimeout>;
        function refresh() {
            clearTimeout(timer);
            setToday(reportDate());
            const now = new Date();
            const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
            timer = setTimeout(refresh, next.getTime() - now.getTime());
        }
        refresh();
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('focus', refresh);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, []);
    return today;
}
