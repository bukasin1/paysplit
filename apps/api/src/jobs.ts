// Background job names and payloads, shared by publishers and the services that handle them.

export const Jobs = {
  runSplit: 'split.run',
  sweepPayins: 'split.sweep',
  sendTransfer: 'transfer.send',
  reconcileTransfers: 'transfer.reconcile',
} as const;

export interface RunSplitJob {
  payinId: string;
}

export interface SendTransferJob {
  transferId: string;
}
