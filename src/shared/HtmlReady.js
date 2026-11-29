import xmldom from '@xmldom/xmldom';
import tt from 'counterpart';
import hljs from 'highlight.js/lib/common';
import linksRe, { any as linksAny } from 'app/utils/Links';
import { validate_account_name } from 'app/utils/ChainValidation';
import { proxifyImageUrl, getDoubleSize } from 'app/utils/ProxifyUrl';
import * as Phishing from 'app/utils/Phishing';
import { embedNode as EmbeddedPlayerEmbedNode, preprocessHtml } from 'app/components/elements/EmbeddedPlayers';
import { extractMetadata as youTubeId } from 'app/components/elements/EmbeddedPlayers/youtube';

export const getPhishingWarningMessage = () => tt('g.phishy_message');
export const getExternalLinkWarningMessage = () => tt('g.external_link_message');

const noop = () => {};
const DOMParser = new xmldom.DOMParser({
    errorHandler: { warning: noop, error: noop },
});
const XMLSerializer = new xmldom.XMLSerializer();

/**
 * Functions performed by HTMLReady
 *
 * State reporting
 *  - hashtags: collect all #tags in content
 *  - usertags: collect all @mentions in content
 *  - htmltags: collect all html <tags> used (for validation)
 *  - images: collect all image URLs in content
 *  - links: collect all href URLs in content
 *
 * Mutations
 *  - link()
 *    - ensure all <a> href's begin with a protocol. prepend https:// otherwise.
 *  - iframe()
 *    - wrap all <iframe>s in <div class="videoWrapper"> for responsive sizing
 *  - img()
 *    - change relative protocol to https://
 *  - linkifyNode()
 *    - scans text content to be turned into rich content
 *    - embedYouTubeNode()
 *      - identify plain youtube URLs and prep them for "rich embed"
 *    - linkify()
 *      - scan text for:
 *        - #tags, convert to <a> links
 *        - @mentions, convert to <a> links
 *        - naked URLs
 *          - if img URL, normalize URL and convert to <img> tag
 *          - otherwise, normalize URL and convert to <a> link
 *  - proxifyImages()
 *    - prepend proxy URL to any non-local <img> src's
 *
 * We could implement 2 levels of HTML mutation for maximum reuse:
 *  1. Normalization of HTML - non-proprietary, pre-rendering cleanup/normalization
 *    - (state reporting done at this level)
 *    - normalize URL protocols
 *    - convert naked URLs to images/links
 *    - convert embeddable URLs to <iframe>s
 *    - basic sanitization?
 *  2. hive.blog Rendering - add in proprietary hive.blog functions/links
 *    - convert <iframe>s to custom objects
 *    - linkify #tags and @mentions
 *    - proxify images
 *
 * TODO:
 *    - schema normalization
 *    - gracefully handle protocols like ftp, mailto
 */

/** Split the HTML on top-level elements. This allows react to compare separately, preventing excessive re-rendering.
 * Used in MarkdownViewer.jsx
 */
// export function sectionHtml (html) {
//   const doc = DOMParser.parseFromString(html, 'text/html')
//   const sections = Array(...doc.childNodes).map(child => XMLSerializer.serializeToString(child))
//   return sections
// }

/** Embed videos, link mentions and hashtags, etc...
    If hideImages and mutate is set to true all images will be replaced
    by <pre> elements containing just the image url.
    If noLinks and mutate is set to true every link is replaced by its text.
*/
export default function (html, {
    mutate = true, hideImages = false, noLinks = false, lightbox = false, proxyAuthToken,
} = {}) {
    const state = { mutate, noLinks, proxyAuthToken };
    state.hashtags = new Set();
    state.usertags = new Set();
    state.htmltags = new Set();
    state.images = new Set();
    state.links = new Set();
    state.lightbox = lightbox;
    try {
        const doc = DOMParser.parseFromString(preprocessHtml(html), 'text/html');
        traverse(doc, state);
        if (mutate) {
            if (hideImages) {
                // eslint-disable-next-line no-restricted-syntax
                for (const image of Array.from(doc.getElementsByTagName('img'))) {
                    const pre = doc.createElement('pre');
                    pre.setAttribute('class', 'image-url-only');
                    pre.appendChild(doc.createTextNode(image.getAttribute('src')));

                    const imageParent = image.parentNode;
                    imageParent.appendChild(pre);
                    imageParent.removeChild(image);
                }
            } else {
                proxifyImages(doc, state);
            }
        }
        if (!mutate) return state;
        return {
            html: doc ? XMLSerializer.serializeToString(doc) : '',
            ...state,
        };
    } catch (error) {
        // xmldom error is bad
        console.error('rendering error', JSON.stringify({ error: error.message, html }));
        return { html: '' };
    }
}

