import {
    urlHost, hostInList, looksPhishy, isUrlWhitelisted,
} from 'app/utils/Phishing';

describe('Phishing', () => {
    it('takes the host the browser opens', () => {
        expect(urlHost('HTTPS://T.CO/abc')).toEqual('t.co');
        expect(urlHost('https://hive.blog@evil.com/')).toEqual('evil.com');
        expect(urlHost('https://claim-hive%2Eblog/rewards')).toEqual('claim-hive.blog');
        expect(urlHost('https://claim-hive。blog/rewards')).toEqual('claim-hive.blog');
        expect(urlHost('https://ｔ.ｃｏ/abc')).toEqual('t.co');
        expect(urlHost('https://claim-hive.blog./rewards')).toEqual('claim-hive.blog');
        expect(urlHost('/@user/post')).toEqual('relative.invalid');
        expect(urlHost('https://exa mple.com/')).toEqual(null);
    });

    it('matches a host and its subdomains only', () => {
        const list = new Set(['evil.com']);
        expect(hostInList('a.b.evil.com', list)).toEqual(true);
        expect(hostInList('notevil.com', list)).toEqual(false);
        expect(hostInList('evil.com.example.org', list)).toEqual(false);
    });

    it('flags t.co and listed domains in any spelling', () => {
        expect(looksPhishy('https://t.co/IG04Mvq8bL')).toEqual(true);
        expect(looksPhishy('HTTPS://T.CO/IG04Mvq8bL')).toEqual(true);
        expect(looksPhishy('//t.co/abc')).toEqual(true);
        expect(looksPhishy('https://claim-hive%2Eblog/rewards')).toEqual(true);
        expect(looksPhishy('https://claim-hive。blog/rewards')).toEqual(true);
        expect(looksPhishy('https://get-hive.blog/airdrop/')).toEqual(true);
        expect(looksPhishy('https://stemitwallet.com/')).toEqual(true);
        expect(looksPhishy('https://exa mple.com/')).toEqual(true);
    });

    it('does not flag hosts that only contain a listed domain as text', () => {
        expect(looksPhishy('https://microsoft.com/')).toEqual(false);
        expect(looksPhishy('https://example.com/?ref=t.co')).toEqual(false);
        expect(looksPhishy('https://hive.blog/@user/post')).toEqual(false);
        expect(looksPhishy('/@user/post')).toEqual(false);
    });

    it('whitelists listed hosts and their subdomains only', () => {
        expect(isUrlWhitelisted('https://hive.blog/@user')).toEqual(true);
        expect(isUrlWhitelisted('https://HIVE.BLOG/@user')).toEqual(true);
        expect(isUrlWhitelisted('https://www.peakd.com/')).toEqual(true);
        expect(isUrlWhitelisted('https://claim-hive.blog/rewards')).toEqual(false);
        expect(isUrlWhitelisted('https://hive.blog.evil.com/')).toEqual(false);
        expect(isUrlWhitelisted('https://hive.blog@evil.com/')).toEqual(false);
        expect(isUrlWhitelisted('/@user')).toEqual(false);
    });
});
