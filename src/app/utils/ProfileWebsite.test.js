import profileWebsiteLabel from 'app/utils/ProfileWebsite';

describe('profileWebsiteLabel', () => {
    it('is empty when there is no website', () => {
        expect(profileWebsiteLabel(undefined)).toBe('');
        expect(profileWebsiteLabel('')).toBe('');
        expect(profileWebsiteLabel('  ')).toBe('');
    });

    it('is empty when nothing follows the scheme', () => {
        expect(profileWebsiteLabel('http://')).toBe('');
        expect(profileWebsiteLabel('https://')).toBe('');
        expect(profileWebsiteLabel('http:// ')).toBe('');
        expect(profileWebsiteLabel('https://www.')).toBe('');
        expect(profileWebsiteLabel('http:///')).toBe('');
    });

    it('drops the scheme, "www." and a trailing slash', () => {
        expect(profileWebsiteLabel('https://www.example.com/')).toBe('example.com');
        expect(profileWebsiteLabel('http://example.com/path')).toBe('example.com/path');
        expect(profileWebsiteLabel('example.com')).toBe('example.com');
    });
});