function traverse(node, state, depth = 0) {
    if (!node || !node.childNodes) return;
    Array.from(node.childNodes).forEach((child) => {
        // console.log(depth, 'child.tag,data', child.tagName, child.data)
        const tag = child.tagName ? child.tagName.toLowerCase() : null;
        if (tag) state.htmltags.add(tag);

        if (tag === 'img') img(state, child);
        else if (tag === 'iframe') iframe(state, child);
        else if (tag === 'a') link(state, child);
        else if (child.nodeName === '#text') linkifyNode(child, state);
        else if (tag === 'p') handleDir(state, child);

        traverse(child, state, depth + 1);
    });
}

function traverseForCodeHighlight(node, depth = 0) {
    if (!node || !node.childNodes) return;
    Array.from(node.childNodes).forEach((child) => {
        const tag = child.tagName ? child.tagName.toLowerCase() : null;
        if (tag === 'code' && child.textContent.match(/\n/)) {
            const highlightedContent = hljs.highlightAuto(child.textContent).value;

            const parentNode = child.parentNode;
            parentNode.appendChild(DOMParser.parseFromString(`<code>${highlightedContent}</code>`));
            parentNode.removeChild(child);
        }

        traverseForCodeHighlight(child, depth + 1);
    });
}

export function highlightCodes(html) {
    if (html.match(/<code>.*?<\/code>/s)) {
        const doc = DOMParser.parseFromString(html.startsWith('<html>') ? html : `<html>${html}</html>`, 'text/html');
        traverseForCodeHighlight(doc);
        return {
            html: doc ? XMLSerializer.serializeToString(doc) : '',
        };
    }

    return {
        html: null,
    };
}

// Does the link text name hive.blog while the link leads to another host?
// Compares the host the browser will open: "https://hive.blog.evil.com" and
// "https://hive.blog@evil.com" are not hive.blog.
function namesHiveBlogButLeadsElsewhere(href, text) {
    if (href.indexOf('#') === 0) return false; // Allow in-page links
    if (!/hive\.blog/i.test(text)) return false;
    const host = Phishing.urlHost(href, 'https://hive.blog/');
    return host === null || (host !== 'hive.blog' && !host.endsWith('.hive.blog'));
}

