/**
 * The no-sign-in version: built with VITE_LOCAL=1 (npm run dev:web / build:web).
 * It needs no server and no Google account. Everything the student adds is kept
 * in this browser only (see lib/localServer.ts), for independent use on personal
 * devices. This is not authorization for use at school. Classroom, Gmail, Google Calendar, Student Voice and Claude
 * all need the server, so they're switched off here.
 */
export const LOCAL = import.meta.env.VITE_LOCAL === "1";
