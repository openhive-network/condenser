import CompromisedAccounts, {
    isCompromisedAccount,
    isFromCompromisedAccount,
    setOnChainCompromisedAccounts,
} from 'app/utils/CompromisedAccounts';

describe('CompromisedAccounts', () => {
    it('lists one account name per entry', () => {
        expect(CompromisedAccounts).toContain('iscrak');
        CompromisedAccounts.forEach((name) => expect(name).toMatch(/^[a-z0-9.-]+$/));
    });

    it('recognizes notifications caused by a listed account', () => {
        expect(isFromCompromisedAccount({ msg: '@iscrak mentioned you', url: '@iscrak/re-ashtv-abc' })).toEqual(true);
        expect(isFromCompromisedAccount({ msg: '@ISCRAK replied to your comment', url: '' })).toEqual(true);
        expect(isFromCompromisedAccount({ msg: 'something', url: '@iscrak/re-ashtv-abc' })).toEqual(true);
    });

    it('keeps other notifications', () => {
        expect(isFromCompromisedAccount({ msg: '@alice mentioned you', url: '@alice/post' })).toEqual(false);
        expect(isFromCompromisedAccount({ msg: '@alice replied to @iscrak', url: '@alice/re-iscrak' })).toEqual(false);
        expect(isFromCompromisedAccount({ msg: '@iscrakx mentioned you', url: '@iscrakx/post' })).toEqual(false);
    });

    it('also checks the names of the on-chain list', () => {
        setOnChainCompromisedAccounts(['onchain-only']);
        expect(isCompromisedAccount('onchain-only')).toEqual(true);
        expect(isCompromisedAccount('iscrak')).toEqual(true);
        expect(isFromCompromisedAccount({ msg: '@onchain-only mentioned you', url: '' })).toEqual(true);
        setOnChainCompromisedAccounts([]);
        expect(isCompromisedAccount('onchain-only')).toEqual(false);
        expect(isCompromisedAccount(undefined)).toEqual(false);
    });
});
