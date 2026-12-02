import BadDomains from 'app/utils/BadDomains';
import GoodDomains from 'app/utils/GoodDomains';

// Base used to resolve relative links ("/@user", "#anchor") so that they get a harmless host.
const RELATIVE_BASE = 'https://relative.invalid/';

/**
 * Returns the host a browser will open for this URL, or null if the URL cannot be parsed.
 *
 * Uses the WHATWG URL parser (the same one browsers use), so the result is lowercase without
 * depending on the locale, full-width letters and dots are folded, percent-encoding is decoded and
 * non-ASCII names become punycode. A trailing dot is removed ("evil.com." opens "evil.com").
 *
 * @param {string} url absolute or relative URL
 * @param {string} base base for relative URLs
 * @returns {string|null}
 */
export const urlHost = (url, base = RELATIVE_BASE) => {
    try {
        return new URL(url, base).hostname.toLowerCase().replace(/\.+$/, '');
    } catch (e) {
        return null;
    }
};

const normalizeDomainList = (domains) => {
    const result = new Set();
    domains.forEach((domain) => {
        const entry = domain.trim();
        if (!entry) return;
        const host = urlHost(`https://${entry}/`);
        if (host) result.add(host);
    });
    return result;
};

/**
 * Is the host one of the domains, or a subdomain of one of them?
 * "a.evil.com" matches "evil.com"; "notevil.com" and "evil.com.example.org" do not.
 */
export const hostInList = (host, domains) => {
    let candidate = host;
    while (candidate) {
        if (domains.has(candidate)) return true;
        const dot = candidate.indexOf('.');
        if (dot === -1) return false;
        candidate = candidate.slice(dot + 1);
    }
    return false;
};

const badDomains = normalizeDomainList(BadDomains);
const goodDomains = normalizeDomainList(GoodDomains);

/**
 * Does this URL lead to a listed domain (see BadDomains.js)?
 * A URL that cannot be parsed counts as phishy: its destination cannot be checked.
 *
 * @param {string} questionableUrl
 * @returns {boolean}
 */
export const looksPhishy = (questionableUrl) => {
    const host = urlHost(questionableUrl);
    if (host === null) return true;
    return hostInList(host, badDomains);
};

/**
 * May this absolute URL open without the "you are leaving" warning?
 * "https://hive.blog.evil.com" and "https://hive.blog@evil.com" are not hive.blog.
 *
 * @param {string} url
 * @returns {boolean}
 */
export const isUrlWhitelisted = (url) => {
    let host = null;
    try {
        host = new URL(url).hostname.toLowerCase().replace(/\.+$/, '');
    } catch (e) {
        return false;
    }
    return hostInList(host, goodDomains);
};
