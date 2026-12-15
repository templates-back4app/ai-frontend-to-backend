/**
 * Which Back4app app the site talks to: "dog-walking-example".
 *
 * These values are public by design: every visitor's browser needs them, and they only let
 * a browser do what the server's permissions allow. The app's master key is a different
 * thing. It lives only in the git-ignored .env file, is never imported by anything under
 * src/, and must never be given a name that starts with VITE_.
 *
 * In this repository the two values are left empty: set VITE_PARSE_APP_ID, VITE_PARSE_JS_KEY
 * (and VITE_PARSE_SERVER_URL if needed) when building, or fill them in below.
 */
const env = import.meta.env

export const PARSE_SERVER_URL: string = env.VITE_PARSE_SERVER_URL ?? 'https://parseapi.back4app.com'
export const PARSE_APP_ID: string = env.VITE_PARSE_APP_ID ?? ''
export const PARSE_JS_KEY: string = env.VITE_PARSE_JS_KEY ?? ''
