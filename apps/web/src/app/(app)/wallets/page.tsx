'use client';

import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { WalletForm } from '@/components/forms';
import { Button, Card, EmptyState, ErrorState, Kpi, Loading, Modal, PageHeader } from '@/components/ui';
import { WalletCard } from '@/components/wallet-card';
import { api } from '@/lib/api';
import { formatNaira } from '@/lib/format';
import type { Wallet } from '@/lib/types';

export default function WalletsPage() {
  const [creating, setCreating] = useState(false);
  const wallets = useQuery({ queryKey: ['wallets'], queryFn: () => api<{ items: Wallet[]; totalBalance: number }>('/wallets') });

  return (
    <>
      <PageHeader
        title="My Wallets"
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" /> New wallet
          </Button>
        }
      />
      {wallets.isPending ? (
        <Loading />
      ) : wallets.error ? (
        <ErrorState error={wallets.error} retry={() => wallets.refetch()} />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <Kpi label="Total saved" value={formatNaira(wallets.data.totalBalance)} caption="Across all wallets" />
            <Kpi label="Wallets" value={wallets.data.items.length} />
            <Kpi
              label="Goals reached"
              value={wallets.data.items.filter((w) => w.targetAmount && w.balance >= w.targetAmount).length}
              caption={`of ${wallets.data.items.filter((w) => w.targetAmount).length} with a target`}
            />
          </div>
          {wallets.data.items.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {wallets.data.items.map((w) => (
                <WalletCard key={w.id} wallet={w} />
              ))}
            </div>
          ) : (
            <Card>
              <EmptyState
                title="No wallets yet"
                body="Create wallets for rent, emergencies or any goal, then add a split rule to fund them every pay day."
                action={<Button onClick={() => setCreating(true)}>Create a wallet</Button>}
              />
            </Card>
          )}
        </>
      )}
      <Modal open={creating} onClose={() => setCreating(false)} title="New wallet">
        <WalletForm onDone={() => setCreating(false)} />
      </Modal>
    </>
  );
}
