import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { getDatabasePool } from '../../apps/api/src/modules/database/database.provider.ts';
import { PostgresWalletRepository } from '../../apps/api/src/modules/wallet/wallet.repository.ts';
import { WalletService } from '../../apps/api/src/modules/wallet/wallet.service.ts';

export async function testWalletFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
    const pool = getDatabasePool();
    let userId = '';

    try {
        userId = randomUUID();
        const handleSuffix = userId.replace(/-/g, '').slice(0, 12);
        const phoneNumber = `+234${userId.replace(/-/g, '').slice(0, 9)}`;
        const email = `wallet.user.${handleSuffix}@arewalink.ng`;
        const handle = `wallet_user_${handleSuffix}`;

        await pool.query(
            `INSERT INTO accounts (
                id,
                phone_number,
                email,
                handle,
                password_hash,
                password_salt,
                status,
                role,
                is_verified,
                created_at,
                updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, 'active', 'user', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
            [userId, phoneNumber, email, handle, 'hash', 'salt'],
        );

        const store = AuthStore.getInstance();
        store.resetForTesting();

        const defaultService = new WalletService(store);
        const defaultRepository = (defaultService as any).repository;
        if (!(defaultRepository instanceof PostgresWalletRepository)) {
            throw new Error('WalletService default repository is not PostgreSQL-backed');
        }

        store.createAccountWithProfile({
            id: userId,
            phoneNumber,
            email,
            handle,
            passwordHash: 'hash',
            passwordSalt: 'salt',
            status: 'active' as any,
            role: 'user' as any,
            isVerified: true,
            profile: {
                id: `profile_${userId}`,
                userId,
                phoneNumber,
                email,
                handle,
                fullName: 'Wallet User',
                avatarUrl: '',
                bio: 'Wallet test user',
                statusMessage: 'Ready',
                role: 'user' as any,
                isVerified: true,
                privacy: {
                    phoneNumberVisibility: 'everyone',
                    lastSeenVisibility: 'everyone',
                    onlineStatusVisibility: 'everyone',
                    profilePhotoVisibility: 'everyone',
                    whoCanAddToGroups: 'everyone',
                    whoCanCallMe: 'everyone',
                    readReceiptsEnabled: true,
                } as any,
                settings: {
                    themePreference: 'dark',
                    languagePreference: 'en',
                    notificationsEnabled: true,
                    notificationSounds: true,
                    messagePreviews: true,
                    callNotifications: true,
                    autoDownloadMedia: true,
                } as any,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
            },
        });

        const service = new WalletService(store, new PostgresWalletRepository());

        const wallet = await service.createOrGetWallet(userId, 'NGN');
        if (!wallet || wallet.balanceMinor !== 0n) throw new Error('Wallet initialization failed');

        const credited = await service.creditWallet({
            userId,
            currency: 'NGN',
            amountMinor: 1500,
            referenceId: 'ref-credit-1',
            reason: 'wallet recharge',
        });
        if (credited.wallet.balanceMinor !== 1500n) throw new Error('Wallet credit failed');

        const duplicateCredit = await service.creditWallet({
            userId,
            currency: 'NGN',
            amountMinor: 2500,
            referenceId: 'ref-credit-1',
            reason: 'duplicate credit',
        });
        if (duplicateCredit.wallet.balanceMinor !== 1500n) throw new Error('Wallet idempotency failed for duplicate reference');

        const debited = await service.debitWallet({
            userId,
            currency: 'NGN',
            amountMinor: 400,
            referenceId: 'ref-debit-1',
            reason: 'purchase',
        });
        if (debited.wallet.balanceMinor !== 1100n) throw new Error('Wallet debit failed');

        const ledger = await service.getWalletLedger(userId, 'NGN');
        if (ledger.length < 2) throw new Error('Wallet ledger not recorded');

        const coinAccount = await service.createOrGetCoinAccount(userId);
        if (!coinAccount || coinAccount.balance !== 0n) throw new Error('Coin account initialization failed');

        const coinCredit = await service.creditCoins({
            userId,
            amount: 25,
            referenceId: 'coin-ref-1',
            reason: 'campaign reward',
        });
        if (coinCredit.account.balance !== 25n) throw new Error('Coin credit failed');

        const coinDebit = await service.debitCoins({
            userId,
            amount: 10,
            referenceId: 'coin-ref-2',
            reason: 'purchase',
        });
        if (coinDebit.account.balance !== 15n) throw new Error('Coin debit failed');

        const coinLedger = await service.getCoinLedger(userId);
        if (coinLedger.length < 2) throw new Error('Coin ledger not recorded');

        try {
            await service.debitWallet({ userId, currency: 'NGN', amountMinor: 999999, referenceId: 'ref-overdraft' });
            throw new Error('Insufficient balance should have failed');
        } catch (err) {
            if (!(err instanceof Error) || err.message !== 'INSUFFICIENT_BALANCE') throw err;
        }

        return { name: 'Step 41 Wallet, Coins & Virtual Economy', passed: true };
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return { name: 'Step 41 Wallet, Coins & Virtual Economy', passed: false, error: message };
    } finally {
        if (userId) {
            await pool.query('DELETE FROM wallet_ledger_entries WHERE wallet_id IN (SELECT id FROM wallets WHERE user_id = $1)', [userId]);
            await pool.query('DELETE FROM wallets WHERE user_id = $1', [userId]);
            await pool.query('DELETE FROM coin_ledger_entries WHERE coin_account_id IN (SELECT id FROM coin_accounts WHERE user_id = $1)', [userId]);
            await pool.query('DELETE FROM coin_accounts WHERE user_id = $1', [userId]);
            await pool.query('DELETE FROM accounts WHERE id = $1', [userId]);
        }
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const result = await testWalletFoundation();
    console.log(result.passed ? `✅ [PASS] ${result.name}` : `❌ [FAIL] ${result.name}: ${result.error ?? 'Unknown error'}`);
    if (!result.passed) process.exit(1);
}