function link(state, child) {
    const url = child.getAttribute('href');
    if (url) {
        state.links.add(url);
        if (state.mutate) {
            // If this link is not relative, http, https, hive -- add https.
            // Schemes are case-insensitive: "HTTPS://x" must not become "https://HTTPS://x".
            let href = url;
            if (!/^((#)|(\/(?!\/))|(((hive|https?):)?\/\/))/i.test(url)) {
                href = 'https://' + url;
                child.setAttribute('href', href);
            }

            // Unlink potential phishing attempts, and every link when links are disabled
            if (state.noLinks || namesHiveBlogButLeadsElsewhere(href, child.textContent) || Phishing.looksPhishy(href)) {
                const phishyDiv = child.ownerDocument.createElement('div');
                phishyDiv.textContent = `${child.textContent} / ${url}`;
                phishyDiv.setAttribute('title', getPhishingWarningMessage());
                phishyDiv.setAttribute('class', 'phishy');
                const parentNode = child.parentNode;
                parentNode.insertBefore(phishyDiv, child);
                parentNode.removeChild(child);
            }
        }
    }
}

// wrap iframes in div.videoWrapper to control size/aspect ratio
function iframe(state, child) {
    const url = child.getAttribute('src');

    // @TODO move this into the centralized EmbeddedPlayer code
    if (url) {
        const { images, links } = state;
        const yt = youTubeId(url);

        if (yt && images && links) {
            links.add(yt.url);
            images.add('https://img.youtube.com/vi/' + yt.id + '/0.jpg');
        }
    }

    const { mutate } = state;
    if (!mutate) return;

    const tag = child.parentNode.tagName ? child.parentNode.tagName.toLowerCase() : child.parentNode.tagName;
    if (
        tag === 'div'
        && child.parentNode.classList
        && child.parentNode.classList.contains('videoWrapper')
        && child.parentNode.classList.contains('redditWrapper')
        && child.parentNode.classList.contains('tweetWrapper')
    ) {
        return;
    }

    const html = XMLSerializer.serializeToString(child);
    const width = child.attributes.getNamedItem('width');
    const height = child.attributes.getNamedItem('height');

    let aspectRatioPercent = 100;
    if (width && height) {
        aspectRatioPercent = (height.value / width.value) * 100;
    }

    child.parentNode.replaceChild(
        DOMParser.parseFromString(`<div class="iframeWrapper">${html}</div>`, 'text/xml').documentElement,
        child
    );
    const styleAttr = document.createAttribute('style');
    styleAttr.value = `position: relative; width: 100%; height: 0; padding-bottom: ${aspectRatioPercent}%;`;
    child.attributes.setNamedItem(styleAttr);
}

function img(state, child) {
    const url = child.getAttribute('src');
    if (url) {
        state.images.add(url);
        if (state.mutate) {
            let url2 = url;
            if (/^\/\//.test(url2)) {
                // Change relative protocol imgs to https
                url2 = 'https:' + url2;
            }
            if (url2 !== url) {
                child.setAttribute('src', url2);
            }
        }
    }
}

function proxifyImages(doc, state) {
    if (!doc) return;
    const token = state.proxyAuthToken;

    Array.from(doc.getElementsByTagName('img')).forEach((node) => {
        const url = node.getAttribute('src');
        const alt = node.getAttribute('alt');

        if (!linksRe.local.test(url)) {
            const proxifiedImageUrl = proxifyImageUrl(url, true, token);

            if (state.lightbox && process.env.BROWSER) {
                const parentNode = node.parentNode;
                parentNode.appendChild(
                    DOMParser.parseFromString(`<a href="${getDoubleSize(proxifyImageUrl(url, true, token))}">
                    <img
                        src="${proxifiedImageUrl}"
                        alt="${alt}"
                    />
                </a>`)
                );
                parentNode.removeChild(node);
            } else {
                node.setAttribute('src', proxifiedImageUrl);
            }
        }
    });
}

function linkifyNode(child, state) {
    try {
        const tag = child.parentNode.tagName ? child.parentNode.tagName.toLowerCase() : child.parentNode.tagName;
        if (tag === 'code' || tag === 'a') return undefined;

        const { mutate } = state;
        if (!child.data) return undefined;

        child = EmbeddedPlayerEmbedNode(child, state.links, state.images);

        const data = XMLSerializer.serializeToString(child);
        const content = linkify(data, mutate, state.hashtags, state.usertags, state.images, state.links, state.noLinks);

        if (mutate && content !== data) {
            const doc = DOMParser.parseFromString(`<span>${content}</span>`, 'text/html');
            const wrapper = doc.documentElement; // This is the <span>

            const fragment = child.ownerDocument.createDocumentFragment();
            for (let i = 0; i < wrapper.childNodes.length; i += 1) {
                fragment.appendChild(wrapper.childNodes[i].cloneNode(true));
            }

            const parentNode = child.parentNode;
            parentNode.insertBefore(fragment, child);
            parentNode.removeChild(child);

            return fragment;
        }
    } catch (error) {
        console.error('linkify_error', error);
    }
}

function linkify(content, mutate, hashtags, usertags, images, links, noLinks = false) {
    // hashtag
    content = content.replace(/(^|\s)(#[-a-z\d]+)/gi, (tag) => {
        if (/#[\d]+$/.test(tag)) return tag; // Don't allow numbers to be tags
        const space = /^\s/.test(tag) ? tag[0] : '';
        const tag2 = tag.trim().substring(1);
        const tagLower = tag2.toLowerCase();
        if (hashtags) hashtags.add(tagLower);
        if (!mutate) return tag;
        return space + `<a href="/trending/${tagLower}">${tag}</a>`;
    });

    // usertag (mention)
    // Cribbed from https://github.com/twitter/twitter-text/blob/v1.14.7/js/twitter-text.js#L90
    content = content.replace(
        /(^|[^a-zA-Z0-9_!#$%&*@＠/=]|(^|[^a-zA-Z0-9_+~.-/#=]))[@＠]([a-z][-.a-z\d]+[a-z\d])/gi,
        (match, preceeding1, preceeding2, user) => {
            const userLower = user.toLowerCase();
            const valid = validate_account_name(userLower) == null;

            if (valid && usertags) usertags.add(userLower);

            const preceedings = (preceeding1 || '') + (preceeding2 || ''); // include the preceeding matches if they exist

            if (!mutate) return match;

            return valid ? `${preceedings}<a href="/@${userLower}">@${user}</a>` : `${preceedings}@${user}`;
        }
    );

    content = content.replace(linksAny('gi'), (ln) => {
        if (linksRe.image.test(ln)) {
            if (images) images.add(ln);
            return `<img src="${ln}" />`;
        }

        // do not linkify .exe or .zip urls
        if (/\.(zip|exe)$/i.test(ln)) return ln;

        // do not linkify phishy links, nor any link when links are disabled
        if (noLinks || Phishing.looksPhishy(ln)) {
            return `<div title='${getPhishingWarningMessage()}' class='phishy'>${ln}</div>`;
        }

        if (links) links.add(ln);
        return `<a href="${ln}">${ln}</a>`;
    });
    return content;
}

function handleDir(state, child) {
    if (state.mutate) {
        child.setAttribute('dir', 'auto');
    }
}
