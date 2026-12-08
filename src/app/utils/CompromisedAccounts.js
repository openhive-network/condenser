/**
 * Accounts that are compromised or run by scammers. Their posts, comments and profile are shown with
 * links as plain text, without images, comments collapsed, and a note why.
 *
 * One account per line. Remove the line once the account is recovered or no longer a threat.
 */
const list = `
airdrop-notice
airdrop.notice
airdroprewards
bemybaby
bunker.hive
communityrewards
daimusic95
danielito19
der.prophet
dianypds
dreeyorr
grecki-bazar-ewy
hellene8
hive-notice
hive-reward
hive.airdrop
hive.airdrops
hive.blog.reward
hive.notice
hiveblock.reward
iscrak
jessica-khol
juwel2018
karenb54
kcd
king.saviour
laestacion
loyalty.reward
mencho
paul.robert
smogg
sps.airdrop
sps.rewards
stefany0720
wahacoce
`
    .trim()
    .split('\n');

/**
 * Is this notification caused by a listed account ("@name mentioned you", a reply, a vote, ...)?
 * The account is the first mention in msg; for posts and comments it is also the author in url.
 *
 * @param {{msg: string, url: string}} notification item of bridge.account_notifications
 * @returns {boolean}
 */
export const isFromCompromisedAccount = (notification) => {
    const actor = ((notification.msg || '').match(/^@([a-z0-9.-]+)/i) || [])[1];
    const urlAuthor = ((notification.url || '').match(/^@([a-z0-9.-]+)\//i) || [])[1];
    return [actor, urlAuthor].some((name) => !!name && list.includes(name.toLowerCase()));
};

export default list;
