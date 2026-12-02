import fs from 'fs';
import path from 'path';
import sanitize from 'sanitize-html';
import sanitizeConfig from 'app/utils/SanitizeConfig';
import { validateIframeUrl } from 'app/components/elements/EmbeddedPlayers';

const clean = (html) => sanitize(html, sanitizeConfig({}));
const iframe = (src) => `<iframe src="${src}"></iframe>`;
const iframeSrc = (html) => {
    const match = html.match(/<iframe[^>]* src="([^"]*)"/);
    return match ? match[1].replace(/&amp;/g, '&') : null;
};

// One iframe URL per player, as authors paste them
const playerUrls = [
    'https://www.youtube.com/embed/KOnk7Nbqkhs',
    'https://player.vimeo.com/video/179213493',
    'https://player.twitch.tv/?channel=tfue',
    'https://w.soundcloud.com/player/?url=https%3A//api.soundcloud.com/tracks/257659076&auto_play=false',
    'https://open.spotify.com/embed/playlist/37i9dQZF1DWSDCcNkUu5tr',
    'https://www.mixcloud.com/widget/iframe/?hide_cover=1&feed=%2FMagneticMagazine%2Fambient-meditations-vol-21-anane%2F',
    'https://bandcamp.com/EmbeddedPlayer/album=1820259073/size=large/bgcol=ffffff/linkcol=0687f5/',
    'https://archive.org/embed/namaz-nasil-kilinir',
    'https://emb.d.tube/#!/cyberspacegod/QmfHTqZWQkJ6uqLsca4wgZffGE3To6YVSzazFD3ReS1NcA',
    'https://cdn.dapplr.in/file/dapplr-videos/abc.mp4',
    'https://embed.truvvl.com/@tvt3st/prague-to-sarajevo-20210420t103208397z',
    'https://play.3speak.tv/watch?v=threespeak/iaarkpvf&mode=iframe',
    'https://3speak.tv/embed?v=threespeak/iaarkpvf',
];

// frame-src from config/default.json: 'self', exact https origins and https://*.domain wildcards
const frameSrc = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../config/default.json'), 'utf8'))
    .helmet.directives.frameSrc.split(/\s+/);
const frameSrcAllows = (url) => {
    const { protocol, host } = new URL(url);
    if (protocol !== 'https:') return false;
    return frameSrc.some((source) => {
        const wildcard = source.match(/^https:\/\/\*\.(.+)$/);
        if (wildcard) return host.endsWith(`.${wildcard[1]}`);
        return source === `https://${host}`;
    });
};

describe('SanitizeConfig iframes', () => {
    beforeEach(() => {
        global.$STM_Config = { site_domain: 'hive.blog' };
    });

    it('keeps iframes of supported players', () => {
        expect(iframeSrc(clean(iframe('https://www.youtube.com/embed/KOnk7Nbqkhs')))).toEqual(
            'https://www.youtube.com/embed/KOnk7Nbqkhs'
        );
        expect(iframeSrc(clean(iframe('https://player.vimeo.com/video/179213493')))).toEqual(
            'https://player.vimeo.com/video/179213493'
        );
    });

    it('does not accept an iframe because its URL mentions a supported site', () => {
        [
            'https://example.org/frame?u=https://www.reddit.com/r/a/comments/b/c',
            'https://example.org/frame#https://x.com/a/status/1',
            'https://example.org/https://twitter.com/a/status/1',
            'https://www.reddit.com/r/a/comments/b/c',
            'https://x.com/a/status/1',
            'https://www-youtube.com/embed/abc',
            'https://player-twitch.tv/?channel=abc',
            'https://cdn.dapplr-in/file/dapplr-videos/abc.mp4',
        ].forEach((src) => {
            const html = clean(iframe(src));
            expect(html).not.toContain('<iframe');
            expect(html).toContain('(Unsupported ');
        });
    });

    it('opens 3Speak iframes on play.3speak.tv', () => {
        expect(iframeSrc(clean(iframe('https://3speak.online/watch?v=threespeak/iaarkpvf')))).toEqual(
            'https://play.3speak.tv/watch?v=threespeak/iaarkpvf&mode=iframe'
        );
        expect(iframeSrc(clean(iframe('https://3speak.co/embed?v=threespeak/iaarkpvf&jwsource=cl')))).toEqual(
            'https://play.3speak.tv/watch?v=threespeak/iaarkpvf&mode=iframe'
        );
    });

    it('allows every accepted player URL in frame-src', () => {
        expect(frameSrc).not.toContain('https:');
        playerUrls.forEach((url) => {
            const { validUrl } = validateIframeUrl(url);
            expect([url, validUrl !== false]).toEqual([url, true]);
            expect([validUrl, frameSrcAllows(validUrl.replace(/^\/\//, 'https://'))]).toEqual([validUrl, true]);
        });
    });
});
