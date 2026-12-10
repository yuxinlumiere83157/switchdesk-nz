import kb101Raw from '../../docs/kb/KB-101-icp-switch-stuck-nt-an-cs.md?raw';
import kb102Raw from '../../docs/kb/KB-102-registry-sftp-batch-rejection.md?raw';
import kb103Raw from '../../docs/kb/KB-103-switch-read-dispute-rr-ac.md?raw';
import kb104Raw from '../../docs/kb/KB-104-missing-ami-hhr-reads-mep.md?raw';
import kb105Raw from '../../docs/kb/KB-105-billing-anomaly-rollover-duplicate.md?raw';
import kb106Raw from '../../docs/kb/KB-106-solar-dg-export-and-portal-access.md?raw';

export interface KbArticle {
  id: string;
  title: string;
  category: string;
  repoPath: string;
  content: string;
}

export const KB_CATALOG: Record<string, KbArticle> = {
  'KB-101': {
    id: 'KB-101',
    title: 'Resolving Stuck ICP Switches (NT / AN / CS Schedule 11.3 Delays)',
    category: 'ICP Switching',
    repoPath: 'docs/kb/KB-101-icp-switch-stuck-nt-an-cs.md',
    content: kb101Raw
  },
  'KB-102': {
    id: 'KB-102',
    title: 'Registry SFTP Batch Rejections & Gateway ACK Errors',
    category: 'Registry Integration',
    repoPath: 'docs/kb/KB-102-registry-sftp-batch-rejection.md',
    content: kb102Raw
  },
  'KB-103': {
    id: 'KB-103',
    title: 'Post-Switch Read Disputes & RR / AC Renegotiation',
    category: 'Switching & Billing',
    repoPath: 'docs/kb/KB-103-switch-read-dispute-rr-ac.md',
    content: kb103Raw
  },
  'KB-104': {
    id: 'KB-104',
    title: 'Missing AMI/HHR Interval Reads & Legacy NHH Access Issues',
    category: 'Metering & Reads',
    repoPath: 'docs/kb/KB-104-missing-ami-hhr-reads-mep.md',
    content: kb104Raw
  },
  'KB-105': {
    id: 'KB-105',
    title: 'Billing Anomalies (Rollover Spikes, Multipliers, Duplicate Periods & Payments)',
    category: 'Billing & Payments',
    repoPath: 'docs/kb/KB-105-billing-anomaly-rollover-duplicate.md',
    content: kb105Raw
  },
  'KB-106': {
    id: 'KB-106',
    title: 'Solar / DG Export Tariff Mapping & Customer Portal Access',
    category: 'Tariffs & Digital Portal',
    repoPath: 'docs/kb/KB-106-solar-dg-export-and-portal-access.md',
    content: kb106Raw
  }
};
