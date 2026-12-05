/**
 * Text shown for a profile website: the URL without its scheme, "www." and a trailing slash.
 *
 * Empty when nothing is left after the scheme. hivemind returns "http://" for a profile whose website is
 * empty (hive/hivemind#593), and such a value has no host to link to.
 *
 * @param {string} website
 * @returns {string}
 */
const profileWebsiteLabel = (website) => (website || '').trim().replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

export default profileWebsiteLabel;
